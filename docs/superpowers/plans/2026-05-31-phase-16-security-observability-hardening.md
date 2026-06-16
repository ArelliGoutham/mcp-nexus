# Phase 16 Security Observability Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Solidify the validated external-review concerns by adding provider endpoint protections, API HTTP guardrails, a CI contract, and bounded local observability retention.

**Architecture:** Keep changes close to existing package boundaries. Router owns provider endpoint validation and redirect behavior; config owns typed HTTP guardrail settings; API owns request body/rate-limit enforcement; smoke scripts own source-level CI and observability-retention contracts.

**Tech Stack:** TypeScript, Fastify, Zod, Vitest, Node `node:test`, Docker Compose, Grafana Loki, Prometheus, GitHub Actions.

---

## File Structure

- Modify: `packages/router/src/provider-mcp-client.ts`
  - Add safe endpoint validation, optional DNS resolver, local private-network override, and `redirect: 'error'`.
- Modify: `packages/router/src/__tests__/provider-mcp-client.test.ts`
  - Add red tests for private endpoint rejection, DNS private-address rejection, local override, and redirect blocking.
- Modify: `packages/config/src/config-schema.ts`
  - Add `http` config values and validation.
- Modify: `packages/config/src/__tests__/config-schema.test.ts`
  - Add config defaults and override validation tests.
- Modify: `apps/api/src/app.ts`
  - Set Fastify `bodyLimit` and register an in-memory HTTP rate-limit hook.
- Modify: `apps/api/src/__tests__/api-test-config.ts`
  - Add test defaults and override support for `config.http`.
- Modify: `apps/api/src/__tests__/health-route.test.ts`
  - Add tests for body limit, rate-limit enforcement, and health exemption.
- Modify: `apps/api/src/runtime/api-service-factory.ts`
  - Pass provider endpoint safety options into the router provider client.
- Modify: `apps/api/src/__tests__/api-service-factory.test.ts`
  - Update provider client constructor expectations.
- Modify: `.env.example`
  - Document HTTP guardrail environment variables.
- Modify: `docker-compose.yml`
  - Add API HTTP guardrail env defaults and Prometheus 3-day retention command.
- Modify: `infra/observability/loki/loki-config.yml`
  - Add local 72-hour Loki retention.
- Modify: `docs/development/local-runtime.md`
  - Document local observability retention and reset behavior.
- Modify: `scripts/smoke/phase-15-local-compose-observability-report.mjs`
  - Add source markers for retention.
- Modify: `scripts/smoke/phase-15-local-compose-observability-report.test.mjs`
  - Add a test that checks retention source contracts.
- Create: `.github/workflows/ci.yml`
  - Run install, test, typecheck, lint, and Compose validation.
- Create: `scripts/smoke/ci-workflow-contract.test.mjs`
  - Verify the checked-in CI workflow contract.

## Task 1: Provider Endpoint Safety

- [ ] **Step 1: Write failing router tests**

Add tests to `packages/router/src/__tests__/provider-mcp-client.test.ts`:

```ts
it('rejects private provider endpoint URLs before fetch in non-local mode', async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const client = new HttpJsonRpcProviderMcpClient({ timeoutMs: 1000, maxRetries: 0 });

  const result = await client.callTool({
    endpointUrl: 'http://127.0.0.1:5050/mcp',
    requestId: 'req-private',
    nativeToolName: 'ping',
    arguments: {},
    providerToken: null,
  });

  expect(result).toEqual({
    ok: false,
    error: {
      code: 'provider_endpoint_rejected',
      message: 'Provider MCP endpoint is not allowed.',
      retryable: false,
      attempts: 0,
    },
  });
  expect(fetchMock).not.toHaveBeenCalled();
});
```

Run: `pnpm --filter @pine-connect/router test -- provider-mcp-client.test.ts`

Expected: FAIL because `provider_endpoint_rejected` and endpoint validation do not exist yet.

- [ ] **Step 2: Implement router endpoint validation**

Update `packages/router/src/provider-mcp-client.ts` with URL validation, blocked IP helpers, optional
hostname resolver, `allowPrivateNetworkUrls`, and `redirect: 'error'` on provider fetches.

- [ ] **Step 3: Verify router tests pass**

Run: `pnpm --filter @pine-connect/router test -- provider-mcp-client.test.ts`

Expected: PASS.

## Task 2: API HTTP Guardrails

- [ ] **Step 1: Write failing config/API tests**

Add expectations for `config.http` defaults in `packages/config/src/__tests__/config-schema.test.ts`.
Add API tests in `apps/api/src/__tests__/health-route.test.ts` for configured body limit, `/ready`
rate limiting, and `/health` exemption.

Run:

```bash
pnpm --filter @pine-connect/config test -- config-schema.test.ts
pnpm --filter @pine-connect/api test -- health-route.test.ts
```

Expected: FAIL because `config.http`, Fastify `bodyLimit`, and the rate-limit hook do not exist yet.

- [ ] **Step 2: Implement config and API behavior**

Update `packages/config/src/config-schema.ts`, `apps/api/src/app.ts`,
`apps/api/src/__tests__/api-test-config.ts`, `.env.example`, and `docker-compose.yml`.

- [ ] **Step 3: Wire provider factory safety options**

Update `apps/api/src/runtime/api-service-factory.ts` so local allows fixture private URLs and
non-local environments validate resolved hostnames. Update
`apps/api/src/__tests__/api-service-factory.test.ts` constructor expectations.

- [ ] **Step 4: Verify API/config tests pass**

Run:

```bash
pnpm --filter @pine-connect/config test -- config-schema.test.ts
pnpm --filter @pine-connect/api test -- health-route.test.ts api-service-factory.test.ts
```

Expected: PASS.

## Task 3: CI Workflow Contract

- [ ] **Step 1: Write failing CI smoke test**

Create `scripts/smoke/ci-workflow-contract.test.mjs` to assert that `.github/workflows/ci.yml`
contains checkout, Node 22 setup, pnpm install, `pnpm test`, `pnpm typecheck`, `pnpm lint`, and
`docker compose config --quiet`.

Run: `node --test scripts/smoke/ci-workflow-contract.test.mjs`

Expected: FAIL because the workflow does not exist yet.

- [ ] **Step 2: Add workflow**

Create `.github/workflows/ci.yml` with the checked commands.

- [ ] **Step 3: Verify smoke test passes**

Run: `node --test scripts/smoke/ci-workflow-contract.test.mjs`

Expected: PASS.

## Task 4: Local Observability Retention

- [ ] **Step 1: Write failing retention smoke test**

Extend `scripts/smoke/phase-15-local-compose-observability-report.test.mjs` to assert source checks
verify Prometheus 3-day retention, Loki 72-hour retention, and local runtime docs mention retention.

Run: `node --test scripts/smoke/phase-15-local-compose-observability-report.test.mjs`

Expected: FAIL because retention markers are not in the manifest/config/docs yet.

- [ ] **Step 2: Implement retention config and docs**

Update `docker-compose.yml`, `infra/observability/loki/loki-config.yml`,
`docs/development/local-runtime.md`, and the Phase 15 smoke report manifest.

- [ ] **Step 3: Verify retention smoke test passes**

Run: `node --test scripts/smoke/phase-15-local-compose-observability-report.test.mjs`

Expected: PASS.

## Final Verification

- [ ] Run `pnpm --filter @pine-connect/router test -- provider-mcp-client.test.ts`.
- [ ] Run `pnpm --filter @pine-connect/config test -- config-schema.test.ts`.
- [ ] Run `pnpm --filter @pine-connect/api test -- health-route.test.ts api-service-factory.test.ts`.
- [ ] Run `node --test scripts/smoke/ci-workflow-contract.test.mjs scripts/smoke/phase-15-local-compose-observability-report.test.mjs`.
- [ ] Run `pnpm test`.
- [ ] Run `pnpm typecheck`.
- [ ] Run `pnpm lint`.
- [ ] Run `docker compose config --quiet`.
