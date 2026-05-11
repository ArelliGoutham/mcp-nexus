# Slice 30 Production Environment Guardrails Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Subagents must also follow `docs/engineering/agent-development-process.md` and `docs/engineering/module-boundaries.md`.

**Goal:** Prevent lower-environment no-auth MCP endpoint assumptions from entering or executing in production.

**Architecture:** Reuse the existing registry, admin mutation, runtime policy, and smoke-report boundaries. Add one shared registry-domain guardrail helper, enforce it before admin write repository calls, enforce it again in runtime routing even if database state is unsafe, and add a sanitized release-gate check that detects production no-auth endpoint records directly from registry state.

**Tech Stack:** TypeScript, Zod, Kysely/PostgreSQL, Fastify admin services, router runtime policy, Vitest, Node smoke scripts, Docusaurus/docs.

---

## Scope

Slice 30 hardens the production no-auth MCP boundary.

In scope:

- Shared production endpoint policy helper in `packages/registry`.
- Admin service write guard before repository calls for prod no-auth creation/update and status-only promotion.
- Runtime policy block for `prod` no-auth endpoints even if `allowNoAuthMcp` is accidentally true.
- Retrofit DB constraint for databases that applied older registry migrations before the prod no-auth check existed.
- Release-gate command that fails when any production no-auth endpoint record exists.
- Safe evidence and docs updates.

Out of scope:

- Rate limits and emergency kill switches. Those are Slice 31.
- Immutable audit and alerting. Those are Slice 32.
- High-risk tool confirmation. That is Slice 33.
- Cloud deployment automation.

## Existing Baseline To Preserve

- `packages/registry/src/registry-schemas.ts` already rejects `mcpEndpointInputSchema` with `environment: 'prod'` and `authType: 'none'`.
- `packages/db/src/registry/kysely-registry-repository.ts` already parses create/update endpoint input through registry schemas.
- `packages/router/src/runtime-policy-service.ts` already supports `allowNoAuthMcp` for local/dev fixture use.
- `apps/api/src/__tests__/admin-route.test.ts` already covers prod no-auth create rejection at route level.
- Local no-auth MCP fixtures must keep working for `local` and `dev`.

## Security Policy

- Security critical: yes.
- Production fail-closed behavior: prod no-auth endpoints are rejected during API writes, denied during runtime routing, and flagged by release-gate evidence.
- Lower-environment behavior: `local` and `dev` no-auth endpoints remain allowed when runtime config explicitly allows no-auth MCP for controlled fixtures.
- Sensitive fields: endpoint URLs with query strings, auth config refs, provider tokens, refresh tokens, authorization codes, callback state, cookies, database URLs, Redis URLs, and raw provider response bodies must not appear in evidence, logs, audit metadata, or user-facing errors.
- Audit: applicable for admin write denials only if a route/service currently emits mutation-denial audit for validation failures. This slice must not add sensitive audit metadata.
- Observability: applicable. Denials must use deterministic reason codes and safe context.

## Expected File Map

- Create: `packages/registry/src/production-endpoint-policy.ts`  
  Shared production no-auth endpoint guardrail helper.
- Modify: `packages/registry/src/index.ts`  
  Export the guardrail helper.
- Create: `packages/registry/src/__tests__/production-endpoint-policy.test.ts`  
  Test shared policy behavior.
- Modify: `apps/api/src/admin/admin-registry-mutation-service.ts`  
  Enforce the guard before admin endpoint create/update repository calls.
- Modify: `apps/api/src/admin/__tests__/admin-registry-mutation-service.test.ts`  
  Test service-level create/update rejection and no repository/audit call.
- Modify: `apps/api/src/admin/admin-status-service.ts`  
  Block status-only activation/promotion of existing prod no-auth endpoints before mutation.
- Modify: `apps/api/src/admin/__tests__/admin-status-service.test.ts`  
  Test service-level status promotion rejection and no audit event.
- Modify: `packages/registry/src/registry-repository.ts`  
  Add safe `getAdminMcpEndpoint()` read port if no equivalent exists.
- Modify: `packages/db/src/registry/kysely-registry-repository.ts`  
  Implement the safe endpoint read port and preserve existing endpoint summary masking.
- Modify: `packages/db/src/__tests__/registry-repository.test.ts`  
  Cover safe single-endpoint read behavior and missing endpoint behavior.
- Create: `packages/db/src/migrations/0010_backfill_prod_no_auth_endpoint_constraint.ts`  
  Add a named `NOT VALID` DB constraint so legacy migrated databases reject new prod no-auth writes without hiding existing evidence.
- Modify: `packages/db/src/migrator.ts`
- Modify: `packages/db/src/__tests__/auth-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/mcp-oauth-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/registry-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/migration-smoke.test.ts`
- Modify: `packages/router/src/runtime-policy-service.ts`  
  Enforce unconditional production runtime no-auth block.
- Modify: `packages/router/src/__tests__/runtime-policy-service.test.ts`  
  Test prod no-auth denial even with `allowNoAuthMcp: true`; test local/dev remains allowed.
- Create: `scripts/smoke/phase-3-production-guardrails-report.mjs`  
  Build sanitized production guardrail evidence and optionally query PostgreSQL registry state.
- Create: `scripts/smoke/phase-3-production-guardrails-report.test.mjs`  
  Test report pass/fail/sanitization behavior.
- Modify: `package.json`  
  Add `smoke:phase3:guardrails`.
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`
- Modify: `apps/docs/docs/operations/admin-dashboard.md` or `apps/docs/docs/validation/demo-readiness.md` if an operations-facing runbook entry is needed.

## Task 1: Add Shared Production Endpoint Policy

Security critical: yes. This task creates one reusable policy source so admin services, runtime policy, and release evidence do not drift.

**Files:**

- Create: `packages/registry/src/production-endpoint-policy.ts`
- Create: `packages/registry/src/__tests__/production-endpoint-policy.test.ts`
- Modify: `packages/registry/src/index.ts`

- [ ] **Step 1: Write failing policy tests**

Create `packages/registry/src/__tests__/production-endpoint-policy.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  evaluateProductionEndpointGuardrail,
  assertProductionEndpointGuardrail,
} from '../production-endpoint-policy.js';

describe('production endpoint policy', () => {
  it('flags prod no-auth endpoints as production guardrail violations', () => {
    const violation = evaluateProductionEndpointGuardrail({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      environment: 'prod',
      authType: 'none',
      status: 'active',
    });

    expect(violation).toEqual({
      code: 'prod_no_auth_endpoint',
      message: 'No-auth MCP endpoints are not allowed in prod.',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      environment: 'prod',
      authType: 'none',
      status: 'active',
    });
  });

  it('does not flag local or dev no-auth endpoints', () => {
    expect(
      evaluateProductionEndpointGuardrail({
        environment: 'local',
        authType: 'none',
        status: 'active',
      }),
    ).toBeNull();
    expect(
      evaluateProductionEndpointGuardrail({
        environment: 'dev',
        authType: 'none',
        status: 'active',
      }),
    ).toBeNull();
  });

  it('does not flag prod oauth endpoints', () => {
    expect(
      evaluateProductionEndpointGuardrail({
        environment: 'prod',
        authType: 'oauth2',
        status: 'active',
      }),
    ).toBeNull();
  });

  it('throws a safe error for prod no-auth endpoints', () => {
    expect(() =>
      assertProductionEndpointGuardrail({
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        environment: 'prod',
        authType: 'none',
        status: 'active',
      }),
    ).toThrow('No-auth MCP endpoints are not allowed in prod.');
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run:

```bash
pnpm --filter @pine-connect/registry exec vitest run src/__tests__/production-endpoint-policy.test.ts
```

Expected: FAIL because `production-endpoint-policy.ts` does not exist.

- [ ] **Step 3: Implement shared policy**

Create `packages/registry/src/production-endpoint-policy.ts`:

```ts
import type {
  EndpointAuthType,
  EndpointEnvironment,
  ProviderStatus,
} from './registry-schemas.js';

/**
 * Minimal endpoint fields required to enforce production endpoint guardrails.
 */
export interface ProductionEndpointGuardrailInput {
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly environment: EndpointEnvironment;
  readonly authType: EndpointAuthType;
  readonly status?: ProviderStatus;
}

/**
 * Safe production endpoint guardrail violation metadata.
 */
export interface ProductionEndpointGuardrailViolation {
  readonly code: 'prod_no_auth_endpoint';
  readonly message: 'No-auth MCP endpoints are not allowed in prod.';
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly environment: 'prod';
  readonly authType: 'none';
  readonly status?: ProviderStatus;
}

const prodNoAuthMessage = 'No-auth MCP endpoints are not allowed in prod.' as const;

/**
 * Returns a safe guardrail violation when an MCP endpoint would create an insecure production boundary.
 */
export function evaluateProductionEndpointGuardrail(
  input: ProductionEndpointGuardrailInput,
): ProductionEndpointGuardrailViolation | null {
  if (input.environment !== 'prod' || input.authType !== 'none') {
    return null;
  }

  return {
    code: 'prod_no_auth_endpoint',
    message: prodNoAuthMessage,
    ...(input.providerSlug === undefined ? {} : { providerSlug: input.providerSlug }),
    ...(input.mcpServerSlug === undefined ? {} : { mcpServerSlug: input.mcpServerSlug }),
    ...(input.endpointId === undefined ? {} : { endpointId: input.endpointId }),
    environment: 'prod',
    authType: 'none',
    ...(input.status === undefined ? {} : { status: input.status }),
  };
}

/**
 * Throws a safe error when an endpoint violates production guardrails.
 */
export function assertProductionEndpointGuardrail(
  input: ProductionEndpointGuardrailInput,
): void {
  const violation = evaluateProductionEndpointGuardrail(input);

  if (violation !== null) {
    throw new Error(violation.message);
  }
}
```

Modify `packages/registry/src/index.ts`:

```ts
export * from './production-endpoint-policy.js';
```

- [ ] **Step 4: Verify registry tests pass**

Run:

```bash
pnpm --filter @pine-connect/registry exec vitest run src/__tests__/production-endpoint-policy.test.ts src/__tests__/registry-schemas.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/registry/src/production-endpoint-policy.ts packages/registry/src/__tests__/production-endpoint-policy.test.ts packages/registry/src/index.ts
git commit -m "feat: add production endpoint guardrail policy"
```

## Task 2: Enforce Admin Write Guard Before Repository Calls

Security critical: yes. Route/schema/repository validation already helps, but the admin application service should fail before persistence for production no-auth creation or full endpoint update/promotion.

**Files:**

- Modify: `apps/api/src/admin/admin-registry-mutation-service.ts`
- Modify: `apps/api/src/admin/__tests__/admin-registry-mutation-service.test.ts`

- [ ] **Step 1: Write failing admin service tests**

In `apps/api/src/admin/__tests__/admin-registry-mutation-service.test.ts`, add tests near existing MCP endpoint tests:

```ts
it('rejects prod no-auth MCP endpoint creation before repository or audit calls', async () => {
  const { auditWriter, repository, service } = createHarness();

  await expect(
    service.createMcpEndpoint({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      input: {
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'prod',
        endpointUrl: 'https://mcp.swiggy.example/mcp',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: null,
        status: 'active',
      },
    }),
  ).rejects.toThrow('No-auth MCP endpoints are not allowed in prod.');

  expect(repository.createAdminMcpEndpoint).not.toHaveBeenCalled();
  expect(auditWriter.write).not.toHaveBeenCalled();
});

it('rejects prod no-auth MCP endpoint update before repository or audit calls', async () => {
  const { auditWriter, repository, service } = createHarness();

  await expect(
    service.updateMcpEndpoint({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'prod',
      input: {
        endpointUrl: 'https://mcp.swiggy.example/mcp',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: null,
        status: 'active',
      },
    }),
  ).rejects.toThrow('No-auth MCP endpoints are not allowed in prod.');

  expect(repository.listAdminMcpEndpoints).not.toHaveBeenCalled();
  expect(repository.updateAdminMcpEndpoint).not.toHaveBeenCalled();
  expect(auditWriter.write).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run test to verify failure**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/admin/__tests__/admin-registry-mutation-service.test.ts
```

Expected: FAIL because service currently delegates to repository and existing harness repository does not reject the unsafe write before calls.

- [ ] **Step 3: Implement service-level guard**

Modify imports in `apps/api/src/admin/admin-registry-mutation-service.ts`:

```ts
import {
  assertProductionEndpointGuardrail,
  writeAdminMcpEndpointAuditEvent,
  writeAdminMcpServerAuditEvent,
  writeAdminProviderAuditEvent,
} from '@pine-connect/registry';
```

Because audit helpers are local, keep their existing local import and only add:

```ts
import { assertProductionEndpointGuardrail } from '@pine-connect/registry';
```

At the top of `createMcpEndpoint()` before repository calls:

```ts
assertProductionEndpointGuardrail({
  providerSlug: input.input.providerSlug,
  mcpServerSlug: input.input.mcpServerSlug,
  environment: input.input.environment,
  authType: input.input.authType,
  status: input.input.status,
});
```

At the top of `updateMcpEndpoint()` before `listAdminMcpEndpoints()`:

```ts
assertProductionEndpointGuardrail({
  providerSlug: input.providerSlug,
  mcpServerSlug: input.mcpServerSlug,
  environment: input.environment,
  authType: input.input.authType,
  status: input.input.status,
});
```

- [ ] **Step 4: Verify admin service tests pass**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/admin/__tests__/admin-registry-mutation-service.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/admin/admin-registry-mutation-service.ts apps/api/src/admin/__tests__/admin-registry-mutation-service.test.ts
git commit -m "fix: reject production no-auth endpoint writes in admin service"
```

## Task 3: Enforce Status-Only Production Promotion Guard

Security critical: yes. A legacy database could already contain a prod no-auth endpoint in draft/disabled state. Status-only activation must not promote it into runtime.

**Files:**

- Modify: `apps/api/src/admin/admin-status-service.ts`
- Modify: `apps/api/src/admin/__tests__/admin-status-service.test.ts`

- [ ] **Step 1: Write failing admin status tests**

In `apps/api/src/admin/__tests__/admin-status-service.test.ts`, add a test near existing endpoint status tests:

```ts
it('rejects status-only activation of prod no-auth MCP endpoints without writing audit', async () => {
  const { auditWriter, repository, service } = createHarness();
  repository.getAdminMcpEndpoint.mockResolvedValueOnce({
    id: 'endpoint-id',
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    environment: 'prod',
    endpointHost: 'mcp.swiggy.example',
    endpointPath: '/mcp',
    transport: 'streamable_http',
    authType: 'none',
    hasAuthConfigRef: false,
    status: 'draft',
  });

  await expect(
    service.updateMcpEndpointStatus({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'prod',
      status: 'active',
    }),
  ).rejects.toThrow('No-auth MCP endpoints are not allowed in prod.');

  expect(repository.updateAdminMcpEndpointStatus).not.toHaveBeenCalled();
  expect(auditWriter.write).not.toHaveBeenCalled();
});
```

If the harness does not currently expose `getAdminMcpEndpoint`, add it to the test repository and service repository type as a read-only preflight.

- [ ] **Step 2: Run test to verify failure**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/admin/__tests__/admin-status-service.test.ts
```

Expected: FAIL because status-only update currently calls `updateAdminMcpEndpointStatus()` directly.

- [ ] **Step 3: Add repository read port**

Modify the `AdminStatusRepository` type in `apps/api/src/admin/admin-status-service.ts`:

```ts
type AdminStatusRepository = Pick<
  RegistryRepository,
  | 'getAdminMcpEndpoint'
  | 'updateAdminProviderStatus'
  | 'updateAdminMcpServerStatus'
  | 'updateAdminMcpEndpointStatus'
  | 'updateAdminMcpToolStatus'
>;
```

If `RegistryRepository` does not yet have `getAdminMcpEndpoint`, add it:

```ts
/** Returns one safe MCP endpoint summary, or null when missing. */
getAdminMcpEndpoint(
  providerSlug: string,
  mcpServerSlug: string,
  environment: EndpointEnvironment,
): Promise<AdminMcpEndpointSummary | null>;
```

Implement it in `packages/db/src/registry/kysely-registry-repository.ts` by reusing the existing safe endpoint summary projection and mapping used by `listAdminMcpEndpoints()`.

- [ ] **Step 4: Implement status guard**

In `apps/api/src/admin/admin-status-service.ts`, import:

```ts
import { assertProductionEndpointGuardrail } from '@pine-connect/registry';
```

Before calling `updateAdminMcpEndpointStatus()`, add:

```ts
const existingEndpoint = await this.registryRepository.getAdminMcpEndpoint(
  input.providerSlug,
  input.mcpServerSlug,
  input.environment,
);

if (existingEndpoint === null) {
  return null;
}

assertProductionEndpointGuardrail({
  providerSlug: existingEndpoint.providerSlug,
  mcpServerSlug: existingEndpoint.mcpServerSlug,
  endpointId: existingEndpoint.id,
  environment: existingEndpoint.environment,
  authType: existingEndpoint.authType,
  status: input.status,
});
```

Then keep the existing update call. This means the service performs a safe read before write and still returns `null` for missing endpoints.

- [ ] **Step 5: Verify status and repository tests pass**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/admin/__tests__/admin-status-service.test.ts
RUN_DB_TESTS=true DATABASE_URL=postgres://pine:pinedev@localhost:55432/pine_connect pnpm --filter @pine-connect/db exec vitest run src/__tests__/registry-repository.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/admin/admin-status-service.ts apps/api/src/admin/__tests__/admin-status-service.test.ts packages/registry/src/registry-repository.ts packages/db/src/registry/kysely-registry-repository.ts packages/db/src/__tests__/registry-repository.test.ts
git commit -m "fix: block production no-auth endpoint status promotion"
```

## Task 4: Enforce Runtime Production No-Auth Block

Security critical: yes. Runtime policy must deny unsafe production no-auth endpoints even if unsafe database records exist or config accidentally allows no-auth MCP.

**Files:**

- Modify: `packages/router/src/runtime-policy-service.ts`
- Modify: `packages/router/src/__tests__/runtime-policy-service.test.ts`

- [ ] **Step 1: Write failing runtime tests**

In `packages/router/src/__tests__/runtime-policy-service.test.ts`, add tests after the existing no-auth block test:

```ts
it('blocks prod no-auth MCP endpoints even when runtime config allows no-auth MCP', async () => {
  const harness = new RuntimePolicyHarness();
  const prodNoAuthEndpoint = {
    ...endpoint,
    environment: 'prod' as const,
    authType: 'none' as const,
    authConfigRef: null,
  };
  harness.record = {
    provider,
    server,
    categorySlug: null,
    endpoints: [prodNoAuthEndpoint],
    tools: [tool],
  };

  const service = new RuntimePolicyService({
    config: { environment: 'prod', allowNoAuthMcp: true },
    registryRepository: harness.registryRepository,
    connectionRepository: harness.connectionRepository,
    permissionRepository: harness.permissionRepository,
  });

  const decision = await service.decide(context);

  expectDeniedWithSafeTarget(decision, 'no_auth_mcp_blocked', {
    endpointId: prodNoAuthEndpoint.id,
    requiredScopes: tool.requiredScopes,
  });
  expect(harness.connectionLookupCount).toBe(0);
  expect(harness.permissionLookupCount).toBe(0);
});

it('still allows local no-auth MCP endpoints when explicitly enabled for controlled fixtures', async () => {
  const harness = new RuntimePolicyHarness();
  const localNoAuthEndpoint = {
    ...endpoint,
    environment: 'local' as const,
    authType: 'none' as const,
    authConfigRef: null,
  };
  harness.record = {
    provider,
    server,
    categorySlug: null,
    endpoints: [localNoAuthEndpoint],
    tools: [tool],
  };
  harness.connection = { ...connection, environment: 'local' };

  const service = new RuntimePolicyService({
    config: { environment: 'local', allowNoAuthMcp: true },
    registryRepository: harness.registryRepository,
    connectionRepository: harness.connectionRepository,
    permissionRepository: harness.permissionRepository,
  });

  const decision = await service.decide(context);

  expect(decision).toMatchObject({
    allowed: true,
    reason: 'runtime_policy_allowed',
    target: { activeEndpoint: localNoAuthEndpoint },
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run:

```bash
pnpm --filter @pine-connect/router exec vitest run src/__tests__/runtime-policy-service.test.ts
```

Expected: first new test FAILS because prod no-auth is currently allowed when `allowNoAuthMcp: true`.

- [ ] **Step 3: Implement runtime guard**

Modify `packages/router/src/runtime-policy-service.ts`:

```ts
import { evaluateProductionEndpointGuardrail } from '@pine-connect/registry';
```

Replace the existing no-auth block:

```ts
if (activeEndpoint.authType === 'none' && !this.config.allowNoAuthMcp) {
  return deny('no_auth_mcp_blocked', resolvedSafeTarget);
}
```

with:

```ts
const productionEndpointViolation = evaluateProductionEndpointGuardrail({
  providerSlug: registryRecord.provider.slug,
  mcpServerSlug: registryRecord.server.slug,
  endpointId: activeEndpoint.id,
  environment: activeEndpoint.environment,
  authType: activeEndpoint.authType,
  status: activeEndpoint.status,
});

if (
  productionEndpointViolation !== null ||
  (activeEndpoint.authType === 'none' && !this.config.allowNoAuthMcp)
) {
  return deny('no_auth_mcp_blocked', resolvedSafeTarget);
}
```

- [ ] **Step 4: Verify runtime tests pass**

Run:

```bash
pnpm --filter @pine-connect/router exec vitest run src/__tests__/runtime-policy-service.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/router/src/runtime-policy-service.ts packages/router/src/__tests__/runtime-policy-service.test.ts
git commit -m "fix: block production no-auth endpoints at runtime"
```

## Task 5: Backfill DB Production No-Auth Constraint

Security critical: yes. Fresh `0002_create_registry` includes a prod no-auth check, but databases that applied older `0002` before that invariant existed need a retrofit constraint. Existing unsafe records should remain detectable by the release gate, so the retrofit uses `NOT VALID` to enforce future writes without masking current release evidence.

**Files:**

- Create: `packages/db/src/migrations/0010_backfill_prod_no_auth_endpoint_constraint.ts`
- Modify: `packages/db/src/migrator.ts`
- Modify: `packages/db/src/__tests__/auth-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/mcp-oauth-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/registry-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/migration-smoke.test.ts`

- [ ] **Step 1: Write failing migration provider tests**

In each migration provider test that asserts migration names, add:

```ts
'0010_backfill_prod_no_auth_endpoint_constraint',
```

and assert both `up` and `down` are functions, matching the existing migration assertions.

In `packages/db/src/__tests__/migration-smoke.test.ts`, add a smoke check:

```ts
it('backfills a named no-auth production endpoint constraint for migrated databases', async () => {
  const constraint = await db
    .selectFrom('pg_constraint')
    .select('conname')
    .where('conname', '=', 'mcp_endpoints_no_prod_no_auth_check')
    .executeTakeFirst();

  expect(constraint?.conname).toBe('mcp_endpoints_no_prod_no_auth_check');
});
```

If the test file uses raw SQL instead of `pg_constraint` typed access, use:

```ts
const result = await sql<{ conname: string }>`
  select conname
  from pg_constraint
  where conname = 'mcp_endpoints_no_prod_no_auth_check'
`.execute(db);
expect(result.rows[0]?.conname).toBe('mcp_endpoints_no_prod_no_auth_check');
```

- [ ] **Step 2: Run DB migration tests to verify failure**

Run:

```bash
pnpm --filter @pine-connect/db exec vitest run src/__tests__/auth-migration-provider.test.ts src/__tests__/mcp-oauth-migration-provider.test.ts src/__tests__/registry-migration-provider.test.ts
RUN_DB_TESTS=true DATABASE_URL=postgres://pine:pinedev@localhost:55432/pine_connect pnpm --filter @pine-connect/db exec vitest run src/__tests__/migration-smoke.test.ts
```

Expected: FAIL because migration `0010_backfill_prod_no_auth_endpoint_constraint` is not registered.

- [ ] **Step 3: Add migration**

Create `packages/db/src/migrations/0010_backfill_prod_no_auth_endpoint_constraint.ts`:

```ts
import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Backfills a named no-auth production endpoint constraint for databases that
 * applied older registry migrations before the invariant was added to 0002.
 *
 * NOT VALID is deliberate: new writes are blocked immediately, while existing
 * unsafe rows remain visible to release-gate evidence instead of being hidden
 * by a failed migration.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    do $$
    begin
      if not exists (
        select 1
        from pg_constraint
        where conname = 'mcp_endpoints_no_prod_no_auth_check'
          and conrelid = 'mcp_endpoints'::regclass
      ) then
        alter table mcp_endpoints
          add constraint mcp_endpoints_no_prod_no_auth_check
          check (environment <> 'prod' or auth_type <> 'none')
          not valid;
      end if;
    end $$;
  `.execute(db);
}

/**
 * Preserves the security invariant on rollback because current 0002 owns this
 * policy for fresh databases.
 */
export async function down(_db: Kysely<unknown>): Promise<void> {
  // No-op.
}
```

Register it in `packages/db/src/migrator.ts`:

```ts
import * as prodNoAuthEndpointConstraintMigration from './migrations/0010_backfill_prod_no_auth_endpoint_constraint.js';
```

and add it to the migration map after `0009`.

- [ ] **Step 4: Verify DB migration tests pass**

Run:

```bash
pnpm --filter @pine-connect/db exec vitest run src/__tests__/auth-migration-provider.test.ts src/__tests__/mcp-oauth-migration-provider.test.ts src/__tests__/registry-migration-provider.test.ts
RUN_DB_TESTS=true DATABASE_URL=postgres://pine:pinedev@localhost:55432/pine_connect pnpm --filter @pine-connect/db exec vitest run src/__tests__/migration-smoke.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/db/src/migrations/0010_backfill_prod_no_auth_endpoint_constraint.ts packages/db/src/migrator.ts packages/db/src/__tests__/auth-migration-provider.test.ts packages/db/src/__tests__/mcp-oauth-migration-provider.test.ts packages/db/src/__tests__/registry-migration-provider.test.ts packages/db/src/__tests__/migration-smoke.test.ts
git commit -m "fix: backfill production no-auth endpoint db constraint"
```

## Task 6: Add Production Guardrail Release Gate

Security critical: yes. Release evidence must fail if registry state contains production no-auth endpoints.

**Files:**

- Create: `scripts/smoke/phase-3-production-guardrails-report.mjs`
- Create: `scripts/smoke/phase-3-production-guardrails-report.test.mjs`
- Modify: `package.json`

- [ ] **Step 1: Write failing smoke report tests**

Create `scripts/smoke/phase-3-production-guardrails-report.test.mjs`:

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPhase3ProductionGuardrailsReport,
  assertNoSensitivePhase3GuardrailEvidence,
  formatSafePhase3GuardrailError,
} from './phase-3-production-guardrails-report.mjs';

test('blocks release evidence when production no-auth endpoints exist', () => {
  const report = buildPhase3ProductionGuardrailsReport({
    now: () => new Date('2026-05-11T12:00:00.000Z'),
    insecureProductionEndpoints: [
      {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        environment: 'prod',
        authType: 'none',
        status: 'active',
      },
    ],
    commandChecks: [
      {
        id: 'runtime_policy_prod_no_auth',
        label: 'Runtime production no-auth block',
        status: 'pass',
        evidence: 'Runtime policy tests passed',
      },
    ],
  });

  assert.equal(report.status, 'blocked');
  assert.match(report.markdown, /Phase 3 production guardrail status: blocked/u);
  assert.match(report.markdown, /pinecommerce/u);
  assert.match(report.markdown, /swiggy-mock/u);
  assert.doesNotThrow(() => assertNoSensitivePhase3GuardrailEvidence(report));
});

test('passes release evidence when no insecure production endpoints exist', () => {
  const report = buildPhase3ProductionGuardrailsReport({
    now: () => new Date('2026-05-11T12:00:00.000Z'),
    insecureProductionEndpoints: [],
    commandChecks: [
      {
        id: 'runtime_policy_prod_no_auth',
        label: 'Runtime production no-auth block',
        status: 'pass',
        evidence: 'Runtime policy tests passed',
      },
      {
        id: 'admin_write_prod_no_auth',
        label: 'Admin production no-auth write block',
        status: 'pass',
        evidence: 'Admin mutation tests passed',
      },
    ],
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.commandStatus, 'pass');
  assert.match(report.markdown, /No production no-auth endpoints detected/u);
});

test('rejects sensitive evidence before markdown is returned', () => {
  assert.throws(
    () =>
      buildPhase3ProductionGuardrailsReport({
        insecureProductionEndpoints: [],
        commandChecks: [
          {
            id: 'unsafe',
            label: 'Unsafe evidence',
            status: 'pass',
            evidence: 'postgres://user:pass@example/db token=raw-token',
          },
        ],
      }),
    /sensitive phase 3 production guardrail evidence/i,
  );
});

test('formats sensitive errors without leaking unsafe content', () => {
  assert.equal(
    formatSafePhase3GuardrailError(
      new Error('database failed at postgres://user:pass@example/db token=raw-token'),
    ),
    'Phase 3 production guardrail validation failed. Check sanitized release-gate logs.',
  );
});
```

- [ ] **Step 2: Run smoke tests and verify failure**

Run:

```bash
node --test scripts/smoke/phase-3-production-guardrails-report.test.mjs
```

Expected: FAIL because the report module does not exist.

- [ ] **Step 3: Implement sanitized report and DB scan**

Create `scripts/smoke/phase-3-production-guardrails-report.mjs`.

Required exported functions:

```js
export function buildPhase3ProductionGuardrailsReport({
  now = () => new Date(),
  insecureProductionEndpoints,
  commandChecks = defaultPhase3GuardrailCommandChecks,
}) { /* build sanitized markdown */ }

export function assertNoSensitivePhase3GuardrailEvidence(report) { /* throw on secrets */ }

export function formatSafePhase3GuardrailError(error) { /* redact sensitive errors */ }

export async function readInsecureProductionEndpoints({ databaseUrl, pgModule }) {
  /* query mcp_endpoints joined to mcp_servers/providers where environment='prod' and auth_type='none' */
}

export async function runPhase3ProductionGuardrailsReport({
  env = process.env,
  logger = console,
  pgModule,
  outputPath = 'docs/templates/phase-3-production-guardrails-evidence.md',
  fileSystem = fs,
  sourceRoot = process.cwd(),
} = {}) { /* read DB only when DATABASE_URL exists; otherwise blocked pending DB scan */ }
```

Implementation rules:

- Do not print `DATABASE_URL`.
- Do not include `endpoint_url` or `auth_config_ref` in the report.
- Include only safe fields: provider slug, MCP server slug, environment, auth type, status.
- If `DATABASE_URL` is absent, return `blocked` with evidence `DATABASE_URL was not provided to scan production registry state`.
- If rows exist, return `blocked`.
- If zero rows and command checks pass, return `pass`.
- Add CLI entry point using `import.meta.url`.

Add to `package.json`:

```json
"smoke:phase3:guardrails": "node scripts/smoke/phase-3-production-guardrails-report.mjs"
```

- [ ] **Step 4: Verify smoke tests pass**

Run:

```bash
node --test scripts/smoke/phase-3-production-guardrails-report.test.mjs
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/smoke/phase-3-production-guardrails-report.mjs scripts/smoke/phase-3-production-guardrails-report.test.mjs package.json
git commit -m "feat: add phase 3 production guardrail release gate"
```

## Task 7: Docs, Tracker, And Verification

Security critical: yes. The policy must be easy to operate and verify without leaking runtime state.

**Files:**

- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`
- Optional Modify: `apps/docs/docs/operations/admin-dashboard.md`

- [ ] **Step 1: Update product docs**

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, add:

```markdown
- [x] Create Slice 30 Production Environment Guardrails implementation plan.
- [x] Complete Slice 30 Production Environment Guardrails. Slice 30 added shared production endpoint guardrails, admin write protection before repository calls, runtime production no-auth denial even with unsafe database records, and sanitized release-gate evidence for production registry state.
```

In `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`, under **Block No-Auth MCPs In Production**, add:

```markdown
Slice 30 enforces this boundary in three places:

- Admin write path: production no-auth endpoint creation and endpoint updates are rejected before repository mutation.
- Runtime path: production no-auth endpoints are denied with `no_auth_mcp_blocked` even when an unsafe database record exists or lower-environment no-auth config is accidentally enabled.
- Release gate: `pnpm smoke:phase3:guardrails` scans registry state and fails release evidence when production no-auth endpoints are detected.

Local and dev no-auth endpoints remain available only for controlled fixture validation.
Release evidence must not include endpoint URLs, auth config refs, tokens, auth codes, cookies, callback state, database URLs, or Redis URLs.
```

- [ ] **Step 2: Run focused verification**

Run:

```bash
pnpm --filter @pine-connect/registry exec vitest run src/__tests__/production-endpoint-policy.test.ts src/__tests__/registry-schemas.test.ts
pnpm --filter @pine-connect/api exec vitest run src/admin/__tests__/admin-registry-mutation-service.test.ts src/admin/__tests__/admin-status-service.test.ts src/__tests__/admin-route.test.ts
pnpm --filter @pine-connect/router exec vitest run src/__tests__/runtime-policy-service.test.ts
pnpm --filter @pine-connect/db exec vitest run src/__tests__/auth-migration-provider.test.ts src/__tests__/mcp-oauth-migration-provider.test.ts src/__tests__/registry-migration-provider.test.ts
RUN_DB_TESTS=true DATABASE_URL=postgres://pine:pinedev@localhost:55432/pine_connect pnpm --filter @pine-connect/db exec vitest run src/__tests__/registry-repository.test.ts src/__tests__/migration-smoke.test.ts
node --test scripts/smoke/phase-3-production-guardrails-report.test.mjs
pnpm typecheck
git diff --check
```

Expected: all pass.

- [ ] **Step 3: Run changed-scope lint**

Run:

```bash
pnpm --filter @pine-connect/registry lint
pnpm --filter @pine-connect/router lint
pnpm --filter @pine-connect/api lint
```

Expected: changed files are lint-clean. If `@pine-connect/api lint` still reports unrelated historical failures, document the residual baseline and run ESLint directly on changed API files if available.

- [ ] **Step 4: Spec compliance review**

Confirm:

- Production API writes reject no-auth endpoint creation, update, and status-only promotion before repository mutation.
- Runtime policy rejects any production no-auth endpoint before connection or permission lookup.
- DB retrofit constraint prevents future prod no-auth records in legacy migrated databases while release gate detects existing unsafe records.
- Release-gate check fails when insecure production no-auth records exist.
- Local/dev no-auth tests still pass.
- Evidence contains no endpoint URLs, auth config refs, tokens, database URLs, Redis URLs, or raw provider response bodies.

- [ ] **Step 5: Audit and observability review**

Document:

```text
Audit eligibility: applicable for admin endpoint write denials and runtime allow/deny decisions.
Audit compliance: existing admin route mutation-denial behavior remains responsible for route validation denials; this slice adds service-level fail-fast tests and does not expose sensitive metadata. Runtime denial uses existing deterministic `no_auth_mcp_blocked` reason and safe target metadata.
Observability eligibility: applicable because runtime security denials and release-gate checks affect production readiness.
Observability compliance: deterministic reason codes and sanitized release evidence are present; no secrets are logged or written to evidence.
```

- [ ] **Step 6: Final code review**

Dispatch a fresh code-quality reviewer for the full Slice 30 diff. Fix any findings and rerun focused verification.

- [ ] **Step 7: Commit docs and verification notes**

```bash
git add docs/product/2026-05-05-pine-connect-phase-tracker.md docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md apps/docs/docs/operations/admin-dashboard.md
git commit -m "docs: document production environment guardrails"
```

## Final Merge Checklist

- [ ] All tasks above are checked.
- [ ] Spec compliance review passed.
- [ ] Code-quality review passed.
- [ ] Focused tests passed.
- [ ] `pnpm typecheck` passed.
- [ ] `git diff --check` passed.
- [ ] Any root lint baseline issue is documented with changed-scope lint evidence.
- [ ] Merge worktree branch into `main`.
- [ ] Remove `.worktrees/slice-30-production-environment-guardrails`.
