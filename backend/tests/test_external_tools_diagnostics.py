"""Sanitized provider diagnostics for failed external writes, plus offline
Calendar contract checks against the pinned tool schema (Phase 4C recovery).

No network: httpx.MockTransport and the fake transport only.
"""
from __future__ import annotations

import json
import re

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.action_plan import TOOL_CALENDAR, TOOL_GMAIL
from app.db import models
from app.tools.arguments import build_arguments, delivery_key
from app.tools.composio_http import ComposioHttpTransport
from app.tools.diagnostics import build_diagnostic
from app.tools.transport import ToolNotSentError, ToolOutcomeUnknownError
from tests.test_external_tools import (  # noqa: F401  (fixture import)
    HDRS,
    approve,
    env,
    event,
    execute,
    planned,
)

SECRETS = ["Graph Neural Networks for Molecules", "Room 2.14", "Dr. A. Rivera", "priya.shah@example.com",
           "someone@gmail.com", "ya29.a0AfH6SMBx", "Bearer", "https://www.googleapis.com/calendar/v3/x?token=abc",
           "ck_SECRET_123", "0f1e2d3c4b5a49788796a5b4c3d2e1f0", "Lab report draft"]


def _transport(handler):
    return ComposioHttpTransport(api_key="ck_SECRET_123", base_url="https://backend.composio.dev", timeout_seconds=5,
                                 client=httpx.Client(transport=httpx.MockTransport(handler)))


def _args():
    return {"summary": "Graph Neural Networks for Molecules", "location": "Room 2.14, Bush House",
            "description": "Speaker: Dr. A. Rivera", "calendar_id": "primary", "send_updates": "none"}


def _assert_clean(diag):
    text = json.dumps(diag)
    for s in SECRETS:
        assert s not in text, s
    assert "message" not in diag


# ------------------------------------------------------------------ sanitizer
def test_diagnostic_omits_opaque_identifiers_and_free_text():
    secret = "opaqueCredentialValue012345"
    diag = build_diagnostic("http_error", http_status=403, body={
        "log_id": secret,
        "error": {"request_id": secret, "slug": secret,
                  "code": 123456789, "message": f"insufficientPermissions {secret}"},
    })
    assert diag == {"category": "http_error", "http_status": 403,
                    "reasons": ["insufficientPermissions"]}


def test_composio_error_envelope_fields_are_allowlisted():
    body = {"error": {"message": "Tool GOOGLECALENDAR_CREATE_EVENT failed for priya.shah@example.com",
                      "code": 1803, "slug": "ToolRouter_ToolExecutionFailed", "status": 400,
                      "request_id": "req_abc-123", "suggested_fix": "Grant scope https://x/y?token=abc"},
            "log_id": "log_XyZ_123", "data": {"summary": "Graph Neural Networks for Molecules"}}
    d = build_diagnostic("http_error", http_status=400, body=body)
    assert d["category"] == "http_error" and d["http_status"] == 400 and d["error_code"] == 1803
    assert d["error_slug"] == "ToolRouter_ToolExecutionFailed"
    assert not {"request_id", "log_id", "data", "message"} & d.keys()
    _assert_clean(d)


def test_unknown_category_and_bad_identifiers_are_dropped():
    d = build_diagnostic("whatever", http_status=999, body={"log_id": "x" * 500, "error": {"slug": "a b"}})
    assert d == {"category": "unexpected"}


# ------------------------------------------------------------------ transport
@pytest.mark.parametrize("response,category,status", [
    (httpx.Response(403, json={"error": {"message": "Request had insufficient authentication scopes. "
                                         "insufficientPermissions for Graph Neural Networks for Molecules",
                                         "code": 403, "slug": "Forbidden"}}), "http_error", 403),
    (httpx.Response(200, json={"successful": False, "data": {}, "log_id": "log_1",
                               "error": "ACCESS_TOKEN_SCOPE_INSUFFICIENT: calendar Room 2.14 priya.shah@example.com"}),
     "tool_reported_failure", 200),
    (httpx.Response(200, text="<html>"), "malformed_response", 200),
    (httpx.Response(502), "http_error", 502),
])
def test_write_failures_carry_a_sanitized_diagnostic(response, category, status):
    t = _transport(lambda r: response)
    with pytest.raises(ToolOutcomeUnknownError) as info:  # still UNKNOWN, never "not sent"
        t.execute_tool(TOOL_CALENDAR, user_id="u", connected_account_id="ca_1", version="v", arguments=_args())
    d = info.value.diagnostic
    assert d["category"] == category and d["http_status"] == status
    _assert_clean(d)
    if category in ("http_error", "tool_reported_failure") and status != 502:
        assert d.get("reasons")


def test_timeouts_and_connect_errors_have_categories():
    def timeout(_r):
        raise httpx.ReadTimeout("t")

    def refused(_r):
        raise httpx.ConnectError("c")

    with pytest.raises(ToolOutcomeUnknownError) as a:
        _transport(timeout).execute_tool(TOOL_CALENDAR, user_id="u", connected_account_id="ca_1", version="v", arguments={})
    assert a.value.diagnostic == {"category": "timeout"}
    with pytest.raises(ToolNotSentError) as b:
        _transport(refused).execute_tool(TOOL_CALENDAR, user_id="u", connected_account_id="ca_1", version="v", arguments={})
    assert b.value.diagnostic == {"category": "not_sent"}


# ------------------------------------------------------------------ service
def _diag_failure(fake, monkeypatch, exc):
    def failing(slug, **kw):
        fake.executions.append({"slug": slug, **kw})
        raise exc
    monkeypatch.setattr(fake, "execute_tool", failing)


def test_unknown_outcome_records_diagnostic_and_stays_blocked(env, monkeypatch):
    make_client, eng, planner, fake = env
    c = make_client()
    sid, view = planned(c, planner, "event")
    approve(c, view)
    diag = build_diagnostic("tool_reported_failure", http_status=200,
                            body={"log_id": "log_abc", "error": "insufficientPermissions Graph Neural Networks"})
    _diag_failure(fake, monkeypatch, ToolOutcomeUnknownError().with_diagnostic(diag))
    assert execute(c, view).status_code == 202
    with Session(eng) as s:
        row = s.scalars(select(models.ToolExecution)).one()
        stored = json.loads(row.provider_diagnostic)
    assert row.status == "unknown" and row.external_id is None and row.receipt_verified is None
    assert row.provider_log_id is None and stored["reasons"] == ["insufficientPermissions"]
    _assert_clean(stored)
    api = c.get(f"/api/action-plans/{view['artifactId']}/executions").json()["executions"][0]
    assert api["status"] == "unknown" and api["receipt"] is None
    assert "provider_diagnostic" not in json.dumps(api) and "insufficientPermissions" not in json.dumps(api)
    assert execute(c, view).json()["error"]["code"] == "already_executed"  # no retry, no duplicate
    assert len(fake.executions) == 1


def test_not_sent_failure_keeps_its_retry_rule_and_diagnostic(env, monkeypatch):
    make_client, eng, planner, fake = env
    c = make_client()
    sid, view = planned(c, planner, "event")
    approve(c, view)
    _diag_failure(fake, monkeypatch, ToolNotSentError().with_diagnostic(build_diagnostic("not_sent")))
    execute(c, view)
    with Session(eng) as s:
        row = s.scalars(select(models.ToolExecution)).one()
        assert row.status == "failed" and json.loads(row.provider_diagnostic) == {"category": "not_sent"}


def test_success_path_has_no_diagnostic(env):
    make_client, eng, planner, fake = env
    c = make_client()
    sid, view = planned(c, planner, "event")
    approve(c, view)
    execute(c, view)
    with Session(eng) as s:
        row = s.scalars(select(models.ToolExecution)).one()
        assert row.status == "succeeded" and row.provider_diagnostic is None


# ------------------------------------------------- Calendar contract (offline)
# Relevant parts of GOOGLECALENDAR_CREATE_EVENT version 20261125_00 as returned by
# GET /api/v3.1/tools/{slug} on 2026-11-28 (input_parameters + scope_requirements).
PINNED_DT = r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{1,2}(:?\d{2})?)?$"
PINNED_SCOPES = {"all_of": [
    {"any_of": ["https://www.googleapis.com/auth/calendar", "https://www.googleapis.com/auth/calendar.app.created",
                "https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/calendar.events.owned"]},
    {"any_of": ["https://www.googleapis.com/auth/calendar", "https://www.googleapis.com/auth/calendar.app.created",
                "https://www.googleapis.com/auth/calendar.calendars", "https://www.googleapis.com/auth/calendar.calendars.readonly",
                "https://www.googleapis.com/auth/calendar.readonly"]},
]}
GMAIL_DRAFT_SCOPE_GROUPS = [  # GMAIL_CREATE_EMAIL_DRAFT 20261125_00, groups our scope set does not meet
    ["https://mail.google.com/", "https://www.googleapis.com/auth/gmail.modify", "https://www.googleapis.com/auth/gmail.readonly"],
    ["https://www.googleapis.com/auth/contacts", "https://www.googleapis.com/auth/contacts.readonly"],
]


def _seminar_payload():
    class A:  # minimal stand-in for the stored action
        tool, toolkit = TOOL_CALENDAR, "googlecalendar"
        calendar = event(1, title="Graph Neural Networks for Molecules", start_time="14:00", end_time="15:30",
                         location="Room 2.14, Bush House", description="Speaker: Dr. A. Rivera (synthetic example)",
                         missing_fields=[])
    return build_arguments(A, delivery_key(5, 1, A))


def test_seminar_payload_matches_the_pinned_schema():
    p = _seminar_payload()
    assert re.fullmatch(PINNED_DT, p["start_datetime"]) and re.fullmatch(PINNED_DT, p["end_datetime"])
    assert p["send_updates"] in {"all", "externalOnly", "none"} and p["send_updates"] == "none"
    assert p["create_meeting_room"] is False and "attendees" not in p
    ext = p["extended_properties"]  # object of objects of strings
    assert set(ext) == {"private"} and all(isinstance(v, str) for v in ext["private"].values())
    k, v = next(iter(ext["private"].items()))
    assert len(k) <= 44 and len(v) <= 1024  # Google extended-property limits
    assert p["timezone"] == "Europe/London" and p["calendar_id"] == "primary"


def _unmet(requirements, granted):
    return [g["any_of"] for g in requirements["all_of"] if not set(g["any_of"]) & granted]


def test_configured_calendar_scope_does_not_meet_the_published_requirements():
    """Confirmed mismatch: calendar.events.owned covers the event write but not
    the second required group (calendar metadata), per the tool's scope_requirements."""
    unmet = _unmet(PINNED_SCOPES, {"https://www.googleapis.com/auth/calendar.events.owned"})
    assert len(unmet) == 1 and "https://www.googleapis.com/auth/calendar.calendars.readonly" in unmet[0]
    assert not _unmet(PINNED_SCOPES, {"https://www.googleapis.com/auth/calendar.events.owned",
                                      "https://www.googleapis.com/auth/calendar.calendars.readonly"})


def test_gmail_draft_published_requirements_exceed_gmail_compose():
    granted = {"https://www.googleapis.com/auth/gmail.compose"}
    assert all(not set(g) & granted for g in GMAIL_DRAFT_SCOPE_GROUPS)
    assert TOOL_GMAIL == "GMAIL_CREATE_EMAIL_DRAFT"
