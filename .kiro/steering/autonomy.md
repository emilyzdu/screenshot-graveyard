---
inclusion: always
---

# Autonomy Steering — Screenshot Graveyard

> Standing development authorization from the project owner. Applies to every
> development phase and conversation in this project until the owner explicitly
> changes it. It never overrides `safety.md`, the approved specs, or Kiro's
> mandatory security controls.

## Pre-authorized routine operations

Within this project workspace, the following are pre-authorized. Do not ask for
repeated confirmation:

- Reading and searching project files.
- Inspecting Git status, logs, branches, and diffs.
- Creating and editing project source files within the assigned task scope.
- Running routine terminal commands.
- Running frontend and backend tests.
- Running lint, type checks, and builds.
- Installing ordinary project dependencies from existing manifests and lockfiles.
- Starting and stopping isolated development services created for the assigned
  task.
- Creating temporary test databases.
- Running migrations against disposable test databases.
- Running browser automation and local verification.
- Fixing bugs and rerunning failed tests.
- Creating local Git commits when the current phase authorizes them.

Prefer native file tools over shell commands for reading, searching, and editing
files.

Rely on the existing auto-approval mode and the supported workspace permission
settings to minimize approval prompts.

## Autonomous execution

- Continue independently until the assigned phase is complete or a genuine
  blocker is reached.
- Make reasonable implementation decisions on minor technical details without
  asking.
- Investigate and fix routine errors autonomously.
- Do not stop between individual tests or implementation steps.
- Group related operations to minimize approval requests.
- At the end of each phase, report important decisions, changes, test results,
  and limitations.

## Explicit approval still required

Stop and ask the owner before any materially consequential action:

- Git push, merge, reset, or any destructive operation.
- System-level software installation.
- Accessing, transferring, or changing credentials.
- Enabling live AI providers or making billable live API requests.
- Connecting real external accounts.
- Real external writes to Calendar, Gmail, Notion, or other services.
- Public deployment or paid infrastructure.
- Significant changes to the approved product design or architecture.

Never bypass mandatory security controls.

## When Kiro still prompts for routine commands

If Kiro's permission system keeps requiring approval for routine commands, do not
ask for the same authorization repeatedly. Instead, explain to the owner how to
add those commands to the trusted-command permissions (e.g. Kiro IDE's
Trusted Commands setting) or to enable Autopilot mode.

## Release sprint: efficient execution mode
> Added by the project owner for the final hackathon release sprint. Applies to
> the current and later release tasks. It never overrides `safety.md`, the
> approved specs, or Kiro's mandatory security controls.
- Reuse established findings and previously verified implementation details.
- Do not repeatedly audit unchanged modules.
- Run focused regression tests for small changes.
- Run full regression suites at major release checkpoints, or immediately when
  changes affect security-critical boundaries.
- Do not rebuild Docker images unless relevant runtime files, dependencies or
  deployment configuration changed.
- Reuse existing isolated infrastructure where safe.
- Batch independent read-only operations when practical.
- Avoid unnecessary documentation updates during implementation.
- Do not investigate unrelated warnings or non-blocking defects.
- Do not add new features or expand the approved task scope.
- Keep intermediate updates short.
- Produce concise final reports covering changes, verification, blockers and
  the next required action.
- Continue autonomously through routine development operations.
- Stop only for genuine blockers, required security authorizations or phase
  completion.
Preserve all existing safety invariants, consent requirements, exact-payload
approval, scope verification, execution deduplication and unknown-outcome
protection. Never skip security-critical checks to save time.
