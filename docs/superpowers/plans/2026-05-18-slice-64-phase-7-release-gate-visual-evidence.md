# Slice 64: Phase 7 Release Gate And Visual Evidence

> **Process:** Follow `docs/engineering/agent-development-process.md`. Completion requires automated
> smoke evidence plus a clear manual visual QA matrix without secrets.

**Status:** Implemented
**Parent roadmap:** `docs/superpowers/plans/2026-05-18-phase-7-product-experience-release-hardening-roadmap.md`

## Goal

Create a repeatable local release gate for Phase 7 experience hardening so the product surfaces can
be reviewed without relying on ad hoc browser checks.

## Ownership

- `scripts/smoke/*`
- root/package scripts as needed
- `docs/templates/*`
- Phase 7 roadmap and evidence docs
- No service behavior changes

## Tasks

- [x] Spec check: enumerate customer, admin, developer, docs, account, and auth-context routes
  required for visual evidence.
- [x] Red: add a smoke check that fails when required route/source files or critical MCP Nexus copy
  are missing.
- [x] Green: implement Phase 7 smoke command for route/source presence, duplicate-nav regression
  markers, critical copy, and no-secret marker checks.
- [x] Green: add visual evidence template with desktop/mobile matrix and safe screenshot guidance.
- [x] Green: update Phase 7 roadmap statuses and residual boundaries.
- [x] No-secrets review after task: evidence template must explicitly forbid tokens, cookies, auth
  codes, API keys, provider secrets, raw third-party payloads, and unmasked PII.
- [x] Audit eligibility check after task: not applicable because this is verification/documentation
  only.
- [x] Observability eligibility check after task: not applicable because runtime behavior is not
  changed.
- [x] Code quality check: smoke script should be deterministic, small, and free of network/service
  dependencies.
- [x] Focused verification: phase smoke command, relevant typechecks/tests, and `git diff --check`.
- [x] Final verification: confirm all Phase 7 slice checkboxes are complete or explicitly residual.

## Acceptance Criteria

- Phase 7 has a local smoke command that can be run without starting all services.
- Evidence template provides clear desktop/mobile review steps without asking the tester to paste
  secrets.
- Phase 7 roadmap accurately reflects completed slices and remaining operator-owned work.

## Residual Boundary

The release gate does not replace live provider validation, production deployment approval, or
operator-owned observability routing checks.

## Verification Evidence

- Red check: `node --test scripts/smoke/phase-7-experience-release-report.test.mjs` failed before
  implementation because `phase-7-experience-release-report.mjs` did not exist.
- Focused smoke: `node --test scripts/smoke/phase-7-experience-release-report.test.mjs`.
- Release gate: `pnpm smoke:phase7:experience-release`.
- Docs checks: `pnpm --filter @pine-connect/docs exec vitest run src/components/docs-shell.test.ts`,
  `pnpm --filter @pine-connect/docs check`, and `pnpm --filter @pine-connect/docs typecheck`.
- Web checks: `pnpm --filter @pine-connect/web exec vitest run src/components/mcp-nexus/product-shell.test.tsx src/components/admin/admin-shell.test.tsx src/components/developer/developer-shell.test.tsx src/components/admin/admin-access-state.test.tsx src/components/developer/developer-portal-view.test.tsx src/components/__tests__/user-portal-shell.test.tsx src/components/__tests__/connector-catalog-view.test.tsx`
  and `pnpm --filter @pine-connect/web typecheck`.
- Whitespace gate: `git diff --check`.

## Compliance Notes

- Spec compliance: passed against this slice and the Phase 7 roadmap.
- Audit eligibility: not applicable because this slice adds verification scripts and release
  evidence only.
- Audit compliance: not applicable.
- Observability eligibility: not applicable because runtime request handling, external calls, and
  operational telemetry behavior are unchanged.
- Observability compliance: not applicable.
- Code quality: the smoke gate is deterministic, source-file based, and does not require network
  access or running services.
