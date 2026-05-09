# Slice 11B Local MCP And Swiggy Validation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. All workers must also follow `docs/engineering/agent-development-process.md`, including TDD, spec compliance review, audit compliance review, observability compliance review, code-quality review, and final verification.

**Goal:** Finish Phase 1 validation by proving a real local no-auth downstream MCP call through Pine Connect and documenting the live Swiggy validation path safely.

**Architecture:** Keep Slice 11B as a validation slice. Add a deterministic local JSON-RPC MCP fixture process for `local_test/echo`, extend the local smoke flow to call the real downstream fixture only after connection and permission allow, add denied-call validation, and update Docusaurus/runbook docs with safe Swiggy steps. Live Swiggy execution stays manual and credential-gated until target credentials, callback allow-lists, and active endpoints are available.

**Tech Stack:** Node.js `node:http`, TypeScript/JavaScript smoke scripts, pnpm workspace scripts, Fastify API smoke flow, existing router/policy/vault/permission services, Docusaurus docs.

---

## Baseline Evidence

The Slice 11B worktree was created at:

```text
/Users/arelligoutham/Desktop/pine-connect/.worktrees/slice-11b-local-mcp-swiggy-validation
```

Baseline checks run before this plan:

```bash
pnpm --filter @pine-connect/router test
pnpm --filter @pine-connect/api test -- src/__tests__/mcp-route.test.ts src/__tests__/connector-permission-route.test.ts
pnpm --filter @pine-connect/docs typecheck
node --test scripts/smoke/local-e2e-demo-smoke.test.mjs
```

Expected baseline: all pass. If any later task sees these fail before its changes, stop and investigate before continuing.

## Existing Coverage And Gaps

Already exists:

- `packages/registry/src/registry-seed-fixtures.ts`: local `local_test/echo` registry fixture points to `http://127.0.0.1:5050/mcp`.
- `packages/router/src/runtime-policy-service.ts`: environment, no-auth, connection, scope, and permission policy gates.
- `packages/router/src/runtime-router-service.ts`: allowed calls reach provider client; denied calls return safe MCP errors and audit decisions.
- `apps/api/src/routes/mcp-route.ts`: `/mcp` wires gateway tools to `runtimeRouterService`.
- `scripts/smoke/local-e2e-demo-smoke.mjs`: local smoke validates auth, catalog, deep links, local connection completion, permissions allow/deny/revoke, and external tool listing.

Missing:

- No actual local downstream MCP fixture server serves `127.0.0.1:5050/mcp`.
- `pnpm smoke:local` does not call `local_test_echo__echo`; it only proves the tool becomes visible.
- No deterministic smoke proves explicit deny blocks a direct external tool call before downstream provider execution.
- Slice 11B runbooks need concrete commands, expected outputs, prod no-auth block checks, Swiggy setup steps, and safe result capture.

## Files

- Create: `scripts/smoke/local-mcp-fixture.mjs`
- Modify: `scripts/smoke/local-e2e-demo-smoke.mjs`
- Modify: `scripts/smoke/local-e2e-demo-smoke.test.mjs`
- Modify: `package.json`
- Modify: `docs/development/mcp-local-testing.md`
- Modify: `docs/development/local-runtime.md`
- Modify: `apps/docs/docs/validation/slice-11b-runbook.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`

## Task 1: Local MCP Fixture Server

**Files:**

- Create: `scripts/smoke/local-mcp-fixture.mjs`
- Test: `scripts/smoke/local-e2e-demo-smoke.test.mjs`
- Modify: `package.json`

- [x] **Step 1: Write failing fixture tests**

Add tests that import `createLocalMcpFixtureServer` and prove:

```js
const fixture = await createLocalMcpFixtureServer({ host: '127.0.0.1', port: 0 });
try {
  const response = await fetch(fixture.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'fixture-echo',
      method: 'tools/call',
      params: { name: 'echo', arguments: { message: 'hello' } },
    }),
  });
  const body = await response.json();
  assert.equal(body.result.structuredContent.message, 'hello');
  assert.equal(fixture.receivedCalls.length, 1);
} finally {
  await fixture.close();
}
```

Also test an unsupported tool returns a JSON-RPC error without throwing.

- [x] **Step 2: Run the failing tests**

```bash
node --test scripts/smoke/local-e2e-demo-smoke.test.mjs
```

Expected: fail because `scripts/smoke/local-mcp-fixture.mjs` does not exist.

- [x] **Step 3: Implement the fixture**

Create `scripts/smoke/local-mcp-fixture.mjs` with:

- `createLocalMcpFixtureServer(options = {})`
- `host`, `port`, and `logger` options
- returned `{ url, receivedCalls, close }`
- `POST /mcp` JSON-RPC support
- `tools/list` returning `echo`
- `tools/call` for native tool name `echo`
- safe JSON-RPC error responses for unsupported methods/tools
- no auth headers required
- no token, cookie, authorization, secret, or ciphertext values logged

- [x] **Step 4: Add fixture scripts**

Add root scripts:

```json
"smoke:local:fixture": "node scripts/smoke/local-mcp-fixture.mjs",
"smoke:local:with-fixture": "PINE_LOCAL_MCP_FIXTURE_AUTO_START=true pnpm smoke:local"
```

Keep `smoke:local` usable for callers that start the fixture separately.

- [x] **Step 5: Verify fixture tests**

```bash
node --test scripts/smoke/local-e2e-demo-smoke.test.mjs
```

Expected: pass.

## Task 2: Local Smoke Approved And Blocked Tool Calls

**Files:**

- Modify: `scripts/smoke/local-e2e-demo-smoke.mjs`
- Modify: `scripts/smoke/local-e2e-demo-smoke.test.mjs`

- [x] **Step 1: Write failing smoke tests**

Extend the smoke-runner test fixture to expect:

- a direct `tools/call` for `local_test_echo__echo` after permission allow
- a `structuredContent.message` echo result
- an explicit deny mutation
- a direct denied `tools/call` returning `isError: true`
- no successful downstream echo after deny

Expected call sequence after this task:

```js
assert.deepEqual(mcpToolCalls, [
  'list_connectors',
  'get_connector_details',
  'get_connected_connectors',
  'start_connector_connection',
  'manage_connector_permissions',
  'local_test_echo__echo',
  'local_test_echo__echo',
]);
```

The first external echo call is allowed. The second external echo call is after explicit deny and must return a safe error.

- [x] **Step 2: Run failing smoke tests**

```bash
node --test scripts/smoke/local-e2e-demo-smoke.test.mjs
```

Expected: fail because the smoke runner does not call `local_test_echo__echo`.

- [x] **Step 3: Extend smoke runner**

After permission allow and after the second `tools/list`, call:

```json
{
  "jsonrpc": "2.0",
  "id": 8,
  "method": "tools/call",
  "params": {
    "name": "local_test_echo__echo",
    "arguments": { "message": "pine-connect-local-validation" }
  }
}
```

Assert the result includes:

```js
body.result?.structuredContent?.message === 'pine-connect-local-validation'
```

After setting explicit permission to `deny`, call `local_test_echo__echo` again and assert:

```js
body.result?.isError === true
```

Do not print raw MCP response bodies, bearer values, cookies, deep-link sessions, provider tokens, or ciphertext.

- [x] **Step 4: Optional fixture auto-start for CLI smoke**

In `runLocalE2eSmoke`, auto-start the local MCP fixture only when:

```js
env.PINE_LOCAL_MCP_FIXTURE_AUTO_START === 'true'
```

Use the fixture URL only for the downstream server. Do not rewrite Pine Connect registry data from the smoke script.

- [x] **Step 5: Verify focused smoke tests**

```bash
node --test scripts/smoke/local-e2e-demo-smoke.test.mjs
```

Expected: pass.

## Task 3: Production No-Auth Block Validation

**Files:**

- Modify: `docs/development/mcp-local-testing.md`
- Modify: `apps/docs/docs/validation/slice-11b-runbook.md`
- Optional test-only modify: `packages/config/src/__tests__/config-schema.test.ts`

- [x] **Step 1: Confirm existing automated coverage**

Read:

- `packages/config/src/__tests__/config-schema.test.ts`
- `packages/router/src/__tests__/runtime-policy-service.test.ts`

Confirm coverage for:

- `PINE_ENV=prod` with `ALLOW_NO_AUTH_MCP=true` fails config validation
- runtime policy returns `no_auth_mcp_blocked` when no-auth endpoint exposure is disabled

- [x] **Step 2: Add coverage only if a gap remains**

If the existing tests do not assert these conditions directly, add the smallest failing test first. If they already do, do not duplicate tests; document the exact commands instead.

- [x] **Step 3: Run focused validation commands**

```bash
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/router test -- src/__tests__/runtime-policy-service.test.ts
```

Expected: pass.

## Task 4: Slice 11B Runbooks And Swiggy Validation Boundary

**Files:**

- Modify: `apps/docs/docs/validation/slice-11b-runbook.md`
- Modify: `docs/development/mcp-local-testing.md`
- Modify: `docs/development/local-runtime.md`

- [x] **Step 1: Update local validation runbook**

Document:

- starting local infra
- seeding registry
- starting API and web
- starting local MCP fixture
- running `pnpm smoke:local`
- running `pnpm smoke:local:with-fixture`
- expected success line
- no-auth production block validation commands
- what not to record in logs/screenshots

- [x] **Step 2: Update Swiggy validation runbook**

Document Swiggy as credential-gated manual validation with safe placeholders:

- target environment
- provider/MCP server and endpoint activation
- OAuth client ID/secret loaded by environment or secret manager
- provider callback allow-list
- user connect flow
- permission grant
- approved tool call
- blocked tool call
- audit/log masking check
- sanitized evidence checklist

Do not include real Swiggy URLs, credentials, tokens, auth codes, cookies, callback state, or account identifiers unless they are already non-secret example metadata.

- [x] **Step 3: Verify docs**

```bash
pnpm --filter @pine-connect/docs typecheck
set -a; . ./.env.example; set +a; pnpm build:docs
```

Expected: pass. Existing Docusaurus `SchemaTabs` warning is non-fatal if the command exits 0.

## Task 5: Phase Tracker And Final Compliance

**Files:**

- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`
- Modify: this plan file

- [x] **Step 1: Update trackers**

Mark deterministic Slice 11B local validation complete only after:

- local MCP fixture exists
- smoke calls the real local downstream echo tool
- smoke proves denied direct external tool calls remain blocked
- prod no-auth block commands are documented and passing
- Swiggy live validation is clearly marked credential-gated if not executed

- [x] **Step 2: Audit compliance review**

Report:

```text
Audit eligibility: applicable
Audit compliance: passed if existing runtime decision/completion/failure events are exercised without leaking secrets; otherwise not passed.
```

This slice touches runtime tool-call validation and denied-call behavior. It does not add new audit event types unless tests reveal a missing event.

Result: applicable and passed. The smoke path exercises the existing allowed and denied runtime decisions without adding new audit event types, and the fixture/smoke code avoids logging provider tokens, bearer values, cookies, callback state, ciphertext, or raw MCP response bodies.

- [x] **Step 3: Observability compliance review**

Report:

```text
Observability eligibility: applicable
Observability compliance: passed if existing request IDs, safe errors, provider attempt metadata, and masked logs remain intact; otherwise not passed.
```

This slice validates external-provider-call behavior through the local fixture. It should not add raw upstream bodies or secret material to logs.

Result: applicable and passed. The local fixture keeps request records in memory for test assertions only, bounds request body size and retained calls, returns safe JSON-RPC errors for denied/invalid/timeout cases, and does not add raw upstream payload logging.

- [x] **Step 4: Final verification**

Run:

```bash
node --test scripts/smoke/local-e2e-demo-smoke.test.mjs
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/router test
pnpm --filter @pine-connect/api test -- src/__tests__/mcp-route.test.ts src/__tests__/connector-permission-route.test.ts
pnpm --filter @pine-connect/docs typecheck
set -a; . ./.env.example; set +a; pnpm build:docs
git diff --check
rg -n "access_token\"\\s*:\\s*\"|refresh_token\"\\s*:\\s*\"|client_secret\"\\s*:\\s*\"|authorization: Bearer [^$]|pine_connect_session=[A-Za-z0-9._-]+|ciphertext|local-development-session-secret|local-development-vault-secret|pinedev|postgres://|redis://" docs apps/docs scripts
```

The final `rg` command should return no real secret values. Expected placeholder references such as `${SESSION_VALUE}` are allowed when they do not include literal token material.

Result: passed. The final scan returned only test sentinels, placeholders, and older documentation examples; no new live provider token or credential material was introduced.

- [x] **Step 5: Commit**

Commit message:

```bash
git commit -m "test: validate local mcp fixture smoke"
```

## Spec Coverage Checklist

- Local no-auth MCP can be registered and called in local/dev: Task 1 and Task 2.
- Local no-auth MCP is blocked in prod configuration: Task 3 and Task 4.
- Swiggy tools can be discovered or imported for the target environment: Task 4 documents credential-gated setup and endpoint activation.
- User can connect Swiggy auth where credentials and callback allow-lists are available: Task 4.
- User can grant Swiggy tool permissions: Task 4 documents the validation flow; local deterministic permission mutation remains Task 2.
- Approved Swiggy tool call through Pine Connect: Task 4, manual credential-gated.
- Blocked Swiggy tool call before downstream provider: Task 4, manual credential-gated; local deterministic denied-call proof remains Task 2.
- Audit events and logs remain masked: Task 5.
