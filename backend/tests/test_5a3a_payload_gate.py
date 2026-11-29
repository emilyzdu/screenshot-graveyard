"""Phase 5A.3a: credential values in external payloads (offline, Fake tools only).

Two rules are checked end to end:

1. AI-generated free text is redacted BEFORE a plan, event draft or study note
   version is stored, so the reviewed payload already has the value hidden.
2. Anything that still holds a recognisable credential (text a person typed,
   a version stored before the redaction existed, a structured field) is never
   rewritten: approval is refused, and the exact outgoing payload is checked at
   authorization and again at dispatch, where it is cancelled before sending.

The approved payload is the dispatched payload, byte for byte. All values are
synthetic.
"""
from __future__ import annotations

import json

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.action_plan import TOOL_CALENDAR, TOOL_GMAIL, TOOL_NOTION, GmailDraftArgs, PlannedAction, PlannerOutput
from app.ai.openai_vision_adapter import (
    _event_from_wire,
    _plan_from_wire,
    _study_note_from_wire,
    _WireActionPlan,
    _WireEventDraft,
    _WireStudyNote,
)
from app.ai.text_redaction import HIDDEN
from app.db import models
from app.services import tool_execution_service as tes
from app.services.tool_execution_service import ToolExecutionService
from app.tools import arguments as arguments_mod
from tests.test_external_tools import (  # noqa: F401  (env is a fixture)
    HDRS,
    approve,
    connect,
    env,
    event,
    execute,
    plan,
    plan_view,
    revision,
    upload,
)

SYNTH = "swordfish-SYNTH-42"
KEY = "sk-SYNTHETIC0123456789abcdefXYZ"
OFFERED = {TOOL_CALENDAR, TOOL_NOTION, TOOL_GMAIL}


def _wire_event(**over):
    e = {"title": "Lab meeting", "start_date": "2026-12-03", "start_time": "14:00", "end_date": "2026-12-03",
         "end_time": "15:00", "all_day": False, "time_zone": "Europe/London", "location": "Room 2.14",
         "description": "Bring the slides.", "date_as_shown": "3 December 2026", "time_as_shown": "14:00-15:00",
         "time_zone_as_shown": "Europe/London", "uncertain_fields": []}
    e.update(over)
    return e


def _wire_plan(*actions):
    return _WireActionPlan.model_validate({"decision": "act", "rationale": "Shown on screen.",
                                           "clarification_question": None, "actions": list(actions)})


def _calendar(**over):
    return {"tool": TOOL_CALENDAR, "rationale": "A dated meeting.", "confidence": 0.9,
            "calendar_event": _wire_event(**over), "notion_page": None, "gmail_draft": None}


def _gmail(subject, body, recipient="ana@example.org"):
    return {"tool": TOOL_GMAIL, "rationale": "A reply is asked for.", "confidence": 0.7, "calendar_event": None,
            "notion_page": None, "gmail_draft": {"recipient_email": recipient, "subject": subject, "body": body}}


def _notion(title, markdown):
    return {"tool": TOOL_NOTION, "rationale": "Notes worth keeping.", "confidence": 0.8, "calendar_event": None,
            "notion_page": {"title": title, "markdown": markdown}, "gmail_draft": None}


# ------------------------------------------------ 1. redaction before storage
def test_calendar_free_text_is_redacted_and_structured_fields_are_kept():
    out = _plan_from_wire(_wire_plan(_calendar(
        title=f"Reset: password {SYNTH}", location=f"Room 2.14 (door PIN 4821)",
        description=f"Wi-Fi password: {SYNTH}\nBring the slides.")), 1, OFFERED)
    cal = out.actions[0].calendar
    for text in (cal.title, cal.location, cal.description):
        assert SYNTH not in text and "4821" not in text
    assert HIDDEN in cal.description and "Bring the slides." in cal.description and "Room 2.14" in cal.location
    assert (cal.start_date, cal.start_time, cal.end_date, cal.end_time, cal.time_zone) == (
        "2026-12-03", "14:00", "2026-12-03", "15:00", "Europe/London")


def test_gmail_subject_and_body_are_redacted_but_the_recipient_is_untouched():
    out = _plan_from_wire(_wire_plan(_gmail(f"Your verification code is 739204", f"Hi Ana,\nThe API key is {KEY}.\nSee you at 15:00.")),
                          1, OFFERED)
    g = out.actions[0].gmail
    assert "739204" not in g.subject and KEY not in g.body and HIDDEN in g.body
    assert "See you at 15:00." in g.body and g.recipient_email == "ana@example.org"


def test_notion_title_and_markdown_are_redacted_and_ordinary_content_is_kept():
    md = (f"# Hash tables\n- Load factor α = n / m\n- Average O(1), worst case O(n)\n"
          f"- Lab login password: '{SYNTH}'\n- Room 2.14, 10 December 2026, 15:00 – 16:30")
    n = _plan_from_wire(_wire_plan(_notion(f"Token: {KEY}", md)), 1, OFFERED).actions[0].notion
    assert KEY not in n.title and SYNTH not in n.markdown and HIDDEN in n.markdown
    for kept in ("α = n / m", "worst case O(n)", "Room 2.14, 10 December 2026, 15:00 – 16:30"):
        assert kept in n.markdown
    assert n.parent_id is None


def test_ordinary_plans_are_unchanged():
    out = _plan_from_wire(_wire_plan(_calendar(), _gmail("Re: slides", "Hi Ana, see you at 15:00 in Room 2.14."),
                                     _notion("Recursion", "# Recursion\n- base case\n- O(n) calls")), 1, OFFERED)
    assert out.actions[0].calendar.description == "Bring the slides."
    assert out.actions[1].gmail.body == "Hi Ana, see you at 15:00 in Room 2.14."
    assert out.actions[2].notion.markdown == "# Recursion\n- base case\n- O(n) calls"


def test_standalone_event_drafts_and_study_notes_are_redacted():
    draft = _event_from_wire(_WireEventDraft.model_validate({"events": [_wire_event(
        description=f"Access token: {SYNTH}")]}), 1)
    assert SYNTH not in draft.description and HIDDEN in draft.description and draft.end_time == "15:00"
    note = _study_note_from_wire(_WireStudyNote.model_validate({
        "topic": "Auth basics", "main_concepts": [f"The demo password is '{SYNTH}'", "Hashing with a salt"],
        "extracted_code": [f'API_KEY = "{KEY}"\ntoken = get_token()\npassword = input()'],
        "code_explanations": ["get_token() reads the token from the environment"],
        "pitfalls": [f"Never commit the recovery code 8841-2290"], "uncertain_content": []}), [1])
    assert SYNTH not in note.main_concepts[0] and "Hashing with a salt" in note.main_concepts
    code = note.extracted_code[0]
    assert KEY not in code and "token = get_token()" in code and "password = input()" in code  # code mode
    assert note.code_explanations == ["get_token() reads the token from the environment"]
    assert "8841-2290" not in note.pitfalls[0]


# ------------------------------- 2. exact payload: reviewed == approved == sent
def _plan_with(c, planner, output_for_sid):
    for t in ("googlecalendar", "notion", "gmail"):
        connect(c, t)
    sid = upload(c, (7, 7, 7))
    planner.raw[sid] = output_for_sid(sid)
    return sid, plan_view(c, plan(c, sid)["artifactId"])


def test_redacted_payload_is_reviewed_approved_and_sent_exactly(env):
    make_client, eng, planner, fake = env
    c = make_client()
    _sid, view = _plan_with(c, planner, lambda sid: _plan_from_wire(_wire_plan(_calendar(
        description=f"Wi-Fi password: {SYNTH}\nBring the slides.")), sid, OFFERED))
    reviewed = view["actions"][0]["toolArguments"]
    assert SYNTH not in json.dumps(view) and HIDDEN in reviewed["description"]
    assert view["approvalReadiness"]["eligible"] is True and view["actions"][0]["problems"] == []
    assert approve(c, view).status_code == 201
    assert execute(c, view).status_code == 202
    (sent,) = fake.executions
    assert sent["arguments"] == reviewed  # byte-for-byte what was reviewed and approved


def _raw_plan(sid, **gmail):  # a version stored before redaction existed (or typed by a person)
    return PlannerOutput(decision="act", rationale="A message asking for a reply.", references=[sid], actions=[
        PlannedAction(tool=TOOL_GMAIL, rationale="Someone asks for a reply.", confidence=0.7,
                      gmail=GmailDraftArgs(recipient_email="ana@example.org", **gmail))])


def test_an_older_version_with_a_credential_cannot_be_approved_and_is_not_rewritten(env):
    make_client, eng, planner, fake = env
    c = make_client()
    _sid, view = _plan_with(c, planner, lambda sid: _raw_plan(sid, subject="Login", body=f"The password is {SYNTH}"))
    assert view["approvalReadiness"]["eligible"] is False
    assert {r["code"] for r in view["approvalReadiness"]["reasons"]} == {"sensitive_content"}
    assert "looks like a password, code, key or token" in view["actions"][0]["problems"][0]["message"]
    assert SYNTH in view["actions"][0]["arguments"]["body"]  # shown as stored, never silently changed
    r = approve(c, view)
    assert r.status_code == 409 and r.json()["error"]["code"] == "not_approvable"
    assert execute(c, view).json()["error"]["code"] == "not_approved"
    assert fake.executions == []


def test_a_user_edit_with_a_credential_is_kept_as_typed_and_blocked_until_corrected(env):
    make_client, eng, planner, fake = env
    c = make_client()
    _sid, v1 = _plan_with(c, planner, lambda sid: _raw_plan(sid, subject="Re: lab", body="See you at 15:00."))
    v2 = revision(c, v1, {0: {"body": f"See you at 15:00. Door PIN: 4821"}}).json()
    assert v2["actions"][0]["arguments"]["body"].endswith("Door PIN: 4821")  # the person's text is kept
    assert approve(c, v2).json()["error"]["code"] == "not_approvable"
    v3 = revision(c, v2, {0: {"body": "See you at 15:00. I will bring the door code."}}).json()
    assert approve(c, v3).status_code == 201
    assert execute(c, v3).status_code == 202
    (sent,) = fake.executions
    assert sent["arguments"]["body"] == "See you at 15:00. I will bring the door code."
    # Deduplication is unchanged: the same delivery is refused again.
    assert execute(c, v3).json()["error"]["code"] == "already_executed"


def test_an_already_approved_payload_with_a_credential_is_refused_at_run_and_never_modified(env, monkeypatch):
    make_client, eng, planner, fake = env
    c = make_client()
    _sid, view = _plan_with(c, planner, lambda sid: _raw_plan(sid, subject="Login", body=f"The password is {SYNTH}"))
    # An approval recorded before the gate existed (simulated by disabling the check while approving).
    from app.services import action_plan_service
    with monkeypatch.context() as m:
        m.setattr(action_plan_service, "credential_problems", lambda a: [])
        assert approve(c, view).status_code == 201
    with Session(eng) as s:
        before = s.get(models.ArtifactVersion, view["versionId"]).content_json
    r = execute(c, view)
    assert r.status_code == 409 and r.json()["error"]["code"] == "sensitive_content"
    assert fake.executions == []
    with Session(eng) as s:
        assert list(s.scalars(select(models.ToolExecution))) == []  # nothing reserved
        assert s.get(models.ArtifactVersion, view["versionId"]).content_json == before


def test_the_dispatch_boundary_cancels_before_sending_and_keeps_the_payload(env, monkeypatch):
    make_client, eng, planner, fake = env
    c = make_client()
    _sid, view = _plan_with(c, planner, lambda sid: _raw_plan(sid, subject="Login", body=f"The password is {SYNTH}"))
    from app.services import action_plan_service
    with monkeypatch.context() as m:
        m.setattr(action_plan_service, "credential_problems", lambda a: [])
        assert approve(c, view).status_code == 201
    # Reserve with the authorize-time check disabled, then dispatch with it active.
    monkeypatch.setattr(tes, "payload_credential_fields", lambda args: [])
    with Session(eng) as s:
        ws = s.scalars(select(models.Workspace.id)).one()
    session = Session(eng)
    try:
        reservation = ToolExecutionService(session, ws, transport=fake).authorize(
            view["artifactId"], view["versionId"], 0, view["contentSha256"])
    finally:
        session.close()
    monkeypatch.setattr(tes, "payload_credential_fields", arguments_mod.payload_credential_fields)
    sent_args = json.dumps(reservation.arguments, sort_keys=True)
    session = Session(eng)
    try:
        result = ToolExecutionService(session, ws, transport=fake).dispatch(reservation)
    finally:
        session.close()
    assert result.status == "cancelled" and fake.executions == []
    assert "looks like a password, code, key or token" in (result.detail or "")
    assert json.dumps(reservation.arguments, sort_keys=True) == sent_args  # never modified


def test_payload_check_covers_structured_fields_without_rewriting_them():
    args = {"summary": "Lab meeting", "calendar_id": "primary", "send_updates": "none",
            "extended_properties": {"private": {"sgDeliveryKey": "ab" * 32}},
            "start_datetime": "2026-12-03T14:00:00", "timezone": "Europe/London",
            "recipient_email": "ana@example.org"}
    assert arguments_mod.payload_credential_fields(args) == []
    bad = dict(args, location=f"token: {KEY}")
    assert arguments_mod.payload_credential_fields(bad) == ["location"]
    assert bad["location"] == f"token: {KEY}"


def test_hidden_markers_from_redaction_never_block_a_payload():
    assert arguments_mod.payload_credential_fields({"body": f"Password: {HIDDEN}", "notes": [f"PIN {HIDDEN}"]}) == []


@pytest.mark.parametrize("field,value", [("title", f"password {SYNTH}"), ("description", f"API key: {KEY}"),
                                         ("location", "Room 2 (PIN 4821)")])
def test_calendar_fields_with_a_credential_are_reported_as_problems(field, value):
    from app.tools.arguments import credential_problems
    act = PlannedAction(tool=TOOL_CALENDAR, rationale="x", confidence=0.5, calendar=event(1, missing_fields=[], **{field: value}))
    assert [p["field"] for p in credential_problems(act)] == [field]
