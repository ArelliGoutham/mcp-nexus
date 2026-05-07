# Slice 9 Router Policy Audit Masking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. All implementer and reviewer agents must follow `docs/engineering/agent-development-process.md`.

**Goal:** Enforce runtime policy before routing external MCP tool calls and write safe audit/log metadata for allow, deny, and provider-call outcomes.

**Architecture:** Add a focused `packages/router` module that owns runtime policy, masking, provider MCP client ports, and provider call orchestration. Wire it into `@pine-connect/mcp-gateway` and `apps/api` so management tools keep existing behavior while external tools are exposed and callable only after policy allows them.

**Tech Stack:** TypeScript, Fastify, official MCP TypeScript SDK, Zod, Vitest, Pino redaction, Kysely-backed registry/connections/vault/permissions/audit adapters.

---

## Current Baseline

Worktree:

```text
/Users/arelligoutham/Desktop/pine-connect/.worktrees/slice-9-router-policy-audit-masking
```

Baseline command already passed:

```bash
pnpm verify
```

## Files And Responsibilities

- `packages/router/package.json`: workspace package metadata and scripts.
- `packages/router/tsconfig.json`, `tsconfig.build.json`, `vitest.config.ts`: build/test config following existing package patterns.
- `packages/router/src/router-schemas.ts`: runtime decision schemas, denial reason constants, safe DTOs.
- `packages/router/src/masking.ts`: recursive masking helpers for logs, audit metadata, and provider response summaries.
- `packages/router/src/provider-mcp-client.ts`: provider MCP client port and HTTP JSON-RPC adapter with timeout/retry controls.
- `packages/router/src/runtime-policy-service.ts`: policy decision service for registry, environment, connection, scope, and permission checks.
- `packages/router/src/runtime-router-service.ts`: orchestration service that audits decisions, decrypts backend-only tokens, calls provider MCP clients, and returns safe MCP content.
- `packages/router/src/index.ts`: public exports with TSDoc-covered cross-package types.
- `packages/vault/src/vault-token-service.ts`: add backend-only access-token read/decrypt service method.
- `packages/vault/src/__tests__/vault-token-service.test.ts`: cover token retrieval without public leakage.
- `packages/mcp-gateway/src/mcp-gateway-service.ts`: support async external tool listing and external tool-call delegation while preserving management tools.
- `packages/mcp-gateway/src/management-tools.ts`: widen gateway tool definition names from management-only to gateway-safe string names.
- `packages/mcp-gateway/src/__tests__/management-tools.test.ts`: add dynamic external tool listing/call coverage.
- `apps/api/src/runtime/api-service-factory.ts`: construct router services and provider client adapter from config.
- `apps/api/src/mcp/mcp-server-factory.ts`: register dynamic external tools using JSON-object input acceptance and delegate to gateway service.
- `apps/api/src/routes/mcp-route.ts`: pass router service into `McpGatewayService`.
- `apps/api/src/app.ts`: validate router service exists in service bundle.
- `apps/api/src/__tests__/mcp-route.test.ts`: route-level runtime allow/deny tests.
- `packages/config/src/config-schema.ts`: add `ALLOW_NO_AUTH_MCP`, `PROVIDER_CALL_TIMEOUT_MS`, `PROVIDER_CALL_MAX_RETRIES`, and `AUDIT_ENABLED`.
- `.env.example`: document new config values.
- `docs/development/mcp-local-testing.md`: document runtime routing limits and Slice 10 validation handoff.
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`: mark Slice 9 complete only after implementation and verification pass.

## Task 1: Router Package Skeleton, Schemas, And Masking

**Files:**
- Create: `packages/router/package.json`
- Create: `packages/router/tsconfig.json`
- Create: `packages/router/tsconfig.build.json`
- Create: `packages/router/vitest.config.ts`
- Create: `packages/router/src/router-schemas.ts`
- Create: `packages/router/src/masking.ts`
- Create: `packages/router/src/index.ts`
- Test: `packages/router/src/__tests__/router-schemas.test.ts`
- Test: `packages/router/src/__tests__/masking.test.ts`

- [ ] **Step 1: Write failing router schema and masking tests**

Create tests that assert these concrete behaviors:

```ts
expect(runtimeDenialReasonSchema.parse('permission_not_granted')).toBe('permission_not_granted');
expect(runtimeDenialReasonSchema.safeParse('raw_access_token').success).toBe(false);
expect(maskSensitiveValue({ accessToken: 'secret', nested: { password: 'hidden', safe: 'ok' } })).toEqual({
  accessToken: '[REDACTED]',
  nested: { password: '[REDACTED]', safe: 'ok' },
});
expect(maskSensitiveValue('plain text')).toBe('plain text');
```

Run:

```bash
pnpm --filter @pine-connect/router test -- src/__tests__/router-schemas.test.ts src/__tests__/masking.test.ts
```

Expected: FAIL because `@pine-connect/router` does not exist.

- [ ] **Step 2: Create the package skeleton**

Use the same scripts and compiler settings as `packages/permissions`, with these dependencies:

```json
{
  "dependencies": {
    "@pine-connect/audit": "workspace:*",
    "@pine-connect/connections": "workspace:*",
    "@pine-connect/permissions": "workspace:*",
    "@pine-connect/registry": "workspace:*",
    "@pine-connect/vault": "workspace:*",
    "zod": "^3.25.0"
  }
}
```

- [ ] **Step 3: Implement schemas and masking**

`router-schemas.ts` must export:

```ts
export const runtimeDenialReasons = [
  'unknown_tool',
  'provider_not_registered',
  'provider_disabled',
  'mcp_server_not_registered',
  'mcp_server_disabled',
  'endpoint_unavailable',
  'tool_not_registered',
  'tool_disabled',
  'no_auth_mcp_blocked',
  'missing_connection',
  'inactive_connection',
  'missing_required_scope',
  'permission_not_granted',
  'missing_provider_token',
  'provider_token_expired',
  'provider_call_failed',
] as const;
```

`masking.ts` must export:

```ts
export function maskSensitiveValue(value: unknown): unknown;
export function summarizeMaskedPayload(value: unknown): {
  readonly kind: 'null' | 'array' | 'object' | 'primitive';
  readonly masked: unknown;
};
```

Sensitive key matching must cover `token`, `secret`, `password`, `cookie`, `authorization`, `authCode`, `apiKey`, `jwt`, `bearer`, `ciphertext`, and `credential`.

- [ ] **Step 4: Verify focused package checks**

Run:

```bash
pnpm --filter @pine-connect/router test
pnpm --filter @pine-connect/router typecheck
pnpm --filter @pine-connect/router lint
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/router
git commit -m "feat: add runtime router package foundation"
```

Audit eligibility: applicable because router schemas define runtime security decisions. Compliance passes when no schema or masked metadata permits secret-bearing keys.  
Observability eligibility: applicable because masking affects logs and runtime diagnostics. Compliance passes when tests prove sensitive values are redacted recursively.

## Task 2: Runtime Policy Decision Service

**Files:**
- Create: `packages/router/src/runtime-policy-service.ts`
- Test: `packages/router/src/__tests__/runtime-policy-service.test.ts`
- Modify: `packages/router/src/index.ts`

- [ ] **Step 1: Write failing policy tests**

Cover these decisions:

```ts
expect(decision).toMatchObject({ allowed: false, reason: 'unknown_tool' });
expect(decision).toMatchObject({ allowed: false, reason: 'endpoint_unavailable' });
expect(decision).toMatchObject({ allowed: false, reason: 'no_auth_mcp_blocked' });
expect(decision).toMatchObject({ allowed: false, reason: 'missing_connection' });
expect(decision).toMatchObject({ allowed: false, reason: 'missing_required_scope' });
expect(decision).toMatchObject({ allowed: false, reason: 'permission_not_granted' });
expect(decision).toMatchObject({ allowed: true, reason: 'runtime_policy_allowed' });
```

Run:

```bash
pnpm --filter @pine-connect/router test -- src/__tests__/runtime-policy-service.test.ts
```

Expected: FAIL because `RuntimePolicyService` does not exist.

- [ ] **Step 2: Implement policy ports and result types**

Export these interfaces:

```ts
export interface RuntimePolicyConfig {
  readonly environment: 'local' | 'dev' | 'uat' | 'prod';
  readonly allowNoAuthMcp: boolean;
}

export interface RuntimeToolCallContext {
  readonly requestId: string;
  readonly user: { readonly id: string; readonly roles: readonly string[] };
  readonly toolName: string;
}

export type RuntimePolicyDecision =
  | { readonly allowed: true; readonly reason: 'runtime_policy_allowed'; readonly target: RuntimeResolvedTarget }
  | { readonly allowed: false; readonly reason: RuntimeDenialReason; readonly safeTarget?: RuntimeSafeTarget };
```

`RuntimeResolvedTarget` must include provider, server, active endpoint, tool, connection, auth boundary, and required scopes. It must not include provider token material.

- [ ] **Step 3: Implement registry and permission checks**

Use `RegistryRepository.getMcpServerWithTools`, `UserConnectionRepository.findCurrentConnection`, and `PermissionService.resolveToolPermission`.

Rules:

- A provider or MCP server not found returns `unknown_tool`.
- Disabled provider returns `provider_disabled`.
- Disabled MCP server returns `mcp_server_disabled`.
- Missing active endpoint for current environment returns `endpoint_unavailable`.
- Missing active visible tool by wire name returns `tool_not_registered` or `tool_disabled`.
- `authType='none'` with `allowNoAuthMcp=false` returns `no_auth_mcp_blocked`.
- Missing current active connection returns `missing_connection`.
- Permission service `deny/missing_required_scope` maps to `missing_required_scope`.
- Permission service other deny maps to `permission_not_granted`.

- [ ] **Step 4: Verify focused package checks**

Run:

```bash
pnpm --filter @pine-connect/router test -- src/__tests__/runtime-policy-service.test.ts
pnpm --filter @pine-connect/router typecheck
pnpm --filter @pine-connect/router lint
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/router
git commit -m "feat: enforce runtime tool policy"
```

Audit eligibility: applicable because runtime allow/deny reasons are security-sensitive. Compliance passes when tests cover every denial reason and no denied decision exposes token data.  
Observability eligibility: applicable because runtime denial diagnostics need stable reason codes. Compliance passes when reason codes are deterministic and request IDs are part of service input.

## Task 3: Vault Backend Token Read Path

**Files:**
- Modify: `packages/vault/src/vault-token-service.ts`
- Test: `packages/vault/src/__tests__/vault-token-service.test.ts`
- Modify: `packages/vault/src/index.ts` if exports are missing

- [ ] **Step 1: Write failing token-read tests**

Add tests that prove:

```ts
const result = await service.readAccessToken({ userConnectionId, requestId, environment, actorUserId });
expect(result).toMatchObject({ tokenType: 'access_token', scopes: ['catalog:read'] });
expect(result.rawToken).toBe('provider-access-token');
expect(auditWriter.events).toEqual([]);
expect(JSON.stringify(result)).toContain('provider-access-token');
```

Then add a separate public metadata test proving existing public APIs still do not return raw token values:

```ts
expect(JSON.stringify(await service.storeToken(input))).not.toContain('provider-access-token');
```

Run:

```bash
pnpm --filter @pine-connect/vault test -- src/__tests__/vault-token-service.test.ts
```

Expected: FAIL because `readAccessToken` does not exist.

- [ ] **Step 2: Implement backend-only read method**

Add:

```ts
export interface ReadVaultAccessTokenInput extends VaultRequestContext {
  readonly userConnectionId: string;
}

export type ReadVaultAccessTokenResult =
  | { readonly available: true; readonly rawToken: string; readonly tokenType: 'access_token'; readonly scopes: readonly string[]; readonly expiresAt: Date | null }
  | { readonly available: false; readonly reason: 'missing_provider_token' | 'provider_token_expired' };
```

`readAccessToken` must:

- call `repository.findCurrentToken({ userConnectionId, tokenType: 'access_token' })`;
- return `missing_provider_token` when absent;
- return `provider_token_expired` when `expiresAt <= now()`;
- decrypt with the same cipher context;
- not write audit directly because runtime router writes the tool-call decision audit with full context.

- [ ] **Step 3: Verify focused package checks**

Run:

```bash
pnpm --filter @pine-connect/vault test
pnpm --filter @pine-connect/vault typecheck
pnpm --filter @pine-connect/vault lint
```

Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add packages/vault
git commit -m "feat: add backend vault token read path"
```

Audit eligibility: applicable because token access is security-sensitive. Compliance passes because token read is backend-only and router owns contextual audit.  
Observability eligibility: applicable because token expiry and missing token affect runtime calls. Compliance passes when result reasons are explicit and safe.

## Task 4: Provider MCP Client And Runtime Router Service

**Files:**
- Create: `packages/router/src/provider-mcp-client.ts`
- Create: `packages/router/src/runtime-router-service.ts`
- Test: `packages/router/src/__tests__/provider-mcp-client.test.ts`
- Test: `packages/router/src/__tests__/runtime-router-service.test.ts`
- Modify: `packages/router/src/index.ts`

- [ ] **Step 1: Write failing provider client tests**

Use a stub `fetch` implementation and assert:

```ts
expect(request.url).toBe('https://provider.example/mcp');
expect(request.headers.authorization).toBe('Bearer provider-access-token');
expect(request.body).toMatchObject({
  jsonrpc: '2.0',
  method: 'tools/call',
  params: { name: 'search_products', arguments: { q: 'milk' } },
});
```

Also assert timeout/retry config:

```ts
expect(fetchCalls).toHaveLength(2);
expect(result).toMatchObject({ ok: false, reason: 'provider_call_failed' });
```

Run:

```bash
pnpm --filter @pine-connect/router test -- src/__tests__/provider-mcp-client.test.ts
```

Expected: FAIL because provider client does not exist.

- [ ] **Step 2: Implement provider client port and HTTP adapter**

Export:

```ts
export interface ProviderMcpClient {
  callTool(input: ProviderMcpCallInput): Promise<ProviderMcpCallResult>;
}
```

`HttpJsonRpcProviderMcpClient` must:

- POST JSON-RPC `tools/call` to the endpoint URL;
- set `Authorization: Bearer <token>` only when a token is provided;
- use `AbortSignal.timeout(timeoutMs)`;
- retry only failed network/5xx responses up to `maxRetries`;
- return safe error results without raw response bodies.

- [ ] **Step 3: Write failing runtime router tests**

Tests must prove:

```ts
expect(auditWriter.events[0]).toMatchObject({ eventType: 'mcp.tool_call_decision', decision: 'deny', reason: 'permission_not_granted' });
expect(providerClient.calls).toHaveLength(0);
expect(auditWriter.events[0].metadata).not.toHaveProperty('accessToken');
```

Allowed oauth2 call:

```ts
expect(providerClient.calls[0]).toMatchObject({
  nativeToolName: 'search_products',
  providerToken: 'provider-access-token',
});
expect(result.isError).toBe(false);
```

Allowed no-auth local call:

```ts
expect(providerClient.calls[0]).toMatchObject({ providerToken: null });
```

- [ ] **Step 4: Implement runtime router service**

`RuntimeRouterService.callExternalTool` must:

- call `RuntimePolicyService.decideToolCall`;
- write `mcp.tool_call_decision` audit for allow and deny;
- return safe MCP errors for deny;
- for `oauth2`, call `vaultTokenReader.readAccessToken`;
- map missing/expired token to deny audit and safe MCP error;
- for `none`, skip token read;
- call provider client only after allow and token checks;
- write `mcp.tool_call_completed` audit for provider success;
- write `mcp.tool_call_failed` audit for provider failure;
- mask provider result summaries before logs/audit metadata.

- [ ] **Step 5: Verify focused package checks**

Run:

```bash
pnpm --filter @pine-connect/router test
pnpm --filter @pine-connect/router typecheck
pnpm --filter @pine-connect/router lint
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/router
git commit -m "feat: route external mcp tool calls safely"
```

Audit eligibility: applicable because this task writes runtime tool-call decision and completion events. Compliance passes when tests verify allow, deny, and provider failure audit events without token metadata.  
Observability eligibility: applicable because provider calls are external, timeout/retry-driven hot-path operations. Compliance passes when request ID, retry count, and safe reason codes are available.

## Task 5: Gateway Dynamic External Tool Exposure

**Files:**
- Modify: `packages/mcp-gateway/src/management-tools.ts`
- Modify: `packages/mcp-gateway/src/mcp-gateway-service.ts`
- Modify: `packages/mcp-gateway/src/index.ts`
- Test: `packages/mcp-gateway/src/__tests__/management-tools.test.ts`

- [ ] **Step 1: Write failing gateway tests**

Tests must prove:

```ts
const tools = await gateway.listToolDefinitions(context);
expect(tools.map((tool) => tool.name)).toContain('swiggy_instamart__search_products');
expect(tools.map((tool) => tool.name)).toContain('list_connectors');
```

And external call delegation:

```ts
const result = await gateway.callTool({
  name: 'swiggy_instamart__search_products',
  arguments: { q: 'milk' },
  context,
});
expect(router.calls[0]).toMatchObject({ toolName: 'swiggy_instamart__search_products' });
expect(result.structuredContent).toMatchObject({ ok: true });
```

Run:

```bash
pnpm --filter @pine-connect/mcp-gateway test -- src/__tests__/management-tools.test.ts
```

Expected: FAIL because gateway only lists synchronous management tools.

- [ ] **Step 2: Add external tool port**

Add:

```ts
export interface ExternalToolProviderPort {
  listExternalTools(context: GatewayToolContext): Promise<readonly GatewayToolDefinition[]>;
  callExternalTool(input: GatewayToolCallInput): Promise<GatewayToolCallResult>;
}
```

`McpGatewayServiceOptions` accepts optional `externalTools`.

- [ ] **Step 3: Preserve management behavior**

Change `listToolDefinitions()` to:

```ts
async listToolDefinitions(context: GatewayToolContext): Promise<readonly GatewayToolDefinition[]>
```

It must return management definitions first, then external definitions. Existing management tests must be updated to `await`.

- [ ] **Step 4: Delegate non-management tools**

`callTool` must:

- dispatch existing management tools exactly as before;
- call `externalTools.callExternalTool(input)` when the name is not management and external tools are configured;
- return the existing unknown-tool error when external tools are unavailable.

- [ ] **Step 5: Verify focused package checks**

Run:

```bash
pnpm --filter @pine-connect/mcp-gateway test
pnpm --filter @pine-connect/mcp-gateway typecheck
pnpm --filter @pine-connect/mcp-gateway lint
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/mcp-gateway
git commit -m "feat: expose runtime external mcp tools"
```

Audit eligibility: applicable because dynamic tool exposure changes which model-visible tools exist. Compliance passes when denied tools are not listed by the external provider port.  
Observability eligibility: applicable because gateway tool list is a runtime hot path. Compliance passes when logic remains service-owned and request context includes request ID.

## Task 6: API Runtime Wiring And Config

**Files:**
- Modify: `packages/config/src/config-schema.ts`
- Modify: `packages/config/src/__tests__/config-schema.test.ts`
- Modify: `.env.example`
- Modify: `apps/api/package.json`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/app.ts`
- Modify: `apps/api/src/mcp/mcp-server-factory.ts`
- Modify: `apps/api/src/routes/mcp-route.ts`
- Test: `apps/api/src/__tests__/api-service-factory.test.ts`
- Test: `apps/api/src/__tests__/mcp-route.test.ts`

- [ ] **Step 1: Write failing config tests**

Assert:

```ts
expect(config.provider.allowNoAuthMcp).toBe(true);
expect(config.provider.callTimeoutMs).toBe(5000);
expect(config.provider.callMaxRetries).toBe(1);
expect(() => loadConfigFromEnv({ ...prodEnv, ALLOW_NO_AUTH_MCP: 'true' })).toThrow(/No-auth MCP exposure is not allowed in prod/u);
expect(() => loadConfigFromEnv({ ...uatEnv, AUDIT_ENABLED: 'false' })).toThrow(/AUDIT_ENABLED=false is allowed only in local/u);
```

Run:

```bash
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
```

Expected: FAIL because provider config does not exist.

- [ ] **Step 2: Add validated config**

Add to `PineConfig`:

```ts
readonly audit: { readonly enabled: boolean };
readonly provider: {
  readonly allowNoAuthMcp: boolean;
  readonly callTimeoutMs: number;
  readonly callMaxRetries: number;
};
```

Rules:

- `AUDIT_ENABLED=false` is allowed only in local.
- `ALLOW_NO_AUTH_MCP=true` is allowed only in local/dev.
- `PINE_ENV=prod` rejects `ALLOW_NO_AUTH_MCP=true`.
- timeout range: `100..30000`.
- retries range: `0..3`.

- [ ] **Step 3: Write failing API route tests**

Add tests for `/mcp`:

```ts
expect(toolNames).toContain('local_test_echo__echo');
expect(deniedResponse.error.message).toContain('not allowed');
expect(providerClient.calls).toHaveLength(0);
expect(auditEvents).toContainEqual(expect.objectContaining({
  eventType: 'mcp.tool_call_decision',
  decision: 'deny',
  reason: 'permission_not_granted',
}));
```

Allowed call:

```ts
expect(providerClient.calls[0]).toMatchObject({ nativeToolName: 'echo' });
expect(response.result.structuredContent).toMatchObject({ ok: true });
```

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/mcp-route.test.ts src/__tests__/api-service-factory.test.ts
```

Expected: FAIL because API does not wire router services.

- [ ] **Step 4: Wire API services**

Update `ApiServiceBundle` with:

```ts
readonly runtimeRouterService: Pick<RuntimeRouterService, 'listExternalTools' | 'callExternalTool'>;
```

`createApiServiceFactory` must construct:

- `RuntimePolicyService`
- `VaultTokenService` with `readAccessToken`
- `HttpJsonRpcProviderMcpClient`
- `RuntimeRouterService`

Update app service validation and unsupported service fallback.

- [ ] **Step 5: Update MCP server factory**

`createPineMcpServer` must become async:

```ts
export async function createPineMcpServer(input: CreatePineMcpServerInput): Promise<McpServer>
```

It must await `gateway.listToolDefinitions(context)`.

For external tool names, register:

```ts
inputSchema: z.record(z.string(), z.unknown()).optional()
```

or an equivalent `z.object({}).passthrough()` schema that preserves arbitrary provider arguments.

- [ ] **Step 6: Verify focused package checks**

Run:

```bash
pnpm --filter @pine-connect/config test
pnpm --filter @pine-connect/api test -- src/__tests__/mcp-route.test.ts src/__tests__/api-service-factory.test.ts
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/api lint
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add packages/config apps/api .env.example
git commit -m "feat: wire runtime router into mcp api"
```

Audit eligibility: applicable because API wiring affects runtime tool-call decisions and prod audit startup rules. Compliance passes when config tests reject unsafe prod settings and route tests assert audit events.  
Observability eligibility: applicable because API wiring adds external provider calls and timeout/retry settings. Compliance passes when request IDs flow into router calls and route tests cover safe errors.

## Task 7: Runtime Documentation, Smoke Coverage, And Tracker

**Files:**
- Modify: `scripts/smoke/local-e2e-demo-smoke.mjs`
- Modify: `docs/development/mcp-local-testing.md`
- Modify: `docs/development/local-runtime.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Test: `scripts/smoke/*.test.mjs`

- [ ] **Step 1: Extend smoke tests without requiring live provider server**

Add smoke assertions that:

```js
assertToolListIncludes('list_connectors');
assertToolListIncludes('local_test_echo__echo');
assertNoSensitiveKeys(smokeOutput, ['token', 'secret', 'authorization', 'cookie', 'ciphertext']);
```

The smoke may stop before the provider call if the local fixture server is not part of Slice 9. It must prove dynamic exposure is policy-gated.

- [ ] **Step 2: Update docs**

Document:

- `ALLOW_NO_AUTH_MCP`
- `PROVIDER_CALL_TIMEOUT_MS`
- `PROVIDER_CALL_MAX_RETRIES`
- `AUDIT_ENABLED`
- external tool exposure is policy-gated;
- real local fixture and Swiggy validation remain Slice 10.

- [ ] **Step 3: Update phase tracker**

Mark:

```markdown
- [x] Complete Slice 9 router, policy enforcement, audit, and masking.
```

Keep these unchecked:

```markdown
- [ ] Complete full Keycloak callback persistence.
- [ ] Validate local no-auth MCP in local/dev.
- [ ] Validate live Swiggy MCP.
- [ ] Prepare UAT flow.
- [ ] Prepare production readiness checklist.
```

- [ ] **Step 4: Run final verification**

Run:

```bash
pnpm verify
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/smoke docs/development docs/product
git commit -m "docs: mark slice 9 runtime enforcement complete"
```

Audit eligibility: applicable because docs and smoke claim runtime enforcement behavior. Compliance passes when smoke and docs do not print secrets.  
Observability eligibility: applicable because docs expose runtime diagnostic config. Compliance passes when timeout/retry/audit flags are documented with environment rules.

## Final Review

After all tasks:

1. Run `pnpm verify`.
2. Dispatch final spec compliance review against:
   - `docs/product/2026-05-05-pine-connect-product.md`
   - `docs/product/2026-05-05-pine-connect-phase-tracker.md`
   - `docs/superpowers/specs/2026-05-06-phase-1-mcp-gateway-architecture-design.md`
   - `docs/superpowers/specs/2026-05-07-slice-9-router-policy-audit-masking-design.md`
   - this plan
3. Dispatch final code quality review.
4. Fix review findings and rerun focused tests plus `pnpm verify`.
5. Use `superpowers:finishing-a-development-branch`.

Residual risks to report:

- Live Swiggy validation remains Slice 10.
- Local no-auth fixture server remains Slice 10.
- Full Keycloak callback persistence is still unchecked in the phase tracker.
- Production KMS adapter remains Phase 3.
- Redis policy cache and BullMQ audit fan-out are represented by ports/config and remain hardening work unless implemented during this slice.

