# Screenshot Graveyard

**Where screenshots finish their unfinished business.**

**Live demo:** <https://35-209-110-134.sslip.io/?view=world>. It uses real OpenAI
analysis with consent and quotas, and simulated external tools.
**Repository:** <https://github.com/emilyzdu/screenshot-graveyard>

A purpose-aware, reversible AI screenshot-management application built for
Kiroween 2026. It is for people with a backlog of lecture slides, reference
material, shopping ideas, and memories who need a safe way to keep, revisit,
and eventually make use of them.

The project treats screenshots as evidence, not disposable uploads: original
bytes are immutable; derived artifacts retain source references; cloud AI needs
explicit consent; and retained versions avoid silently replacing output. AI
interpretation is user-controlled, may express uncertainty, and never claims to
know why someone saved an image.

This project is explicitly **not** an OCR tool, generic organizer, to-do list,
or decorative gallery. Its Halloween language maps to real state: active
screenshots are **Ghosts**, archived screenshots are in **The Crypt**, **Safe
Burial** archives, and **Resurrection** restores.

## Status

### Implemented

- React/Vite Ghosts and Crypt UI for workspace bootstrap, multi-image upload,
  owner-authorized previews, duplicate indicators, Safe Burial, Resurrection,
  loading/error states, and refresh-backed state.
- Anonymous server-resolved Workspaces with HttpOnly cookies, workspace-scoped
  authorization, CSRF/Origin protections, and rate/size limits.
- Content-authoritative upload validation, SHA-256 checksums, per-workspace
  deduplication, private content-addressed write-once original storage, and
  reversible archive/restore verification.
- Backend Classification + Epitaph workflow with structured-output validation,
  explicit consent checks, atomic persistence, operation polling, timeout
  handling, stale-pending recovery, and per-workspace AI-call quotas.
- Backend Study Note workflow with manual ordered selection, all-source consent
  checks, source references, atomic generation, retained Study Note versions,
  manual editing, reopen-original links, and Markdown export.
- A deterministic, network-free `FakeAIAdapter`, plus an opt-in OpenAI vision
  adapter with mocked tests, configured request deadlines, zero automatic
  retries, bounded inputs/output tokens, and `store=False` requests.

- External tools via Composio (AMD-2): the AI proposes a validated action plan
  (Google Calendar event, Notion page, Gmail draft, or no action) from one
  consented screenshot; the user edits, approves the exact version and runs
  each action separately. Off by default (`EXTERNAL_TOOLS_MODE=off`); a
  network-free simulated mode is available. See
  [docs/composio-integration.md](docs/composio-integration.md).

### Verified (synthetic, fictional test data only)

- **Illustrated world:** Lumi, the six rooms and the Action Card run against the
  live API at `?view=world`.
- **Real OpenAI (`gpt-4.1-mini`):** a two-call smoke test, a 14-call evaluation on
  seven synthetic screenshots, and a 2-call recheck of the prompt-injection
  fixture. The evaluation covered a seminar, lecture notes, a reply email, a
  photo, an ambiguous event, prompt injection and a multi-action invitation.
  These are sanity checks, not a benchmark.
- **Live writes through Composio, each separately authorized, on a dedicated
  test Google account:**
  - one Google Calendar event, independently read back with a matching private
    delivery marker;
  - one Gmail draft (never sent), read back with the recipient, subject and body
    equal to the approved payload. The app labels it "unverified receipt"
    because drafts cannot carry a delivery marker.
- **Release image:** the Linux container with PostgreSQL 16 (migrations,
  concurrency, foreign keys), preflight refusals, a TLS proxy, workspace
  isolation and storage persistence.

### Known limitations

- **Notion:** one Notion page was created and read back during early
  development (Phase 4C.1), before the fail-closed permission check existed.
  Notion execution is now refused because its required capability cannot be
  verified (see Roadmap and limitations).
- **Credential protection** is pattern-based (see the real-provider section).
- **Public demo:** it uses simulated (Fake) external tools; live writes and
  public OAuth connections stay off.
- **Deployment:** single instance only (one worker; persistent disk).

## Tech stack

- **Frontend:** React + TypeScript + Vite
- **Backend:** Python + FastAPI (SQLAlchemy 2.x + Alembic; SQLite locally;
  PostgreSQL is a future deployment target)
- **Original image bytes:** private, content-addressed file storage (never
  web-served)
- **AI:** a single replaceable multimodal adapter with validated structured output

## Repository structure

```
screenshot-graveyard/
├── .kiro/
│   ├── specs/screenshot-graveyard/   # requirements.md, design.md, tasks.md
│   └── steering/                     # product.md, architecture.md, safety.md
├── backend/                          # FastAPI app (app/), tests (tests/)
│   ├── app/main.py                   # app factory + /api/health + SPA serving
│   ├── tests/                        # pytest suite
│   ├── pyproject.toml                # pinned deps + pytest config
│   └── requirements.txt              # full pinned lock
├── frontend/                         # React + TS + Vite SPA
│   ├── src/                          # App, HealthStatus, api/client, tests
│   ├── package.json                  # scripts + pinned deps
│   └── vite.config.ts                # dev proxy + Vitest config
├── docs/kiro-development-log.md      # development log + decisions
├── LICENSE
└── README.md
```

## Prerequisites

- Node.js 20+ and npm
- Python 3.11+ (developed on 3.13)

## Local development

### Backend

From `backend/`:

1. Create a virtual environment: `python3 -m venv .venv`
2. Install pinned dependencies: `.venv/bin/pip install -r requirements.txt`
3. Apply the schema before the first launch: `.venv/bin/alembic upgrade head`
4. Launch the ASGI app with the network-free fake provider and a local cookie
   setting: `COOKIE_SECURE=0 AI_PROVIDER=fake .venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000`

`COOKIE_SECURE=0` is required only for local HTTP development. Production keeps
the default secure, HTTPS-only workspace cookie. The Vite `/api` proxy preserves
the browser's same-origin `localhost:5173` cookie contract.

### Frontend

From `frontend/`:

1. Install dependencies: `npm install`
2. Start the dev server: `npm run dev` (serves the SPA and proxies `/api` to the
   backend at `http://127.0.0.1:8000`)

With both running, the UI shows health plus the implemented upload/archive/
restore experience. The AI workflows are backend APIs today, not UI actions.

## Testing

Verified locally at commit
[`b631721`](https://github.com/emilyzdu/screenshot-graveyard/commit/b6317210c7a54f3755fdf88f5ea85dfc4047fdb4):

| Command | Result |
| --- | --- |
| `cd backend && .venv/bin/pytest` | **465 passed, 2 skipped** |
| `cd frontend && npm test -- --run` | **33 passed** |
| `cd frontend && npm run build` | Passed |
| `cd frontend && npm run lint` | Passed |

The skipped backend tests are intentionally gated: PostgreSQL integration and
an opt-in live OpenAI vision smoke test. Mocked adapter tests validate request
and schema contracts; they do **not** validate live model quality. The backend
suite includes Hypothesis property tests for storage, lifecycle, and workspace
isolation.

## Build

- **Frontend production build:** `npm run build` from `frontend/` (outputs to
  `frontend/dist/`, which the backend serves same-origin in production).

## Architecture and engineering highlights

```text
React + TypeScript + Vite SPA
        │  /api (Vite proxy in development; same origin in production)
FastAPI middleware → routers → services → workspace-scoped repositories
                                      ├─ SQLAlchemy 2.x + Alembic / SQLite locally
                                      └─ private, content-addressed original-image store
```

- **Eight relational tables:** `workspace`, `content_blob`, `screenshot`,
  `artifact`, `artifact_version`, `source_reference`, `consent_record`, and
  `operation`.
- **Integrity:** original bytes are SHA-256 addressed and published write-once;
  restore recomputes and verifies the checksum. Archive state does not delete
  bytes.
- **Defensive image intake:** streaming size limits, signature/decode checks,
  and decompression-bomb dimension caps treat filenames and declared MIME types
  only as hints.
- **Private-by-default access:** foreign resources receive generic 404s;
  original images are never public/static files.
- **Traceable outputs:** transactional artifact persistence, Study Note
  versions, and source references keep derived work tied to its originals.
- **Failure-aware AI:** `AIAdapter` isolates Fake and OpenAI implementations;
  Pydantic validates output before persistence. `202` operations are pollable
  through `pending`, `successful`, `failed`, and `uncertain`; successful is set
  only after its persistence transaction commits. Work uses in-process FastAPI
  background tasks, not a durable distributed queue, so stale pending work is
  recovered conservatively.

## Optional real-provider configuration

`AI_PROVIDER=fake` is the safe default and makes no network calls. Real mode is
explicit and fails closed if configuration is absent or invalid:

```sh
export AI_PROVIDER=openai
export OPENAI_API_KEY='replace-with-your-server-side-key'   # server only; never in the frontend
export OPENAI_MODEL='gpt-4.1-mini'                          # default; any vision model with Structured Outputs
# Only for reasoning models such as gpt-6-luna (omit for gpt-4.1-mini):
# export OPENAI_REASONING_EFFORT=none
```

The adapter uses the Responses API (`responses.parse` with a provider-facing
Structured Outputs schema, image data URLs, `store=False`, zero retries, a
per-call timeout `AI_ADAPTER_TIMEOUT_SECONDS`, and output caps
`AI_CLASSIFICATION_MAX_OUTPUT_TOKENS`, `AI_STUDY_NOTE_MAX_OUTPUT_TOKENS`,
`AI_EVENT_DRAFT_MAX_OUTPUT_TOKENS`). `gpt-4.1-mini` is marked deprecated by
OpenAI (shutdown listed for Jan 14, 2027); pin a current model for longer use.
Every AI call passes the consent-dispatch boundary (tasks.md 7.1): consent must
be granted for the configured provider at the moment of sending, and a result
is saved only if consent did not change while the request was out.

Consent is bound to the disclosure the user saw (`GET /api/ai/disclosure`):
a grant made under another provider's or an older disclosure never authorizes a
request. Provider SDK and HTTP log records in this process are redacted (no
request bodies, image data, keys or tracebacks), even at DEBUG.

Live smoke test (two small requests on a generated image; costs a little):
`RUN_LIVE_VISION_SMOKE=1 AI_PROVIDER=openai .venv/bin/python -m pytest -q tests/test_openai_vision_adapter.py -k live -s`

Keep keys only in local/deployment environment configuration—never source,
browser code, logs, or committed `.env` files. Obtain informed consent for each
selected screenshot before real processing. `store=False` does not mean zero
provider retention; review the provider's current data controls before a live
deployment. The opt-in live smoke test above is separate from the live
evaluations described in Status.

**Diagnosing model output (known limitation).** The app keeps only the
validated result. It does not keep the provider's raw answer or the
`*_as_shown` evidence text, and it does not log either. So when validation
drops a value (for example an end time the copied time text does not show),
nobody can tell afterwards whether the model left it out, copied it wrongly or
read it wrongly. This is deliberate: raw answers can contain any text visible
in a private screenshot. For a future investigation, prefer a privacy-preserving
approach over raw logging. One option is an opt-in, test-workspace-only
diagnostic that stores, per dropped field, only the field name, the check that
failed and a short reason code (no screenshot text, no provider payload, and a
bounded retention period). Another is to reproduce the issue offline by
replaying hypothetical answers through the validation code, as
`backend/tests/test_5a2_seminar_plan_grounding.py` does.

**Credential values in AI output (limited protection).** The prompts tell the
model never to reproduce passwords, codes, keys or tokens, but in testing it
still did. `backend/app/ai/text_redaction.py` therefore hides recognisable values
(after an explicit label such as "password" or "verification code", plus a few
known key and token formats) in AI-written text before it is stored. This
covers analysis text, plan rationales, Calendar, Gmail and Notion arguments,
event drafts and study notes. The app then shows "Sensitive credential values
were hidden from AI-generated content." External payloads are never rewritten
after review. A version that still contains a recognisable credential (for
example text you typed, or a version saved before this check existed) cannot
be approved, and the exact outgoing payload is checked again before it is
reserved and before it is sent. Limits:
- This is pattern matching. An unlabelled password, or a format it does not
  know, is not recognised.
- The original screenshot is still sent to the AI provider after you consent,
  and is stored unchanged.
- Rows saved before this protection are not erased or rewritten. AI-written
  analysis text is hidden when it is shown, and older plans are blocked from
  approval and sending.

## Deploying the public demo

**Live demo:** <https://35-209-110-134.sslip.io/?view=world>. It runs real OpenAI
analysis (with consent and quotas) and simulated external tools.

**Google Cloud (the live demo).** `deploy/gcp/deploy.sh <project-id>` creates
the following, then builds and starts the stack:
- an e2-small Compute Engine VM, a static IP and a firewall rule for ports 80 and
  443;
- the release image, a private PostgreSQL 16 and Caddy on one Docker network.
  Caddy provides automatic HTTPS for the free `<ip>.sslip.io` hostname, and only
  Caddy publishes ports.

The database password is generated on the VM and the OpenAI key is entered there
(`set-openai-key.sh`, input hidden); both are stored root-only. Production
preflight, migrations and the one-worker server run exactly as in the release
image.

**Render (alternative).** `render.yaml` describes one Docker web service (single instance, 1 GB disk at
`/data`) and a private Render Postgres, at about $13.55/month on Render's list
prices.
- **AI:** real OpenAI, with request quotas of 150 per day and 12 per workspace.
  Set a hard spend limit on the OpenAI project; the quotas count requests, not
  money.
- **External tools:** simulated (Fake) and labelled as such. There are no
  Composio credentials, no live writes and no public connections.
- **Values entered in the Render Dashboard** (never committed):
  - `OPENAI_API_KEY`;
  - `DATABASE_URL`: Render's internal URL with the scheme changed to
    `postgresql+psycopg://`;
  - `TRUSTED_ORIGINS`: the service's `https://…onrender.com` URL.
- **Startup:** the production preflight refuses to start on unsafe
  configuration, then runs migrations and serves the app.

## Built with Kiro — Kiroween workflow

Kiro's spec-driven workflow is preserved in this repository:

- [Requirements](.kiro/specs/screenshot-graveyard/requirements.md),
  [design](.kiro/specs/screenshot-graveyard/design.md), and
  [implementation tasks](.kiro/specs/screenshot-graveyard/tasks.md) provide
  traceable requirements, acceptance criteria, and property-test plans.
- [Product](.kiro/steering/product.md),
  [architecture](.kiro/steering/architecture.md), and
  [safety](.kiro/steering/safety.md) guide immutable-source behavior,
  workspace isolation, consent, and scope.
- Kiro was used for meaningful application implementation, including the
  ClassificationService and StudyNoteService workflows, alongside the vault,
  operations, and UI foundation. Independent reviews and regression tests were
  used to find and correct defects.

See the [Kiro development log](docs/kiro-development-log.md) for decisions and
recorded development history. This repository does not document use of Kiro
Hooks, MCP, Powers, or custom agents, so none is claimed here.

## Roadmap and limitations

- **Task 2.10:** frontend consent, classification, Study Notes, editing/export,
  and operation status.
- **Phase 3:** generalized append-only AI Redo, conflict handling, and version
  comparison.
- **UX:** further Halloween presentation and accessibility polish.
- **Deployment:** `render.yaml` (Render Blueprint) deploys the release image
  with Render Postgres and a persistent disk; see "Deploying the public demo".
- **Notion writes are blocked (known limitation).** Composio's create-page tool
  requires Notion's "Insert content" capability (`insert_content`). Notion sets
  capabilities on the integration in its developer portal; they are not
  requested or returned per user:
  - the authorization URL takes no scope;
  - the token response has no scope field;
  - `GET /v1/users/me` reports no capabilities.

  The Composio-managed Notion auth config lists no scopes. A custom Notion OAuth
  integration does not change this. Notion's token introspection endpoint
  returns an undocumented `scope` string, but only to the integration's own
  client credentials and with the raw access token, which Composio holds.
  Using it would need a new credential-handling path and empirical validation.
  Trusting the operator's own claim about the capabilities would amount to an
  override.

  The fail-closed check therefore refuses Notion execution. Notion plans can
  still be reviewed, edited and approved. One Notion page was created and read
  back during early development (Phase 4C.1), before this check existed.

## Links and competition notes

- Repository: <https://github.com/emilyzdu/screenshot-graveyard>
  (public at the time of this update)
- License: [MIT](LICENSE)
- Kiro artifacts: [`.kiro/`](.kiro/), tracked in this repository

There is intentionally no live-demo URL because none has been verified. A
complete Kiroween/Devpost submission separately requires a functional
application URL, public YouTube demo, and Kiro-use write-up; this README is
repository evidence, not a substitute for those submission materials.
