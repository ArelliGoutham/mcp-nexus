# Slice 13 Live Swiggy Validation Harness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. All workers must also follow `docs/engineering/agent-development-process.md`, including TDD, spec compliance review, audit compliance review, observability compliance review, code-quality review, and final verification.

**Goal:** Add an evidence-safe live Swiggy validation preflight and report harness without committing real Swiggy credentials or marking live validation complete before approved evidence exists.

**Architecture:** Keep live Swiggy execution credential-gated. The new smoke script validates that the target environment has the required safe metadata, secret-presence checks, callback allow-list confirmation, active endpoint confirmation, audit/logging controls, and key production guardrails before an operator starts the manual live Swiggy OAuth and MCP call checklist. The script prints only sanitized pass/fail evidence and rejects sensitive values.

**Tech Stack:** Node.js smoke scripts, `node:test`, existing pnpm workspace scripts, Docusaurus validation docs, current Pine Connect config conventions.

---

## Baseline Evidence

Start from `main` after Slice 12:

```text
2367d68 test: add demo readiness validation
```

Baseline checks before implementation:

```bash
git status --short
node --test scripts/smoke/*.test.mjs
pnpm --filter @pine-connect/docs typecheck
git diff --check
```

Expected baseline:

- Worktree has no unrelated user changes.
- Existing smoke tests pass.
- Docs typecheck exits 0.
- Whitespace check exits 0.

## Product Boundary

This slice prepares and validates prerequisites for live Swiggy execution. It does not:

- Add real Swiggy credentials.
- Commit real provider secrets, auth codes, access tokens, refresh tokens, cookies, callback state, raw provider responses, or account identifiers.
- Execute Swiggy OAuth automatically.
- Call live Swiggy MCP tools automatically.
- Mark the Phase 1 live Swiggy validation checkbox complete without sanitized evidence from an approved target environment.
- Change provider token vault behavior, runtime routing policy, or external MCP call semantics.

## Files

- Create: `scripts/smoke/swiggy-live-validation-report.mjs`
- Create: `scripts/smoke/swiggy-live-validation-report.test.mjs`
- Modify: `package.json`
- Modify: `apps/docs/docs/validation/slice-11b-runbook.md`
- Modify: `apps/docs/docs/validation/demo-readiness.md`
- Modify: `docs/templates/swiggy-live-validation-evidence.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`
- Modify: this plan file

## Task 1: Swiggy Preflight Report Script

**Files:**

- Create: `scripts/smoke/swiggy-live-validation-report.mjs`
- Create: `scripts/smoke/swiggy-live-validation-report.test.mjs`
- Modify: `package.json`

- [x] **Step 1: Write failing tests for blocked preflight**

Create `scripts/smoke/swiggy-live-validation-report.test.mjs` with a test proving missing prerequisites produce a blocked report without leaking sensitive values:

```js
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('Swiggy live preflight blocks when required prerequisites are missing', async () => {
  const module = await import(`./swiggy-live-validation-report.mjs?blocked=${Date.now()}`);

  const preflight = module.buildSwiggyLivePreflight({
    PINE_ENV: 'uat',
    API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
    APP_BASE_URL: 'https://app.uat.pineconnect.example',
    AUTH_MODE: 'keycloak',
    AUDIT_ENABLED: 'true',
    LOGGING_ENABLED: 'true',
    TOKEN_ENCRYPTION_MODE: 'kms',
    SWIGGY_OAUTH_CLIENT_SECRET: 'super-secret-value',
  });

  assert.equal(preflight.status, 'blocked');
  assert.equal(
    preflight.checks.some((check) => check.id === 'swiggy_provider_slug'),
    true,
  );
  assert.equal(
    preflight.checks.some((check) => check.id === 'swiggy_client_id_present'),
    true,
  );
  assert.equal(
    preflight.checks.some((check) => check.id === 'swiggy_callback_allowlist'),
    true,
  );

  const report = module.formatSwiggyLivePreflightReport(preflight);
  assert.match(report, /Pine Connect Swiggy Live Validation Preflight/u);
  assert.match(report, /BLOCKED/u);
  assert.equal(report.includes('super-secret-value'), false);
  assert.equal(report.includes('SWIGGY_OAUTH_CLIENT_SECRET'), false);
});
```

- [x] **Step 2: Run the failing test**

Run:

```bash
node --test scripts/smoke/swiggy-live-validation-report.test.mjs
```

Expected: fail because `scripts/smoke/swiggy-live-validation-report.mjs` does not exist.

- [x] **Step 3: Write failing tests for ready preflight and masking**

Extend `scripts/smoke/swiggy-live-validation-report.test.mjs`:

```js
test('Swiggy live preflight passes only with safe metadata and explicit confirmations', async () => {
  const module = await import(`./swiggy-live-validation-report.mjs?ready=${Date.now()}`);

  const preflight = module.buildSwiggyLivePreflight({
    PINE_ENV: 'uat',
    API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
    APP_BASE_URL: 'https://app.uat.pineconnect.example',
    AUTH_MODE: 'keycloak',
    AUDIT_ENABLED: 'true',
    LOGGING_ENABLED: 'true',
    ALLOW_NO_AUTH_MCP: 'false',
    TOKEN_ENCRYPTION_MODE: 'kms',
    SWIGGY_PROVIDER_SLUG: 'swiggy',
    SWIGGY_MCP_SERVER_SLUG: 'instamart',
    SWIGGY_APPROVED_TOOL_WIRE_NAME: 'swiggy_instamart__search_products',
    SWIGGY_BLOCKED_TOOL_WIRE_NAME: 'swiggy_instamart__place_order',
    SWIGGY_VALIDATION_OPERATOR: 'qa-operator',
    SWIGGY_OAUTH_CLIENT_ID: 'live-client-id',
    SWIGGY_OAUTH_CLIENT_SECRET: 'live-client-secret',
    SWIGGY_CALLBACK_ALLOWLIST_CONFIRMED: 'true',
    SWIGGY_MCP_ENDPOINT_ACTIVE_CONFIRMED: 'true',
    SWIGGY_LOW_RISK_TOOL_CONFIRMED: 'true',
  });

  assert.equal(preflight.status, 'ready');
  assert.equal(
    preflight.checks.every((check) => check.status === 'pass'),
    true,
  );

  const report = module.formatSwiggyLivePreflightReport(preflight);
  assert.match(report, /READY/u);
  assert.match(report, /swiggy\/instamart/u);
  assert.match(report, /swiggy_instamart__search_products/u);
  assert.equal(report.includes('live-client-id'), false);
  assert.equal(report.includes('live-client-secret'), false);
});

test('Swiggy live preflight report rejects sensitive text', async () => {
  const module = await import(`./swiggy-live-validation-report.mjs?sensitive=${Date.now()}`);

  assert.throws(
    () =>
      module.formatSwiggyLivePreflightReport({
        status: 'ready',
        checks: [{ id: 'bad', label: 'authorization Bearer abc', status: 'pass' }],
        safeMetadata: {},
      }),
    /Swiggy validation report contains sensitive text/u,
  );
});

test('Swiggy live preflight blocks when live runtime guardrails are omitted', async () => {
  const module = await import(`./swiggy-live-validation-report.mjs?guardrails=${Date.now()}`);

  const preflight = module.buildSwiggyLivePreflight({
    PINE_ENV: 'uat',
    API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
    APP_BASE_URL: 'https://app.uat.pineconnect.example',
    AUTH_MODE: 'keycloak',
    AUDIT_ENABLED: 'true',
    TOKEN_ENCRYPTION_MODE: 'kms',
    SWIGGY_PROVIDER_SLUG: 'swiggy',
    SWIGGY_MCP_SERVER_SLUG: 'instamart',
    SWIGGY_APPROVED_TOOL_WIRE_NAME: 'swiggy_instamart__search_products',
    SWIGGY_BLOCKED_TOOL_WIRE_NAME: 'swiggy_instamart__place_order',
    SWIGGY_VALIDATION_OPERATOR: 'qa-operator',
    SWIGGY_OAUTH_CLIENT_ID: 'live-client-id',
    SWIGGY_OAUTH_CLIENT_SECRET: 'live-client-secret',
    SWIGGY_CALLBACK_ALLOWLIST_CONFIRMED: 'true',
    SWIGGY_MCP_ENDPOINT_ACTIVE_CONFIRMED: 'true',
    SWIGGY_LOW_RISK_TOOL_CONFIRMED: 'true',
  });

  assert.equal(preflight.status, 'blocked');
  assert.equal(preflight.checks.find((check) => check.id === 'logging_enabled')?.status, 'fail');
  assert.equal(
    preflight.checks.find((check) => check.id === 'no_auth_mcp_disabled')?.status,
    'fail',
  );
});
```

- [x] **Step 4: Implement the preflight script**

Create `scripts/smoke/swiggy-live-validation-report.mjs` with these exported functions:

```js
export const swiggyPreflightSuccessMessage = 'Pine Connect Swiggy live validation preflight passed';

export function buildSwiggyLivePreflight(env = process.env) {
  const safeMetadata = {
    environment: readSafeValue(env.PINE_ENV),
    apiPublicUrl: readSafeValue(env.API_PUBLIC_URL),
    appBaseUrl: readSafeValue(env.APP_BASE_URL),
    providerSlug: readSafeValue(env.SWIGGY_PROVIDER_SLUG),
    mcpServerSlug: readSafeValue(env.SWIGGY_MCP_SERVER_SLUG),
    approvedToolWireName: readSafeValue(env.SWIGGY_APPROVED_TOOL_WIRE_NAME),
    blockedToolWireName: readSafeValue(env.SWIGGY_BLOCKED_TOOL_WIRE_NAME),
    operator: readSafeValue(env.SWIGGY_VALIDATION_OPERATOR),
  };

  const checks = [
    requiredValue('pine_environment', 'Pine environment is selected', safeMetadata.environment),
    requiredValue(
      'api_public_url',
      'Pine Connect API public URL is configured',
      safeMetadata.apiPublicUrl,
    ),
    requiredValue(
      'app_base_url',
      'Pine Connect web public URL is configured',
      safeMetadata.appBaseUrl,
    ),
    exactValue('auth_mode', 'Pine Connect auth mode is Keycloak', env.AUTH_MODE, 'keycloak'),
    exactValue('audit_enabled', 'Audit is enabled', env.AUDIT_ENABLED, 'true'),
    exactValue('logging_enabled', 'Operational logging is enabled', env.LOGGING_ENABLED, 'true'),
    noAuthMcpDisabledGuard(env),
    encryptionGuard(env),
    requiredValue(
      'swiggy_provider_slug',
      'Swiggy provider slug is configured',
      safeMetadata.providerSlug,
    ),
    requiredValue(
      'swiggy_mcp_server_slug',
      'Swiggy MCP server slug is configured',
      safeMetadata.mcpServerSlug,
    ),
    requiredValue(
      'swiggy_approved_tool',
      'Approved Swiggy tool wire name is selected',
      safeMetadata.approvedToolWireName,
    ),
    requiredValue(
      'swiggy_blocked_tool',
      'Blocked Swiggy tool wire name is selected',
      safeMetadata.blockedToolWireName,
    ),
    requiredValue('swiggy_operator', 'Validation operator is recorded', safeMetadata.operator),
    presenceOnly(
      'swiggy_client_id_present',
      'Swiggy OAuth client ID is present',
      env.SWIGGY_OAUTH_CLIENT_ID,
    ),
    presenceOnly(
      'swiggy_client_secret_present',
      'Swiggy OAuth client secret is present in runtime config',
      env.SWIGGY_OAUTH_CLIENT_SECRET,
    ),
    exactValue(
      'swiggy_callback_allowlist',
      'Swiggy callback allow-list is confirmed',
      env.SWIGGY_CALLBACK_ALLOWLIST_CONFIRMED,
      'true',
    ),
    exactValue(
      'swiggy_endpoint_active',
      'Swiggy MCP endpoint is confirmed active',
      env.SWIGGY_MCP_ENDPOINT_ACTIVE_CONFIRMED,
      'true',
    ),
    exactValue(
      'swiggy_low_risk_tool',
      'Selected approved Swiggy tool is confirmed low-risk',
      env.SWIGGY_LOW_RISK_TOOL_CONFIRMED,
      'true',
    ),
  ];

  return {
    status: checks.every((check) => check.status === 'pass') ? 'ready' : 'blocked',
    checks,
    safeMetadata,
    sensitiveValues: [env.SWIGGY_OAUTH_CLIENT_ID, env.SWIGGY_OAUTH_CLIENT_SECRET],
  };
}
```

Keep helper functions in the same script because this is a focused smoke utility:

- `requiredValue(id, label, value)`
- `presenceOnly(id, label, value)`
- `exactValue(id, label, actual, expected)`
- `noAuthMcpDisabledGuard(env)`
- `encryptionGuard(env)`
- `readSafePublicUrl(value)`
- `formatSwiggyLivePreflightReport(preflight)`
- `assertNoSensitiveSwiggyOutput(value, sensitiveValues = [])`

Formatting rules:

- Print `Pine Connect Swiggy Live Validation Preflight`.
- Print `Status: READY` only when every check passes.
- Print `Status: BLOCKED` otherwise.
- Print safe metadata only for environment, public URLs, provider/MCP slugs, tool wire names, and operator.
- Print public URLs only when they use HTTP(S) and contain no username, password, query string, or fragment.
- Print check labels and status only.
- Do not print environment variable names for sensitive fields.
- Reject output containing `access_token`, `refresh_token`, `authorization`, `bearer `, `cookie`, `client_secret`, `client secret`, `callback state`, `state=`, `code=`, `ciphertext`, or any provided sensitive value.
- Ignore provided sensitive values shorter than 8 characters during report substring scanning to avoid common false positives; those values are still never printed because credential fields are presence-only.

CLI behavior:

```js
if (isCliEntrypoint()) {
  const preflight = buildSwiggyLivePreflight(process.env);
  console.log(formatSwiggyLivePreflightReport(preflight));
  process.exitCode = preflight.status === 'ready' ? 0 : 1;
}
```

- [x] **Step 5: Add package script**

Add to root `package.json`:

```json
"smoke:swiggy:preflight": "node scripts/smoke/swiggy-live-validation-report.mjs"
```

- [x] **Step 6: Verify focused tests**

Run:

```bash
node --test scripts/smoke/swiggy-live-validation-report.test.mjs
```

Expected: pass.

- [x] **Step 7: Verify all smoke tests**

Run:

```bash
node --test scripts/smoke/*.test.mjs
```

Expected: pass.

## Task 2: Swiggy Validation Docs And Evidence Workflow

**Files:**

- Modify: `apps/docs/docs/validation/slice-11b-runbook.md`
- Modify: `apps/docs/docs/validation/demo-readiness.md`
- Modify: `docs/templates/swiggy-live-validation-evidence.md`

- [x] **Step 1: Update Slice 11B runbook**

In `apps/docs/docs/validation/slice-11b-runbook.md`, add a new `Swiggy Preflight Command` subsection before the Swiggy user flow checklist:

````markdown
### Swiggy Preflight Command

Run the preflight before opening a live Swiggy OAuth challenge:

```bash
set -a; . ./.env; set +a; pnpm smoke:swiggy:preflight
```
````

The command exits `0` only when safe metadata, runtime guardrails, secret presence, callback allow-list confirmation, active endpoint confirmation, audit, and logging prerequisites are ready.

Expected ready final line:

```text
Pine Connect Swiggy live validation preflight passed
```

If the command prints `Status: BLOCKED`, do not start live Swiggy OAuth. Fix the listed prerequisite outside the repository, then rerun the preflight.

````

Document these environment variables as operator-provided runtime inputs:

```text
SWIGGY_PROVIDER_SLUG
SWIGGY_MCP_SERVER_SLUG
SWIGGY_APPROVED_TOOL_WIRE_NAME
SWIGGY_BLOCKED_TOOL_WIRE_NAME
SWIGGY_VALIDATION_OPERATOR
SWIGGY_OAUTH_CLIENT_ID
SWIGGY_OAUTH_CLIENT_SECRET
SWIGGY_CALLBACK_ALLOWLIST_CONFIRMED
SWIGGY_MCP_ENDPOINT_ACTIVE_CONFIRMED
SWIGGY_LOW_RISK_TOOL_CONFIRMED
````

Add a note that only presence of client ID and secret is reported; values must never be pasted into docs, logs, screenshots, or evidence notes.

- [x] **Step 2: Update demo readiness docs**

In `apps/docs/docs/validation/demo-readiness.md`, add a short section after `Evidence Rules`:

```markdown
## Live Swiggy Boundary

The local demo command proves Pine Connect routing and policy behavior with the local MCP fixture. It does not prove live Swiggy. Before any live Swiggy run, execute `pnpm smoke:swiggy:preflight` in the approved target environment and store only sanitized evidence.
```

- [x] **Step 3: Update evidence template**

In `docs/templates/swiggy-live-validation-evidence.md`, add:

```markdown
## Preflight Result

- [ ] `pnpm smoke:swiggy:preflight` completed with `Status: READY`.
- [ ] The preflight output did not include credentials, tokens, auth codes, cookies, callback state, deep-link sessions, account identifiers, raw provider responses, database URLs, Redis URLs, or ciphertext.
```

- [x] **Step 4: Verify docs typecheck**

Run:

```bash
pnpm --filter @pine-connect/docs typecheck
```

Expected: pass.

## Task 3: Tracker And Roadmap Reconciliation

**Files:**

- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`
- Modify: `docs/superpowers/plans/2026-05-09-slice-13-live-swiggy-validation-harness.md`

- [x] **Step 1: Update phase tracker**

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, under `Active Tracker`, add:

```markdown
- Slice 13 adds a live Swiggy preflight and sanitized evidence harness. It does not mark live Swiggy validation complete until an approved target environment produces sanitized pass evidence.
```

Then add checklist items:

```markdown
- [x] Add live Swiggy validation preflight harness.
- [ ] Execute live Swiggy validation in approved target environment.
```

Keep the existing `Validate live Swiggy MCP as part of Slice 11B` item unchecked.

- [x] **Step 2: Update roadmap**

In `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`, add `Slice 13: Live Swiggy Validation Harness` after Slice 12:

```markdown
### Slice 13: Live Swiggy Validation Harness

Goal: Make live Swiggy validation safely executable in an approved target environment without committing secrets or unsafe evidence.

Deliverables:

- Swiggy live validation preflight command.
- Secret-presence checks that never print secret values.
- Runtime guardrail checks for Keycloak auth, audit, logging, production no-auth behavior, and UAT/prod encryption mode.
- Docusaurus runbook updates for preflight and evidence capture.
- Sanitized evidence template updates.

Verification:

- Preflight blocks when required Swiggy prerequisites are missing.
- Preflight passes only when all safe metadata, secret presence, callback allow-list, endpoint, and runtime guardrails are confirmed.
- Preflight report rejects sensitive text.
- Docs typecheck passes.
- Live Swiggy remains pending until approved runtime execution evidence exists.
```

Add Slice 13 to the build order as checked only after implementation is verified:

```markdown
- [x] Slice 13: Live Swiggy Validation Harness
```

Update the active detailed plan reference to include this plan.

- [x] **Step 3: Mark this plan tasks complete as implementation proceeds**

Update this file's checkboxes only after each task's implementation and verification complete.

## Task 4: Final Verification And Reviews

**Files:**

- All changed files from Tasks 1-3.

- [x] **Step 1: Run focused smoke tests**

```bash
node --test scripts/smoke/swiggy-live-validation-report.test.mjs
node --test scripts/smoke/*.test.mjs
```

Expected: pass.

- [x] **Step 2: Run docs checks**

```bash
pnpm --filter @pine-connect/docs typecheck
set -a; . ./.env.example; set +a; pnpm build:docs
```

Expected: pass. A known non-blocking Docusaurus `SchemaTabs` warning may appear during production docs build; the command must still exit `0`.

- [x] **Step 3: Run whitespace and status checks**

```bash
git diff --check
git status --short
```

Expected: no whitespace errors. Status shows only intentional Slice 13 files before commit.

- [x] **Step 4: Spec compliance review**

Compare implementation against:

- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`
- `docs/superpowers/plans/2026-05-09-slice-13-live-swiggy-validation-harness.md`
- `docs/engineering/agent-development-process.md`

Required result:

```text
Spec compliance: passed. Live Swiggy execution remains credential-gated and unchecked until sanitized target-environment evidence exists.
```

- [x] **Step 5: Audit and observability compliance review**

This slice is audit and observability relevant because it affects validation of audit/logging prerequisites, but it does not add runtime auth, provider token, permission, or tool-call behavior.

Required result:

```text
Audit eligibility: applicable to validation guardrails only.
Audit compliance: passed because preflight checks AUDIT_ENABLED=true and docs require masked audit evidence; no new audit event writer is added.
Observability eligibility: applicable to validation guardrails only.
Observability compliance: passed because preflight checks logging is not disabled and rejects sensitive report output; no runtime logging path is changed.
```

- [x] **Step 6: Code quality review**

Check:

- Script helpers have one responsibility.
- No real secrets are printed.
- No hardcoded Swiggy secret values exist.
- CLI exit codes are deterministic.
- Root script name is clear.
- Docs distinguish local demo success from live Swiggy validation.

- [x] **Step 7: Commit**

```bash
git add scripts/smoke/swiggy-live-validation-report.mjs \
  scripts/smoke/swiggy-live-validation-report.test.mjs \
  package.json \
  apps/docs/docs/validation/slice-11b-runbook.md \
  apps/docs/docs/validation/demo-readiness.md \
  docs/templates/swiggy-live-validation-evidence.md \
  docs/product/2026-05-05-pine-connect-phase-tracker.md \
  docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md \
  docs/superpowers/plans/2026-05-09-slice-13-live-swiggy-validation-harness.md
git commit -m "test: add swiggy live validation preflight"
```
