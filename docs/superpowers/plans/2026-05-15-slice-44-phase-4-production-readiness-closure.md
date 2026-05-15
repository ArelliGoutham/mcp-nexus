# Slice 44: Phase 4 Production Readiness Closure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close Phase 4 residual work by adding a sanitized production-readiness evidence gate, documentation, and tracker updates.

**Architecture:** Add a standalone smoke-report module under `scripts/smoke` that accepts sanitized operator-owned evidence via environment JSON, writes a deterministic Markdown artifact, and fails closed by default. Docusaurus validation docs explain how operators provide evidence without secrets, and roadmap/tracker docs record the production rollout boundary.

**Tech Stack:** Node.js test runner, ESM smoke scripts, Docusaurus Markdown docs, existing package scripts, existing validation sidebar.

---

## Process Requirements

Follow `docs/engineering/agent-development-process.md`.

For every task:

- [x] Spec check against `docs/superpowers/specs/2026-05-15-slice-44-phase-4-production-readiness-closure-design.md`.
- [x] TDD check or nearest practical verification.
- [x] Code quality review.
- [x] Security review for secret masking and fail-closed behavior.
- [x] Audit eligibility review.
- [x] Observability eligibility review.
- [x] Focused verification command recorded.

## Task 1: Add Production-Readiness Report Tests

**Files:**

- Create: `scripts/smoke/phase-4-production-readiness-report.test.mjs`
- Later create: `scripts/smoke/phase-4-production-readiness-report.mjs`

- [x] Write failing tests that prove:
  - the default report is blocked with all five evidence groups pending,
  - a full sanitized evidence JSON array can pass,
  - missing groups block the report,
  - unexpected groups block the report,
  - sensitive keys and values are rejected without echoing unsafe text,
  - the CLI runner writes `docs/templates/phase-4-production-readiness-evidence.md`,
  - `package.json` exposes `smoke:phase4:production-readiness`,
  - the docs sidebar includes `validation/phase-4-production-readiness`.
- [x] Run:

```bash
node --test scripts/smoke/phase-4-production-readiness-report.test.mjs
```

Expected: FAIL because the report module does not exist yet.

Evidence: initial focused test run failed with `ERR_MODULE_NOT_FOUND` for `scripts/smoke/phase-4-production-readiness-report.mjs`.

## Task 2: Implement Production-Readiness Report

**Files:**

- Create: `scripts/smoke/phase-4-production-readiness-report.mjs`
- Modify: `package.json`
- Create/update generated artifact: `docs/templates/phase-4-production-readiness-evidence.md`

- [x] Implement required evidence IDs:
  - `live_provider_validation`
  - `production_allow_listing`
  - `credential_provisioning`
  - `managed_observability_routing`
  - `rollout_rollback_evidence`
- [x] Implement default pending groups.
- [x] Implement `PHASE4_PRODUCTION_READINESS_EVIDENCE_JSON` parsing.
- [x] Implement safe error formatting and recursive sensitive key/value rejection.
- [x] Render Markdown with required groups, check details, operator-owned boundary, and sensitive evidence prohibition.
- [x] Add `smoke:phase4:production-readiness` to `package.json`.
- [x] Run:

```bash
node --test scripts/smoke/phase-4-production-readiness-report.test.mjs
```

Expected: PASS.

- [x] Run:

```bash
pnpm smoke:phase4:production-readiness
```

Expected: exit 1 with a sanitized blocked artifact because operator evidence is not supplied.

- [x] Run with safe passing JSON:

```bash
PHASE4_PRODUCTION_READINESS_EVIDENCE_JSON='[...]' pnpm smoke:phase4:production-readiness
```

Expected: exit 0 and write a pass artifact without sensitive values.

Evidence: focused node test passed 9/9; default command exited 1 with blocked artifact; safe passing evidence produced a pass report to `/tmp/phase-4-production-readiness-pass.md`.

## Task 3: Add Validation Documentation

**Files:**

- Create: `apps/docs/docs/validation/phase-4-production-readiness.md`
- Modify: `apps/docs/sidebars.ts`
- Modify: `apps/docs/docs/validation/overview.md`

- [x] Add a Docusaurus page explaining the production-readiness gate, evidence groups, default blocked behavior, safe JSON format, and sensitive evidence prohibition.
- [x] Add the page to the Validation sidebar.
- [x] Add the page to the Validation overview hero, cards, and coverage list.
- [x] Run:

```bash
pnpm --filter @pine-connect/docs build
```

Expected: PASS. Known Docusaurus warnings from generated API docs may remain non-blocking.

Evidence: docs build passed after building the API dependency chain required by generated OpenAPI docs. Known generated API/theme and CSS minimizer warnings remained non-blocking.

## Task 4: Reconcile Roadmap And Product Tracker

**Files:**

- Modify: `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`

- [x] Add Slice 44 to the Phase 4 roadmap as completed locally after verification.
- [x] Record that production residuals are now explicit, sanitized, and release-gated, while actual live execution remains operator-owned.
- [x] Update the phase tracker with the Slice 44 summary and completion checklist item.
- [x] Run:

```bash
rg -n "Slice 44|production-readiness|operator-owned" docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md apps/docs/docs/validation/phase-4-production-readiness.md
```

Expected: all files include the closure boundary.

Evidence: `rg` found Slice 44 and production-readiness closure boundaries in the roadmap, tracker, and validation docs.

## Task 5: Final Verification And Commit

**Files:** All Slice 44 files.

- [x] Run:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm --filter @pine-connect/docs build
```

Expected: all pass, with only previously known non-blocking Docusaurus warnings allowed.

- [x] Run:

```bash
git diff --check
git status --short --branch
```

Expected: no whitespace errors; only Slice 44 changes are present.

- [x] Commit:

```bash
git add -A
git commit -m "docs: add phase 4 production readiness gate"
```

Evidence: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm --filter @pine-connect/docs build`, `git diff --check`, and `git status --short --branch` were run for Slice 44.

## Completion Checklist

- [x] Spec and plan exist.
- [x] Production-readiness smoke report exists.
- [x] Default command fails closed without operator evidence.
- [x] Safe passing operator evidence can pass.
- [x] Sensitive evidence is rejected.
- [x] Docusaurus validation docs include the production-readiness gate.
- [x] Roadmap and tracker identify Phase 4 as locally complete with operator-gated production rollout.
- [x] Required verification passed.
- [x] Slice 44 committed locally.
