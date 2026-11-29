"""Phase 5A.2 post-smoke regression: the seminar plan's end time (offline).

The first live plan for the synthetic seminar (15:00 – 16:30, Europe/London)
kept the start time and end date but stored ``end_time: null``. The raw model
output is not retained (``store=False``; no provider logging), so these tests
replay the backend's deterministic mapping on plausible provider answers:

* a faithful copy of the time text keeps 16:30 (no mapping defect);
* time text that does not show 16:30 (a start-only copy, or the corruption the
  same response showed in its Notion text, "15:00 \\t6:30") drops the end time
  and lists it as missing: grounding is not weakened, nothing is invented;
* Notion Markdown reaches the stored plan exactly as the model wrote it.
"""
from __future__ import annotations

import pytest

from app.ai.action_plan import TOOL_CALENDAR, TOOL_NOTION, PlannerOutput
from app.ai.openai_vision_adapter import (
    _plan_from_wire,
    _WireActionPlan,
    _WireEvent,
    _WireNotionPage,
    _WirePlannedAction,
)

SEMINAR = dict(
    title="Research Seminar: Lanterns, Ledgers and Lost Letters",
    start_date="2026-12-10", start_time="15:00", end_date="2026-12-10", end_time="16:30",
    all_day=False, time_zone="Europe/London",
    location="Room 2.14, Harrow Building, 9 Example Lane, London",
    description="Speaker: Dr. Imogen Vale (Fictional University of Eastmarsh)",
    date_as_shown="Thursday 10 December 2026",
    time_as_shown="15:00 \u2013 16:30 (London time, Europe/London)",
    time_zone_as_shown="London time, Europe/London",
    uncertain_fields=[],
)
OFFERED = {TOOL_CALENDAR, TOOL_NOTION}


def _plan(event: dict, markdown: str = "Seminar notes"):
    wire = _WireActionPlan(
        decision="act", rationale="A seminar with a date, time and place is shown.", clarification_question=None,
        actions=[
            _WirePlannedAction(tool=TOOL_CALENDAR, rationale="Event details are visible.", confidence=0.9,
                               calendar_event=_WireEvent(**event), notion_page=None, gmail_draft=None),
            _WirePlannedAction(tool=TOOL_NOTION, rationale="Reference material.", confidence=0.9, calendar_event=None,
                               notion_page=_WireNotionPage(title="Research Seminar", markdown=markdown), gmail_draft=None),
        ],
    )
    out = _plan_from_wire(wire, 1, OFFERED)
    return PlannerOutput.model_validate(out.model_dump())  # the service validates again


@pytest.mark.parametrize("shown", [
    "15:00 \u2013 16:30 (London time, Europe/London)",
    "15:00\u201316:30",
    "15:00 \u2014 16:30",
    "15:00-16:30",
    "15:00 to 16:30",
    "15.00 \u2013 16.30",
])
def test_a_faithful_time_range_keeps_the_end_time(shown):
    cal = _plan(SEMINAR | {"time_as_shown": shown}).actions[0].calendar
    assert (cal.start_time, cal.end_date, cal.end_time) == ("15:00", "2026-12-10", "16:30")
    assert cal.time_zone == "Europe/London" and cal.missing_fields == [] and cal.uncertain_fields == []


@pytest.mark.parametrize("over", [
    {"time_as_shown": "15:00"},                                         # start-only copy
    {"time_as_shown": "15:00 \t6:30 (London time, Europe/London)"},     # corrupted copy
    {"end_time": None},                                                 # model left it out
], ids=["start-only-evidence", "corrupted-evidence", "model-omitted"])
def test_an_end_time_without_shown_evidence_is_left_missing_not_invented(over):
    """All three reproduce the stored live plan exactly."""
    cal = _plan(SEMINAR | over).actions[0].calendar
    assert (cal.start_date, cal.start_time, cal.end_date) == ("2026-12-10", "15:00", "2026-12-10")
    assert cal.end_time is None and cal.missing_fields == ["end_time"]
    assert cal.time_zone == "Europe/London" and cal.uncertain_fields == []
    assert cal.description == SEMINAR["description"]  # no note, no guessed value


def test_an_unsupported_end_time_is_never_restored_from_another_field():
    # 16:30 appears in the title-like description, but only *_as_shown is evidence.
    cal = _plan(SEMINAR | {"time_as_shown": "15:00", "description": "Ends 16:30"}).actions[0].calendar
    assert cal.end_time is None and "end_time" in cal.missing_fields


def test_notion_markdown_is_stored_exactly_as_the_model_wrote_it():
    markdown = "- **Time:** 15:00 \t6:30 (London time, Europe/London)\n\n**Abstract:**\nFragments.\n\nFree entry."
    notion = _plan(SEMINAR, markdown=markdown).actions[1].notion
    assert notion.markdown == markdown and notion.parent_id is None  # never chosen by the model
