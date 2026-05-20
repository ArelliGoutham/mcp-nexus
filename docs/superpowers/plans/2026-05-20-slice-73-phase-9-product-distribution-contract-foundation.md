# Slice 73 Phase 9 Product And Distribution Contract Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [x]`) syntax for completed tracking.

**Goal:** Establish the Phase 9 product contract, AI-client distribution profile vocabulary, and
sanitized evidence boundaries before SDK or app-distribution implementation begins.

**Architecture:** Slice 73 is a contract and evidence slice. It adds a deterministic smoke report
that verifies Phase 9 source contracts, distribution profile names, status vocabulary, deferred
manual validation boundaries, and no-secrets rules from docs and generated evidence. It does not add
SDK packages, public app submission, production deployment, or live AI-client testing.

**Tech Stack:** Node.js smoke scripts, `node:test`, package scripts, Markdown product/roadmap/tracker
docs, generated evidence templates, and `docs/engineering/agent-development-process.md`.

---

## Process References

- Product doc:
  `docs/product/2026-05-20-pine-connect-phase-9-ai-client-app-distribution-sdk-foundation.md`
- Roadmap:
  `docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md`
- Phase tracker: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Required process: `docs/engineering/agent-development-process.md`
- Existing smoke patterns:
  - `scripts/smoke/phase-8-release-readiness-report.mjs`
  - `scripts/smoke/phase-8-private-remote-client-report.mjs`
  - `scripts/smoke/phase-8-metadata-report.mjs`

## File Ownership

- Create: `scripts/smoke/phase-9-distribution-contract-report.test.mjs`
  - Red/green contract tests for required distribution profiles, statuses, blocked evidence groups,
    package script wiring, generated evidence output, malformed evidence rejection, and no-secrets
    rejection.
- Create: `scripts/smoke/phase-9-distribution-contract-report.mjs`
  - Deterministic Phase 9 distribution contract report generator.
- Modify: `package.json`
  - Add `smoke:phase9:distribution-contract`.
- Create/update: `docs/templates/phase-9-distribution-contract-evidence.md`
  - Generated sanitized evidence showing source contracts pass and manual validation remains blocked.
- Modify:
  `docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md`
  - Mark Slice 73 complete and record verification evidence.
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
  - Add Slice 73 completion notes.

## Required Distribution Vocabulary

Distribution profile IDs:

```js
[
  'generic_remote_mcp',
  'chatgpt_private',
  'chatgpt_workspace',
  'chatgpt_public_review',
  'claude_style_remote',
]
```

Distribution profile statuses:

```js
[
  'not_started',
  'automated_ready',
  'manual_validation_blocked',
  'manual_validation_passed',
  'public_submission_blocked',
]
```

Blocked manual validation evidence group IDs:

```js
[
  'live_chatgpt_private_connection',
  'live_chatgpt_workspace_publication',
  'live_chatgpt_public_review',
  'live_claude_remote_connection',
  'production_dns_tls',
  'production_oauth_callback',
  'public_directory_submission',
  'provider_owned_embedded_ui_apps',
  'payments_and_x402',
  'customer_beta_acceptance',
]
```

## Task 1: Write Red Contract Tests

**Files:**

- Create: `scripts/smoke/phase-9-distribution-contract-report.test.mjs`

- [x] **Step 1: Add failing contract tests**

Create `scripts/smoke/phase-9-distribution-contract-report.test.mjs` with tests that import the
missing report module and assert:

```js
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  assertNoSensitivePhase9DistributionEvidence,
  buildPhase9DistributionContractReport,
  defaultPhase9DistributionContractGeneratedAt,
  defaultPhase9DistributionContractOutputPath,
  phase9DistributionManualEvidenceGroupIds,
  phase9DistributionProfileIds,
  phase9DistributionStatusIds,
  runPhase9DistributionContractReport,
} from './phase-9-distribution-contract-report.mjs';
```

Required tests:

- exported profile IDs, status IDs, blocked evidence group IDs, and defaults match this plan.
- root `package.json` exposes `smoke:phase9:distribution-contract`.
- default report has source status `pass`.
- default report has distribution profile status `automated_ready` only for portable source checks
  and blocked manual/live validation groups by default.
- docs distinguish portable MCP behavior from ChatGPT/OpenAI-specific Apps SDK behavior.
- sensitive evidence is rejected, including bearer tokens, OAuth callback URLs with query strings,
  cookies, auth codes, client secrets, provider payloads, raw prompts, raw tool arguments,
  database/Redis URLs, private keys, and live production URLs containing credentials.
- malformed manual evidence JSON is rejected.
- generated evidence is written to `docs/templates/phase-9-distribution-contract-evidence.md`.

- [x] **Step 2: Run the red test**

Run:

```bash
node --test scripts/smoke/phase-9-distribution-contract-report.test.mjs
```

Expected: FAIL with module-not-found because
`scripts/smoke/phase-9-distribution-contract-report.mjs` does not exist yet.

## Task 2: Implement Distribution Contract Smoke Report

**Files:**

- Create: `scripts/smoke/phase-9-distribution-contract-report.mjs`
- Modify: `package.json`
- Create/update: `docs/templates/phase-9-distribution-contract-evidence.md`

- [x] **Step 1: Add package script**

Modify root `package.json` scripts:

```json
"smoke:phase9:distribution-contract": "node scripts/smoke/phase-9-distribution-contract-report.mjs"
```

- [x] **Step 2: Implement report exports**

Create `scripts/smoke/phase-9-distribution-contract-report.mjs` exporting:

```js
export const phase9DistributionProfileIds = [
  'generic_remote_mcp',
  'chatgpt_private',
  'chatgpt_workspace',
  'chatgpt_public_review',
  'claude_style_remote',
];

export const phase9DistributionStatusIds = [
  'not_started',
  'automated_ready',
  'manual_validation_blocked',
  'manual_validation_passed',
  'public_submission_blocked',
];

export const phase9DistributionManualEvidenceGroupIds = [
  'live_chatgpt_private_connection',
  'live_chatgpt_workspace_publication',
  'live_chatgpt_public_review',
  'live_claude_remote_connection',
  'production_dns_tls',
  'production_oauth_callback',
  'public_directory_submission',
  'provider_owned_embedded_ui_apps',
  'payments_and_x402',
  'customer_beta_acceptance',
];

export const defaultPhase9DistributionContractOutputPath =
  'docs/templates/phase-9-distribution-contract-evidence.md';
export const defaultPhase9DistributionContractGeneratedAt = '2026-05-20T00:00:00.000Z';
```

Implement:

- `buildPhase9DistributionContractReport`
- `runPhase9DistributionContractReport`
- `assertNoSensitivePhase9DistributionEvidence`

The report must check the product doc, roadmap, and phase tracker for required profile/status
vocabulary and Phase 9 boundaries. The evidence template must list each profile, each status, and
each manual evidence group. Manual evidence groups must default to `blocked`; public submission must
default to `blocked`; source checks must pass locally.

- [x] **Step 3: Generate evidence**

Run:

```bash
pnpm smoke:phase9:distribution-contract
```

Expected:

```text
Phase 9 distribution contract source: pass
Phase 9 manual validation evidence: blocked
Wrote docs/templates/phase-9-distribution-contract-evidence.md
```

- [x] **Step 4: Run smoke tests**

Run:

```bash
node --test scripts/smoke/phase-9-distribution-contract-report.test.mjs
```

Expected: PASS.

## Task 3: Close Slice 73 Roadmap And Tracker

**Files:**

- Modify:
  `docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`

- [x] **Step 1: Update roadmap**

Set Slice 73 status to complete, check off its deliverables, and add evidence bullets for:

- `pnpm smoke:phase9:distribution-contract`.
- `docs/templates/phase-9-distribution-contract-evidence.md`.
- Profile vocabulary and status vocabulary.
- Blocked-by-default manual/live validation groups.
- Focused smoke tests and docs checks.

- [x] **Step 2: Update phase tracker**

Add tracker notes that Slice 73 established Phase 9 product/distribution contract evidence,
distribution profile/status vocabulary, and blocked-by-default manual/live evidence boundaries.

## Task 4: Final Verification And Commit

**Files:**

- All Slice 73 files.

- [x] **Step 1: Run final verification**

Run:

```bash
node --test scripts/smoke/phase-9-distribution-contract-report.test.mjs
pnpm smoke:phase9:distribution-contract
pnpm --filter @pine-connect/docs check
git diff --check
```

Expected: all commands PASS.

- [x] **Step 2: Placeholder and no-secrets scan**

Run:

```bash
rg -n "T[B]D|TO[D]O|F[I]XME|P[L]ACEHOLDER" scripts/smoke/phase-9-distribution-contract-report.mjs scripts/smoke/phase-9-distribution-contract-report.test.mjs docs/templates/phase-9-distribution-contract-evidence.md docs/superpowers/plans/2026-05-20-slice-73-phase-9-product-distribution-contract-foundation.md docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md || true
```

Expected: no output.

- [x] **Step 3: Compliance review**

Report in implementation notes:

```text
Spec compliance: passed
Code quality: passed
Audit eligibility: not applicable because this slice adds read-only product contract docs and evidence scripts.
Audit compliance: not applicable
Observability eligibility: applicable because this slice defines distribution-readiness evidence and manual-validation diagnostic boundaries.
Observability compliance: passed
Security review: passed because evidence rejects secrets and live/manual AI-client validation remains blocked by default.
```

- [x] **Step 4: Commit**

Run:

```bash
git add scripts/smoke/phase-9-distribution-contract-report.mjs scripts/smoke/phase-9-distribution-contract-report.test.mjs docs/templates/phase-9-distribution-contract-evidence.md docs/superpowers/plans/2026-05-20-slice-73-phase-9-product-distribution-contract-foundation.md docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md package.json
git commit -m "docs: add phase 9 distribution contract foundation"
```

Expected: focused Slice 73 commit.

## Self-Review

- Spec coverage: Slice 73 roadmap deliverables map to Tasks 2, 3, and 4.
- Placeholder scan: no unfilled implementation placeholders are allowed.
- Type consistency: smoke script/test export names use `Phase9DistributionContract` consistently.
- Audit/observability/security: observability is applicable; audit is not applicable because this
  slice has no runtime mutation behavior. Security review must confirm blocked-by-default manual
  validation evidence and no secret leakage.

## Implementation Notes

Spec compliance: passed
Code quality: passed
Audit eligibility: not applicable because this slice adds read-only product contract docs and evidence scripts.
Audit compliance: not applicable
Observability eligibility: applicable because this slice defines distribution-readiness evidence and manual-validation diagnostic boundaries.
Observability compliance: passed
Security review: passed because evidence rejects secrets and live/manual AI-client validation remains blocked by default.

Verification:

```bash
node --test scripts/smoke/phase-9-distribution-contract-report.test.mjs
pnpm smoke:phase9:distribution-contract
pnpm --filter @pine-connect/docs check
git diff --check
rg -n "T[B]D|TO[D]O|F[I]XME|P[L]ACEHOLDER" scripts/smoke/phase-9-distribution-contract-report.mjs scripts/smoke/phase-9-distribution-contract-report.test.mjs docs/templates/phase-9-distribution-contract-evidence.md docs/superpowers/plans/2026-05-20-slice-73-phase-9-product-distribution-contract-foundation.md docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md docs/product/2026-05-20-pine-connect-phase-9-ai-client-app-distribution-sdk-foundation.md || true
```
