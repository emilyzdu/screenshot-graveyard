"""Scope preflight: block external writes locally when required scopes are missing
or cannot be confirmed. Fixtures are the pinned scope_requirements read on
2026-11-28 (GOOGLECALENDAR_CREATE_EVENT / GMAIL_CREATE_EMAIL_DRAFT 20261125_00,
NOTION_CREATE_NOTION_PAGE 20261123_00). No network.
"""
from __future__ import annotations

import json

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

import app.routers.action_plans as router_mod
from app.ai.action_plan import TOOL_CALENDAR, TOOL_GMAIL, TOOL_NOTION
from app.db import models
from app.tools.composio_http import ComposioHttpTransport, parse_granted_scopes, parse_scope_requirements
from app.tools.scope_preflight import check_scopes
from tests.test_external_tools import (  # noqa: F401  (fixture import)
    HDRS,
    UUID,
    approve,
    env,
    execute,
    planned,
    revision,
)

G = "https://www.googleapis.com/auth/"
CAL_REQ = {"all_of": [
    {"any_of": [G + "calendar", G + "calendar.app.created", G + "calendar.events", G + "calendar.events.owned"]},
    {"any_of": [G + "calendar", G + "calendar.app.created", G + "calendar.calendars",
                G + "calendar.calendars.readonly", G + "calendar.readonly"]}]}
GMAIL_REQ = {"all_of": [
    {"any_of": ["https://mail.google.com/", G + "gmail.compose", G + "gmail.modify"]},
    {"any_of": ["https://mail.google.com/", G + "gmail.compose", G + "gmail.modify", G + "gmail.readonly"]},
    {"any_of": ["https://mail.google.com/", G + "gmail.modify", G + "gmail.readonly"]},
    {"any_of": [G + "contacts", G + "contacts.readonly"]}]}
NOTION_REQ = {"all_of": [{"any_of": ["insert_content"]}]}
CAL_MIN = frozenset({G + "calendar.events.owned", G + "calendar.calendars.readonly"})
GMAIL_MIN = frozenset({G + "gmail.compose", G + "gmail.readonly", G + "contacts.readonly"})


# ------------------------------------------------------------------ parsing
def test_parse_requirements_and_granted_scopes():
    assert parse_scope_requirements({"scope_requirements": CAL_REQ}) == tuple(
        frozenset(g["any_of"]) for g in CAL_REQ["all_of"])
    assert parse_scope_requirements({}) is None
    assert parse_scope_requirements({"scope_requirements": None, "scopes": []}) is None
    assert parse_scope_requirements({"scope_requirements": {"all_of": []}}) == ()
    assert parse_scope_requirements({"scope_requirements": None, "scopes": ["a", "b"]}) is None
    assert parse_scope_requirements({"scope_requirements": {"all_of": "x"}}) is None  # unreadable
    assert parse_granted_scopes({"data": {"scope": f"{G}gmail.compose {G}gmail.readonly"}}) == {
        G + "gmail.compose", G + "gmail.readonly"}
    assert parse_granted_scopes({"state": {"val": {"scope": f"{G}calendar.events.owned"}}}) == {G + "calendar.events.owned"}
    assert parse_granted_scopes({"data": {}}) is None
    assert parse_granted_scopes({"data": {"scope": "one", "scopes": ["two"]}}) is None


@pytest.mark.parametrize("req,granted,status", [
    (CAL_REQ, CAL_MIN, "satisfied"),
    (CAL_REQ, frozenset({G + "calendar.events.owned"}), "missing"),  # the 4C.2 configuration
    (GMAIL_REQ, GMAIL_MIN, "satisfied"),
    (GMAIL_REQ, frozenset({G + "gmail.compose"}), "missing"),
    (GMAIL_REQ, None, "unverifiable"),
    (NOTION_REQ, None, "unverifiable"),
])
def test_check_scopes(req, granted, status):
    check = check_scopes(parse_scope_requirements({"scope_requirements": req}), granted)
    assert check.status == status


def test_proposed_minimum_sets_are_minimal():
    cal = parse_scope_requirements({"scope_requirements": CAL_REQ})
    gm = parse_scope_requirements({"scope_requirements": GMAIL_REQ})
    for req, scopes in ((cal, CAL_MIN), (gm, GMAIL_MIN)):
        for s in scopes:
            assert check_scopes(req, scopes - {s}).status == "missing", s


def test_empty_scope_requirements_still_require_reported_grants():
    assert check_scopes((), None).status == "unverifiable"
    assert check_scopes((), frozenset()).status == "satisfied"
    assert check_scopes(None, CAL_MIN).status == "unverifiable"


def test_http_transport_reads_requirements_and_granted_scopes():
    def handler(request):
        if "/tools/" in request.url.path:
            return httpx.Response(200, json={"slug": TOOL_CALENDAR, "version": "20261125_00",
                                             "toolkit": {"slug": "googlecalendar"},
                                             "input_parameters": {"type": "object", "properties": {"summary": {}}},
                                             "is_deprecated": False, "tags": [], "scope_requirements": CAL_REQ})
        return httpx.Response(200, json={"id": "ca_1", "user_id": "u", "toolkit": {"slug": "googlecalendar"},
                                         "status": "ACTIVE", "is_disabled": False,
                                         "data": {"scope": " ".join(CAL_MIN), "access_token": "SECRET"}})
    t = ComposioHttpTransport(api_key="k", base_url="https://backend.composio.dev", timeout_seconds=5,
                              client=httpx.Client(transport=httpx.MockTransport(handler)))
    assert len(t.get_tool(TOOL_CALENDAR, "20261125_00").scope_requirements) == 2
    info = t.get_connected_account("ca_1")
    assert info.granted_scopes == CAL_MIN and "SECRET" not in repr(info)


# ------------------------------------------------------------------ service
def _require(fake, slug, req):
    fake.scope_requirements[slug] = parse_scope_requirements({"scope_requirements": req})


def rows(eng):
    with Session(eng) as s:
        return list(s.scalars(select(models.ToolExecution)))


def test_missing_scope_blocks_before_any_reservation(env):
    make_client, eng, planner, fake = env
    c = make_client()
    sid, view = planned(c, planner, "event")
    approve(c, view)
    _require(fake, TOOL_CALENDAR, CAL_REQ)
    fake.granted_scopes["fake_ca_1"] = frozenset({G + "calendar.events.owned"})
    r = execute(c, view)
    assert r.status_code == 409 and r.json()["error"]["code"] == "scope_missing"
    assert "Reconnect Google Calendar" in r.json()["error"]["message"] and "Nothing was sent" in r.json()["error"]["message"]
    assert rows(eng) == [] and fake.executions == []  # not reserved, not sent
    fake.granted_scopes["fake_ca_1"] = CAL_MIN  # after reconnecting with the right scopes
    assert execute(c, view).status_code == 202 and len(fake.executions) == 1


def test_unreported_scopes_block_as_unverifiable(env):
    make_client, eng, planner, fake = env
    c = make_client()
    sid, view = planned(c, planner, "email", toolkits=("gmail",))
    approve(c, view)
    _require(fake, TOOL_GMAIL, GMAIL_REQ)
    fake.granted_scopes["fake_ca_1"] = None
    r = execute(c, view)
    assert r.json()["error"]["code"] == "scope_unverifiable" and rows(eng) == [] and fake.executions == []


def test_notion_requires_verified_grant(env):
    make_client, eng, planner, fake = env
    c = make_client()
    sid, view = planned(c, planner, "notes", toolkits=("notion",))
    v2 = revision(c, view, {0: {"parent_id": UUID}}).json()
    approve(c, v2)
    _require(fake, TOOL_NOTION, NOTION_REQ)
    fake.granted_scopes["fake_ca_1"] = None
    assert execute(c, v2).json()["error"]["code"] == "scope_unverifiable"
    fake.granted_scopes["fake_ca_1"] = frozenset({"insert_content"})
    assert execute(c, v2).status_code == 202 and len(fake.executions) == 1


def test_scope_lost_between_reservation_and_dispatch_cancels_unsent(env, monkeypatch):
    make_client, eng, planner, fake = env
    c = make_client()
    sid, view = planned(c, planner, "event")
    approve(c, view)
    _require(fake, TOOL_CALENDAR, CAL_REQ)
    fake.granted_scopes["fake_ca_1"] = CAL_MIN
    jobs = []
    real_job = router_mod._run_execution_job
    monkeypatch.setattr(router_mod, "_run_execution_job", lambda ws, res: jobs.append((ws, res)))
    assert execute(c, view).status_code == 202
    fake.granted_scopes["fake_ca_1"] = frozenset({G + "calendar.events.owned"})  # narrowed meanwhile
    for ws, res in jobs:
        real_job(ws, res)
    (row,) = rows(eng)
    assert row.status == "cancelled" and row.dispatched_at is None and fake.executions == []
    diag = json.loads(row.provider_diagnostic)
    assert diag["category"] == "scope_preflight" and diag["status"] == "missing"
    # Cancelled = provably not sent, so a new explicit Run is allowed once fixed.
    fake.granted_scopes["fake_ca_1"] = CAL_MIN
    monkeypatch.setattr(router_mod, "_run_execution_job", real_job)
    assert execute(c, view).status_code == 202 and len(fake.executions) == 1


def test_unreadable_requirements_block(env):
    make_client, eng, planner, fake = env
    c = make_client()
    sid, view = planned(c, planner, "event")
    approve(c, view)
    fake.scope_requirements[TOOL_CALENDAR] = None
    assert execute(c, view).json()["error"]["code"] == "scope_unverifiable" and fake.executions == []



def test_failed_scope_metadata_read_prevents_reservation(env, monkeypatch):
    from app.tools.transport import ToolTransportError

    make_client, eng, planner, fake = env
    c = make_client()
    _, view = planned(c, planner, "event")
    approve(c, view)

    def unavailable(*_args, **_kwargs):
        raise ToolTransportError("untrusted upstream detail")

    monkeypatch.setattr(fake, "get_tool", unavailable)
    result = execute(c, view)
    assert result.json()["error"]["code"] == "scope_unverifiable"
    assert "untrusted upstream detail" not in result.text
    assert rows(eng) == [] and fake.executions == []
