# Slice 72 Phase 8 Production Readiness Closure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [x]`) syntax for tracking.

**Goal:** Close Phase 8 locally with deterministic sanitized production-readiness evidence and an
explicit operator-owned approval gate.

**Architecture:** Slice 72 is a closure and evidence slice. It adds a release-readiness smoke report
that checks Phase 8 source contracts from Slices 66-71, generates blocked-by-default production
readiness evidence, updates the Phase 8 roadmap to complete, and records residual operator-owned
production actions in the phase tracker. It does not deploy production infrastructure or mark live
third-party client testing complete.

**Tech Stack:** Node.js smoke scripts, `node:test`, package scripts, Markdown evidence templates,
Phase 8 docs/roadmap/tracker files, and `docs/engineering/agent-development-process.md`.

---

## Process References

- Product doc:
  `docs/product/2026-05-19-pine-connect-phase-8-production-deployment-public-connector-readiness.md`
- Roadmap:
  `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`
- Phase tracker: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Required process: `docs/engineering/agent-development-process.md`
- Existing smoke patterns:
  - `scripts/smoke/phase-8-deployment-config-report.mjs`
  - `scripts/smoke/phase-8-promotion-gates-report.mjs`
  - `scripts/smoke/phase-8-private-remote-client-report.mjs`

## File Ownership

- Create: `scripts/smoke/phase-8-release-readiness-report.test.mjs`
  - Red/green contract tests for required source IDs, production evidence groups, package script
    wiring, generated output, malformed evidence rejection, and no-secrets rejection.
- Create: `scripts/smoke/phase-8-release-readiness-report.mjs`
  - Deterministic Phase 8 closure report generator.
- Modify: `package.json`
  - Add `smoke:phase8:release-readiness`.
- Create/update: `docs/templates/phase-8-production-readiness-evidence.md`
  - Generated sanitized release-readiness evidence.
- Modify:
  `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`
  - Mark Slice 72 complete, Phase 8 locally complete, and record verification evidence.
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
  - Add Phase 8 completion notes and residual operator-owned work.

## Evidence Identifiers

Source evidence IDs:

```js
[
  'phase8_deployment_config_complete',
  'phase8_metadata_complete',
  'phase8_readiness_complete',
  'phase8_observability_complete',
  'phase8_promotion_gates_complete',
  'phase8_private_remote_client_complete',
  'phase8_tracker_closure',
  'release_readiness_smoke_script',
]
```

Production readiness evidence group IDs:

```js
[
  'production_dns_tls',
  'production_secret_manager',
  'production_keycloak_realm',
  'production_managed_postgres',
  'production_managed_redis',
  'production_kms',
  'production_audit_and_alert_sinks',
  'production_observability_routing',
  'production_ci_promotion',
  'production_metadata_probe',
  'production_remote_client_probe',
  'production_phase7_visual_qa',
  'production_rollback_rehearsal',
  'production_release_approval',
]
```

## Task 1: Write Red Smoke Tests

**Files:**

- Create: `scripts/smoke/phase-8-release-readiness-report.test.mjs`

- [x] **Step 1: Add failing contract tests**

Create `scripts/smoke/phase-8-release-readiness-report.test.mjs` with tests that import the
missing report module and assert:

```js
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  buildPhase8ReleaseReadinessReport,
  defaultPhase8ReleaseReadinessGeneratedAt,
  defaultPhase8ReleaseReadinessOutputPath,
  phase8ReleaseReadinessProductionEvidenceGroupIds,
  phase8ReleaseReadinessSourceEvidenceIds,
  runPhase8ReleaseReadinessReport,
} from './phase-8-release-readiness-report.mjs';
```

Required tests:

- exported IDs and defaults match the arrays above.
- `package.json` exposes `smoke:phase8:release-readiness`.
- default report has source `pass` once source files exist and production readiness evidence
  `blocked`.
- production readiness groups are `pending` or `blocked` by default.
- sensitive evidence is rejected, including bearer tokens, callback URLs with query strings,
  localhost URLs, raw logs, raw traces, raw metrics, raw provider payloads, raw prompts, raw tool
  arguments, OAuth client secrets, auth codes, cookies, session IDs, `traceparent`, KMS key IDs,
  private keys, database URLs, Redis URLs, and secret-looking keys.
- malformed production readiness evidence JSON is rejected.
- generated evidence is written to `docs/templates/phase-8-production-readiness-evidence.md`.

- [x] **Step 2: Run the red test**

Run:

```bash
node --test scripts/smoke/phase-8-release-readiness-report.test.mjs
```

Expected: FAIL with module-not-found because
`scripts/smoke/phase-8-release-readiness-report.mjs` does not exist yet.

## Task 2: Implement Release Readiness Smoke Report

**Files:**

- Create: `scripts/smoke/phase-8-release-readiness-report.mjs`
- Modify: `package.json`
- Create/update: `docs/templates/phase-8-production-readiness-evidence.md`

- [x] **Step 1: Add package script**

Modify root `package.json` scripts:

```json
"smoke:phase8:release-readiness": "node scripts/smoke/phase-8-release-readiness-report.mjs"
```

- [x] **Step 2: Implement report exports**

Create `scripts/smoke/phase-8-release-readiness-report.mjs` exporting:

```js
export const phase8ReleaseReadinessSourceEvidenceIds = [
  'phase8_deployment_config_complete',
  'phase8_metadata_complete',
  'phase8_readiness_complete',
  'phase8_observability_complete',
  'phase8_promotion_gates_complete',
  'phase8_private_remote_client_complete',
  'phase8_tracker_closure',
  'release_readiness_smoke_script',
];

export const phase8ReleaseReadinessProductionEvidenceGroupIds = [
  'production_dns_tls',
  'production_secret_manager',
  'production_keycloak_realm',
  'production_managed_postgres',
  'production_managed_redis',
  'production_kms',
  'production_audit_and_alert_sinks',
  'production_observability_routing',
  'production_ci_promotion',
  'production_metadata_probe',
  'production_remote_client_probe',
  'production_phase7_visual_qa',
  'production_rollback_rehearsal',
  'production_release_approval',
];

export const defaultPhase8ReleaseReadinessOutputPath =
  'docs/templates/phase-8-production-readiness-evidence.md';
export const defaultPhase8ReleaseReadinessGeneratedAt = '2026-05-20T00:00:00.000Z';
```

Implement:

- `buildPhase8ReleaseReadinessReport`
- `runPhase8ReleaseReadinessReport`
- `assertNoSensitivePhase8ReleaseReadinessEvidence`

Reuse `assertNoSensitivePhase8DeploymentEvidence` from
`scripts/smoke/phase-8-deployment-config-report.mjs`, then add closure-specific rejection for raw
logs, metrics, traces, spans, provider payloads, prompts, tool arguments, request/response bodies,
`traceparent`, KMS key IDs, release secrets, and sensitive evidence keys.

- [x] **Step 3: Generate evidence**

Run:

```bash
pnpm smoke:phase8:release-readiness
```

Expected:

```text
Phase 8 release readiness source: pass
Phase 8 production readiness evidence: blocked
Wrote docs/templates/phase-8-production-readiness-evidence.md
```

- [x] **Step 4: Run smoke tests**

Run:

```bash
node --test scripts/smoke/phase-8-release-readiness-report.test.mjs
```

Expected: PASS.

## Task 3: Close Roadmap And Tracker

**Files:**

- Modify:
  `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`

- [x] **Step 1: Update roadmap**

Set roadmap status to locally complete, mark Slice 72 complete, check off its deliverables, and
add evidence bullets for:

- `pnpm smoke:phase8:release-readiness`.
- `docs/templates/phase-8-production-readiness-evidence.md`.
- Phase tracker residual operator-owned work.
- Blocked-by-default production approval gate.
- Focused smoke tests and docs checks.

- [x] **Step 2: Update phase tracker**

Add tracker notes that Phase 8 is locally complete and that DNS/TLS, managed secrets, production
Keycloak, managed Postgres/Redis/KMS, audit/alert sinks, managed observability, live private
ChatGPT/Claude testing, public directory submission, Phase 7 visual QA, live provider validation,
rollback rehearsal, and final release approval remain operator-owned.

## Task 4: Final Verification And Commit

**Files:**

- All Slice 72 files.

- [x] **Step 1: Run final verification**

Run:

```bash
node --test scripts/smoke/phase-8-release-readiness-report.test.mjs
pnpm smoke:phase8:release-readiness
pnpm --filter @pine-connect/docs check
git diff --check
```

Expected: all commands PASS.

- [x] **Step 2: Placeholder and no-secrets scan**

Run:

```bash
rg -n "T[B]D|TO[D]O|F[I]XME|P[L]ACEHOLDER" scripts/smoke/phase-8-release-readiness-report.mjs scripts/smoke/phase-8-release-readiness-report.test.mjs docs/templates/phase-8-production-readiness-evidence.md docs/superpowers/plans/2026-05-20-slice-72-phase-8-production-readiness-closure.md docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md || true
```

Expected: no output.

- [x] **Step 3: Compliance review**

Report in implementation notes:

```text
Spec compliance: passed
Code quality: passed
Audit eligibility: not applicable because this slice adds read-only closure docs and evidence scripts.
Audit compliance: not applicable
Observability eligibility: applicable because this slice defines production diagnostic evidence and operator readiness boundaries.
Observability compliance: passed
Security review: passed because evidence rejects secrets and production approval remains blocked by default.
```

- [x] **Step 4: Commit**

Run:

```bash
git add scripts/smoke/phase-8-release-readiness-report.mjs scripts/smoke/phase-8-release-readiness-report.test.mjs docs/templates/phase-8-production-readiness-evidence.md docs/superpowers/plans/2026-05-20-slice-72-phase-8-production-readiness-closure.md docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md package.json
git commit -m "docs: add phase 8 production readiness closure"
```

Expected: focused Slice 72 commit.

## Self-Review

- Spec coverage: Slice 72 roadmap deliverables map to Tasks 2, 3, and 4.
- Placeholder scan: no unfilled implementation placeholders are allowed.
- Type consistency: smoke script/test export names use `Phase8ReleaseReadiness` consistently.
- Audit/observability/security: observability is applicable; audit is not applicable because this
  slice has no runtime mutation behavior. Security review must confirm blocked-by-default operator
  evidence and no secret leakage.

## Implementation Notes

Spec compliance: passed
Code quality: passed
Audit eligibility: not applicable because this slice adds read-only closure docs and evidence scripts.
Audit compliance: not applicable
Observability eligibility: applicable because this slice defines production diagnostic evidence and operator readiness boundaries.
Observability compliance: passed
Security review: passed because evidence rejects secrets and production approval remains blocked by default.

Verification:

```bash
node --test scripts/smoke/phase-8-release-readiness-report.test.mjs
pnpm smoke:phase8:release-readiness
pnpm --filter @pine-connect/docs check
git diff --check
rg -n "T[B]D|TO[D]O|F[I]XME|P[L]ACEHOLDER" scripts/smoke/phase-8-release-readiness-report.mjs scripts/smoke/phase-8-release-readiness-report.test.mjs docs/templates/phase-8-production-readiness-evidence.md docs/superpowers/plans/2026-05-20-slice-72-phase-8-production-readiness-closure.md docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md || true
```
