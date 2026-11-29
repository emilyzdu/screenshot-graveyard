# Screenshot Graveyard

**Where screenshots finish their unfinished business.**
*Kiroween 2026 — Costume Contest entry*

> *Screenshots are not just images. They are unfinished intentions.*

**[▶ Live demo](https://35-209-110-134.sslip.io/?view=world)** ·
**Demo video:** *YouTube link added at submission* ·
**[Repository](https://github.com/emilyzdu/screenshot-graveyard)** ·
**[Technical reference](docs/technical-reference.md)**

<!-- Brand cover: add the final Devpost thumbnail here (docs/screenshots/final/cover.png) once provided. -->

![The illustrated graveyard: Lumi among screenshot ghosts, with the Clock Tower, Approval Altar, Memory Library, Upload Well, Crypt and Portal Hall](docs/screenshots/final/world-overview.jpg)
<sub>The live app in gallery preview (`?demo=1`, sample ghosts), captured from the public deployment.</sub>

## The problem

You screenshot a lecture slide to study later, an event poster so you won't
miss it, and an email you mean to answer. Then they disappear into the camera
roll. Each was a small intention, and the effort of acting on it is why it
never happens. Screenshot Graveyard uses multimodal AI to turn them into next
steps (a calendar event, a draft reply, study notes). The AI proposes; you see
exactly what would be sent and decide.

## The costume is the interface

The Halloween theme is the interaction model, not a skin over a dashboard:

| Metaphor | What it means in the app |
|---|---|
| **Ghosts** | Each screenshot is a ghost. Its pose shows its real lifecycle state: new, studied, plan ready, waiting, working, receipt, or sleeping (archived). |
| **Safe Burial / Resurrection** | Archive to the **Crypt** and restore. There is no delete path, and restoring checks the bytes against the original SHA-256. |
| **Magical buildings** | Places for real tasks: **Upload Well** (intake), **Clock Tower** (calendar), **Memory Library** (study notes), **Approval Altar** (review and approve plans), **Portal Hall** (connected apps and execution records). |
| **Lumi** | An embodied AI companion whose state is driven by the workflow itself. |

## Meet Lumi

> *Don't just show what AI is doing. Give its actions a visible presence in the world.*

- **Twelve behavioural states** come from the workflow, not a timer: for
  example *Analyzing*, *Thinking*, *Delivering*, *Confused* when a plan needs
  your input, and *Concerned* when an outcome is unknown. She celebrates only a
  receipt the app could verify.
- **Embodiment without overhead:** click buildings and ghosts, or use the
  toolbar, the keyboard (WASD or arrows, then **E**) or a plain **List view**.
  No usability benefit is claimed; there has been no user study.

<table><tr>
<td><img src="docs/screenshots/final/upload-well.jpg" alt="Upload Well room with the upload panel and Lumi"><br><sub>Upload Well: consent is separate for each screenshot.</sub></td>
<td><img src="docs/screenshots/final/portal-hall.jpg" alt="Portal Hall: Google Calendar connected (simulated) and execution records"><br><sub>Portal Hall: simulated apps are clearly labelled.</sub></td>
</tr></table>

## How it works

```mermaid
flowchart LR
  A[Screenshot] --> B{Consent for<br/>this screenshot}
  B -- no --> X[Nothing is sent]
  B -- yes --> C[Multimodal understanding<br/>category · epitaph · visible facts]
  C --> D{Plan}
  D -- act --> F[Tool proposal<br/>Calendar event · Gmail draft · Notion page]
  D -- needs clarification --> Q[One question]
  D -- no action --> N[Keep as reference]
  F --> G[Review exact payload<br/>edit = new version]
  G --> H[Approve this version]
  H --> I[Separate Run]
  I --> J[Receipt<br/>verified · unverified · unknown]
```

Consent is re-checked at send time, and the AI's guess at your purpose is
labelled as a guess. Dates, times and time zones are kept only when the text the
model copied from the screenshot supports them; otherwise they are dropped and
block approval. Every edit saves a new version, and approval is tied to it.

![Action Card after a real OpenAI analysis of a synthetic seminar poster: category, epitaph, visible facts and guessed purpose, each labelled as AI-generated](docs/screenshots/final/action-card-analysis.jpg)
<sub>A real OpenAI analysis on the public deployment (synthetic screenshot).</sub>

## What makes it different

- **Screenshots as intentions:** the unit of work is "what did you mean to do
  with this?", not the file.
- **Exact-payload control:** you approve one version of one payload; Run is a
  separate step.
- **Honest states:** "needs clarification", "unverified receipt" and "outcome
  unknown" are shown, and Lumi reacts to them.
- **Also included:** study notes with Markdown export, local drafts, plan
  history, and an optional "continue automatically" mode (off by default).

## Built with Kiro

A solo project built with substantial AI coding assistance. **The creator**
defined the product, requirements and safety invariants, designed the
interaction model and Lumi, chose between architectural options, reviewed and
manually tested every phase, authorized each live AI budget and external write,
and accepted the release. **Kiro** did most of the implementation under that
direction; OpenAI Codex handled some integration phases.

- **Specs drove the implementation:**
  [requirements](.kiro/specs/screenshot-graveyard/requirements.md), then
  [design](.kiro/specs/screenshot-graveyard/design.md), then
  [tasks](.kiro/specs/screenshot-graveyard/tasks.md), each task with acceptance
  criteria. Examples: the atomic classification and epitaph workflow
  ([`9568e0e`](https://github.com/emilyzdu/screenshot-graveyard/commit/9568e0e))
  and source-linked study notes
  ([`ddad233`](https://github.com/emilyzdu/screenshot-graveyard/commit/ddad233)).
- **Steering set the rules and the autonomy.**
  [Safety](.kiro/steering/safety.md) holds the ten invariants, such as immutable
  originals, consent before cloud AI and evidence-backed success.
  [Autonomy](.kiro/steering/autonomy.md) lets Kiro run tests, builds and local
  commits on its own, and requires explicit approval for pushes, credentials,
  live AI calls and real external writes. Every live run went through that
  gate.
- **The interface evolved through three stages:** an early Ghost/Crypt interface
  ([`e375ca9`](https://github.com/emilyzdu/screenshot-graveyard/commit/e375ca9)),
  then a playable Pixel World with Lumi
  ([`e366d21`](https://github.com/emilyzdu/screenshot-graveyard/commit/e366d21),
  [planning docs](docs/pixel-world-prd.md)), then the final illustrated world
  ([`51b81fe`](https://github.com/emilyzdu/screenshot-graveyard/commit/51b81fe)).
- **Problems found by testing, then fixed:**
  - A live evaluation caught the model copying a visible synthetic password.
    Kiro added redaction before storage
    ([`8bb4dea`](https://github.com/emilyzdu/screenshot-graveyard/commit/8bb4dea))
    and a payload gate that blocks rather than rewrites
    ([`ae1e70e`](https://github.com/emilyzdu/screenshot-graveyard/commit/ae1e70e)).
  - Execution gained a fail-closed scope preflight
    ([`19a1df5`](https://github.com/emilyzdu/screenshot-graveyard/commit/19a1df5)),
    and a PostgreSQL schema comparison found a missing foreign key
    ([`0d5130b`](https://github.com/emilyzdu/screenshot-graveyard/commit/0d5130b)).

  See the [development log](docs/kiro-development-log.md). No Kiro Hooks, MCP,
  Powers or custom agents are claimed.

## Technical architecture

```mermaid
flowchart LR
  UI[React + Vite<br/>world · Lumi · Action Card] -- same-origin /api --> API
  subgraph Server["One container · one worker"]
    API[FastAPI<br/>workspace cookie · CSRF · limits] --> BG[In-process operations]
    BG --> AI[OpenAI Responses API<br/>or Fake]
    API --> TOOLS[Composio REST<br/>or Fake]
  end
  API --> DB[(PostgreSQL 16)]
  API --> VAULT[(Write-once vault)]
```

- **Stack:** FastAPI, SQLAlchemy and Alembic on PostgreSQL 16 (SQLite locally);
  React and Vite; OpenAI `gpt-4.1-mini` (`store=False`, zero retries, per-call
  timeouts); Composio with pinned tool versions.
- **Deployment:** a Docker release image whose preflight refuses unsafe
  configuration. It runs on Google Compute Engine with Caddy for HTTPS
  ([`deploy/gcp/`](deploy/gcp/)); a [Render Blueprint](render.yaml) is also
  provided.
- **Prototype trade-offs:** a single instance with one worker, and in-process
  background work instead of a durable queue. Unknown outcomes are resolved
  conservatively and never retried automatically.

## Safety by design

| Control | What it does, as tested |
|---|---|
| **Immutable originals and reversible archive** | Originals are written once under their SHA-256. Restore re-checks the checksum, and there is no delete path. |
| **Per-screenshot consent** | No image is sent before consent. Consent is tied to the disclosure shown and re-checked at send time. |
| **Exact-version approval and separate Run** | Execution is refused unless the approved content hash matches. The payload is rebuilt and compared before sending, never modified. |
| **Deduplicated execution and receipts** | Each action is reserved before sending under a unique delivery identity, so a repeated Run is refused. Calendar events carry a private marker for verification; unknown outcomes are not retried. |
| **Workspace isolation and fail-closed permissions** | An opaque Secure, HttpOnly, SameSite=Strict cookie, and 404 for other workspaces' resources. An app is used only when its granted permissions can be verified. |

<details>
<summary>More controls and their limits</summary>

- **Credential redaction** hides recognisable passwords, codes, keys and tokens
  in AI-written text and blocks payloads that still contain one. It is
  pattern-based and does not recognise every secret.
- **Bounded AI use:** quotas per day and per workspace, input and output caps,
  and zero retries. Quotas count requests; they are not a spending cap.
- **Grounding checks** drop unsupported dates, times and time zones. They
  depend on the text the model copies, so they can miss or drop values.
</details>

## Verified results (synthetic test data)

| Evidence | Result |
|---|---|
| Backend tests | **1,945 passed**, 15 gated skips ([`ae1e70e`](https://github.com/emilyzdu/screenshot-graveyard/commit/ae1e70e); macOS, Python 3.12, SQLite) |
| Frontend tests | **783 passed**; TypeScript, ESLint (0 errors) and build pass (same commit) |
| PostgreSQL release tests | **16 passed** on PostgreSQL 16 in Linux containers |
| Public deployment | **19/19** external checks and **2/2** restart-persistence checks |
| Real AI evaluation | 14 calls on 7 synthetic screenshots plus rechecks: sanity checks, not a benchmark |

| Integration | Status |
|---|---|
| **Public demo** | Real OpenAI analysis and planning. Calendar, Gmail and Notion are **simulated** and labelled; a simulated Run creates nothing in any real account. |
| **Google Calendar** (local release, dedicated test account) | One real event, **independently read back**; its delivery marker matched the ledger. |
| **Gmail** (local release, dedicated test account) | One real **draft**, never sent. The app shows an *unverified receipt*; independent retrieval matched the recipient, subject and body. |
| **Notion** | One page created and read back during early development. Live writes are **blocked** because Notion's per-connection permissions cannot be verified ([why](docs/technical-reference.md#notion-writes-are-blocked)). |

<details>
<summary>What the public deployment checks covered</summary>

HTTPS with a trusted certificate and an HTTP→HTTPS redirect, health and
production startup, cookie flags, CSRF refusals, AI refused before consent,
cross-workspace 404s, a real OpenAI analysis, archive and restore with a
matching SHA-256, and simulated-tool labelling. After an app restart, the
screenshot bytes and the analysis were intact.
</details>

## Getting started

```sh
# Backend (http://127.0.0.1:8000): Fake AI and Fake tools, no network calls
cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/alembic upgrade head
COOKIE_SECURE=0 AI_PROVIDER=fake EXTERNAL_TOOLS_MODE=fake .venv/bin/uvicorn app.main:app --reload --port 8000

# Frontend (http://localhost:5173/?view=world)
cd frontend && npm install && npm run dev
```

Requires Node.js 20+ and Python 3.11+. Tests: `.venv/bin/pytest`, `npm test -- --run`.
More: [technical reference](docs/technical-reference.md) · [demo operations](docs/demo-operations.md).

## Known limitations

- **Notion writes are blocked**, and a Notion parent page is chosen by pasting
  its ID (there is no page picker).
- **The public demo uses simulated tools**; public OAuth and live writes are off.
- **Model limits seen in testing:** an occasionally omitted end time (approval
  stays blocked until you add it), overconfidence on vague relative dates, and
  a reproduced password, which redaction caught.
- **Not in the UI:** AI Redo and version comparison exist as backend routes
  only.
- **Privacy:** after consent, the original screenshot is sent to OpenAI.
  `store=False` is requested, but the provider may retain data for abuse
  monitoring.

## License

[MIT](LICENSE) © 2026 Emilyd07
