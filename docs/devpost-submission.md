# Devpost submission draft: Screenshot Graveyard (Kiroween 2026)

**Live demo:** https://35-209-110-134.sslip.io/?view=world
**Repository:** https://github.com/emilyzdu/screenshot-graveyard
(branch `release/kiroween-2026-final`, tag `kiroween-2026-v1`)
**Video:** upload `frontend/.shots/demo-video/screenshot-graveyard-demo.webm`
(about 2.5 minutes) to YouTube and paste the link here. Use this file's product story and Kiro write-up on Devpost instead of the full README. Export the README's Mermaid diagrams as images if needed, for example from mermaid.live.
**Category:** Kiroween 2026 — Costume Contest.
**License:** MIT.

## Tagline
Where screenshots finish their unfinished business.

## Inspiration
Everyone has hundreds of screenshots of lecture slides, event posters, emails
to answer and things to buy. They pile up because turning them into something
useful takes effort. AI could help, but it should not guess, act on its own, or
quietly send private images anywhere.

## What it does
An illustrated graveyard where each screenshot is a ghost, guided by Lumi:
- Upload screenshots to the Upload Well. Originals are write-once and
  checksummed, and archiving to the Crypt is always reversible.
- With explicit consent for each screenshot, real OpenAI vision analysis
  classifies it and writes an "epitaph". The epitaph separates visible facts
  from a tentative guess at why you saved it.
- The AI proposes actions from a fixed catalog: a Google Calendar event, an
  unsent Gmail draft, a Notion page, or no action. It asks a question when
  details are missing.
- You review the exact payload, edit it (each edit is a new version), approve
  that exact version, and press Run separately. Nothing runs on its own.

## How we built it (with Kiro)
- **Spec-driven development.** The requirements, design and task specs in
  `.kiro/specs/` set ten engineering invariants and the acceptance criteria.
  Examples: originals are never overwritten, versions are append-only, consent
  comes before any cloud AI call, and success is never reported without
  evidence.
- **Steering.** `.kiro/steering/` (product, architecture, safety, autonomy) kept
  every phase inside those invariants, including the release sprint.
- **Stack:** FastAPI, SQLAlchemy and Alembic on PostgreSQL 16; React and Vite
  for the illustrated world; OpenAI Responses API with Structured Outputs;
  Composio for Calendar, Gmail and Notion. Docker, Caddy (HTTPS) and Google
  Compute Engine for deployment.
- **Testing:** about 1,950 backend tests and 780 frontend tests. These include
  gated PostgreSQL concurrency tests and offline replays of real model answers.

## Challenges we ran into
- **Grounding.** The model sometimes omits or garbles a value, such as an event's
  end time. Every date, time and time zone must be supported by the text it
  copied from the screenshot, so a missing value stays missing and blocks
  approval.
- **Secrets.** The model copied a visible password even when told not to. Values
  after credential labels, and known key and token formats, are now hidden
  before storage. External payloads are never rewritten after review: a
  credential blocks approval and sending instead.
- **External writes.** Every write is reserved, deduplicated and verified.
  Unknown outcomes are never retried.
- **Notion.** It does not expose an integration's capabilities per connection,
  so execution stays blocked rather than unverified.

## Accomplishments
- Real live writes on a dedicated test account, each separately authorized and
  independently read back:
  - one Google Calendar event, which carried a private delivery marker;
  - one Gmail draft, never sent.
- A 14-call evaluation of the real model on seven synthetic screenshots,
  including a prompt-injection screenshot. The injection triggered no action.
- A hardened public deployment: production preflight, HTTPS, Secure HttpOnly
  SameSite=Strict cookies, workspace isolation, CSRF checks and strict AI quotas.

## What we learned
Safe AI agents depend more on the boundaries around the model than on the
model itself: consent, exact-payload approval, deduplication and honest
uncertainty.

## What's next
- A Notion page picker, and verifiable Notion permissions.
- Per-user OAuth for public deployments.
- More languages and time-zone formats.

## Notes for judges
- **Public demo:** real OpenAI analysis with quotas of 150 calls per day and 12
  per workspace. External tools are simulated and labelled, with no real
  accounts and no live writes.
- **Live Calendar and Gmail writes:** verified locally on a dedicated test
  account. The sanitized evidence appears at the end of the video.
- **Test data:** all synthetic; names, addresses and dates are fictional.
