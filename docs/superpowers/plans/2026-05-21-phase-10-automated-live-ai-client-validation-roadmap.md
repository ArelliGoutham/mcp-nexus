# Phase 10 Automated Live AI Client Validation Roadmap

**Status:** Locally complete; hosted AI-client UI and live external validation remain not validated
**Date:** 2026-05-21
**Product doc:** `docs/product/2026-05-21-pine-connect-phase-10-automated-live-ai-client-validation.md`

## Phase Intent

Build automated, production-minded evidence for the live AI-client validation boundary without
requiring the user to manually operate ChatGPT, Claude, or a third-party hosted UI.

The phase validates what MCP Nexus owns: OAuth metadata, authorization challenges, dynamic client
registration, token endpoint behavior, remote MCP JSON-RPC behavior, tool discovery, safe tool
calls, denied paths, and sanitized evidence.

Hosted ChatGPT and Claude UI acceptance remains outside automated local control and must be marked
`hosted_ui_not_validated`.

## Slice 81: Validation Scope Contract

Goal: Define the automated validation boundary before writing live-client harnesses.

Tasks:

- Add the Phase 10 product scope document.
- Add this roadmap.
- Update the phase tracker with the Phase 10 plan.
- Add `pnpm smoke:phase10:validation-contract`.
- Add deterministic contract evidence under `docs/templates/`.
- Run focused tests and the smoke command.

Acceptance criteria:

- The contract uses explicit status values for automated pass, missing config, protocol boundary
  pass, and hosted UI not validated.
- The report fails if required docs or scripts are missing.
- The report rejects sensitive evidence.

## Slice 82: MCP OAuth Protocol Validation Harness

Goal: Validate the OAuth and MCP security metadata exposed by a configured target.

Tasks:

- Add a source-tested protocol validator for protected resource metadata.
- Validate authorization-server metadata.
- Validate unauthenticated MCP requests return the expected challenge.
- Validate dynamic client registration behavior where exposed, behind an explicit mutation guard and
  a safe loopback redirect URI.
- Validate token endpoint safety for malformed or rejected requests.
- Add blocked-by-default behavior when `PHASE10_VALIDATION_BASE_URL` is not configured or not
  reachable.

Acceptance criteria:

- No credentials are required for the safe baseline checks.
- Reports distinguish `automated_pass`, `automated_fail`, `blocked_missing_config`, and the
  aggregate `local_completion_pass_with_blocked_live_targets` release-gate status.
- Evidence redacts URLs with query strings and any token-like values.

## Slice 83: Remote MCP Client Simulation Harness

Goal: Validate AI-client behavior at the portable MCP protocol boundary.

Tasks:

- Add a remote MCP client simulation that can perform `initialize`.
- Add tool discovery validation for `tools/list`.
- Add one safe tool-call validation when an authenticated test token or dev validation mode is
  configured.
- Add negative validation for missing credentials, missing scopes, denied tools, and unavailable
  targets.
- Keep ChatGPT and Claude hosted UI validation out of automated pass claims.

Acceptance criteria:

- The harness can run without hosted AI-client accounts.
- The report marks ChatGPT and Claude hosted UI as `hosted_ui_not_validated`.
- The report never serializes raw prompts, raw tool arguments, callback query strings, tokens, or
  cookies.

## Slice 84: Automated Validation Release Gate

Goal: Aggregate Phase 10 evidence into one repeatable release gate.

Tasks:

- Add `pnpm smoke:phase10:release-gate`.
- Aggregate the Slice 81-83 reports.
- Add docs validation guidance.
- Update the phase tracker with Phase 10 local completion.
- Add release notes.

Acceptance criteria:

- The release gate fails when required automated evidence is missing or failed.
- The release gate can reach local completion with hosted UI marked `hosted_ui_not_validated` and
  live targets explicitly blocked by missing configuration.
- Residual risk is explicit and does not block local completion.

## Development Process

Each slice must follow `docs/engineering/agent-development-process.md`:

- Confirm product/spec/plan context.
- Use TDD for behavior changes.
- Run focused tests first, then relevant broader checks.
- Perform audit, observability, security, and code quality review before completion.
- Commit each slice with a focused message.
