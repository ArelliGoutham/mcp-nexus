# Slice 70 CI/CD Promotion Gates And Release Evidence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make environment promotion repeatable through CI-friendly commands and sanitized release
evidence artifacts.

**Architecture:** Slice 70 is a documentation and deterministic evidence slice. It adds an admin
runbook for CI/CD promotion gates, release artifact integrity checks, and rollback decisions, plus a
Phase 8 smoke report that proves source artifacts exist and keeps production promotion evidence
blocked by default until operators provide sanitized evidence. No runtime deployment adapter is
introduced in this slice.

**Tech Stack:** Next.js/Markdoc docs, Node.js smoke scripts, package scripts, sanitized markdown
evidence, repository no-secrets scanners, `node:test`, `pnpm --filter @pine-connect/docs check`,
and `docs/engineering/agent-development-process.md`.

---

## Process References

- Product doc:
  `docs/product/2026-05-19-pine-connect-phase-8-production-deployment-public-connector-readiness.md`
- Roadmap:
  `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`
- Required process: `docs/engineering/agent-development-process.md`
- Existing smoke pattern: `scripts/smoke/phase-8-observability-report.mjs`

## File Ownership

- Create: `apps/docs/src/content/docs/admin/release-promotion.mdoc`
  - Production-safe CI/CD command matrix, promotion evidence groups, artifact integrity checks, and
    rollback decision checklist.
- Modify: `apps/docs/src/lib/docs-navigation.ts`
  - Add `Release promotion` under Admin docs.
- Create: `scripts/smoke/phase-8-promotion-gates-report.test.mjs`
  - Red/green contract tests for source artifacts, production evidence groups, package script, and
    no-secrets rejection.
- Create: `scripts/smoke/phase-8-promotion-gates-report.mjs`
  - Deterministic source/evidence report generator.
- Modify: `package.json`
  - Add `smoke:phase8:promotion-gates`.
- Create: `docs/templates/phase-8-promotion-gates-evidence.md`
  - Generated sanitized evidence output from the smoke script.
- Modify:
  `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`
  - Mark Slice 70 complete after verification and record evidence.

## Evidence Identifiers

Source evidence IDs:

```js
[
  'ci_command_matrix_docs',
  'promotion_evidence_template',
  'release_artifact_integrity_checks',
  'rollback_decision_checklist',
  'promotion_gate_smoke_script',
]
```

Production evidence group IDs:

```js
[
  'ci_typecheck_lint_tests',
  'ci_openapi_docs_build',
  'ci_phase8_smoke_suite',
  'ci_no_secrets_scan',
  'release_artifact_checksums',
  'migration_plan_review',
  'pre_promotion_readiness',
  'post_promotion_metadata_probe',
  'post_promotion_remote_client_probe',
  'rollback_rehearsal',
]
```

## Task 1: Write Red Smoke Tests

**Files:**

- Create: `scripts/smoke/phase-8-promotion-gates-report.test.mjs`

- [x] **Step 1: Add the failing contract tests**

Create `scripts/smoke/phase-8-promotion-gates-report.test.mjs` with tests that import the missing
report module and assert:

```js
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  buildPhase8PromotionGatesReport,
  defaultPhase8PromotionGatesGeneratedAt,
  defaultPhase8PromotionGatesOutputPath,
  phase8PromotionGatesProductionEvidenceGroupIds,
  phase8PromotionGatesSourceEvidenceIds,
  runPhase8PromotionGatesReport,
} from './phase-8-promotion-gates-report.mjs';
```

Required tests:

- exported IDs and defaults match the arrays above.
- `package.json` exposes `smoke:phase8:promotion-gates`.
- default report has source `pass` once sources exist and production evidence `blocked`.
- production evidence groups are blocked or pending by default.
- sensitive evidence is rejected, including bearer tokens, callback URLs with query strings,
  localhost URLs, raw logs, raw traces, raw metrics, raw provider payloads, raw prompts, raw tool
  arguments, `traceparent` values with real-looking IDs, and secret-looking keys.
- malformed production evidence JSON is rejected.
- generated evidence is written to `docs/templates/phase-8-promotion-gates-evidence.md`.

- [x] **Step 2: Run the red test**

Run:

```bash
node --test scripts/smoke/phase-8-promotion-gates-report.test.mjs
```

Expected: FAIL with module-not-found or missing export because
`scripts/smoke/phase-8-promotion-gates-report.mjs` does not exist yet.

## Task 2: Add Release Promotion Docs

**Files:**

- Create: `apps/docs/src/content/docs/admin/release-promotion.mdoc`
- Modify: `apps/docs/src/lib/docs-navigation.ts`

- [x] **Step 1: Add the admin runbook page**

Create `apps/docs/src/content/docs/admin/release-promotion.mdoc` with frontmatter:

```md
---
title: Release promotion
description: Run CI/CD promotion gates, release evidence checks, artifact integrity checks, and rollback decisions without exposing secrets.
section: admin
audience: operator
sourceRoute: /operations/release-promotion
status: current
---
```

The page must include these exact headings so the smoke script can verify them:

- `# Release promotion`
- `## CI command matrix`
- `## Promotion evidence groups`
- `## Release artifact integrity checks`
- `## Rollback decision checklist`
- `## Evidence rules`

The page must explicitly forbid tokens, cookies, auth codes, callback query strings, provider
tokens, raw provider payloads, raw logs, raw traces, raw metrics, prompts, tool arguments, database
URLs, Redis URLs, KMS key IDs, and stack traces with secrets.

- [x] **Step 2: Add docs navigation**

Modify Admin docs navigation:

```ts
{ label: 'Release promotion', href: '/docs/admin/release-promotion' },
```

Place it after `Observability and incidents`.

- [x] **Step 3: Run docs checks**

Run:

```bash
pnpm --filter @pine-connect/docs check
```

Expected: PASS.

## Task 3: Implement Promotion Gates Smoke Report

**Files:**

- Create: `scripts/smoke/phase-8-promotion-gates-report.mjs`
- Modify: `package.json`
- Create/update: `docs/templates/phase-8-promotion-gates-evidence.md`

- [x] **Step 1: Add package script**

Modify root `package.json` scripts:

```json
"smoke:phase8:promotion-gates": "node scripts/smoke/phase-8-promotion-gates-report.mjs"
```

- [x] **Step 2: Implement report exports**

Create `scripts/smoke/phase-8-promotion-gates-report.mjs` exporting:

```js
export const phase8PromotionGatesSourceEvidenceIds = [
  'ci_command_matrix_docs',
  'promotion_evidence_template',
  'release_artifact_integrity_checks',
  'rollback_decision_checklist',
  'promotion_gate_smoke_script',
];

export const phase8PromotionGatesProductionEvidenceGroupIds = [
  'ci_typecheck_lint_tests',
  'ci_openapi_docs_build',
  'ci_phase8_smoke_suite',
  'ci_no_secrets_scan',
  'release_artifact_checksums',
  'migration_plan_review',
  'pre_promotion_readiness',
  'post_promotion_metadata_probe',
  'post_promotion_remote_client_probe',
  'rollback_rehearsal',
];

export const defaultPhase8PromotionGatesOutputPath =
  'docs/templates/phase-8-promotion-gates-evidence.md';
export const defaultPhase8PromotionGatesGeneratedAt = '2026-05-20T00:00:00.000Z';
```

Implement:

- `buildPhase8PromotionGatesReport`
- `runPhase8PromotionGatesReport`
- `assertNoSensitivePhase8PromotionGatesEvidence`

Reuse `assertNoSensitivePhase8DeploymentEvidence` from
`scripts/smoke/phase-8-deployment-config-report.mjs`, then add promotion-specific rejection for raw
logs, raw metrics, raw traces, raw spans, raw provider payloads, raw prompts, raw tool arguments,
real-looking `traceparent` values, and sensitive production evidence keys.

- [x] **Step 3: Generate evidence**

Run:

```bash
pnpm smoke:phase8:promotion-gates
```

Expected:

```text
Phase 8 promotion gates source: pass
Phase 8 production promotion evidence: blocked
Wrote docs/templates/phase-8-promotion-gates-evidence.md
```

- [x] **Step 4: Run smoke tests**

Run:

```bash
node --test scripts/smoke/phase-8-promotion-gates-report.test.mjs
```

Expected: PASS.

## Task 4: Final Verification And Roadmap Update

**Files:**

- Modify:
  `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`

- [x] **Step 1: Mark Slice 70 complete**

Set Slice 70 status to `Complete`, check off its deliverables, and add evidence bullets for:

- Release promotion docs.
- Smoke script and generated evidence.
- Docs checks and smoke test command.

- [x] **Step 2: Run final verification**

Run:

```bash
node --test scripts/smoke/phase-8-promotion-gates-report.test.mjs
pnpm smoke:phase8:promotion-gates
pnpm --filter @pine-connect/docs check
git diff --check
```

Expected: all commands PASS.

- [x] **Step 3: Compliance review**

Report in implementation notes:

```text
Spec compliance: passed
Code quality: passed
Audit eligibility: not applicable because this slice adds read-only runbooks and evidence scripts.
Audit compliance: not applicable
Observability eligibility: applicable because this slice defines CI/CD, deployment, and release evidence signals.
Observability compliance: passed
Security review: passed because evidence rejects secrets and docs forbid raw logs/traces/metrics/provider payloads.
```

- [x] **Step 4: Commit**

Run:

```bash
git add apps/docs/src/content/docs/admin/release-promotion.mdoc apps/docs/src/lib/docs-navigation.ts scripts/smoke/phase-8-promotion-gates-report.mjs scripts/smoke/phase-8-promotion-gates-report.test.mjs docs/templates/phase-8-promotion-gates-evidence.md docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md docs/superpowers/plans/2026-05-20-slice-70-ci-cd-promotion-gates-and-release-evidence.md package.json
git commit -m "docs: add promotion gate release evidence"
```

Expected: focused Slice 70 commit.

## Self-Review

- Spec coverage: Slice 70 roadmap deliverables map to Tasks 2, 3, and 4.
- Placeholder scan: no unfilled implementation placeholders are allowed.
- Type consistency: smoke script/test export names use `Phase8PromotionGates` consistently.
- Audit/observability/security: observability is explicitly applicable; audit is not applicable
  because this slice has no runtime mutation behavior.

## Implementation Notes

```text
Spec compliance: passed
Code quality: passed
Audit eligibility: not applicable because this slice adds read-only runbooks and evidence scripts.
Audit compliance: not applicable
Observability eligibility: applicable because this slice defines CI/CD, deployment, and release evidence signals.
Observability compliance: passed
Security review: passed because evidence rejects secrets and docs forbid raw logs/traces/metrics/provider payloads.
```
