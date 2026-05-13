# Slice 34 Phase 3 Security Release Gate Design

**Status:** Implemented locally  
**Date:** 2026-05-13  
**Phase:** Phase 3 - Production Security And Compliance Controls  
**Depends on:** Slices 28-33, `docs/engineering/agent-development-process.md`, `docs/superpowers/plans/2026-05-11-phase-3-implementation-roadmap.md`

## Goal

Create one repeatable, sanitized Phase 3 release gate that proves Pine Connect's production security controls are implemented, documented, and ready for operator review before moving into Phase 4 production onboarding work.

This slice should aggregate evidence from the Phase 3 controls already built:

- KMS-backed vault encryption foundation.
- Token rotation, revoke, disconnect, and reconnect-required hardening.
- Production environment guardrails for no-auth endpoints.
- Runtime rate limits and emergency kill switches.
- Immutable audit receipts and alerting.
- High-risk and restricted tool confirmation.
- Masked audit, logs, docs, OpenAPI, and release evidence boundaries.

## Non-Goals

- It does not add new product behavior to the runtime gateway.
- It does not add a managed cloud KMS, object-lock storage, SIEM, PagerDuty, or Slack adapter.
- It does not run live Swiggy validation or require external provider credentials.
- It does not certify SOC 2 readiness by itself.
- It does not enable Phase 4 public provider onboarding in production.

## Release Gate Outcome

Slice 34 produces a single command:

```bash
pnpm smoke:phase3:security-release
```

The command exits successfully only when all required Phase 3 evidence checks pass. It writes a sanitized evidence artifact, for example:

```text
docs/templates/phase-3-security-release-evidence.md
```

The command must fail closed when required evidence is missing, stale, unsafe, or incomplete. Failure output must be short and sanitized; detailed raw data must not be printed.

## Evidence Model

The release gate should be source- and smoke-derived. It should not depend on live production secrets or provider credentials.

Required evidence groups:

| Group | Required Signals |
| --- | --- |
| KMS vault | Production config rejects local-only encryption; encrypted token records carry key metadata; vault APIs do not expose token material. |
| Token lifecycle | Rotation, revoke, disconnect, tombstone/delete, and reconnect-required behavior are tested and documented. |
| Production guardrails | Production no-auth endpoint writes, promotions, and runtime calls are blocked; existing unsafe DB records are detectable by release evidence. |
| Runtime safety | Rate-limit and kill-switch denials happen before downstream MCP calls; relevant admin/security roles are enforced. |
| Immutable audit | Hash-chain receipts exist; production file-sink/fail-closed requirements are enforced; safe local/file adapters are documented. |
| Alerting | Security alert rules exist for kill switches, repeated denials, provider failures, auth/routing failures, high-risk spikes, and immutable audit write failures. |
| High-risk confirmation | High/restricted tool calls require confirmation; approvals are scoped, one-time, expiring, and mismatch-protected. |
| Masking | Release evidence, docs, OpenAPI examples, audit reads, alerts, and errors reject sensitive values. |
| Docs and OpenAPI | Phase 3 docs, Docusaurus validation page, generated OpenAPI artifact, and operations docs are current. |

The release gate should reuse existing smoke reports where practical:

- `pnpm smoke:phase3:guardrails`
- `pnpm smoke:phase3:runtime-safety`
- `pnpm smoke:phase3:audit-alerting`
- `pnpm smoke:phase3:high-risk-confirmation`

If earlier Phase 3 slices created KMS or token-lifecycle-specific smoke commands, Slice 34 should invoke or inspect them. If they did not, Slice 34 should add lightweight deterministic evidence checks that inspect committed source, tests, docs, and package scripts for those controls.

## Sanitization Rules

The release gate must reject evidence before rendering when it contains any of these values or key names:

- provider access tokens or refresh tokens
- auth codes, callback state, ID tokens, bearer tokens, cookies, or session IDs
- API keys, client secrets, passwords, KMS plaintext, KMS key material, or ciphertext payloads
- database URLs, Redis URLs, Keycloak secrets, endpoint URLs with query strings, provider response bodies, raw prompts, or raw tool-call arguments
- real user IDs, tenant IDs, client IDs, provider credential refs, vault token record IDs, or confirmation token hashes unless represented by a deliberately synthetic safe placeholder

The artifact should use safe labels such as:

```text
synthetic-user
synthetic-provider
synthetic-mcp
synthetic-tool
masked-id
configured
pass
blocked
```

The sanitizer must be shared by the release-gate script and its tests, not copied into each assertion by hand.

## Architecture

Add a small release-gate module under `scripts/smoke/`:

```text
scripts/smoke/phase-3-security-release-report.mjs
scripts/smoke/phase-3-security-release-report.test.mjs
```

The report builder should:

1. Read existing committed files and smoke evidence modules.
2. Build a deterministic in-memory report object.
3. Validate required evidence group coverage.
4. Run the sanitizer against all rendered output.
5. Render sanitized JSON and Markdown.
6. Write the Markdown artifact to `docs/templates/phase-3-security-release-evidence.md`.

The command should be local-friendly. It should not require Docker, Postgres, Redis, Keycloak, browser automation, live Swiggy credentials, or a running API server.

## Docusaurus Documentation

Add a validation page:

```text
apps/docs/docs/validation/phase-3-security-release-gate.md
```

The page should explain:

- what Slice 34 proves
- which checks are automated locally
- which live/provider checks remain operator-owned
- how to run `pnpm smoke:phase3:security-release`
- where the sanitized evidence artifact is written
- what a blocked result means
- why no secrets should appear in release-gate artifacts

Update Docusaurus navigation so this page appears after the Phase 2 admin release gate.

Update the validation overview to link Phase 1, Phase 2, and Phase 3 release gates in order.

## Product And Tracker Updates

Update:

- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`
- `docs/superpowers/plans/2026-05-11-phase-3-implementation-roadmap.md`

The updates should make the Phase 3 completion boundary explicit:

- Automated local Phase 3 release gate: Codex-owned.
- Live Swiggy/provider evidence: user/operator-owned.
- Managed production infrastructure adapters: future deployment-specific work unless already selected.

## OpenAPI Verification

The release gate should verify that the generated OpenAPI artifact exists and includes the Phase 3-relevant HTTP boundaries:

- production guardrail/admin routes
- runtime safety/admin routes
- masked audit and operations routes
- high-risk confirmation routes
- OAuth/MCP protected resource metadata

The check should not assert every route body shape in the release gate. Detailed route schemas remain covered by API/OpenAPI tests.

## Audit And Observability

Audit eligibility: applicable for the implementation because this slice produces release evidence for audit-critical controls, but it should not emit runtime audit events itself.

Audit compliance should mean:

- the release gate verifies audit/masking/immutability evidence exists
- the generated artifact contains no raw audit payloads or sensitive identifiers
- docs clearly describe local evidence versus production evidence

Observability eligibility: applicable because this release gate becomes an operator-facing readiness command.

Observability compliance should mean:

- the CLI returns deterministic exit codes
- failure messages are safe and actionable
- evidence includes which group failed without leaking raw data
- no command requires live infrastructure unless explicitly documented as operator-owned

## Error Handling

The command should have three top-level states:

- `pass`: all required local evidence groups pass and sanitized output is written.
- `blocked`: one or more required evidence groups are missing or failing.
- `unsafe`: the report detected sensitive content and refused to render or write the artifact.

`unsafe` should always exit non-zero and should not print the unsafe value.

## Testing Requirements

Add tests that prove:

- report passes when all required evidence groups are present
- report blocks when each required evidence group is missing
- report blocks when any required evidence group reports a non-pass status
- report rejects sensitive key names and sensitive-looking values before rendering
- report renders Markdown without raw secrets or IDs
- CLI writes the expected sanitized artifact
- package script `smoke:phase3:security-release` exists
- docs navigation includes the Phase 3 release-gate page

Run focused verification:

```bash
node --test scripts/smoke/phase-3-security-release-report.test.mjs
pnpm smoke:phase3:security-release
pnpm --filter @pine-connect/docs build
```

Run broader verification before merge:

```bash
pnpm test
pnpm typecheck
pnpm lint
git diff --check
```

## Acceptance Criteria

Slice 34 is complete when:

- `pnpm smoke:phase3:security-release` exists and passes locally without live provider credentials.
- A sanitized Phase 3 release evidence artifact is generated.
- The command fails closed for missing, incomplete, stale, or unsafe evidence.
- Phase 3 docs link to the release gate and explain operator-owned live validation boundaries.
- Generated OpenAPI presence and Phase 3 route coverage are checked.
- The phase tracker marks Slice 34 complete only after the release-gate command, docs build, tests, typecheck, lint, and diff checks pass.

## Review Questions

Please review these choices before implementation:

1. Should the release gate write only Markdown, or both Markdown and JSON artifacts?
2. Should Slice 34 invoke the existing Phase 3 smoke commands as child processes, or inspect their source/report builders directly for faster deterministic evidence?
3. Should Phase 3 be considered locally complete with this gate, while live Swiggy remains a separate deferred operator-owned gate?
