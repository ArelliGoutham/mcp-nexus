# Slice 20 Phase 1 Validation Evidence And Release Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. All workers must also follow `docs/engineering/agent-development-process.md`, including TDD, spec compliance review, audit compliance review, observability compliance review, code-quality review, and final verification.

**Goal:** Produce a sanitized, repeatable Phase 1 validation evidence package that proves the local Pine Connect gateway path and clearly gates live Swiggy validation until approved credentials and callback allow-lists exist.

**Architecture:** Add a small validation-report script that runs only safe local checks and emits sanitized evidence without secrets. Add Docusaurus documentation and templates that separate Codex-owned automated validation from user-owned live Swiggy validation. Update the roadmap/tracker so Phase 1 status is unambiguous: locally validated, live Swiggy pending until approved runtime evidence exists.

**Tech Stack:** Node.js smoke scripts, existing Fastify API runtime, existing local MCP fixture, Docusaurus docs, Markdown evidence templates, Vitest/node test runner.

---

## Ownership Boundary

Codex can run and capture:

- Local API health checks.
- Local web availability checks.
- MCP OAuth metadata checks.
- Local no-auth MCP fixture checks.
- Deterministic `pnpm smoke:local` validation in dev-auth mode.
- Config/router tests proving no-auth MCP is blocked outside local/dev.
- Docs/sidebar/build checks.

The user must run or provide sanitized evidence for:

- Live Swiggy OAuth/OTP login.
- Real Swiggy callback allow-list confirmation.
- Real Swiggy provider connection success.
- Real Swiggy approved tool call through Claude/ChatGPT.
- Real Swiggy denied tool call result.
- Any screenshots, only after masking account identifiers, auth codes, tokens, callback `state`, cookies, and provider response bodies.

## Files

- Create: `scripts/smoke/phase-1-local-validation-report.mjs`
- Create: `scripts/smoke/phase-1-local-validation-report.test.mjs`
- Create: `docs/templates/phase-1-local-validation-evidence.md`
- Create: `apps/docs/docs/validation/phase-1-release-gate.md`
- Modify: `package.json`
- Modify: `apps/docs/sidebars.ts`
- Modify: `apps/docs/docs/validation/overview.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`

## Task 1: Sanitized Local Validation Report Script

**Files:**

- Create: `scripts/smoke/phase-1-local-validation-report.mjs`
- Create: `scripts/smoke/phase-1-local-validation-report.test.mjs`
- Modify: `package.json`

- [ ] **Step 1: Write failing tests for sanitization and report shape**

Create `scripts/smoke/phase-1-local-validation-report.test.mjs`:

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertNoSensitiveEvidence,
  buildPhase1LocalValidationReport,
} from './phase-1-local-validation-report.mjs';

test('builds a sanitized phase 1 local validation report', () => {
  const report = buildPhase1LocalValidationReport({
    now: () => new Date('2026-05-10T10:00:00.000Z'),
    checks: [
      { id: 'api_health', label: 'API health', status: 'pass', evidence: 'HTTP 200' },
      { id: 'web_connectors', label: 'Web connectors', status: 'pass', evidence: 'HTTP 200' },
      { id: 'local_smoke', label: 'Local MCP smoke', status: 'pass', evidence: 'Pine Connect local E2E smoke passed' },
    ],
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.generatedAt, '2026-05-10T10:00:00.000Z');
  assert.equal(report.checks.length, 3);
  assert.match(report.markdown, /# Phase 1 Local Validation Evidence/u);
  assert.match(report.markdown, /Local MCP smoke/u);
  assert.doesNotThrow(() => assertNoSensitiveEvidence(report));
});

test('rejects sensitive evidence text', () => {
  const report = buildPhase1LocalValidationReport({
    now: () => new Date('2026-05-10T10:00:00.000Z'),
    checks: [
      {
        id: 'bad',
        label: 'Bad evidence',
        status: 'pass',
        evidence: 'authorization code raw-code-value',
      },
    ],
  });

  assert.throws(() => assertNoSensitiveEvidence(report), /sensitive evidence/i);
});
```

- [ ] **Step 2: Run tests and verify they fail**

Run:

```bash
node --test scripts/smoke/phase-1-local-validation-report.test.mjs
```

Expected: fail because `scripts/smoke/phase-1-local-validation-report.mjs` does not exist.

- [ ] **Step 3: Implement report builder and CLI**

Create `scripts/smoke/phase-1-local-validation-report.mjs`:

```js
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const sensitiveEvidencePattern =
  /authorization|bearer|cookie|token|secret|ciphertext|refresh|access[_ -]?token|auth[_ -]?code|callback state|session=/iu;

export function buildPhase1LocalValidationReport({ now = () => new Date(), checks }) {
  const status = checks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const generatedAt = now().toISOString();
  const markdown = [
    '# Phase 1 Local Validation Evidence',
    '',
    `Generated at: ${generatedAt}`,
    `Overall status: ${status}`,
    '',
    '| Check | Status | Evidence |',
    '| --- | --- | --- |',
    ...checks.map((check) => `| ${check.label} | ${check.status} | ${check.evidence} |`),
    '',
    'Live Swiggy status: pending approved credentials, OTP flow, callback allow-list, and sanitized runtime evidence.',
    '',
  ].join('\n');

  return { generatedAt, status, checks, markdown };
}

export function assertNoSensitiveEvidence(report) {
  const serialized = JSON.stringify(report);
  if (sensitiveEvidencePattern.test(serialized)) {
    throw new Error('Sensitive evidence text detected. Remove tokens, cookies, auth codes, secrets, and session values.');
  }
}

async function checkHttpOk(fetchImpl, url, label) {
  const response = await fetchImpl(url, { method: 'GET' });
  return {
    id: label.toLowerCase().replace(/[^a-z0-9]+/gu, '_'),
    label,
    status: response.ok ? 'pass' : 'blocked',
    evidence: `HTTP ${response.status}`,
  };
}

export async function runPhase1LocalValidationReport({
  env = process.env,
  fetchImpl = globalThis.fetch,
  logger = console,
  outputPath = 'docs/templates/phase-1-local-validation-evidence.md',
} = {}) {
  const apiBaseUrl = env.API_PUBLIC_URL ?? 'http://localhost:4000';
  const appBaseUrl = env.APP_BASE_URL ?? 'http://localhost:3000';

  const checks = [
    await checkHttpOk(fetchImpl, `${apiBaseUrl}/health`, 'API health'),
    await checkHttpOk(fetchImpl, `${appBaseUrl}/connectors`, 'Customer portal connectors'),
    await checkHttpOk(fetchImpl, `${apiBaseUrl}/.well-known/oauth-authorization-server`, 'MCP OAuth authorization metadata'),
    await checkHttpOk(fetchImpl, `${apiBaseUrl}/.well-known/oauth-protected-resource/mcp`, 'MCP protected resource metadata'),
  ];

  const report = buildPhase1LocalValidationReport({ checks });
  assertNoSensitiveEvidence(report);
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, report.markdown);
  logger.log(`Phase 1 local validation evidence written to ${outputPath}`);
  return report;
}

function isCliEntrypoint() {
  return (
    process.argv[1] !== undefined &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
  );
}

if (isCliEntrypoint()) {
  runPhase1LocalValidationReport().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
```

- [ ] **Step 4: Add root script**

Modify `package.json` scripts:

```json
"smoke:phase1:local-evidence": "node scripts/smoke/phase-1-local-validation-report.mjs"
```

- [ ] **Step 5: Verify tests pass**

Run:

```bash
node --test scripts/smoke/phase-1-local-validation-report.test.mjs
```

Expected: pass.

## Task 2: Evidence Templates And Release Gate Docs

**Files:**

- Create: `docs/templates/phase-1-local-validation-evidence.md`
- Create: `apps/docs/docs/validation/phase-1-release-gate.md`
- Modify: `apps/docs/docs/validation/overview.md`
- Modify: `apps/docs/sidebars.ts`

- [ ] **Step 1: Create local evidence template**

Create `docs/templates/phase-1-local-validation-evidence.md`:

```md
# Phase 1 Local Validation Evidence

Generated at: pending
Overall status: pending

| Check | Status | Evidence |
| --- | --- | --- |
| API health | pending | Run `pnpm smoke:phase1:local-evidence` |
| Customer portal connectors | pending | Run `pnpm smoke:phase1:local-evidence` |
| MCP OAuth authorization metadata | pending | Run `pnpm smoke:phase1:local-evidence` |
| MCP protected resource metadata | pending | Run `pnpm smoke:phase1:local-evidence` |
| Local MCP routing smoke | pending | Run `pnpm smoke:local` in dev-auth mode |
| Production no-auth block | pending | Run config and router tests |

Live Swiggy status: pending approved credentials, OTP flow, callback allow-list, and sanitized runtime evidence.

Do not paste tokens, cookies, callback `state`, auth codes, provider response bodies, ciphertext, database URLs, Redis URLs, or screenshots containing account identifiers into this file.
```

- [ ] **Step 2: Create Docusaurus release gate page**

Create `apps/docs/docs/validation/phase-1-release-gate.md`:

```md
---
title: Phase 1 Release Gate
---

Phase 1 can be called locally validated when all local checks below pass.
Live Swiggy validation remains a separate approved-environment gate.

## Codex-Owned Local Checks

- API health responds on the configured local API URL.
- Customer portal connectors page responds on the configured local web URL.
- MCP OAuth authorization metadata responds.
- MCP protected resource metadata responds.
- Local MCP fixture route validates approved and denied tool calls.
- Production no-auth guards pass through config and router tests.
- Evidence output contains no auth codes, OAuth state, cookies, MCP tokens, provider tokens, provider response bodies, ciphertext, database URLs, or Redis URLs.

## User-Owned Live Swiggy Checks

- Swiggy OAuth credentials are available only through the approved environment.
- Swiggy callback allow-list includes the Pine Connect provider callback URL.
- Swiggy OTP/provider challenge is completed by the operator.
- One approved low-risk Swiggy tool call succeeds through Pine Connect.
- One unapproved Swiggy tool call is blocked before provider execution.
- Sanitized evidence is captured without account identifiers, tokens, cookies, auth codes, callback state, or provider response bodies.

## Commands

```bash
set -a; . ./.env; set +a; pnpm smoke:phase1:local-evidence
set -a; . ./.env; set +a; pnpm smoke:local
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/router test -- src/__tests__/runtime-policy-service.test.ts
```

## Status Rule

- **Local demo-ready:** all Codex-owned local checks pass.
- **Swiggy live-ready:** `pnpm smoke:swiggy:preflight` passes and the operator has approved Swiggy credentials and callback allow-list confirmation.
- **Phase 1 fully complete:** local demo-ready plus sanitized live Swiggy allow/deny evidence.
```

- [ ] **Step 3: Add docs navigation**

Modify `apps/docs/sidebars.ts` so the Validation section includes:

```ts
'validation/phase-1-release-gate',
```

Place it after `validation/overview`.

- [ ] **Step 4: Link from validation overview**

Modify `apps/docs/docs/validation/overview.md` to include:

```md
## Phase 1 Release Gate

Use the [Phase 1 Release Gate](./phase-1-release-gate.md) to separate automated local evidence from user-owned live Swiggy evidence.
```

- [ ] **Step 5: Verify docs checks**

Run:

```bash
pnpm --filter @pine-connect/docs typecheck
pnpm --filter @pine-connect/docs build
```

Expected: pass.

## Task 3: Roadmap And Tracker Reconciliation

**Files:**

- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`

- [ ] **Step 1: Add Slice 20 to roadmap**

Modify `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md` after Slice 19:

```md
### Slice 20: Phase 1 Validation Evidence And Release Gate

Goal: Capture sanitized local validation evidence and define the final live Swiggy release gate.

Deliverables:

- Sanitized local validation evidence report command.
- Phase 1 local evidence template.
- Docusaurus release gate page.
- Roadmap/tracker status split between local validation and live Swiggy validation.

Verification:

- Local evidence command writes no sensitive values.
- Local MCP smoke passes.
- Production no-auth block tests pass.
- Docs build passes.
- Live Swiggy remains pending until approved runtime evidence exists.
```

Add to the build order:

```md
- [ ] Slice 20: Phase 1 Validation Evidence And Release Gate
```

Update the active focus:

```md
The current Phase 1 execution focus is Slice 20: capture sanitized local validation evidence, keep live Swiggy validation credential-gated, and define the release gate before Phase 2 admin-dashboard work starts.
```

- [ ] **Step 2: Update phase tracker**

Modify `docs/product/2026-05-05-pine-connect-phase-tracker.md` active tracker:

```md
- Slice 20 captures local validation evidence and defines the final Phase 1 release gate. Local validation can be completed by Codex automation. Live Swiggy validation remains user/operator-owned because it requires approved Swiggy credentials, OTP/provider challenge completion, callback allow-list confirmation, and sanitized runtime evidence.
```

- [ ] **Step 3: Verify docs text has no sensitive placeholders**

Run:

```bash
rg -n "access_token|refresh_token|authorization code|callback state|cookie|secret" docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md apps/docs/docs/validation/phase-1-release-gate.md docs/templates/phase-1-local-validation-evidence.md
```

Expected: only policy/prohibition text appears, not values.

## Task 4: Local Validation Execution

**Files:**

- Generated/modify: `docs/templates/phase-1-local-validation-evidence.md`

- [ ] **Step 1: Confirm local services**

Run:

```bash
curl -fsS http://localhost:4000/health
curl -I -s http://localhost:3000/connectors | sed -n '1p'
curl -fsS http://localhost:4000/.well-known/oauth-authorization-server
curl -fsS http://localhost:4000/.well-known/oauth-protected-resource/mcp
```

Expected: API health is `ok`, web returns `HTTP/1.1 200 OK`, metadata endpoints return JSON.

- [ ] **Step 2: Run local evidence command**

Run:

```bash
set -a; . ./.env; set +a; pnpm smoke:phase1:local-evidence
```

Expected:

```text
Phase 1 local validation evidence written to docs/templates/phase-1-local-validation-evidence.md
```

- [ ] **Step 3: Run local MCP smoke**

If the API is in Keycloak mode, start a temporary dev-auth API on port `4010`:

```bash
set -a; . ./.env; set +a; API_PORT=4010 API_PUBLIC_URL=http://localhost:4010 MCP_PUBLIC_URL=http://localhost:4010/mcp AUTH_MODE=dev NEXT_PUBLIC_AUTH_MODE=dev pnpm dev:api
```

In another terminal:

```bash
set -a; . ./.env; set +a; API_PUBLIC_URL=http://localhost:4010 MCP_PUBLIC_URL=http://localhost:4010/mcp AUTH_MODE=dev NEXT_PUBLIC_AUTH_MODE=dev pnpm smoke:local
```

Expected:

```text
Pine Connect local E2E smoke passed
```

Stop the temporary `4010` API after this check.

- [ ] **Step 4: Run production no-auth block checks**

Run:

```bash
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/router test -- src/__tests__/runtime-policy-service.test.ts
```

Expected: both pass.

- [ ] **Step 5: Final verification**

Run:

```bash
node --test scripts/smoke/phase-1-local-validation-report.test.mjs
pnpm --filter @pine-connect/docs build
git diff --check
```

Expected: all pass.

## Task 5: Commit

**Files:**

- All files changed by Tasks 1-4.

- [ ] **Step 1: Review status**

Run:

```bash
git status --short
git diff --stat
```

Expected: only Slice 20 report/docs/tracker files changed.

- [ ] **Step 2: Commit**

Run:

```bash
git add scripts/smoke/phase-1-local-validation-report.mjs scripts/smoke/phase-1-local-validation-report.test.mjs package.json docs/templates/phase-1-local-validation-evidence.md apps/docs/docs/validation/phase-1-release-gate.md apps/docs/docs/validation/overview.md apps/docs/sidebars.ts docs/product/2026-05-05-pine-connect-phase-tracker.md docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md docs/superpowers/plans/2026-05-10-slice-20-phase-1-validation-evidence-release-gate.md
git commit -m "docs: add phase 1 validation release gate plan"
```

Expected: commit succeeds.

## Self-Review

- Spec coverage: The plan covers local automated validation, live Swiggy user/operator boundary, evidence masking, docs, roadmap, and release gate status.
- Placeholder scan: No `TBD`, `TODO`, or implementation-later placeholders are used.
- Audit/observability eligibility: This slice does not add runtime audit events. It does add evidence masking checks and must verify no sensitive values are emitted.
- Local validation responsibility: Codex can execute the local automated checks.
- Live Swiggy responsibility: User/operator must execute live OAuth/OTP validation and provide sanitized evidence because Codex must not handle provider OTPs or secrets.
