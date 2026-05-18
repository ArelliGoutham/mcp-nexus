# Slice 64: Phase 7 Release Gate And Visual Evidence

> **Process:** Follow `docs/engineering/agent-development-process.md`. Completion requires automated
> smoke evidence plus a clear manual visual QA matrix without secrets.

**Status:** Ready for implementation  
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

- [ ] Spec check: enumerate customer, admin, developer, docs, account, and auth-context routes
  required for visual evidence.
- [ ] Red: add a smoke check that fails when required route/source files or critical MCP Nexus copy
  are missing.
- [ ] Green: implement Phase 7 smoke command for route/source presence, duplicate-nav regression
  markers, critical copy, and no-secret marker checks.
- [ ] Green: add visual evidence template with desktop/mobile matrix and safe screenshot guidance.
- [ ] Green: update Phase 7 roadmap statuses and residual boundaries.
- [ ] No-secrets review after task: evidence template must explicitly forbid tokens, cookies, auth
  codes, API keys, provider secrets, raw third-party payloads, and unmasked PII.
- [ ] Audit eligibility check after task: not applicable because this is verification/documentation
  only.
- [ ] Observability eligibility check after task: not applicable because runtime behavior is not
  changed.
- [ ] Code quality check: smoke script should be deterministic, small, and free of network/service
  dependencies.
- [ ] Focused verification: phase smoke command, relevant typechecks/tests, and `git diff --check`.
- [ ] Final verification: confirm all Phase 7 slice checkboxes are complete or explicitly residual.

## Acceptance Criteria

- Phase 7 has a local smoke command that can be run without starting all services.
- Evidence template provides clear desktop/mobile review steps without asking the tester to paste
  secrets.
- Phase 7 roadmap accurately reflects completed slices and remaining operator-owned work.

## Residual Boundary

The release gate does not replace live provider validation, production deployment approval, or
operator-owned observability routing checks.
