# Slice 69 Managed Observability And Incident Runbooks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make production diagnostic signals, correlation ID handling, and incident response
runbooks explicit without exposing secrets.

**Architecture:** Slice 69 is a documentation and deterministic evidence slice. It adds an admin
docs runbook for logs, metrics, traces, alerts, correlation IDs, and incident workflows, plus a
Phase 8 smoke report that proves the source artifacts exist and keeps operator-owned observability
evidence blocked by default. No runtime telemetry adapter is introduced in this slice.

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
- Existing smoke pattern: `scripts/smoke/phase-8-readiness-report.mjs`

## File Ownership

- Create: `apps/docs/src/content/docs/admin/observability-and-incidents.mdoc`
  - Production-safe observability matrix, request/correlation ID guidance, incident runbooks, and
    safe evidence rules.
- Modify: `apps/docs/src/lib/docs-navigation.ts`
  - Add `Observability and incidents` under Admin docs.
- Create: `scripts/smoke/phase-8-observability-report.test.mjs`
  - Red/green contract tests for source artifacts, operator evidence groups, package script, and
    no-secrets rejection.
- Create: `scripts/smoke/phase-8-observability-report.mjs`
  - Deterministic source/evidence report generator.
- Modify: `package.json`
  - Add `smoke:phase8:observability`.
- Create: `docs/templates/phase-8-observability-evidence.md`
  - Generated sanitized evidence output from the smoke script.
- Modify:
  `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`
  - Mark Slice 69 complete after verification and record evidence.

## Evidence Identifiers

Source evidence IDs:

```js
[
  'observability_matrix_docs',
  'correlation_id_guidance_docs',
  'incident_runbook_docs',
  'observability_smoke_script',
]
```

Operator evidence group IDs:

```js
[
  'logs_pipeline_routing',
  'metrics_pipeline_routing',
  'traces_pipeline_routing',
  'alert_delivery_routing',
  'dashboard_links',
  'oauth_discovery_incident_drill',
  'mcp_challenge_incident_drill',
  'token_exchange_incident_drill',
  'provider_routing_incident_drill',
  'emergency_disable_incident_drill',
  'rollback_incident_drill',
]
```

## Task 1: Write Red Smoke Tests

**Files:**

- Create: `scripts/smoke/phase-8-observability-report.test.mjs`

- [x] **Step 1: Add the failing contract tests**

Create `scripts/smoke/phase-8-observability-report.test.mjs` with tests that import the missing
report module and assert:

```js
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  buildPhase8ObservabilityReport,
  defaultPhase8ObservabilityGeneratedAt,
  defaultPhase8ObservabilityOutputPath,
  phase8ObservabilityOperatorEvidenceGroupIds,
  phase8ObservabilitySourceEvidenceIds,
  runPhase8ObservabilityReport,
} from './phase-8-observability-report.mjs';

const requiredSourceIds = [
  'observability_matrix_docs',
  'correlation_id_guidance_docs',
  'incident_runbook_docs',
  'observability_smoke_script',
];

const requiredOperatorEvidenceGroupIds = [
  'logs_pipeline_routing',
  'metrics_pipeline_routing',
  'traces_pipeline_routing',
  'alert_delivery_routing',
  'dashboard_links',
  'oauth_discovery_incident_drill',
  'mcp_challenge_incident_drill',
  'token_exchange_incident_drill',
  'provider_routing_incident_drill',
  'emergency_disable_incident_drill',
  'rollback_incident_drill',
];
```

Test cases:

- exported IDs and defaults match the arrays above.
- `package.json` exposes `smoke:phase8:observability`.
- default report has source `pass` once sources exist and operator evidence `blocked`.
- operator evidence groups are blocked or pending by default.
- sensitive evidence is rejected, including bearer tokens, callback URLs with query strings,
  localhost URLs, raw logs, raw traces, raw metrics, raw provider payloads, raw prompts, raw tool
  arguments, `traceparent` values with real-looking IDs, and secret-looking keys.
- malformed operator evidence JSON is rejected.
- generated evidence is written to `docs/templates/phase-8-observability-evidence.md`.

- [x] **Step 2: Run the red test**

Run:

```bash
node --test scripts/smoke/phase-8-observability-report.test.mjs
```

Expected: FAIL with module-not-found or missing export because
`scripts/smoke/phase-8-observability-report.mjs` does not exist yet.

## Task 2: Add Observability And Incident Docs

**Files:**

- Create: `apps/docs/src/content/docs/admin/observability-and-incidents.mdoc`
- Modify: `apps/docs/src/lib/docs-navigation.ts`

- [x] **Step 1: Add the admin runbook page**

Create `apps/docs/src/content/docs/admin/observability-and-incidents.mdoc` with frontmatter:

```md
---
title: Observability and incidents
description: Route production logs, metrics, traces, alerts, correlation IDs, and incident evidence without leaking secrets.
section: admin
audience: operator
sourceRoute: /operations/observability-and-incidents
status: current
---
```

The page must include these exact headings so the smoke script can verify them:

- `# Observability and incidents`
- `## Logs, metrics, traces, and alerts matrix`
- `## Correlation ID rules`
- `## OAuth discovery incident runbook`
- `## MCP authorization challenge incident runbook`
- `## Token exchange incident runbook`
- `## Provider routing incident runbook`
- `## Emergency disable incident runbook`
- `## Rollback incident runbook`
- `## Evidence rules`

The page must explicitly forbid tokens, cookies, auth codes, callback query strings, provider
tokens, raw provider payloads, raw logs, raw traces, raw metrics, prompts, tool arguments, database
URLs, Redis URLs, KMS key IDs, and stack traces with secrets.

- [x] **Step 2: Add docs navigation**

Modify Admin docs navigation:

```ts
{ label: 'Observability and incidents', href: '/docs/admin/observability-and-incidents' },
```

Place it after `Deployment readiness`.

- [x] **Step 3: Run docs checks**

Run:

```bash
pnpm --filter @pine-connect/docs check
```

Expected: PASS.

## Task 3: Implement Observability Smoke Report

**Files:**

- Create: `scripts/smoke/phase-8-observability-report.mjs`
- Modify: `package.json`
- Create/update: `docs/templates/phase-8-observability-evidence.md`

- [x] **Step 1: Add package script**

Modify root `package.json` scripts:

```json
"smoke:phase8:observability": "node scripts/smoke/phase-8-observability-report.mjs"
```

- [x] **Step 2: Implement report exports**

Create `scripts/smoke/phase-8-observability-report.mjs` exporting:

```js
export const phase8ObservabilitySourceEvidenceIds = [
  'observability_matrix_docs',
  'correlation_id_guidance_docs',
  'incident_runbook_docs',
  'observability_smoke_script',
];

export const phase8ObservabilityOperatorEvidenceGroupIds = [
  'logs_pipeline_routing',
  'metrics_pipeline_routing',
  'traces_pipeline_routing',
  'alert_delivery_routing',
  'dashboard_links',
  'oauth_discovery_incident_drill',
  'mcp_challenge_incident_drill',
  'token_exchange_incident_drill',
  'provider_routing_incident_drill',
  'emergency_disable_incident_drill',
  'rollback_incident_drill',
];

export const defaultPhase8ObservabilityOutputPath =
  'docs/templates/phase-8-observability-evidence.md';
export const defaultPhase8ObservabilityGeneratedAt = '2026-05-20T00:00:00.000Z';
```

Implement:

- `buildPhase8ObservabilityReport`
- `runPhase8ObservabilityReport`
- `assertNoSensitivePhase8ObservabilityEvidence`

Reuse `assertNoSensitivePhase8DeploymentEvidence` from
`scripts/smoke/phase-8-deployment-config-report.mjs`, then add observability-specific rejection
for raw logs, raw metrics, raw traces, raw spans, raw provider payloads, raw prompts, raw tool
arguments, and real-looking `traceparent` values.

- [x] **Step 3: Generate evidence**

Run:

```bash
pnpm smoke:phase8:observability
```

Expected:

```text
Phase 8 observability source: pass
Phase 8 operator observability evidence: blocked
Wrote docs/templates/phase-8-observability-evidence.md
```

- [x] **Step 4: Run smoke tests**

Run:

```bash
node --test scripts/smoke/phase-8-observability-report.test.mjs
```

Expected: PASS.

## Task 4: Final Verification And Roadmap Update

**Files:**

- Modify:
  `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`

- [x] **Step 1: Mark Slice 69 complete**

Set Slice 69 status to `Complete`, check off its deliverables, and add evidence bullets for:

- Observability and incident docs.
- Smoke script and generated evidence.
- Docs checks and smoke test command.

- [x] **Step 2: Run final verification**

Run:

```bash
node --test scripts/smoke/phase-8-observability-report.test.mjs
pnpm smoke:phase8:observability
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
Observability eligibility: applicable because this slice defines production diagnostic and incident evidence boundaries.
Observability compliance: passed
Security review: passed because evidence rejects secrets and docs forbid raw logs/traces/metrics/provider payloads.
```

Implementation notes:

```text
Spec compliance: passed
Code quality: passed
Audit eligibility: not applicable because this slice adds read-only runbooks and evidence scripts.
Audit compliance: not applicable
Observability eligibility: applicable because this slice defines production diagnostic and incident evidence boundaries.
Observability compliance: passed
Security review: passed because evidence rejects secrets and docs forbid raw logs/traces/metrics/provider payloads.
```

- [x] **Step 4: Commit**

Run:

```bash
git add apps/docs/src/content/docs/admin/observability-and-incidents.mdoc apps/docs/src/lib/docs-navigation.ts scripts/smoke/phase-8-observability-report.mjs scripts/smoke/phase-8-observability-report.test.mjs docs/templates/phase-8-observability-evidence.md docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md docs/superpowers/plans/2026-05-20-slice-69-managed-observability-and-incident-runbooks.md package.json
git commit -m "docs: add observability incident runbooks"
```

Expected: focused Slice 69 commit.

## Self-Review

- Spec coverage: Slice 69 roadmap deliverables map to Tasks 2, 3, and 4.
- Placeholder scan: no unfilled implementation placeholders are allowed.
- Type consistency: smoke script/test export names use `Phase8Observability` consistently.
- Audit/observability/security: observability is explicitly applicable; audit is not applicable
  because this slice has no runtime mutation behavior.
