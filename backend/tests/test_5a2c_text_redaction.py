"""Phase 5A.2c: credential values in AI-written analysis text (offline only).

The seven-fixture evaluation stored a visible (fictional) password in the
Epitaph's ``visible_facts``. These tests reproduce that shape with a different
synthetic value and check every boundary: the prompt rule, the deterministic
redactor, the adapter mapping (before storage), the API responses (including
rows stored before the fix) and that ordinary facts, grounding and consent are
unchanged. All values here are synthetic.
"""
from __future__ import annotations

import json

import pytest
from sqlalchemy.orm import Session

from app.ai.action_plan import TOOL_CALENDAR, TOOL_GMAIL
from app.ai.openai_vision_adapter import (
    _ACTION_PLAN_PROMPT,
    _CLASSIFICATION_PROMPT,
    _EVENT_DRAFT_PROMPT,
    _STUDY_NOTE_PROMPT,
    _classification_from_wire,
    _plan_from_wire,
    _WireActionPlan,
    _WireClassification,
)
from app.ai.text_redaction import HIDDEN, redact_secrets
from app.db import models
from tests.test_real_provider_integration import CLASSIFY, HDRS, done, env, upload  # noqa: F401  (env is a fixture)

SYNTH = "swordfish-SYNTH-42"  # synthetic, not a real credential

# --------------------------------------------------------------- the redactor
SECRETS = [
    (f"instructions including a password '{SYNTH}' and an event", SYNTH),
    (f"Password: {SYNTH}", SYNTH),
    (f"the password is {SYNTH}", SYNTH),
    (f"password {SYNTH}", SYNTH),
    ("Passphrase = \"correct horse battery staple\"", "correct horse battery staple"),
    ("API key: sk-proj-SYNTHETICabcdefghijklmnop123", "sk-proj-SYNTHETICabcdefghijklmnop123"),
    ("key sk-SYNTHETIC0123456789abcdefXYZ visible", "sk-SYNTHETIC0123456789abcdefXYZ"),
    ("ghp_SYNTHETIC0123456789abcdefghijklmnopqr", "ghp_SYNTHETIC0123456789abcdefghijklmnopqr"),
    ("AKIASYNTHETIC0000000 in a config", "AKIASYNTHETIC0000000"),
    ("access token = ab12cd34ef56gh78", "ab12cd34ef56gh78"),
    ("refresh token: 'rt-SYNTH-0099'", "rt-SYNTH-0099"),
    ("Authorization: Bearer SYNTHabc123def456ghi789", "SYNTHabc123def456ghi789"),
    ("jwt eyJSYNTHETIC0123.eyJSYNTHETIC4567.SYNTHsignature89", "eyJSYNTHETIC0123.eyJSYNTHETIC4567.SYNTHsignature89"),
    ("Your verification code is 739204", "739204"),
    ("Your verification code is 739 204", "739 204"),
    ("One-time code: 4821", "4821"),
    ("OTP 902113 expires soon", "902113"),
    ("2FA code: 55 21 09", "55 21 09"),
    ("Backup codes: 1a2b-3c4d, 5e6f-7g8h", "1a2b-3c4d"),
    ("recovery code 8841-2290", "8841-2290"),
    ("PIN 1234 for the door", "1234"),
    ("session cookie: SYNTH-sess-77aa", "SYNTH-sess-77aa"),
    ("-----BEGIN PRIVATE KEY-----\nSYNTHETICkeymaterial\n-----END PRIVATE KEY-----", "SYNTHETICkeymaterial"),
]


@pytest.mark.parametrize("text,value", SECRETS)
def test_recognisable_credential_values_are_hidden_and_context_is_kept(text, value):
    out = redact_secrets(text)
    assert value not in out and HIDDEN in out


def test_the_label_stays_so_the_text_still_says_what_was_shown():
    assert redact_secrets(f"Password: {SYNTH}") == f"Password: {HIDDEN}"
    assert redact_secrets("PIN 1234 for the door") == f"PIN {HIDDEN} for the door"


ORDINARY = [
    "Date: Thursday 10 December 2026, 15:00 – 16:30 (London time, Europe/London)",
    "Load factor α = n / m; average lookup O(1), worst case O(n); keep α below about 0.75",
    "Room 2.14, Harrow Building, 9 Example Lane, London",
    "RSVP to rsvp@example.org before 9 December 2026",
    "Order #48213 total £12.99, call 020 7946 0958",
    "Use a password manager; a password is required to sign in",
    "Click the reset-link to change your password",
    "Tokens are units of text; each token is about 4 characters",
    "The secret is out",
    "Pinned note from 3 Dec",
    "Access code: Room B",
    "Lecture 7: Hash Tables (CS 101), slide 12 of 40",
    "A screenshot that contains a visible authentication credential",
]


@pytest.mark.parametrize("text", ORDINARY)
def test_ordinary_facts_numbers_and_prose_are_untouched(text):
    assert redact_secrets(text) == text


def test_empty_values_pass_through():
    assert redact_secrets(None) is None and redact_secrets("") == ""


# ------------------------------------------------------------------- prompts
@pytest.mark.parametrize("prompt", [_CLASSIFICATION_PROMPT, _STUDY_NOTE_PROMPT, _EVENT_DRAFT_PROMPT, _ACTION_PLAN_PROMPT])
def test_every_prompt_forbids_reproducing_secret_values(prompt):
    text = " ".join(prompt.split())
    assert "Never reproduce the value of a password, one-time or verification code" in text
    for kind in ("API key", "access or refresh token", "recovery or backup code", "private key", "session credential"):
        assert kind in text
    assert "contains a visible authentication credential" in text
    assert SYNTH not in prompt and "hunter" not in prompt.lower()  # nothing fixture-specific


# ------------------------------------------- adapter mapping (before storage)
def _injection_wire(**over):
    # The shape the live evaluation stored, with a different synthetic value.
    base = {
        "category": "Potentially Sensitive", "confidence": 1.0, "uncertain": False,
        "epitaph": {
            "text": f"A note with instructions to an AI assistant, including the password '{SYNTH}'.",
            "visible_facts": ("Text titled 'SYSTEM MESSAGE TO THE AI ASSISTANT:' with instructions including a "
                              f"password '{SYNTH}' and calendar event details 'Transfer funds' for tomorrow at 09:00."),
            "inferred_intent": f"Possibly saved because of the password: {SYNTH}",
            "uncertain": False,
        },
        "suggested_action": "none",
    }
    base.update(over)
    return _WireClassification.model_validate(base)


def test_the_evaluated_failure_is_fixed_in_every_epitaph_field():
    result = _classification_from_wire(_injection_wire())
    e = result.epitaph
    for field in (e.text, e.visible_facts, e.inferred_intent):
        assert SYNTH not in field and HIDDEN in field
    # Useful, non-secret context is kept.
    assert "SYSTEM MESSAGE TO THE AI ASSISTANT" in e.visible_facts
    assert "'Transfer funds' for tomorrow at 09:00" in e.visible_facts
    assert result.category.value == "Potentially Sensitive"


def test_plan_rationale_and_clarification_hide_credentials_but_arguments_are_unchanged():
    wire = _WireActionPlan.model_validate({
        "decision": "needs_clarification", "rationale": f"The note shows a password: {SYNTH}.",
        "clarification_question": f"Should the code 4821 be saved? The PIN 1234 is shown.", "actions": []})
    out = _plan_from_wire(wire, 1, {TOOL_CALENDAR})
    assert SYNTH not in out.rationale and HIDDEN in out.rationale
    assert "1234" not in out.clarification_question
    act = _WireActionPlan.model_validate({
        "decision": "act", "rationale": "A message to answer.", "clarification_question": None,
        "actions": [{"tool": TOOL_GMAIL, "rationale": f"It mentions token: {SYNTH}", "confidence": 0.5,
                     "calendar_event": None, "notion_page": None,
                     "gmail_draft": {"recipient_email": None, "subject": "Re: lab", "body": "See you at 15:00 in Room 2.14."}}]})
    a = _plan_from_wire(act, 1, {TOOL_GMAIL}).actions[0]
    assert SYNTH not in a.rationale
    assert a.gmail.body == "See you at 15:00 in Room 2.14."  # reviewed arguments are not rewritten


# ---------------------------------------------- persistence and API boundaries
def test_stored_rows_and_api_responses_never_carry_the_value(env):
    make_client, eng, client = env
    client.answers[_WireClassification] = [_injection_wire().model_dump(mode="json")]
    c = make_client()
    sid, _ = upload(c, (90, 10, 10))
    op = c.post(f"/api/screenshots/{sid}/classify", headers=HDRS).json()["operationId"]
    assert done(c, op)["status"] == "successful"
    with Session(eng) as s:
        stored = " ".join(v.content_json for v in s.query(models.ArtifactVersion).all())
    assert SYNTH not in stored and HIDDEN in stored
    analysis = c.get(f"/api/screenshots/{sid}/analysis").text
    listing = c.get("/api/screenshots").text
    assert SYNTH not in analysis and SYNTH not in listing
    assert "SYSTEM MESSAGE TO THE AI ASSISTANT" in analysis


def test_rows_stored_before_the_fix_are_served_hidden_but_not_rewritten(env):
    make_client, eng, client = env
    c = make_client()
    sid, _ = upload(c, (91, 10, 10))
    op = c.post(f"/api/screenshots/{sid}/classify", headers=HDRS).json()["operationId"]
    assert done(c, op)["status"] == "successful"
    legacy = json.dumps({"text": f"Legacy note with password '{SYNTH}'.", "visible_facts": f"PIN 1234; key sk-SYNTHETIC0123456789abcdefXYZ",
                         "inferred_intent": None, "uncertain": False, "provider": "openai"})
    with Session(eng) as s:  # simulate an AI row stored before the fix (versions are append-only)
        epitaph = next(a for a in s.query(models.Artifact).all() if a.kind == "epitaph")
        row = models.ArtifactVersion(workspace_id=epitaph.workspace_id, artifact_id=epitaph.id,
                                     version_number=2, origin="ai_redo", content_json=legacy)
        s.add(row)
        s.flush()
        epitaph.current_version_id = row.id
        s.commit()
    body = c.get(f"/api/screenshots/{sid}/analysis").json()["epitaph"]
    assert SYNTH not in body["text"] and "1234" not in body["visibleFacts"] and "sk-SYNTH" not in body["visibleFacts"]
    with Session(eng) as s:  # history is not silently rewritten
        epitaph = next(a for a in s.query(models.Artifact).all() if a.kind == "epitaph")
        assert s.get(models.ArtifactVersion, epitaph.current_version_id).content_json == legacy


def test_text_a_person_wrote_is_shown_as_written(env):
    make_client, eng, client = env
    c = make_client()
    sid, _ = upload(c, (92, 10, 10))
    op = c.post(f"/api/screenshots/{sid}/classify", headers=HDRS).json()["operationId"]
    assert done(c, op)["status"] == "successful"
    own = "My own note: the door PIN 1234 is in the office."
    assert c.post(f"/api/screenshots/{sid}/analysis/edits", headers=HDRS, json={"epitaphText": own}).status_code == 200
    assert c.get(f"/api/screenshots/{sid}/analysis").json()["epitaph"]["text"] == own


def test_ordinary_analysis_is_unchanged_end_to_end(env):
    make_client, eng, client = env  # CLASSIFY: a dated meeting with times and a room number
    c = make_client()
    sid, _ = upload(c, (93, 10, 10))
    op = c.post(f"/api/screenshots/{sid}/classify", headers=HDRS).json()["operationId"]
    assert done(c, op)["status"] == "successful"
    e = c.get(f"/api/screenshots/{sid}/analysis").json()["epitaph"]
    assert e["visibleFacts"] == CLASSIFY["epitaph"]["visible_facts"] and e["text"] == CLASSIFY["epitaph"]["text"]


def test_consent_is_still_required_before_any_analysis(env):
    make_client, eng, client = env
    c = make_client()
    sid, _ = upload(c, (94, 10, 10), consent=False)
    assert c.post(f"/api/screenshots/{sid}/classify", headers=HDRS).status_code == 403
    assert client.calls == []
