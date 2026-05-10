# Slice 27 Phase 2 Admin Release Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Follow `docs/engineering/agent-development-process.md` for TDD, audit/observability checks, spec compliance, code quality review, and final verification.

**Goal:** Produce a repeatable, sanitized Phase 2 admin release-gate evidence package that proves the admin dashboard hardening work is ready for local release sign-off.

**Architecture:** Add a deterministic smoke/evidence script that inspects committed source, tests, docs, and generated OpenAPI artifacts for Phase 2 admin release criteria. Add Docusaurus validation documentation and a committed evidence template, then update tracking docs to make Phase 2 release-gate status explicit.

**Tech Stack:** Node.js ESM smoke scripts, `node:test`, TypeScript workspace scripts, Docusaurus Markdown docs, existing generated OpenAPI docs.

---

## Scope

This slice does not add new runtime admin behavior. It creates a release gate that proves Slices 21-26 are documented, tested, RBAC-gated, audit/masking-aware, and ready for local Phase 2 sign-off.

The release gate is intentionally safe to run locally without live provider credentials. It must not print or persist provider tokens, refresh tokens, auth codes, cookies, callback state, raw provider response bodies, database URLs, Redis URLs, endpoint URLs with query strings, or raw user identifiers.

## Files

- Create: `scripts/smoke/phase-2-admin-release-report.mjs`
- Create: `scripts/smoke/phase-2-admin-release-report.test.mjs`
- Create: `docs/templates/phase-2-admin-release-evidence.md`
- Create: `apps/docs/docs/validation/phase-2-admin-release-gate.md`
- Modify: `package.json`
- Modify: `apps/docs/sidebars.ts`
- Modify: `apps/docs/docs/validation/overview.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md`

## Task 1: Phase 2 Admin Release Evidence Script

**Files:**
- Create: `scripts/smoke/phase-2-admin-release-report.mjs`
- Create: `scripts/smoke/phase-2-admin-release-report.test.mjs`
- Modify: `package.json`

- [ ] **Step 1: Write failing tests for sanitized report generation**

Create `scripts/smoke/phase-2-admin-release-report.test.mjs` with tests that import the not-yet-created module:

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertNoSensitivePhase2AdminEvidence,
  buildPhase2AdminReleaseReport,
  formatSafePhase2AdminReleaseError,
  runPhase2AdminReleaseReport,
} from './phase-2-admin-release-report.mjs';

test('builds a sanitized phase 2 admin release report with RBAC matrix evidence', () => {
  const report = buildPhase2AdminReleaseReport({
    now: () => new Date('2026-05-10T12:00:00.000Z'),
    releaseChecks: [
      { id: 'admin_portal_separate', label: 'Admin portal separation', status: 'pass', evidence: 'Admin routes use /admin path group' },
      { id: 'server_rbac', label: 'Server-side RBAC', status: 'pass', evidence: 'Admin API tests cover role gates' },
    ],
    rbacMatrix: [
      { role: 'pine_admin', readRegistry: 'allow', mutateRegistry: 'allow', viewSecurity: 'allow' },
      { role: 'pine_security_admin', readRegistry: 'allow', mutateRegistry: 'deny', viewSecurity: 'allow' },
      { role: 'pine_readonly_admin', readRegistry: 'allow', mutateRegistry: 'deny', viewSecurity: 'deny' },
      { role: 'end_user', readRegistry: 'deny', mutateRegistry: 'deny', viewSecurity: 'deny' },
    ],
    commandChecks: [
      { id: 'admin_route_test', label: 'pnpm --filter @pine-connect/api test -- admin-route.test.ts', status: 'pass', evidence: 'Admin route tests passed' },
    ],
  });

  assert.equal(report.generatedAt, '2026-05-10T12:00:00.000Z');
  assert.equal(report.status, 'pass');
  assert.equal(report.commandStatus, 'pass');
  assert.match(report.markdown, /# Phase 2 Admin Release Evidence/u);
  assert.match(report.markdown, /Phase 2 admin release status: pass/u);
  assert.match(report.markdown, /\| pine_admin \| allow \| allow \| allow \|/u);
  assert.match(report.markdown, /\| end_user \| deny \| deny \| deny \|/u);
  assert.match(report.markdown, /Admin route tests passed/u);
  assert.doesNotThrow(() => assertNoSensitivePhase2AdminEvidence(report));
});

test('defaults command evidence to pending when caller has not supplied local command results', () => {
  const report = buildPhase2AdminReleaseReport({
    now: () => new Date('2026-05-10T12:00:00.000Z'),
    releaseChecks: [
      { id: 'admin_docs', label: 'Admin docs', status: 'pass', evidence: 'Docs exist' },
    ],
    rbacMatrix: [
      { role: 'pine_admin', readRegistry: 'allow', mutateRegistry: 'allow', viewSecurity: 'allow' },
    ],
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.commandStatus, 'pending');
  assert.match(report.markdown, /Phase 2 admin command evidence status: pending/u);
  assert.match(report.markdown, /pnpm --filter @pine-connect\/api test -- admin-route.test.ts openapi-generation.test.ts/u);
});

test('rejects sensitive evidence before markdown is returned', () => {
  assert.throws(
    () =>
      buildPhase2AdminReleaseReport({
        releaseChecks: [
          {
            id: 'unsafe',
            label: 'Unsafe evidence',
            status: 'pass',
            evidence: 'provider response body with token=raw',
          },
        ],
        rbacMatrix: [
          { role: 'pine_admin', readRegistry: 'allow', mutateRegistry: 'allow', viewSecurity: 'allow' },
        ],
      }),
    /sensitive phase 2 admin release evidence/i,
  );
});

test('formats unsafe errors without echoing secret-bearing text', () => {
  assert.equal(
    formatSafePhase2AdminReleaseError(
      new Error('failed with postgres://user:pass@example/db and callback state=raw'),
    ),
    'Phase 2 admin release validation failed. Check local source, docs, and generated API artifacts.',
  );
});

test('runner writes a sanitized evidence file from committed artifacts', async () => {
  const files = new Map([
    ['apps/api/src/routes/admin-route.ts', '/admin/session /admin/registry/summary /admin/audit-events /admin/operations/summary /admin/providers /admin/tools/:toolId/status admin_registry_mutation_denied'],
    ['apps/api/src/__tests__/admin-route.test.ts', 'pine_admin pine_security_admin pine_readonly_admin end_user admin_registry_mutation_denied provider response body'],
    ['apps/api/src/__tests__/openapi-generation.test.ts', '/admin/session /admin/audit-events /admin/operations/summary /admin/tools/{toolId}/status'],
    ['apps/docs/docs/operations/admin-dashboard.md', 'Slice 21 Slice 22 Slice 23 Slice 24 Slice 25 Slice 26 Masking boundary'],
    ['docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md', 'Phase 2 Release Criteria Slice 27'],
    ['docs/product/2026-05-05-pine-connect-phase-tracker.md', 'Complete Slice 21 Complete Slice 22 Complete Slice 23 Complete Slice 24 Complete Slice 25 Complete Slice 26'],
    ['apps/docs/docs/api-reference/generated/read-current-admin-session-and-capabilities.api.mdx', 'GET /admin/session'],
    ['apps/docs/docs/api-reference/generated/list-masked-audit-events-for-admin-security-views.api.mdx', 'GET /admin/audit-events'],
    ['apps/docs/docs/api-reference/generated/read-safe-operations-health-summary-for-admin-views.api.mdx', 'GET /admin/operations/summary'],
  ]);
  let writtenMarkdown = '';

  const report = await runPhase2AdminReleaseReport({
    sourceRoot: '/repo',
    env: {
      PHASE2_ADMIN_COMMAND_CHECKS_JSON: JSON.stringify([
        { id: 'admin_route_test', label: 'pnpm --filter @pine-connect/api test -- admin-route.test.ts', status: 'pass', evidence: 'Admin tests passed' },
      ]),
    },
    fileSystem: {
      mkdir: async () => undefined,
      writeFile: async (_outputPath, contents) => {
        writtenMarkdown = contents;
      },
      readFile: async (filePath) => {
        const relativePath = filePath.replace('/repo/', '');
        if (!files.has(relativePath)) {
          throw new Error(`missing ${relativePath}`);
        }
        return files.get(relativePath);
      },
    },
    logger: { log: () => undefined },
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.commandStatus, 'pass');
  assert.match(writtenMarkdown, /Phase 2 admin release status: pass/u);
  assert.match(writtenMarkdown, /Admin tests passed/u);
});
```

- [ ] **Step 2: Run tests and confirm the module is missing**

Run:

```bash
node --test scripts/smoke/phase-2-admin-release-report.test.mjs
```

Expected: fails because `phase-2-admin-release-report.mjs` does not exist or exports are missing.

- [ ] **Step 3: Implement the evidence builder and artifact runner**

Create `scripts/smoke/phase-2-admin-release-report.mjs` with these exported functions:

```js
export function buildPhase2AdminReleaseReport({ now = () => new Date(), releaseChecks, rbacMatrix, commandChecks = defaultPhase2AdminCommandChecks }) {}
export function assertNoSensitivePhase2AdminEvidence(report) {}
export function formatSafePhase2AdminReleaseError(error) {}
export async function runPhase2AdminReleaseReport({ env = process.env, fileSystem = fs, logger = console, sourceRoot = process.cwd(), outputPath = 'docs/templates/phase-2-admin-release-evidence.md', commandChecks = parseCommandChecksFromEnv(env) } = {}) {}
```

Implementation requirements:

- Normalize all checks and RBAC rows with explicit type validation.
- Default command checks must include:
  - `pnpm --filter @pine-connect/api test -- admin-route.test.ts openapi-generation.test.ts`
  - `pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx`
  - `pnpm --filter @pine-connect/docs build`
  - `pnpm typecheck`
- `runPhase2AdminReleaseReport` must read committed artifacts and create release checks for:
  - Admin route separation and route registration.
  - Server-side RBAC tests for `pine_admin`, `pine_security_admin`, `pine_readonly_admin`, and `end_user`.
  - Read-only admin mutation denial evidence.
  - Generated OpenAPI admin docs for session, audit events, and operations summary.
  - Admin operations documentation.
  - Phase tracker completion for Slices 21-26.
  - Phase 2 product release criteria and Slice 27 definition.
- Markdown must include:
  - Overall status.
  - Command evidence status.
  - RBAC matrix.
  - Release criteria evidence table.
  - Command evidence table.
  - Audit and masking evidence statement.
  - Sensitive evidence prohibition statement.
- Sensitive evidence validation must reject rendered text containing tokens, cookies, auth codes, callback state, provider response bodies, database URLs, Redis URLs, credentials-in-URLs, `user_id=`, `tenant_id=`, `account_id=`, `client_id=`, or raw bearer values.

- [ ] **Step 4: Add the root smoke script**

Modify `package.json`:

```json
"smoke:phase2:admin-release": "node scripts/smoke/phase-2-admin-release-report.mjs"
```

Place it near the existing `smoke:phase1:local-evidence` script.

- [ ] **Step 5: Run focused tests**

Run:

```bash
node --test scripts/smoke/phase-2-admin-release-report.test.mjs
pnpm smoke:phase2:admin-release
```

Expected: both pass, and `docs/templates/phase-2-admin-release-evidence.md` is written without sensitive values.

- [ ] **Step 6: Commit Task 1**

Run:

```bash
git add package.json scripts/smoke/phase-2-admin-release-report.mjs scripts/smoke/phase-2-admin-release-report.test.mjs docs/templates/phase-2-admin-release-evidence.md
git commit -m "feat: add phase 2 admin release evidence"
```

## Task 2: Docusaurus Phase 2 Release Gate Documentation

**Files:**
- Create: `apps/docs/docs/validation/phase-2-admin-release-gate.md`
- Modify: `apps/docs/sidebars.ts`
- Modify: `apps/docs/docs/validation/overview.md`

- [ ] **Step 1: Add the release-gate page**

Create `apps/docs/docs/validation/phase-2-admin-release-gate.md` with:

```md
---
title: Phase 2 Admin Release Gate
---

Phase 2 can be locally release-gated when the admin dashboard hardening checks below pass.

## Codex-Owned Admin Checks

- Admin portal routes are separate from the customer portal.
- Admin API access is enforced server-side.
- `end_user` cannot access admin APIs or admin pages.
- `pine_readonly_admin` can read admin views but cannot mutate registry objects.
- `pine_admin` can manage provider, MCP server, endpoint, and tool metadata.
- Tool discovery and metadata review workflows exist.
- Provider, MCP server, endpoint, and tool status controls affect runtime routing policy.
- Admin mutations write safe audit events.
- Audit and operations views return masked read models.
- Generated OpenAPI docs include admin session, registry, audit, operations, and mutation endpoints.

## Commands

```bash
pnpm smoke:phase2:admin-release
pnpm --filter @pine-connect/api test -- admin-route.test.ts openapi-generation.test.ts
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx
pnpm --filter @pine-connect/docs build
pnpm typecheck
```

The evidence command writes `docs/templates/phase-2-admin-release-evidence.md`.

Command rows default to `pending`; after running the remaining commands, regenerate the evidence with `PHASE2_ADMIN_COMMAND_CHECKS_JSON` set to sanitized command summaries.

## RBAC Matrix

| Role | Registry read | Registry mutation | Security/audit view |
| --- | --- | --- | --- |
| `pine_admin` | allow | allow | allow |
| `pine_security_admin` | allow | deny | allow |
| `pine_readonly_admin` | allow | deny | deny |
| `end_user` | deny | deny | deny |

## Masking Boundary

Never include provider tokens, refresh tokens, auth codes, cookies, callback state, raw provider response bodies, endpoint URLs with query strings, database URLs, Redis URLs, unmasked user identifiers, or screenshots that reveal sensitive runtime material in release evidence.

## Status Rule

- **Phase 2 locally release-gated:** release checks pass and command evidence rows are sanitized.
- **Production-ready:** local gate plus deployment-specific Keycloak role mapping, database migration verification, audit sink configuration, log redaction verification, and environment-specific admin access checks.
```

- [ ] **Step 2: Add the page to the Validation sidebar**

Modify `apps/docs/sidebars.ts` so `validation/phase-2-admin-release-gate` appears after `validation/phase-1-release-gate`.

- [ ] **Step 3: Link the page from the Validation overview**

Modify `apps/docs/docs/validation/overview.md`:

- Add a hero action for `/validation/phase-2-admin-release-gate`.
- Add a card titled `Phase 2 admin release gate`.
- Add a short section explaining that Phase 2 admin validation focuses on admin RBAC, registry management, audit masking, operations summaries, OpenAPI docs, and release evidence.

- [ ] **Step 4: Build docs**

Run:

```bash
pnpm --filter @pine-connect/docs build
```

Expected: Docusaurus build succeeds. Existing non-blocking Docusaurus warnings may remain, but the new page must resolve.

- [ ] **Step 5: Commit Task 2**

Run:

```bash
git add apps/docs/docs/validation/phase-2-admin-release-gate.md apps/docs/sidebars.ts apps/docs/docs/validation/overview.md
git commit -m "docs: add phase 2 admin release gate"
```

## Task 3: Product Tracker And Release Status Reconciliation

**Files:**
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md`

- [ ] **Step 1: Update the phase tracker for Slice 27**

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, add:

```md
- [x] Create Slice 27 Phase 2 Admin Release Gate implementation plan.
- [x] Complete Slice 27 Phase 2 Admin Release Gate. Slice 27 added a sanitized admin release evidence command, RBAC matrix evidence, audit/masking evidence, validation docs, and a release-gate evidence template for Phase 2 local sign-off.
```

Place it after the Slice 26 completion entry.

- [ ] **Step 2: Update the Phase 2 product doc with the release-gate command**

In `docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md`, under `Slice 27: Phase 2 Admin Release Gate`, add:

```md
Implementation note: Slice 27 is validated through `pnpm smoke:phase2:admin-release`, which writes sanitized evidence to `docs/templates/phase-2-admin-release-evidence.md` and links the release-gate runbook at `apps/docs/docs/validation/phase-2-admin-release-gate.md`.
```

Under `Phase 2 Release Criteria`, add:

```md
Release evidence is tracked in `docs/templates/phase-2-admin-release-evidence.md`. Command evidence rows must contain short sanitized summaries, never raw command output.
```

- [ ] **Step 3: Commit Task 3**

Run:

```bash
git add docs/product/2026-05-05-pine-connect-phase-tracker.md docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md
git commit -m "docs: record phase 2 admin release status"
```

## Task 4: Final Verification And Merge Readiness

**Files:**
- No new files unless review fixes are required.

- [ ] **Step 1: Run focused verification**

Run:

```bash
node --test scripts/smoke/phase-2-admin-release-report.test.mjs
pnpm smoke:phase2:admin-release
pnpm --filter @pine-connect/api test -- admin-route.test.ts openapi-generation.test.ts
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx
pnpm --filter @pine-connect/docs build
pnpm typecheck
git diff --check
```

Expected: all commands pass. If a broad command exposes a pre-existing unrelated failure, document it and run the nearest focused replacement.

- [ ] **Step 2: Run spec compliance review**

Confirm the implementation satisfies:

- `docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- This implementation plan.

Required conclusions:

```text
Spec compliance: passed
Audit eligibility: applicable because this slice validates admin audit and masked evidence, but does not add new runtime mutations.
Audit compliance: passed because the evidence command rejects sensitive audit/runtime material and documents masked evidence boundaries.
Observability eligibility: applicable because this slice validates operational release evidence.
Observability compliance: passed because operations summary and admin release evidence are checked through docs/source artifacts and command evidence rows.
```

- [ ] **Step 3: Run code quality review**

Check:

- Script has small focused helpers.
- Tests cover sanitized success, pending commands, unsafe evidence rejection, safe error formatting, and runner artifact inspection.
- Docs do not include secrets or environment-specific sensitive values.
- No new route business logic or UI-only authorization assumptions were introduced.

- [ ] **Step 4: Prepare merge**

Run:

```bash
git status --short --branch
git log --oneline --decorate -5
```

Expected: clean worktree on `slice-27-phase-2-admin-release-gate` with focused commits ready to merge.
