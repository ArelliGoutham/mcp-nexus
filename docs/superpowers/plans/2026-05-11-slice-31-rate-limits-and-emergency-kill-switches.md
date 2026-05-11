# Slice 31 Rate Limits And Emergency Kill Switches Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Subagents must also follow `docs/engineering/agent-development-process.md` and `docs/engineering/module-boundaries.md`.

**Goal:** Add configurable runtime safety controls that stop unsafe, disabled, or runaway MCP tool calls before any downstream MCP request is made.

**Architecture:** Add a focused security policy module for rate-limit and kill-switch decisions, persist policy/override state through database-backed ports, and enforce the composed policy inside the router runtime before token reads and downstream MCP calls. Admin routes and UI expose safe kill-switch and policy controls with server-side RBAC, while audit and release-gate evidence remain masked.

**Tech Stack:** TypeScript, Zod, Kysely/PostgreSQL, optional Redis-backed rate counter adapter with in-memory test adapter, Fastify admin services, Next.js admin UI, router runtime policy, `@pine-connect/audit`, Vitest, Node smoke scripts, Docusaurus/OpenAPI.

---

## Scope

Slice 31 introduces production safety controls for runtime MCP routing.

In scope:

- Layered per-user, provider, MCP server, endpoint, and tool rate-limit evaluation.
- Risk-based default rate-limit policy using environment/config/database-driven values.
- Emergency kill-switch records for provider, MCP server, endpoint, and tool scopes.
- Admin kill-switch controls protected server-side by `pine_security_admin` and `pine_admin`.
- Runtime enforcement before provider token resolution and downstream MCP calls.
- Masked audit events for rate-limit denials, kill-switch denials, and kill-switch changes.
- Release-gate evidence proving disabled targets and limit denials are masked and fail before external MCP calls.
- Local deterministic adapters and fixture defaults for tests only.

Out of scope:

- Immutable audit sink and alert sink delivery. Those are Slice 32.
- User confirmation for high-risk tools. That is Slice 33.
- Billing, marketplace throttling, tenant plans, or external provider self-service.
- Cloud-specific Redis provisioning or production deployment automation.

## Existing Baseline To Preserve

- `packages/router/src/runtime-router-service.ts` already writes runtime decision audit events and must continue to avoid raw provider payloads.
- `packages/router/src/runtime-policy-service.ts` already performs runtime status and environment policy decisions before external MCP calls.
- `packages/router/src/masking.ts` already provides safe masking helpers for audit metadata.
- `apps/api/src/admin/admin-rbac.ts` already centralizes admin role/capability checks.
- `apps/api/src/admin/admin-registry-mutation-service.ts` and `admin-status-service.ts` already keep admin business decisions outside route handlers.
- `apps/api/src/routes/admin-route.ts` already exposes admin APIs and masked audit/operations views.
- `packages/audit` already defines audit event shapes and masked read schemas.
- Local/dev no-auth MCP fixtures and local runtime tests must keep working.

## Security Policy

- Security critical: yes.
- Audit eligibility: applicable. Runtime denials and kill-switch mutations affect runtime allow/deny decisions and emergency controls.
- Audit fail policy for this slice: best-effort for current mutable audit writer, with deterministic local evidence. Slice 32 will add immutable audit fail-closed policy for security-critical events.
- Production fail-closed behavior: missing or unreadable production rate-limit/kill-switch policy denies runtime routing with safe reason `runtime_safety_policy_unavailable` unless an explicit lower-environment test adapter is configured.
- Lower-environment behavior: local/dev may use in-memory rate counters and local fixture policy defaults. Fixture defaults must live in tests or local seed fixtures, not production config constants.
- RBAC: `pine_security_admin` can create, update, deactivate, and read kill switches and rate-limit policies. `pine_admin` can read controls and can activate provider/tool emergency disables only if the server-side policy grants the specific capability. `pine_readonly_admin` can read safe summaries only. `end_user` has no admin safety-control access.
- Sensitive fields: provider access tokens, refresh tokens, auth codes, callback state, cookies, API keys, endpoint URLs with query strings, auth config refs, provider response bodies, tool request payload bodies, raw user prompts, database URLs, Redis URLs, and KMS material must not appear in audit metadata, logs, traces, API responses, admin UI, smoke output, or docs evidence.
- Safe identifiers: provider slug, MCP server slug, endpoint ID, tool ID, tool slug, risk class, environment, decision, reason code, actor user ID, request ID, and coarse limit bucket metadata are allowed when already masked by existing audit read models.
- Observability: applicable. Denials must emit structured safe reason codes, correlation/request IDs, policy version IDs, and counter scope summaries without raw request payloads.

## Policy Model

Implement one composed runtime safety decision before downstream routing:

```text
runtime request
  -> existing auth/session/MCP request parsing
  -> runtime safety policy
      -> emergency kill-switch lookup
      -> rate-limit policy resolution
      -> rate counter consume/check
  -> provider token resolution
  -> downstream MCP call
```

Decision priority:

1. If policy store is unavailable in production, deny with `runtime_safety_policy_unavailable`.
2. If any matching kill switch is active, deny with `emergency_kill_switch_active`.
3. If any layered rate limit is exceeded, deny with `rate_limit_exceeded`.
4. Otherwise allow runtime routing to continue.

Layer priority for kill switches:

1. Tool-specific kill switch.
2. Endpoint-specific kill switch.
3. MCP-server kill switch.
4. Provider kill switch.

Rate limits are cumulative rather than first-match only. A request must pass every applicable layer:

- User global limit.
- User + provider limit.
- User + provider + MCP-server limit.
- User + provider + MCP-server + tool limit.
- Optional endpoint limit when endpoint ID is available.
- Optional global provider/tool safety limit for known high-risk tools.

Risk-based defaults:

- Risk class must come from registry/tool metadata or database policy, not hardcoded runtime constants.
- Unknown risk class in production must use the most restrictive configured policy or deny if no restrictive default exists.
- Test/local fixture defaults may be hardcoded only in test helpers or seed fixtures.

## Expected File Map

- Create: `packages/security/package.json`
- Create: `packages/security/tsconfig.json`
- Create: `packages/security/tsconfig.build.json`
- Create: `packages/security/vitest.config.ts`
- Create: `packages/security/src/index.ts`
- Create: `packages/security/src/rate-limit-policy.ts`  
  Domain types, Zod schemas, scope composition, risk-default resolution, and safe denial reason codes.
- Create: `packages/security/src/kill-switch-policy.ts`  
  Domain types, Zod schemas, matching order, and safe kill-switch decision helpers.
- Create: `packages/security/src/runtime-safety-policy-service.ts`  
  Composes kill-switch and rate-limit checks behind ports.
- Create: `packages/security/src/in-memory-rate-limit-store.ts`  
  Deterministic lower-environment/test adapter only.
- Create: `packages/security/src/security-ports.ts`  
  Repository and counter ports with TSDoc.
- Create: `packages/security/src/__tests__/rate-limit-policy.test.ts`
- Create: `packages/security/src/__tests__/kill-switch-policy.test.ts`
- Create: `packages/security/src/__tests__/runtime-safety-policy-service.test.ts`
- Modify: `packages/security` references in root workspace config if required by current monorepo setup.
- Modify: `packages/db/src/migrations/0011_create_runtime_safety_controls.ts`  
  Create rate-limit policy, kill-switch, and optional counter tables if counters are database-backed for local/test.
- Modify: `packages/db/src/migrator.ts`
- Modify: `packages/db/src/__tests__/registry-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/migration-smoke.test.ts`
- Create: `packages/db/src/security/kysely-runtime-safety-repository.ts`
- Create: `packages/db/src/__tests__/runtime-safety-repository.test.ts`
- Modify: `packages/db/src/index.ts`
- Modify: `packages/audit/src/audit-schemas.ts`  
  Add event types for runtime safety denials and kill-switch mutations.
- Modify: `packages/audit/src/__tests__/audit-schemas.test.ts`
- Modify: `packages/router/src/runtime-policy-service.ts`  
  Accept and call the runtime safety policy before returning allow.
- Modify: `packages/router/src/runtime-router-service.ts`  
  Ensure safety denial happens before token resolution and provider client calls, and emits masked audit events.
- Modify: `packages/router/src/router-schemas.ts`
- Modify: `packages/router/src/index.ts`
- Modify: `packages/router/src/__tests__/runtime-policy-service.test.ts`
- Modify: `packages/router/src/__tests__/runtime-router-service.test.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`  
  Wire production database repository and lower-environment local adapter.
- Modify: `apps/api/src/admin/admin-rbac.ts`  
  Add server-side safety-control capabilities.
- Create: `apps/api/src/admin/admin-runtime-safety-service.ts`
- Create: `apps/api/src/admin/__tests__/admin-runtime-safety-service.test.ts`
- Modify: `apps/api/src/routes/admin-route.ts`  
  Add kill-switch and rate-limit admin endpoints.
- Modify: `apps/api/src/__tests__/admin-route.test.ts`
- Modify: `apps/api/src/__tests__/admin-rbac.test.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`
- Modify: `apps/web/src/lib/admin-api-client.ts`
- Create: `apps/web/src/components/admin/admin-runtime-safety-controls.tsx`
- Create: `apps/web/src/components/admin/admin-runtime-safety-controls.test.tsx`
- Modify: `apps/web/src/app/admin/operations/page.tsx` or create `apps/web/src/app/admin/security/page.tsx`
- Modify: `apps/web/src/app/admin/admin-routes.test.tsx`
- Create: `scripts/smoke/phase-3-runtime-safety-report.mjs`
- Create: `scripts/smoke/phase-3-runtime-safety-report.test.mjs`
- Modify: `package.json`  
  Add `smoke:phase3:runtime-safety`.
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`
- Modify: `apps/docs/docs/operations/admin-dashboard.md`
- Regenerate: `apps/docs/docs/api-reference/generated/*` after OpenAPI changes.

## Task 1: Add Runtime Safety Domain Package

Security critical: yes. This task creates policy-only code with no database or router side effects.

**Files:**

- Create: `packages/security/package.json`
- Create: `packages/security/tsconfig.json`
- Create: `packages/security/tsconfig.build.json`
- Create: `packages/security/vitest.config.ts`
- Create: `packages/security/src/index.ts`
- Create: `packages/security/src/rate-limit-policy.ts`
- Create: `packages/security/src/kill-switch-policy.ts`
- Create: `packages/security/src/security-ports.ts`
- Create: `packages/security/src/__tests__/rate-limit-policy.test.ts`
- Create: `packages/security/src/__tests__/kill-switch-policy.test.ts`

- [ ] **Step 1: Write failing rate-limit policy tests**

Create tests proving scope composition and risk defaults:

```ts
import { describe, expect, it } from 'vitest';
import {
  buildRateLimitScopes,
  resolveRiskRateLimitPolicy,
} from '../rate-limit-policy.js';

describe('rate limit policy', () => {
  it('builds cumulative user/provider/mcp/tool scopes without payload data', () => {
    expect(
      buildRateLimitScopes({
        userId: 'user_123',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_abc',
        toolWireName: 'swiggy__create_order',
      }),
    ).toEqual([
      { kind: 'user', key: 'user:user_123' },
      { kind: 'user_provider', key: 'user:user_123:provider:pinecommerce' },
      { kind: 'user_provider_mcp', key: 'user:user_123:provider:pinecommerce:mcp:swiggy' },
      {
        kind: 'user_provider_mcp_endpoint',
        key: 'user:user_123:provider:pinecommerce:mcp:swiggy:endpoint:endpoint_abc',
      },
      {
        kind: 'user_provider_mcp_tool',
        key: 'user:user_123:provider:pinecommerce:mcp:swiggy:tool:swiggy__create_order',
      },
    ]);
  });

  it('resolves unknown risk to the configured restrictive default', () => {
    const policy = resolveRiskRateLimitPolicy({
      riskClass: 'unknown',
      configuredDefaults: {
        low: { limit: 120, windowSeconds: 60 },
        medium: { limit: 60, windowSeconds: 60 },
        high: { limit: 5, windowSeconds: 60 },
        restricted: { limit: 1, windowSeconds: 60 },
        unknown: { limit: 2, windowSeconds: 60 },
      },
    });

    expect(policy).toEqual({ limit: 2, windowSeconds: 60 });
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run:

```bash
pnpm --filter @pine-connect/security exec vitest run src/__tests__/rate-limit-policy.test.ts
```

Expected: FAIL because `@pine-connect/security` does not exist yet.

- [ ] **Step 3: Write failing kill-switch policy tests**

Create tests proving most-specific active kill switch wins:

```ts
import { describe, expect, it } from 'vitest';
import { evaluateKillSwitchDecision } from '../kill-switch-policy.js';

describe('kill switch policy', () => {
  it('denies with the most specific active kill switch', () => {
    const decision = evaluateKillSwitchDecision({
      target: {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_abc',
        toolWireName: 'swiggy__create_order',
      },
      records: [
        { id: 'ks_provider', scope: 'provider', providerSlug: 'pinecommerce', active: true, reason: 'provider outage' },
        {
          id: 'ks_tool',
          scope: 'tool',
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy',
          toolWireName: 'swiggy__create_order',
          active: true,
          reason: 'unsafe writes',
        },
      ],
    });

    expect(decision).toEqual({
      allowed: false,
      reason: 'emergency_kill_switch_active',
      killSwitchId: 'ks_tool',
      scope: 'tool',
    });
  });
});
```

- [ ] **Step 4: Implement minimal domain package**

Implement exported TSDoc-covered types and pure helpers:

- `RateLimitScopeKind`
- `RateLimitRule`
- `RiskClass` as `low | medium | high | restricted | unknown`
- `buildRateLimitScopes()`
- `resolveRiskRateLimitPolicy()`
- `KillSwitchScope` as `provider | mcp_server | endpoint | tool`
- `evaluateKillSwitchDecision()`
- safe denial reason union:
  - `runtime_safety_policy_unavailable`
  - `emergency_kill_switch_active`
  - `rate_limit_exceeded`

Do not include production numeric defaults in runtime code. Require callers to pass configured defaults.

- [ ] **Step 5: Run focused tests**

Run:

```bash
pnpm --filter @pine-connect/security exec vitest run src/__tests__/rate-limit-policy.test.ts src/__tests__/kill-switch-policy.test.ts
```

Expected: PASS.

## Task 2: Add Runtime Safety Service And Local Counter Adapter

Security critical: yes. This task composes rate-limit and kill-switch policies behind replaceable ports.

**Files:**

- Modify: `packages/security/src/security-ports.ts`
- Create: `packages/security/src/runtime-safety-policy-service.ts`
- Create: `packages/security/src/in-memory-rate-limit-store.ts`
- Create: `packages/security/src/__tests__/runtime-safety-policy-service.test.ts`
- Modify: `packages/security/src/index.ts`

- [ ] **Step 1: Write failing service tests**

Cover three behaviors:

- active kill switch denies before consuming counters;
- exceeded rate limit denies with safe metadata;
- store failure in prod denies with `runtime_safety_policy_unavailable`.

Use a fake store that records calls:

```ts
expect(result).toMatchObject({
  allowed: false,
  reason: 'emergency_kill_switch_active',
  target: {
    providerSlug: 'pinecommerce',
    mcpServerSlug: 'swiggy',
    toolWireName: 'swiggy__create_order',
  },
});
expect(rateStore.consumeCalls).toHaveLength(0);
```

- [ ] **Step 2: Run test to verify failure**

Run:

```bash
pnpm --filter @pine-connect/security exec vitest run src/__tests__/runtime-safety-policy-service.test.ts
```

Expected: FAIL because the service does not exist.

- [ ] **Step 3: Implement ports**

Define ports with TSDoc:

```ts
export interface RuntimeSafetyPolicyRepository {
  listActiveKillSwitches(input: RuntimeSafetyTarget): Promise<readonly KillSwitchRecord[]>;
  listRateLimitRules(input: RuntimeSafetyTarget): Promise<readonly ConfiguredRateLimitRule[]>;
}

export interface RateLimitCounterStore {
  consume(input: RateLimitConsumeInput): Promise<RateLimitConsumeResult>;
}
```

`RateLimitConsumeInput` must include `scopeKey`, `limit`, `windowSeconds`, `now`, `requestId`, and safe target metadata. It must not include request body, provider token, endpoint URL, or auth config refs.

- [ ] **Step 4: Implement runtime safety service**

Implement `RuntimeSafetyPolicyService.evaluate(input)` to:

1. Read active kill switches.
2. Deny immediately when a matching kill switch exists.
3. Read configured rate-limit rules.
4. Build cumulative scopes from the request target.
5. Consume each applicable counter.
6. Deny on the first exceeded layer with safe scope kind and retry metadata.
7. Deny in production when repository or counter store is unavailable.
8. Allow lower-environment tests to opt into local fallback through explicit constructor config.

- [ ] **Step 5: Implement in-memory counter adapter**

Implement only for deterministic tests and local fixtures:

- fixed-window semantics are acceptable for Slice 31;
- injectable clock is required;
- keys expire by `windowSeconds`;
- exported docs must state it is not a production adapter.

- [ ] **Step 6: Run focused tests**

Run:

```bash
pnpm --filter @pine-connect/security exec vitest run src/__tests__/runtime-safety-policy-service.test.ts
```

Expected: PASS.

## Task 3: Persist Rate Policies And Kill Switch Records

Security critical: yes. This task adds database state while keeping production values data-driven.

**Files:**

- Modify: `packages/db/src/migrations/0011_create_runtime_safety_controls.ts`
- Modify: `packages/db/src/migrator.ts`
- Modify: `packages/db/src/__tests__/registry-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/migration-smoke.test.ts`
- Create: `packages/db/src/security/kysely-runtime-safety-repository.ts`
- Create: `packages/db/src/__tests__/runtime-safety-repository.test.ts`
- Modify: `packages/db/src/index.ts`

- [ ] **Step 1: Write failing migration tests**

Assert migration provider exposes `0011_create_runtime_safety_controls` and smoke migration creates:

- `runtime_rate_limit_policies`;
- `runtime_kill_switches`;
- indexes for active kill-switch target lookup;
- constraints for valid scope and environment values.

- [ ] **Step 2: Run migration tests to verify failure**

Run:

```bash
pnpm --filter @pine-connect/db exec vitest run src/__tests__/registry-migration-provider.test.ts src/__tests__/migration-smoke.test.ts
```

Expected: FAIL because migration `0011` is missing.

- [ ] **Step 3: Write repository tests**

Cover:

- create active provider kill switch;
- deactivate kill switch;
- list active matching provider/MCP/tool kill switches;
- read configured rate-limit policies by environment and target;
- reject records with endpoint URLs, auth refs, or raw reason payload objects.

The repository must store human reason text, but tests must prove serialized API/audit metadata never includes sensitive fields.

- [ ] **Step 4: Implement migration**

Create tables with database-enforced shape:

```text
runtime_kill_switches
  id text primary key
  scope text not null check in ('provider','mcp_server','endpoint','tool')
  environment text not null check in ('local','dev','uat','prod')
  provider_slug text not null
  mcp_server_slug text null
  endpoint_id text null
  tool_wire_name text null
  active boolean not null default true
  reason text not null
  created_by_user_id text not null
  deactivated_by_user_id text null
  created_at timestamptz not null
  deactivated_at timestamptz null
```

```text
runtime_rate_limit_policies
  id text primary key
  environment text not null check in ('local','dev','uat','prod')
  risk_class text not null check in ('low','medium','high','restricted','unknown')
  scope_kind text not null
  provider_slug text null
  mcp_server_slug text null
  endpoint_id text null
  tool_wire_name text null
  limit_count integer not null check limit_count > 0
  window_seconds integer not null check window_seconds > 0
  active boolean not null default true
  source text not null check in ('database','config','fixture')
  created_at timestamptz not null
  updated_at timestamptz not null
```

Do not seed production numeric values in the migration. Local fixture seeds may be added only under explicit test/fixture paths.

- [ ] **Step 5: Implement Kysely repository**

Implement the `RuntimeSafetyPolicyRepository` port. Repository methods must return only safe fields needed by policy evaluation. No endpoint URL, auth config ref, provider response body, or request payload data can be returned.

- [ ] **Step 6: Run focused db tests**

Run:

```bash
pnpm --filter @pine-connect/db exec vitest run src/__tests__/runtime-safety-repository.test.ts src/__tests__/migration-smoke.test.ts
```

Expected: PASS.

## Task 4: Add Audit Event Types And Masking Tests

Security critical: yes. Runtime denials and emergency-control changes are audit-eligible.

**Files:**

- Modify: `packages/audit/src/audit-schemas.ts`
- Modify: `packages/audit/src/__tests__/audit-schemas.test.ts`

- [ ] **Step 1: Write failing audit schema tests**

Add tests for safe events:

- `runtime.rate_limit_denied`
- `runtime.kill_switch_denied`
- `admin.kill_switch_activated`
- `admin.kill_switch_deactivated`
- `admin.rate_limit_policy_updated`

Each event must accept safe metadata:

```ts
{
  providerSlug: 'pinecommerce',
  mcpServerSlug: 'swiggy',
  toolWireName: 'swiggy__create_order',
  environment: 'prod',
  reason: 'rate_limit_exceeded',
  scopeKind: 'user_provider_mcp_tool',
  policyId: 'rlp_123',
}
```

And reject or mask sensitive metadata keys including:

- `accessToken`;
- `refreshToken`;
- `authorizationCode`;
- `cookie`;
- `endpointUrl`;
- `authConfigRef`;
- `rawProviderResponse`;
- `toolRequestPayload`.

- [ ] **Step 2: Run test to verify failure**

Run:

```bash
pnpm --filter @pine-connect/audit exec vitest run src/__tests__/audit-schemas.test.ts
```

Expected: FAIL because event types are not registered.

- [ ] **Step 3: Add event types and metadata validation**

Extend schema constants rather than accepting arbitrary strings. Keep metadata shape permissive only after applying existing sensitive-key masking rules. If current audit writer accepts generic metadata, add tests at the call-site in router/admin services to prove sensitive keys are absent.

- [ ] **Step 4: Run audit tests**

Run:

```bash
pnpm --filter @pine-connect/audit exec vitest run src/__tests__/audit-schemas.test.ts
```

Expected: PASS.

## Task 5: Enforce Runtime Safety Before Downstream MCP Calls

Security critical: yes. This is the main production runtime boundary.

**Files:**

- Modify: `packages/router/src/runtime-policy-service.ts`
- Modify: `packages/router/src/runtime-router-service.ts`
- Modify: `packages/router/src/router-schemas.ts`
- Modify: `packages/router/src/index.ts`
- Modify: `packages/router/src/__tests__/runtime-policy-service.test.ts`
- Modify: `packages/router/src/__tests__/runtime-router-service.test.ts`

- [ ] **Step 1: Write failing runtime policy tests**

Add tests proving:

- kill-switch denial returns safe reason `emergency_kill_switch_active`;
- rate-limit denial returns safe reason `rate_limit_exceeded`;
- safety policy unavailable in prod returns `runtime_safety_policy_unavailable`;
- local/dev fixture mode can use an in-memory adapter.

- [ ] **Step 2: Write failing router orchestration tests**

In `runtime-router-service.test.ts`, assert denial order:

```ts
const result = await harness.call({
  toolPayload: { accessToken: 'must-not-appear', orderId: 'order_123' },
});

expect(result.ok).toBe(false);
expect(harness.tokenResolver.calls).toHaveLength(0);
expect(harness.providerClient.calls).toHaveLength(0);
expect(JSON.stringify(harness.auditWriter.events)).not.toMatch(/must-not-appear|order_123/iu);
expect(harness.auditWriter.events).toContainEqual(
  expect.objectContaining({
    eventType: 'runtime.kill_switch_denied',
    decision: 'deny',
    reason: 'emergency_kill_switch_active',
  }),
);
```

- [ ] **Step 3: Run tests to verify failure**

Run:

```bash
pnpm --filter @pine-connect/router exec vitest run src/__tests__/runtime-policy-service.test.ts src/__tests__/runtime-router-service.test.ts
```

Expected: FAIL because router has no runtime safety dependency yet.

- [ ] **Step 4: Add runtime safety dependency**

Inject `RuntimeSafetyPolicyService` or a narrow `RuntimeSafetyEvaluator` port into router services. Keep route handlers untouched. The router must call safety evaluation before:

- provider token lookup;
- token refresh;
- downstream provider MCP client call;
- success audit event.

- [ ] **Step 5: Add safe denial audit**

Write exactly one denial audit event per denied runtime request. Metadata may include:

- request ID;
- actor user ID;
- environment;
- provider slug;
- MCP server slug;
- endpoint ID;
- tool slug;
- risk class;
- denial reason;
- kill-switch ID or rate-limit policy ID;
- scope kind;
- retry-after seconds if available.

Metadata must not include request payload, provider native tool payload, raw endpoint URL, tokens, cookies, auth config refs, or raw provider responses.

- [ ] **Step 6: Run focused router tests**

Run:

```bash
pnpm --filter @pine-connect/router exec vitest run src/__tests__/runtime-policy-service.test.ts src/__tests__/runtime-router-service.test.ts
```

Expected: PASS.

## Task 6: Wire Runtime Safety In API Service Factory

Security critical: yes. Production must not silently run without safety controls.

**Files:**

- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/__tests__/api-service-factory.test.ts`
- Modify: `packages/config/src/config-schema.ts`
- Modify: `packages/config/src/__tests__/config-schema.test.ts`

- [ ] **Step 1: Write failing config tests**

Add config tests proving:

- production requires an explicit rate-limit counter adapter config;
- production requires database-backed kill-switch policy repository;
- local/dev may use deterministic in-memory rate-limit counters;
- no production numeric rate-limit defaults are hardcoded in config schema.

- [ ] **Step 2: Write failing service factory tests**

Assert production factory refuses to start without runtime safety wiring and local/dev factory wires the in-memory adapter only when `environment !== 'prod'`.

- [ ] **Step 3: Run tests to verify failure**

Run:

```bash
pnpm --filter @pine-connect/config exec vitest run src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/api exec vitest run src/__tests__/api-service-factory.test.ts
```

Expected: FAIL because config/service wiring is absent.

- [ ] **Step 4: Implement config and factory wiring**

Add config fields that select adapters and policy sources. Values must come from environment/config/database. Do not add production limit numbers as code constants.

Production behavior:

- fail startup if runtime safety repository is unavailable;
- fail startup if counter adapter config is missing;
- fail runtime closed if policy read fails after startup.

Lower-environment behavior:

- local/dev may construct `InMemoryRateLimitStore`;
- fixture rate-limit values can be provided by test fixtures or seed data only.

- [ ] **Step 5: Run focused API/config tests**

Run:

```bash
pnpm --filter @pine-connect/config exec vitest run src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/api exec vitest run src/__tests__/api-service-factory.test.ts
```

Expected: PASS.

## Task 7: Add Admin Runtime Safety Service With RBAC

Security critical: yes. React hiding is not authorization; server-side policy must authorize every mutation.

**Files:**

- Modify: `apps/api/src/admin/admin-rbac.ts`
- Create: `apps/api/src/admin/admin-runtime-safety-service.ts`
- Create: `apps/api/src/admin/__tests__/admin-runtime-safety-service.test.ts`
- Modify: `apps/api/src/__tests__/admin-rbac.test.ts`

- [ ] **Step 1: Write failing RBAC tests**

Cover:

- `pine_security_admin` can activate/deactivate kill switches and update policies;
- `pine_admin` can read controls and can activate emergency disables only if the server-side capability is present;
- `pine_readonly_admin` can read controls but cannot mutate;
- `end_user` cannot read or mutate admin safety controls.

- [ ] **Step 2: Write failing service tests**

Assert:

- unauthorized mutations do not call repository;
- authorized activation writes `admin.kill_switch_activated`;
- authorized deactivation writes `admin.kill_switch_deactivated`;
- audit metadata masks reason text if it contains sensitive-looking keys;
- returned DTOs never include endpoint URLs, auth refs, tokens, or raw payloads.

- [ ] **Step 3: Run tests to verify failure**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/__tests__/admin-rbac.test.ts src/admin/__tests__/admin-runtime-safety-service.test.ts
```

Expected: FAIL because capabilities and service do not exist.

- [ ] **Step 4: Implement admin service**

Service methods:

- `listRuntimeSafetyControls(actor, filters)`;
- `activateKillSwitch(actor, input)`;
- `deactivateKillSwitch(actor, id)`;
- `upsertRateLimitPolicy(actor, input)`.

Routes must not own permission decisions. The service must call the RBAC helper before repository writes and must write masked audit events after successful mutation. If audit write fails, return a safe `503` for mutation only if existing admin audit policy for security actions already fails closed; otherwise log masked failure and return success with mutation persisted. Record the chosen behavior in implementation notes.

- [ ] **Step 5: Run focused service tests**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/__tests__/admin-rbac.test.ts src/admin/__tests__/admin-runtime-safety-service.test.ts
```

Expected: PASS.

## Task 8: Add Admin API Endpoints And OpenAPI

Security critical: yes. Admin APIs expose emergency controls.

**Files:**

- Modify: `apps/api/src/routes/admin-route.ts`
- Modify: `apps/api/src/__tests__/admin-route.test.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`

- [ ] **Step 1: Write failing route tests**

Add tests for:

- `GET /admin/runtime-safety` returns safe summaries to `pine_security_admin`, `pine_admin`, and `pine_readonly_admin`;
- `POST /admin/runtime-safety/kill-switches` denies `end_user` and `pine_readonly_admin`;
- `POST /admin/runtime-safety/kill-switches` accepts provider/MCP/endpoint/tool scopes for `pine_security_admin`;
- `POST /admin/runtime-safety/kill-switches/:id/deactivate` requires mutation capability;
- invalid payloads return safe `400` without echoing raw reason text containing secrets.

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/__tests__/admin-route.test.ts src/__tests__/openapi-generation.test.ts
```

Expected: FAIL because routes and schemas do not exist.

- [ ] **Step 3: Add route handlers that delegate to service**

Route handlers must:

- parse with Zod/JSON schema;
- call `AdminRuntimeSafetyService`;
- return safe DTOs;
- avoid business decisions in route code;
- use existing admin auth/RBAC patterns.

- [ ] **Step 4: Add OpenAPI schemas**

OpenAPI must describe safe request/response fields only. Do not document internal counter keys, raw endpoint URLs, auth config refs, provider tokens, or raw tool payloads.

- [ ] **Step 5: Run focused route/OpenAPI tests**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/__tests__/admin-route.test.ts src/__tests__/openapi-generation.test.ts
```

Expected: PASS.

## Task 9: Add Admin UI Controls

Security critical: yes for displayed controls; authorization remains server-side.

**Files:**

- Modify: `apps/web/src/lib/admin-api-client.ts`
- Create: `apps/web/src/components/admin/admin-runtime-safety-controls.tsx`
- Create: `apps/web/src/components/admin/admin-runtime-safety-controls.test.tsx`
- Modify: `apps/web/src/app/admin/operations/page.tsx` or create `apps/web/src/app/admin/security/page.tsx`
- Modify: `apps/web/src/app/admin/admin-routes.test.tsx`

- [ ] **Step 1: Write failing UI tests**

Cover:

- security admins see active kill switches and scoped disable controls;
- readonly admins see disabled mutation controls;
- API errors show safe messages;
- no endpoint URL query string, token-like value, auth config ref, or raw provider payload appears in rendered text.

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
pnpm --filter @pine-connect/web exec vitest run src/components/admin/admin-runtime-safety-controls.test.tsx src/app/admin/admin-routes.test.tsx
```

Expected: FAIL because UI components/routes do not exist.

- [ ] **Step 3: Implement admin API client methods**

Add methods:

- `listRuntimeSafetyControls()`;
- `activateKillSwitch(input)`;
- `deactivateKillSwitch(id)`;
- `upsertRateLimitPolicy(input)`.

The client must use safe DTOs from admin API. It must not construct endpoint URLs or auth refs from registry internals.

- [ ] **Step 4: Implement UI**

Use the existing admin shell patterns. Include:

- kill-switch list with provider/MCP/endpoint/tool scope;
- activate/deactivate buttons where capability allows;
- rate-limit policy table with environment, risk class, scope, limit, and window;
- safe empty/loading/error states.

Do not add in-app explanatory text that substitutes for security docs. Keep controls operational and concise.

- [ ] **Step 5: Run focused UI tests**

Run:

```bash
pnpm --filter @pine-connect/web exec vitest run src/components/admin/admin-runtime-safety-controls.test.tsx src/app/admin/admin-routes.test.tsx
```

Expected: PASS.

## Task 10: Add Runtime Safety Release-Gate Evidence

Security critical: yes. Release evidence must prove enforcement and masking without using live secrets.

**Files:**

- Create: `scripts/smoke/phase-3-runtime-safety-report.mjs`
- Create: `scripts/smoke/phase-3-runtime-safety-report.test.mjs`
- Modify: `package.json`

- [ ] **Step 1: Write failing smoke tests**

Test pass/fail cases:

- simulated rate-limit denial happens before fake provider client call;
- simulated kill-switch denial happens before fake provider client call;
- report fails if production runtime safety config is missing;
- report output excludes tokens, raw payloads, endpoint URLs with query strings, database URLs, Redis URLs, and auth config refs.

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
node --test scripts/smoke/phase-3-runtime-safety-report.test.mjs
```

Expected: FAIL because report script does not exist.

- [ ] **Step 3: Implement smoke report**

The report should produce deterministic JSON evidence:

```json
{
  "slice": "31",
  "checks": [
    {
      "name": "kill-switch-denies-before-downstream-mcp",
      "status": "pass",
      "reason": "emergency_kill_switch_active"
    },
    {
      "name": "rate-limit-denies-before-downstream-mcp",
      "status": "pass",
      "reason": "rate_limit_exceeded"
    }
  ]
}
```

The script may use local fakes by default and optionally query PostgreSQL when explicitly configured. It must mask connection strings and must not print raw environment variables.

- [ ] **Step 4: Add package script**

Add:

```json
"smoke:phase3:runtime-safety": "node scripts/smoke/phase-3-runtime-safety-report.mjs"
```

- [ ] **Step 5: Run smoke tests**

Run:

```bash
node --test scripts/smoke/phase-3-runtime-safety-report.test.mjs
pnpm smoke:phase3:runtime-safety
```

Expected: PASS with sanitized evidence.

## Task 11: Update Product, Operations, And API Docs

Security critical: documentation supports operating emergency controls safely.

**Files:**

- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`
- Modify: `apps/docs/docs/operations/admin-dashboard.md`
- Regenerate: `apps/docs/docs/api-reference/generated/*`

- [ ] **Step 1: Write docs updates**

Document:

- layered runtime rate limits;
- emergency disable target scopes;
- RBAC roles for safety controls;
- masked audit events for denials and kill-switch changes;
- no hardcoded production limit values;
- production fail-closed behavior when runtime safety policy is unavailable.

- [ ] **Step 2: Regenerate OpenAPI docs**

Run the existing OpenAPI/docs generation command used by the repo. If no single command exists, run the existing test that verifies generated API output and update generated files only as required.

- [ ] **Step 3: Run docs/API verification**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/__tests__/openapi-generation.test.ts
pnpm --filter @pine-connect/web exec vitest run src/app/admin/admin-routes.test.tsx
```

Expected: PASS.

## Task 12: Final Verification And Compliance Review

Security critical: yes. Do not claim completion without fresh verification.

**Files:**

- Review all files touched by implementation.

- [ ] **Step 1: Run package-focused verification**

Run:

```bash
pnpm --filter @pine-connect/security test
pnpm --filter @pine-connect/security typecheck
pnpm --filter @pine-connect/db test
pnpm --filter @pine-connect/audit test
pnpm --filter @pine-connect/router test
pnpm --filter @pine-connect/api test
pnpm --filter @pine-connect/web test
node --test scripts/smoke/phase-3-runtime-safety-report.test.mjs
pnpm smoke:phase3:runtime-safety
```

- [ ] **Step 2: Run repo-level verification**

Run:

```bash
pnpm test
pnpm typecheck
pnpm lint
```

- [ ] **Step 3: Perform compliance review**

Report:

```text
Audit eligibility: applicable
Audit compliance: passed when runtime denials and kill-switch mutations write masked audit events
Observability eligibility: applicable
Observability compliance: passed when denials include safe reason codes and request IDs without sensitive metadata
Security review: passed when runtime enforcement happens before provider token resolution and downstream MCP calls
Masking review: passed when tests prove sensitive fields are absent from audit, logs, API responses, UI, and smoke evidence
RBAC review: passed when server-side tests prove pine_security_admin and pine_admin permissions are enforced
Configuration review: passed when production policy/limits are environment/config/database driven and local defaults live only in fixtures
```

- [ ] **Step 4: Commit implementation**

Use a focused commit message for the future implementation:

```bash
git add packages/security packages/db packages/audit packages/router apps/api apps/web scripts/smoke package.json docs apps/docs
git commit -m "feat: add runtime safety controls"
```

## Verification Commands For This Plan

Use these during implementation:

```bash
pnpm --filter @pine-connect/security exec vitest run
pnpm --filter @pine-connect/db exec vitest run src/__tests__/runtime-safety-repository.test.ts src/__tests__/migration-smoke.test.ts
pnpm --filter @pine-connect/audit exec vitest run src/__tests__/audit-schemas.test.ts
pnpm --filter @pine-connect/router exec vitest run src/__tests__/runtime-policy-service.test.ts src/__tests__/runtime-router-service.test.ts
pnpm --filter @pine-connect/api exec vitest run src/admin/__tests__/admin-runtime-safety-service.test.ts src/__tests__/admin-route.test.ts src/__tests__/admin-rbac.test.ts
pnpm --filter @pine-connect/web exec vitest run src/components/admin/admin-runtime-safety-controls.test.tsx src/app/admin/admin-routes.test.tsx
node --test scripts/smoke/phase-3-runtime-safety-report.test.mjs
pnpm smoke:phase3:runtime-safety
pnpm test
pnpm typecheck
pnpm lint
```

## Implementation Notes

- No production rate-limit values may be hardcoded in TypeScript. Production limits must come from environment/config/database records and must be visible in safe admin/evidence output.
- Local fixture defaults may be hardcoded only in tests, fixture seeds, or local smoke fakes.
- Runtime enforcement must happen before provider token resolution and downstream MCP calls.
- Kill switches do not delete provider tokens. They only block runtime use.
- Emergency status takes priority over normal active registry status.
- Admin UI is not an authorization boundary. Every mutation must be protected server-side.
- Rate-limit and kill-switch audit events must use masked metadata and deterministic reason codes.
- Unknown risk in production must use a configured restrictive default or fail closed.
