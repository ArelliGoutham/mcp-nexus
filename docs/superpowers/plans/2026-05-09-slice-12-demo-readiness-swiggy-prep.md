# Slice 12 Demo Readiness And Swiggy Validation Prep Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. All workers must also follow `docs/engineering/agent-development-process.md`, including TDD, spec compliance review, audit compliance review, observability compliance review, code-quality review, and final verification.

**Goal:** Make Pine Connect locally demoable with a clean scripted evidence path and prepare live Swiggy validation without storing or exposing real provider secrets.

**Architecture:** Keep this as a readiness slice, not a new product capability slice. Extend the existing local smoke with safe progress events, add a demo report wrapper around the deterministic local fixture path, and document the exact operator workflow for local demos and credential-gated Swiggy validation. Live Swiggy execution remains pending until approved credentials, callback allow-lists, active endpoints, and sanitized evidence are available.

**Tech Stack:** Node.js smoke scripts, `node:test`, existing Fastify API smoke flow, local MCP fixture, Docusaurus docs, pnpm workspace scripts.

---

## Baseline Evidence

Start from `main` at or after:

```text
b2716c2 test: validate local mcp fixture smoke
```

Baseline checks before implementation:

```bash
git status --short
node --test scripts/smoke/local-e2e-demo-smoke.test.mjs
pnpm --filter @pine-connect/docs typecheck
git diff --check
```

Expected baseline:

- `git status --short` has no unrelated user changes.
- Local smoke tests pass with 9 tests.
- Docs typecheck exits 0.
- `git diff --check` exits 0.

## Product Boundary

This slice prepares demo and validation workflows. It does not:

- Add live Swiggy credentials.
- Commit real Swiggy URLs unless already approved as non-secret public metadata.
- Execute live Swiggy OAuth without a target environment and approved callback allow-list.
- Change token vault encryption, provider OAuth callback behavior, or runtime policy semantics.
- Mark live Swiggy validation complete without sanitized evidence.

## Files

- Modify: `scripts/smoke/local-e2e-demo-smoke.mjs`
- Modify: `scripts/smoke/local-e2e-demo-smoke.test.mjs`
- Create: `scripts/smoke/demo-readiness-report.mjs`
- Create: `scripts/smoke/demo-readiness-report.test.mjs`
- Modify: `package.json`
- Create: `apps/docs/docs/validation/demo-readiness.md`
- Modify: `apps/docs/docs/validation/overview.md`
- Modify: `apps/docs/docs/validation/slice-11b-runbook.md`
- Modify: `apps/docs/sidebars.ts`
- Create: `docs/templates/swiggy-live-validation-evidence.md`
- Modify: `docs/development/local-runtime.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`
- Modify: this plan file

## Task 1: Demo Progress Events In Local Smoke

**Files:**

- Modify: `scripts/smoke/local-e2e-demo-smoke.mjs`
- Modify: `scripts/smoke/local-e2e-demo-smoke.test.mjs`

- [x] **Step 1: Write failing test for safe demo progress events**

Add this test to `scripts/smoke/local-e2e-demo-smoke.test.mjs` after the existing happy-path local E2E smoke test:

```js
test('local E2E smoke runner emits sanitized demo readiness events', async () => {
  const { fetch } = createLocalE2eSmokeFixture();
  const steps = [];
  const module = await import(`./local-e2e-demo-smoke.mjs?demo-events=${Date.now()}`);

  await module.runLocalE2eSmoke({
    fetch,
    env: {
      API_PUBLIC_URL: 'http://localhost:4000',
      MCP_PUBLIC_URL: 'http://localhost:4000/mcp',
    },
    logger: { log: () => {} },
    onStep: (step) => steps.push(step),
  });

  assert.deepEqual(
    steps.map((step) => step.id),
    [
      'api_health',
      'dev_auth_session',
      'connector_catalog',
      'management_tools_visible',
      'external_tool_hidden_before_permission',
      'connector_deep_link_created',
      'local_connection_active',
      'permission_deep_link_created',
      'permission_allow_saved',
      'external_tool_visible_after_allow',
      'allowed_external_call_routed',
      'permission_deny_saved',
      'denied_external_call_blocked',
      'permission_revoke_saved',
    ],
  );

  for (const step of steps) {
    assert.equal(step.status, 'pass');
    assert.equal(typeof step.label, 'string');
    assert.equal(step.label.length > 0, true);
    assert.equal(JSON.stringify(step).includes('signed-session-cookie-value'), false);
    assert.equal(JSON.stringify(step).includes('pine_connect_session='), false);
    assert.equal(JSON.stringify(step).includes('authorization'), false);
    assert.equal(JSON.stringify(step).includes('ciphertext'), false);
  }
});
```

- [x] **Step 2: Run test and verify it fails**

```bash
node --test scripts/smoke/local-e2e-demo-smoke.test.mjs
```

Expected: the new test fails because `runLocalE2eSmoke` does not call `options.onStep`.

- [x] **Step 3: Implement minimal progress event support**

In `scripts/smoke/local-e2e-demo-smoke.mjs`, add these helpers near the existing helper functions:

```js
function recordDemoStep(onStep, id, label) {
  if (typeof onStep !== 'function') {
    return;
  }

  const step = { id, label, status: 'pass' };
  assertNoSensitiveOutput([step]);
  onStep(step);
}
```

Inside `runLocalE2eSmoke`, add:

```js
const onStep = options.onStep;
```

Then record only safe labels after each existing successful assertion:

```js
recordDemoStep(onStep, 'api_health', 'API health check responded');
recordDemoStep(onStep, 'dev_auth_session', 'Local development session created');
recordDemoStep(onStep, 'connector_catalog', 'Connector catalog includes local_test/echo');
recordDemoStep(onStep, 'management_tools_visible', 'Pine Connect management MCP tools are visible');
recordDemoStep(onStep, 'external_tool_hidden_before_permission', 'External tool is hidden before connection and permission allow');
recordDemoStep(onStep, 'connector_deep_link_created', 'Connector connection deep link was created and consumed');
recordDemoStep(onStep, 'local_connection_active', 'Local connector connection is active');
recordDemoStep(onStep, 'permission_deep_link_created', 'Connector permission deep link was created and consumed');
recordDemoStep(onStep, 'permission_allow_saved', 'Allow permission was saved for local_test/echo');
recordDemoStep(onStep, 'external_tool_visible_after_allow', 'External echo tool is visible after permission allow');
recordDemoStep(onStep, 'allowed_external_call_routed', 'Allowed echo call routed through Pine Connect');
recordDemoStep(onStep, 'permission_deny_saved', 'Deny permission was saved for local_test/echo');
recordDemoStep(onStep, 'denied_external_call_blocked', 'Denied echo call was blocked before downstream execution');
recordDemoStep(onStep, 'permission_revoke_saved', 'Explicit permission was revoked');
```

Do not pass cookies, deep-link session values, bearer values, provider response bodies, or raw request bodies in step metadata.

- [x] **Step 4: Verify local smoke tests pass**

```bash
node --test scripts/smoke/local-e2e-demo-smoke.test.mjs
```

Expected: all smoke tests pass, including the new event test.

## Task 2: Demo Readiness Report CLI

**Files:**

- Create: `scripts/smoke/demo-readiness-report.mjs`
- Create: `scripts/smoke/demo-readiness-report.test.mjs`
- Modify: `package.json`

- [x] **Step 1: Write failing tests for demo report formatting and masking**

Create `scripts/smoke/demo-readiness-report.test.mjs`:

```js
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('demo readiness report formats safe pass steps', async () => {
  const { formatDemoReadinessReport } = await import(
    `./demo-readiness-report.mjs?format=${Date.now()}`
  );

  const report = formatDemoReadinessReport([
    { id: 'api_health', label: 'API health check responded', status: 'pass' },
    { id: 'allowed_external_call_routed', label: 'Allowed echo call routed through Pine Connect', status: 'pass' },
  ]);

  assert.match(report, /Pine Connect Demo Readiness/u);
  assert.match(report, /1\. PASS API health check responded/u);
  assert.match(report, /2\. PASS Allowed echo call routed through Pine Connect/u);
  assert.match(report, /Pine Connect demo readiness passed/u);
});

test('demo readiness report rejects sensitive output', async () => {
  const { formatDemoReadinessReport } = await import(
    `./demo-readiness-report.mjs?sensitive=${Date.now()}`
  );

  assert.throws(
    () =>
      formatDemoReadinessReport([
        { id: 'bad', label: 'authorization Bearer example', status: 'pass' },
      ]),
    /demo report contains sensitive text/u,
  );
});
```

- [x] **Step 2: Run test and verify it fails**

```bash
node --test scripts/smoke/demo-readiness-report.test.mjs
```

Expected: fail because `scripts/smoke/demo-readiness-report.mjs` does not exist.

- [x] **Step 3: Implement demo readiness report CLI**

Create `scripts/smoke/demo-readiness-report.mjs`:

```js
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runLocalE2eSmoke } from './local-e2e-demo-smoke.mjs';

export const demoReadinessSuccessMessage = 'Pine Connect demo readiness passed';

export function formatDemoReadinessReport(steps) {
  const lines = [
    'Pine Connect Demo Readiness',
    '',
    ...steps.map((step, index) => `${index + 1}. ${step.status.toUpperCase()} ${step.label}`),
    '',
    demoReadinessSuccessMessage,
  ];
  const report = lines.join('\n');
  assertNoSensitiveDemoOutput(report);
  return report;
}

export async function runDemoReadinessReport(options = {}) {
  const env = options.env ?? process.env;
  const logger = options.logger ?? console;
  const steps = [];

  await runLocalE2eSmoke({
    ...options,
    env: {
      ...env,
      PINE_LOCAL_MCP_FIXTURE_AUTO_START: 'true',
    },
    logger: { log: () => {} },
    onStep: (step) => steps.push(step),
  });

  logger.log(formatDemoReadinessReport(steps));
}

function assertNoSensitiveDemoOutput(value) {
  const serialized = String(value).toLowerCase();

  for (const forbidden of [
    'access_token',
    'refresh_token',
    'authorization',
    'bearer ',
    'cookie',
    'pine_connect_session=',
    'client_secret',
    'ciphertext',
    'deep-link session',
  ]) {
    if (serialized.includes(forbidden)) {
      throw new Error(`demo report contains sensitive text: ${forbidden}`);
    }
  }
}

function isCliEntrypoint() {
  return (
    process.argv[1] !== undefined &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
  );
}

if (isCliEntrypoint()) {
  runDemoReadinessReport().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
```

- [x] **Step 4: Add package script**

In root `package.json`, add:

```json
"smoke:demo:local": "node scripts/smoke/demo-readiness-report.mjs"
```

Keep existing `smoke:local`, `smoke:local:fixture`, and `smoke:local:with-fixture` scripts unchanged.

- [x] **Step 5: Verify report tests**

```bash
node --test scripts/smoke/demo-readiness-report.test.mjs
```

Expected: tests pass.

- [x] **Step 6: Verify smoke test suite**

```bash
node --test scripts/smoke/*.test.mjs
```

Expected: all smoke script tests pass.

## Task 3: Demo Readiness Documentation

**Files:**

- Create: `apps/docs/docs/validation/demo-readiness.md`
- Modify: `apps/docs/docs/validation/overview.md`
- Modify: `apps/docs/sidebars.ts`
- Modify: `docs/development/local-runtime.md`

- [x] **Step 1: Create demo readiness docs page**

Create `apps/docs/docs/validation/demo-readiness.md`:

````md
---
title: Demo Readiness
---

Use this page to run a local Pine Connect demo without live provider credentials.

## Local Demo Command

Start local infrastructure, migrations, seed data, API, and web as described in
the local runtime guide. Then run:

```bash
set -a; . ./.env; set +a; pnpm smoke:demo:local
```

Expected final line:

```text
Pine Connect demo readiness passed
```

## Demo Narrative

The demo proves:

- Pine Connect API is healthy.
- Local dev-auth creates a Pine Connect user session.
- Connector catalog includes `local_test/echo`.
- Pine Connect management MCP tools are available.
- External provider tools are hidden before connection and permission allow.
- Connector deep links can be created and consumed.
- Local connection completion activates the connector.
- Tool permission allow exposes `local_test_echo__echo`.
- An allowed echo call routes through Pine Connect to the local downstream MCP fixture.
- Tool permission deny blocks a direct external tool call before downstream execution.
- Permission revoke returns the connector to its default effective decision.

## Evidence Rules

Capture only:

- command used
- pass/fail status
- sanitized step labels
- date
- operator name or internal initials
- target environment

Do not capture:

- cookies
- bearer tokens
- provider access tokens
- provider refresh tokens
- authorization codes
- callback `state`
- deep-link session values
- database URLs
- Redis URLs
- ciphertext
- raw provider response bodies

## Browser Walkthrough

Use this after `pnpm smoke:demo:local` passes:

1. Open `http://localhost:3000/auth/pine-connect`.
2. Continue as local test user.
3. Open `http://localhost:3000/connectors`.
4. Select `local_test/echo`.
5. Complete the local connection flow.
6. Open permissions.
7. Allow the echo tool.
8. Deny or revoke the echo tool after the demonstration.

The browser walkthrough is a product demo aid. The scripted smoke remains the
source of truth for deterministic validation.
````

- [x] **Step 2: Add docs sidebar entry**

In `apps/docs/sidebars.ts`, update the validation category:

```ts
{
  type: 'category',
  label: 'Validation',
  items: ['validation/overview', 'validation/demo-readiness', 'validation/slice-11b-runbook'],
},
```

- [x] **Step 3: Update validation overview**

Replace `apps/docs/docs/validation/overview.md` content with:

```md
---
title: Validation Overview
---

Validation docs cover deterministic local demo readiness, local no-auth MCP
validation, credential-gated Swiggy validation, UAT readiness, and production
readiness.

- [Demo Readiness](demo-readiness.md) is the local presentable demo path.
- [Slice 11B Validation Runbook](slice-11b-runbook.md) is the detailed local
  MCP and Swiggy validation runbook.
```

- [x] **Step 4: Update local runtime docs**

In `docs/development/local-runtime.md`, add this subsection under "Local E2E Demo Smoke":

````md
For a presentable local demo report, use:

```bash
set -a; . ./.env; set +a; pnpm smoke:demo:local
```

This runs the local fixture-backed smoke path and prints sanitized pass/fail
demo steps. Treat this as the default local demo proof before recording any
browser walkthrough.
````

- [x] **Step 5: Verify docs typecheck**

```bash
pnpm --filter @pine-connect/docs typecheck
```

Expected: exits 0.

## Task 4: Swiggy Live Validation Evidence Template

**Files:**

- Create: `docs/templates/swiggy-live-validation-evidence.md`
- Modify: `apps/docs/docs/validation/slice-11b-runbook.md`

- [x] **Step 1: Create sanitized evidence template**

Create `docs/templates/swiggy-live-validation-evidence.md`:

```md
# Swiggy Live Validation Evidence

## Scope

- Target environment:
- Pine Connect API public URL:
- Pine Connect web public URL:
- Swiggy provider slug:
- Swiggy MCP server slug:
- Approved tool wire name:
- Blocked tool wire name:
- Validation date:
- Validation operator:

## Prerequisite Check

- [ ] Swiggy OAuth client ID loaded from approved configuration.
- [ ] Swiggy OAuth client secret loaded from approved secret manager.
- [ ] Pine Connect callback URL allow-listed by Swiggy.
- [ ] Swiggy MCP endpoint active for the target environment.
- [ ] Pine Connect audit enabled.
- [ ] Pine Connect log masking enabled.
- [ ] Emergency provider disable path known to operator.

## Validation Result

- [ ] User completed Pine Connect login.
- [ ] User completed Swiggy OAuth.
- [ ] Pine Connect connection status became active.
- [ ] User allowed one low-risk Swiggy tool.
- [ ] Pine Connect exposed the approved Swiggy tool.
- [ ] Approved Swiggy tool call routed successfully.
- [ ] Unapproved Swiggy tool call was blocked before downstream execution.
- [ ] Audit events contain request IDs and safe provider/MCP/tool identifiers.
- [ ] Logs do not contain raw tokens, cookies, auth codes, callback state, or raw provider responses.

## Sanitized Notes

Do not paste credentials, tokens, auth codes, cookies, callback state, deep-link
sessions, account identifiers, raw provider response bodies, database URLs,
Redis URLs, ciphertext, or screenshots containing those values.

Notes:
```

- [x] **Step 2: Link template from Slice 11B runbook**

In `apps/docs/docs/validation/slice-11b-runbook.md`, under "Sanitized Result Record", add:

```md
Use `docs/templates/swiggy-live-validation-evidence.md` for repository-local
evidence capture. Commit only sanitized evidence. Store sensitive operational
evidence in the approved internal evidence system, not in this repository.
```

- [x] **Step 3: Verify template does not contain sensitive literals**

```bash
rg -n "access_token\"\\s*:\\s*\"|refresh_token\"\\s*:\\s*\"|client_secret\"\\s*:\\s*\"|authorization: Bearer [^$]|pine_connect_session=[A-Za-z0-9._-]+|ciphertext|postgres://|redis://" docs/templates apps/docs/docs/validation
```

Expected: no real credential values. Mentions of forbidden concepts in negative instructions are acceptable when they do not include concrete token material.

## Task 5: Track Slice 12 Without Marking Live Swiggy Complete

**Files:**

- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`
- Modify: this plan file

- [x] **Step 1: Update phase tracker**

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, add this implementation status note after the Slice 11 split note:

```md
- Slice 12 prepares a presentable local demo and live Swiggy evidence workflow without marking live Swiggy validation complete.
```

Add tracker items:

```md
- [ ] Complete Slice 12 demo readiness and Swiggy validation prep.
- [ ] Validate presentable local demo report.
- [ ] Prepare sanitized live Swiggy evidence template.
```

Keep these existing items unchecked until live Swiggy is actually executed:

```md
- [ ] Complete Slice 11B Phase 1 end-to-end validation.
- [ ] Validate live Swiggy MCP as part of Slice 11B.
```

- [x] **Step 2: Update phase roadmap**

In `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`, add:

```md
### Slice 12: Demo Readiness And Swiggy Validation Prep

Goal: Make the local Pine Connect flow presentable and make the live Swiggy
validation path executable once credentials and callback allow-lists are
available.

Deliverables:

- Sanitized local demo readiness report command.
- Demo readiness Docusaurus page.
- Swiggy live validation evidence template.
- Updated local runtime and validation runbooks.

Verification:

- `pnpm smoke:demo:local` prints sanitized pass/fail demo steps.
- Local no-auth MCP fixture path still validates approved and denied calls.
- Docs typecheck and production docs build pass.
- Live Swiggy remains marked pending until approved evidence exists.
```

In the build order, add:

```md
- [ ] Slice 12: Demo Readiness And Swiggy Validation Prep
```

In "Active Detailed Plan", point to this plan file:

```md
Slice 12 is tracked in `docs/superpowers/plans/2026-05-09-slice-12-demo-readiness-swiggy-prep.md`.
```

- [x] **Step 3: Verify tracker wording**

```bash
rg -n "Slice 12|Validate live Swiggy|Complete Slice 11B" docs/product/2026-05-05-pine-connect-phase-tracker.md docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md
```

Expected:

- Slice 12 appears in tracker and roadmap.
- Live Swiggy validation remains unchecked.
- Slice 11B full Phase 1 end-to-end validation remains unchecked until live Swiggy evidence exists.

## Task 6: Final Compliance, Verification, And Commit

**Files:**

- Modify: this plan file

- [x] **Step 1: Spec compliance review**

Dispatch a spec compliance reviewer or perform a documented review against this plan. Required result:

```text
Spec compliance: passed if local demo report, demo docs, Swiggy evidence template, tracker updates, and live-Swiggy-pending boundary are all implemented.
```

Result: passed. Task-level spec reviews approved the smoke progress events, demo report CLI, docs, Swiggy evidence template, and tracker wording. Live Swiggy validation remains unchecked and credential-gated.

- [x] **Step 2: Code quality review**

Dispatch a code quality reviewer or perform a documented review. Required focus:

```text
Review safe output masking, CLI failure behavior, reuse of existing smoke logic, no duplicate provider-call logic, and clear docs navigation.
```

Result: passed after requested fixes. Demo events no longer expose provider/MCP identifiers, the demo report guard rejects generic `token` and `secret`, malformed step input gets controlled errors, docs no longer contain the outdated Slice 9 fixture sentence, and the CLI reuses the existing local smoke path.

- [x] **Step 3: Audit compliance review**

Report:

```text
Audit eligibility: applicable because demo readiness validates audit-eligible tool-call decisions.
Audit compliance: passed if the slice does not add new audit event types and does not log secrets while exercising existing allow/deny behavior.
```

Result: applicable and passed. This slice exercises existing allow/deny behavior through smoke validation and adds no new audit event types. Demo output is sanitized and does not include cookies, bearer values, provider tokens, callback state, deep-link sessions, or raw provider responses.

- [x] **Step 4: Observability compliance review**

Report:

```text
Observability eligibility: applicable because this slice creates demo-facing smoke output.
Observability compliance: passed if output contains safe step names only, errors remain actionable, and request/provider secrets are not printed.
```

Result: applicable and passed. Demo output contains safe pass/fail step labels only, malformed report input fails with controlled messages, and provider-call logic remains centralized in the existing smoke runner.

- [x] **Step 5: Final verification**

Run:

```bash
node --test scripts/smoke/*.test.mjs
set -a; . ./.env.example; set +a; pnpm smoke:demo:local
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/router test -- src/__tests__/runtime-policy-service.test.ts
pnpm --filter @pine-connect/api test -- src/__tests__/mcp-route.test.ts src/__tests__/connector-permission-route.test.ts
pnpm --filter @pine-connect/docs typecheck
set -a; . ./.env.example; set +a; pnpm build:docs
git diff --check
rg -n "access_token\"\\s*:\\s*\"|refresh_token\"\\s*:\\s*\"|client_secret\"\\s*:\\s*\"|authorization: Bearer [^$]|pine_connect_session=[A-Za-z0-9._-]+|ciphertext|local-development-session-secret|local-development-vault-secret|pinedev|postgres://|redis://" docs apps/docs scripts
```

Expected:

- Test/build commands exit 0.
- `pnpm smoke:demo:local` prints `Pine Connect demo readiness passed`.
- The final `rg` command returns no real secret values. Placeholder references and negative safety instructions are acceptable when they do not include literal token material.

Result: passed. The final verification suite passed, including the fixture-backed `pnpm smoke:demo:local` command against a running local API. The local Docker startup reported a Keycloak port conflict on `8080`, but the demo path uses `AUTH_MODE=dev`; Postgres and Redis were healthy, migrations and registry seed completed, and the demo smoke passed. The secret-pattern scan returned only test sentinels, placeholders, older planning examples, and negative safety instructions; no new live secret values were introduced.

- [x] **Step 6: Commit**

```bash
git add scripts/smoke package.json apps/docs docs
git commit -m "test: add demo readiness validation"
```

## Self-Review Checklist

- [x] The plan keeps live Swiggy credential-gated and does not mark it complete.
- [x] The plan creates a deterministic local demo command.
- [x] The plan reuses existing local smoke and local MCP fixture behavior.
- [x] The plan adds docs navigation for demo readiness.
- [x] The plan includes audit and observability compliance checks.
- [x] The plan includes final verification commands.
