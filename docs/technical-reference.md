# Technical reference

Detailed engineering notes that used to live in the root README, updated to the
final release (`main`, tag `kiroween-2026-final`). The [README](../README.md) is
the product overview.

## Contents
- [Stack and data model](#stack-and-data-model)
- [Repository structure](#repository-structure)
- [Local development](#local-development)
- [Testing](#testing)
- [Architecture and engineering highlights](#architecture-and-engineering-highlights)
- [AI provider configuration](#ai-provider-configuration)
- [Credential values in AI output](#credential-values-in-ai-output)
- [Diagnosing model output](#diagnosing-model-output)
- [External tools](#external-tools)
- [Notion writes are blocked](#notion-writes-are-blocked)
- [Deployment](#deployment)
- [Feature status](#feature-status)

## Stack and data model

- **Frontend:** React, TypeScript and Vite. The illustrated world (`?view=world`)
  has Lumi, six rooms and the Action Card. A classic list view is also
  available, plus a frontend-only gallery preview (`?view=world&demo=1`).
- **Backend:** Python, FastAPI, SQLAlchemy 2.x and Alembic. PostgreSQL 16 in
  production; SQLite for local development and most tests.
- **14 tables:** `workspace`, `global_counter`, `content_blob`, `screenshot`,
  `artifact`, `artifact_version`, `source_reference`, `consent_record`,
  `ai_dispatch`, `operation`, `approval`, `external_identity`, `tool_connection`
  and `tool_execution`. The current migration head is `f8d3c0a50003`.
- **Original image bytes:** a private, content-addressed, write-once store
  (`STORAGE_ROOT`). It is never web-served.
- **AI:** one replaceable multimodal adapter (OpenAI or Fake) with validated
  structured output.
- **External tools:** a Composio REST transport (pinned tool versions) or a Fake
  transport.

## Repository structure

```
screenshot-graveyard/
├── .kiro/
│   ├── specs/screenshot-graveyard/   # requirements, design, tasks, PRD additions
│   └── steering/                     # product, architecture, safety, autonomy
├── backend/
│   ├── app/                          # main.py, routers/, services/, ai/, tools/, db/, middleware/, storage/
│   │   ├── preflight.py              # production start-up refusals (before migrations)
│   │   └── storage_reconcile.py      # storage counter reconciliation at start-up
│   ├── alembic/versions/             # schema migrations
│   ├── tests/                        # pytest suite (incl. gated PostgreSQL and live tests)
│   └── requirements.txt              # pinned lock
├── frontend/
│   ├── src/world/                    # illustrated world, Lumi, rooms, overlays
│   ├── src/shell/ src/ai/ src/api/   # Action Card panels, AI views, API clients
│   └── scripts/                      # asset checks, captures, record-demo.mjs
├── deploy/
│   ├── start.sh                      # preflight → migrations → reconcile → one uvicorn worker
│   ├── verify-build-context.sh       # sentinel check of the build context and image
│   └── gcp/                          # Compute Engine deployment (compose, setup, key entry)
├── docs/                             # this file, integration and deployment notes, screenshots
├── art-source/ art-processed/        # art sources (not shipped in the image)
├── Dockerfile  render.yaml  LICENSE  README.md
```

## Local development

Requirements: Node.js 20+, Python 3.11+ (the release image uses 3.13).

**Backend** (from `backend/`):
1. Create a virtual environment: `python3 -m venv .venv`.
2. Install the pinned dependencies: `.venv/bin/pip install -r requirements.txt`.
3. Apply the schema: `.venv/bin/alembic upgrade head`.
4. Start the server:
   `COOKIE_SECURE=0 AI_PROVIDER=fake EXTERNAL_TOOLS_MODE=fake .venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000`.

`COOKIE_SECURE=0` is only for local HTTP. Production keeps the secure,
HTTPS-only cookie. Leave inherited `DATABASE_URL`, `STORAGE_ROOT` or
`TRUSTED_ORIGINS` values unset when running tests.

**Frontend** (from `frontend/`): run `npm install`, then `npm run dev`. That
serves `http://localhost:5173` and proxies `/api` to the backend. Open
`/?view=world` for the illustrated world. Consent, Revive (analysis), action
planning, editing, approval, Run, study notes and archive/restore are all UI
actions.

## Testing

Latest full runs, at the payload safety gate commit (`ae1e70e` on `main`; run before history sanitization as `635999d`, with identical code):

| Command | Result |
| --- | --- |
| `cd backend && .venv/bin/pytest` | **1,945 passed, 15 skipped** (macOS, Python 3.12, SQLite) |
| `cd frontend && npx vitest run` | **783 passed** (58 files) |
| `npx tsc -b`, `npx eslint .`, `npm run build` | Passed; ESLint 0 errors (one existing `exhaustive-deps` warning) |

Later commits changed only documentation, deployment scripts and the demo
recorder; each got focused tests.

- **Skipped tests** are gated on purpose: the PostgreSQL suites and an opt-in
  live OpenAI smoke test.
- **PostgreSQL:** run with `TEST_POSTGRES_URL=postgresql+psycopg://…` and
  `PG_TEST_DB_IS_DISPOSABLE=1`. Each test gets a fresh database. A Linux
  container against PostgreSQL 16 passed 16 tests covering migrations, the
  current-version foreign key, partial unique indexes, and two-connection races
  for reservations, dispatch, revisions, the AI quota and the workspace lock.
- **Mocked versus live:** mocked adapter tests check request and schema
  contracts, not model quality. Live model behaviour was evaluated separately
  on synthetic screenshots (see the README).
- **Property tests:** Hypothesis covers storage, lifecycle and workspace
  isolation.

## Architecture and engineering highlights

- **Integrity:** original bytes are SHA-256-addressed and published write-once.
  Restore recomputes and verifies the checksum, and archiving never deletes
  bytes.
- **Defensive image intake:** streaming size limits, signature and decode
  checks, and decompression-bomb caps. Filenames and declared MIME types are
  treated only as hints.
- **Private by default:** anything owned by another workspace returns a generic
  404, and originals are never static files.
- **Traceable outputs:** artifacts persist transactionally with append-only
  versions and source references.
- **Failure-aware operations:** AI work returns `202` with a pollable operation
  (`pending`, `successful`, `failed` or `uncertain`). Success is set only after
  the persistence transaction commits.
- **Prototype trade-offs:** operations are in-process FastAPI background tasks
  (not a durable queue) on a single worker. Stale work is recovered
  conservatively.
- **Consent-dispatch boundary:** consent must be granted for the configured
  provider when the request is sent. A result is saved only if consent didn't
  change while the request was out.
- **Production preflight:** checks the environment, HTTPS origins, proxy
  networks, quotas and the persistent volume (mounted, non-ephemeral, writable
  by uid 10001) before any migration.

## AI provider configuration

`AI_PROVIDER=fake` is the default and makes no network calls. Real mode fails
closed if its configuration is missing:

```sh
export AI_PROVIDER=openai
export OPENAI_API_KEY='server-side only; never in the frontend'
export OPENAI_MODEL='gpt-4.1-mini'
```

**Request contract:** the Responses API (`responses.parse`) with a
Structured Outputs schema, image data URLs, `store=False`, zero retries, a
per-call timeout (`AI_ADAPTER_TIMEOUT_SECONDS`) and output caps per operation.
`gpt-4.1-mini` is deprecated by OpenAI, with shutdown listed for Jan 14, 2027.

**Quotas:** `MAX_AI_CALLS_PER_DAY` and `MAX_AI_CALLS_PER_WORKSPACE` are request
quotas, not a spending cap. Set a hard spend limit on the OpenAI project.

**Consent:** consent is bound to the disclosure the user saw
(`GET /api/ai/disclosure`). Provider SDK and HTTP log records are redacted.
`store=False` does not mean zero provider retention.

**Live smoke test** (costs a little):
`RUN_LIVE_VISION_SMOKE=1 AI_PROVIDER=openai .venv/bin/python -m pytest -q tests/test_openai_vision_adapter.py -k live -s`.

**Grounding:** every normalized date, time and time zone must be supported by
the text the model copied from the screenshot (`*_as_shown`). Otherwise the
value is dropped and the field is marked missing, which blocks approval. The
planning and event-draft prompts state the same rule.

## Credential values in AI output

The prompts tell the model never to reproduce passwords, codes, keys or tokens,
but in testing it still did. `backend/app/ai/text_redaction.py` hides
recognisable values in AI-written text before storage:
- values after an explicit label such as "password" or "verification code";
- known key and token formats.

**Covered fields:** analysis text, plan rationales, Calendar, Gmail and Notion
free-text arguments, event drafts and study notes. Code is redacted in a
narrower mode that keeps identifiers.

**When something is hidden,** the UI shows "Sensitive credential values were
hidden from AI-generated content. Review the details before approving."

**Payloads are never rewritten after review.** A version that still contains a
recognisable credential (typed by you, or saved before this check) cannot be
approved. The exact outgoing payload is checked again before it is reserved and
again before it is sent.

**Limits:**
- It is pattern matching; unlabelled passwords and unknown formats pass.
- The screenshot itself is still sent to the provider after consent and stored
  unchanged.
- Older rows are not rewritten: older analysis text is hidden when shown, and
  older plans are blocked.

## Diagnosing model output

Only the validated result is kept. The provider's raw answer and the
`*_as_shown` evidence text are neither stored nor logged, because raw answers
can contain anything visible in a private screenshot. So when validation drops
a value, nobody can tell afterwards whether the model left it out or copied it
wrongly.

Privacy-preserving options:
- an opt-in, test-workspace-only record of the dropped field and reason code,
  with no screenshot text and bounded retention;
- offline replay of hypothetical answers, as
  `backend/tests/test_5a2_seminar_plan_grounding.py` does.

## External tools

See [composio-integration.md](composio-integration.md).

- **Modes:** `EXTERNAL_TOOLS_MODE=off` (the default), `fake` (simulated and
  labelled) or `composio`.
- **Live writes** need `COMPOSIO_ALLOW_LIVE_WRITES=1` as well.
- **Hosted connections** in production need `COMPOSIO_PUBLIC_CONNECT=1`. It is
  off in the public demo.

**What each execution goes through:**
1. Version-bound approval.
2. A separate Run.
3. Scope preflight; it fails closed.
4. Reserve-before-send with a unique delivery identity.
5. A dispatch-boundary re-check.
6. Receipt verification.

An unknown outcome is never retried.

## Notion writes are blocked

Composio's create-page tool requires Notion's **Insert content** capability
(`insert_content`). Notion sets capabilities on the integration in its developer
portal; they are not requested or returned per user:
- the authorization URL takes no scope;
- the token response has no scope field;
- `GET /v1/users/me` reports no capabilities.

The Composio-managed Notion auth config lists no scopes. A custom Notion OAuth
integration does not change this. Notion's token introspection endpoint returns
an undocumented `scope` string, but only to the integration's own client
credentials and with the raw access token, which Composio holds. Using it would
need a new credential-handling path and empirical validation. Trusting the
operator's own claim about the capabilities would amount to an override.

The fail-closed check therefore refuses Notion execution. Notion plans can still
be reviewed, edited and approved. One Notion page was created and read back
during early development, before this check existed.

## Deployment

**Google Cloud (the live demo).** `deploy/gcp/deploy.sh <project-id>` creates:
- an e2-small Compute Engine VM (us-central1), a static IP and a firewall rule
  for ports 80 and 443;
- a stack of the release image, a private PostgreSQL 16 and Caddy on one Docker
  network. Caddy provides automatic HTTPS for the free `<ip>.sslip.io` hostname
  and is the only container that publishes ports.

The database password is generated on the VM. The OpenAI key is entered there
with `set-openai-key.sh` (input hidden). Both are stored root-only (mode 600).

The demo's settings:
- `APP_ENV=production` and `TRUSTED_PROXY_CIDRS` set to Caddy's fixed address;
- quotas of 150 calls per day and 12 per workspace;
- `EXTERNAL_TOOLS_MODE=fake`, with live writes and public connections off.

**Render (alternative).** `render.yaml` defines one Docker web service (single
instance, 1 GB disk at `/data`) and a private Render Postgres, at about
$13.55/month on Render's list prices. Values entered in the dashboard, never
committed:
- `OPENAI_API_KEY`;
- `DATABASE_URL`: the internal URL with the scheme changed to
  `postgresql+psycopg://`;
- `TRUSTED_ORIGINS`.

**Release image:**
- `deploy/start.sh` runs preflight, then migrations, then storage
  reconciliation, then one uvicorn worker.
- The build context is an allowlist (`.dockerignore`); `deploy/verify-build-context.sh`
  proves no planted sentinel reaches the image.
- Runtime files are readable by the non-root user regardless of the host umask.

See [deployment-readiness.md](deployment-readiness.md) for the staging procedure
and its local Linux results.

## Feature status

**In the UI:**
- consent and Revive (analysis);
- action planning with clarification and no-action;
- editing with versions and history, exact-payload review, approval and Run;
- simulated or real app connections;
- study notes (view, edit, Markdown export);
- local calendar and notes drafts;
- Safe Burial and Resurrection;
- optional "continue automatically".

**Backend only:** AI Redo and artifact version comparison are implemented as API
routes (`/analysis/redo`, `/study-notes/{id}/redo`, `/artifacts/{id}/compare`)
but have no UI.

**Not implemented:**
- a Notion page picker;
- per-user OAuth for public deployments;
- multi-instance scaling.
