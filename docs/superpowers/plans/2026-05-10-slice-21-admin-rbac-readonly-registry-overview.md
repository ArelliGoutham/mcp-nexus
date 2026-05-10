# Slice 21 Admin RBAC And Read-Only Registry Overview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first Phase 2 admin slice: authenticated admin-only access, a server-side RBAC policy, and a read-only admin registry overview backed by live registry data.

**Architecture:** Keep the existing modular monolith. Add server-side admin authorization in the API, add admin read models to the registry repository, then replace the hardcoded admin dashboard with API-backed data. The admin portal remains separate from the customer portal and React hiding is never treated as authorization.

**Tech Stack:** Fastify, Next.js, React, TypeScript, Zod-compatible DTO validation, Kysely/PostgreSQL, Vitest, existing Pine Connect auth/session services, existing registry repository boundaries.

---

## Source Documents

Implementers must read these before coding:

- `docs/engineering/agent-development-process.md`
- `docs/engineering/module-boundaries.md`
- `docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/superpowers/plans/2026-05-10-slice-21-admin-rbac-readonly-registry-overview.md`

## Slice Boundary

In scope:

- Admin route shell stays at `/admin`.
- Admin APIs:
  - `GET /admin/session`
  - `GET /admin/registry/summary`
  - `GET /admin/providers`
  - `GET /admin/providers/:providerSlug`
  - `GET /admin/providers/:providerSlug/mcp-servers`
- Server-side admin RBAC:
  - `pine_admin`, `pine_security_admin`, and `pine_readonly_admin` can read admin registry views.
  - `end_user` is denied from all admin routes.
  - Unauthenticated users receive safe unauthenticated responses.
- Read-only registry data, including inactive or draft registry objects where useful.
- Replace hardcoded admin dashboard data with API-backed data.
- Access-denied and sign-in UI states.
- Focused tests for admin roles, end user denial, unauthenticated denial, safe response shape, and hardcoded data removal.

Out of scope:

- Provider create/update forms.
- MCP server create/update forms.
- Endpoint mutation.
- Tool discovery action.
- Tool metadata mutation.
- Audit event viewer.
- Provider health checks.
- Environment promotion.

## File Structure

Create:

- `apps/api/src/admin/admin-rbac.ts`
  - Owns admin role policy decisions.
- `apps/api/src/__tests__/admin-rbac.test.ts`
  - Unit tests for role and capability matrix.
- `apps/api/src/routes/admin-route.ts`
  - Registers admin session and read-only registry routes.
- `apps/api/src/__tests__/admin-route.test.ts`
  - API tests for RBAC and safe admin read models.
- `apps/web/src/lib/admin-api-client.ts`
  - Browser client for admin APIs with response validation and safe error messages.
- `apps/web/src/components/admin/admin-shell.tsx`
  - Shared full-page admin shell.
- `apps/web/src/components/admin/admin-access-state.tsx`
  - Reusable sign-in, loading, and denied states.
- `apps/web/src/components/admin/admin-registry-overview.tsx`
  - API-backed admin overview component.
- `apps/web/src/components/admin/admin-registry-overview.test.tsx`
  - UI behavior tests.
- `apps/docs/docs/operations/admin-dashboard.md`
  - Operator-facing notes for admin RBAC and read-only registry overview.

Modify:

- `apps/api/src/app.ts`
  - Register admin routes.
- `apps/api/src/runtime/api-service-factory.ts`
  - Include the new registry read methods in the service validation list.
- `packages/registry/src/registry-repository.ts`
  - Add admin read model types and repository methods.
- `packages/db/src/registry/kysely-registry-repository.ts`
  - Implement admin read queries.
- `packages/db/src/__tests__/registry-repository.test.ts`
  - Cover admin read queries with draft/disabled rows.
- `apps/web/src/app/admin/page.tsx`
  - Render the new data-backed admin overview.
- `apps/web/src/components/admin-dashboard-view.tsx`
  - Either delete after replacing references or leave unused only if tests prove `/admin` no longer imports it.
- `apps/docs/sidebars.ts`
  - Add the admin dashboard operations doc.
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
  - Mark Slice 21 complete only after implementation and verification.

## Data Contract

Admin registry read APIs must not expose:

- Provider tokens.
- Refresh tokens.
- Auth codes.
- Session cookie values.
- Callback state.
- Raw provider response bodies.
- `authConfigRef` values.
- Endpoint query strings or credentials.

Safe read model fields for Slice 21:

```ts
export interface AdminRegistrySummary {
  readonly environment: string;
  readonly providerCount: number;
  readonly mcpServerCount: number;
  readonly endpointCount: number;
  readonly toolCount: number;
  readonly disabledObjectCount: number;
}

export interface AdminProviderSummary {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly status: string;
  readonly mcpServerCount: number;
  readonly activeMcpServerCount: number;
  readonly toolCount: number;
  readonly endpointEnvironmentCount: number;
}

export interface AdminProviderDetails extends AdminProviderSummary {
  readonly id: string;
}

export interface AdminMcpServerSummary {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: string;
  readonly status: string;
  readonly endpointCount: number;
  readonly activeEndpointCount: number;
  readonly toolCount: number;
  readonly highRiskToolCount: number;
  readonly restrictedToolCount: number;
}
```

## Task 1: Admin RBAC Policy

**Files:**

- Create: `apps/api/src/admin/admin-rbac.ts`
- Test: `apps/api/src/__tests__/admin-rbac.test.ts`

- [ ] **Step 1: Write the failing RBAC matrix test**

Create `apps/api/src/__tests__/admin-rbac.test.ts`:

```ts
import type { PineRole } from '@pine-connect/auth';
import { describe, expect, it } from 'vitest';
import { resolveAdminAccess } from '../admin/admin-rbac.js';

function accessFor(roles: readonly PineRole[]) {
  return resolveAdminAccess({
    id: '11111111-1111-4111-8111-111111111111',
    email: 'admin@pineconnect.local',
    displayName: 'Admin User',
    roles,
  });
}

describe('admin RBAC', () => {
  it.each([
    ['pine_admin' as const, true, true, true],
    ['pine_security_admin' as const, true, false, true],
    ['pine_readonly_admin' as const, true, false, false],
    ['end_user' as const, false, false, false],
  ])('resolves admin capabilities for %s', (role, canReadRegistry, canMutateRegistry, canViewSecurity) => {
    expect(accessFor([role])).toEqual({
      isAdmin: canReadRegistry,
      canReadRegistry,
      canMutateRegistry,
      canViewSecurity,
      role,
    });
  });

  it('uses the strongest capability when multiple roles are present', () => {
    expect(accessFor(['end_user', 'pine_readonly_admin', 'pine_admin'])).toEqual({
      isAdmin: true,
      canReadRegistry: true,
      canMutateRegistry: true,
      canViewSecurity: true,
      role: 'pine_admin',
    });
  });
});
```

- [ ] **Step 2: Run the focused RBAC test and confirm red**

Run:

```bash
pnpm --filter @pine-connect/api test -- admin-rbac.test.ts
```

Expected:

```text
FAIL apps/api/src/__tests__/admin-rbac.test.ts
Cannot find module '../admin/admin-rbac.js'
```

- [ ] **Step 3: Implement the RBAC policy**

Create `apps/api/src/admin/admin-rbac.ts`:

```ts
import type { PineRole } from '@pine-connect/auth';
import type { CurrentUserDetails } from '../auth/current-user.js';

export interface AdminAccess {
  readonly isAdmin: boolean;
  readonly canReadRegistry: boolean;
  readonly canMutateRegistry: boolean;
  readonly canViewSecurity: boolean;
  readonly role: PineRole | null;
}

const adminRolePriority: readonly PineRole[] = [
  'pine_admin',
  'pine_security_admin',
  'pine_readonly_admin',
];

/**
 * Resolves admin portal capabilities from the authenticated Pine Connect roles.
 */
export function resolveAdminAccess(user: CurrentUserDetails): AdminAccess {
  const role = adminRolePriority.find((candidate) => user.roles.includes(candidate)) ?? null;

  if (role === null) {
    return {
      isAdmin: false,
      canReadRegistry: false,
      canMutateRegistry: false,
      canViewSecurity: false,
      role: null,
    };
  }

  return {
    isAdmin: true,
    canReadRegistry: true,
    canMutateRegistry: role === 'pine_admin',
    canViewSecurity: role === 'pine_admin' || role === 'pine_security_admin',
    role,
  };
}
```

- [ ] **Step 4: Run the focused RBAC test and confirm green**

Run:

```bash
pnpm --filter @pine-connect/api test -- admin-rbac.test.ts
```

Expected:

```text
PASS apps/api/src/__tests__/admin-rbac.test.ts
```

- [ ] **Step 5: Commit Task 1**

```bash
git add apps/api/src/admin/admin-rbac.ts apps/api/src/__tests__/admin-rbac.test.ts
git commit -m "feat: add admin rbac policy"
```

## Task 2: Registry Admin Read Contracts

**Files:**

- Modify: `packages/registry/src/registry-repository.ts`
- Test: TypeScript compile through later tests.

- [ ] **Step 1: Add repository type contracts**

Modify `packages/registry/src/registry-repository.ts` after the existing catalog types:

```ts
export interface AdminRegistrySummary {
  readonly environment: string;
  readonly providerCount: number;
  readonly mcpServerCount: number;
  readonly endpointCount: number;
  readonly toolCount: number;
  readonly disabledObjectCount: number;
}

export interface AdminProviderSummary {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly status: string;
  readonly mcpServerCount: number;
  readonly activeMcpServerCount: number;
  readonly toolCount: number;
  readonly endpointEnvironmentCount: number;
}

export interface AdminProviderDetails extends AdminProviderSummary {
  readonly id: string;
}

export interface AdminMcpServerSummary {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: string;
  readonly status: string;
  readonly endpointCount: number;
  readonly activeEndpointCount: number;
  readonly toolCount: number;
  readonly highRiskToolCount: number;
  readonly restrictedToolCount: number;
}
```

Then add these methods to `RegistryRepository`:

```ts
  /** Returns aggregate registry counts for the admin dashboard. */
  getAdminRegistrySummary(environment: string): Promise<AdminRegistrySummary>;

  /** Lists provider companies with admin-only aggregate counts. */
  listAdminProviders(environment: string): Promise<readonly AdminProviderSummary[]>;

  /** Returns one provider company for admin views, or null when missing. */
  getAdminProvider(
    providerSlug: string,
    environment: string,
  ): Promise<AdminProviderDetails | null>;

  /** Lists all MCP servers under a provider for admin read-only views. */
  listAdminMcpServers(
    providerSlug: string,
    environment: string,
  ): Promise<readonly AdminMcpServerSummary[]>;
```

- [ ] **Step 2: Run typecheck and confirm expected implementation errors**

Run:

```bash
pnpm typecheck
```

Expected:

```text
Class 'KyselyRegistryRepository' incorrectly implements interface 'RegistryRepository'
Property 'getAdminRegistrySummary' is missing
```

- [ ] **Step 3: Commit the contract change**

```bash
git add packages/registry/src/registry-repository.ts
git commit -m "feat: define admin registry read contracts"
```

## Task 3: Kysely Admin Registry Reads

**Files:**

- Modify: `packages/db/src/registry/kysely-registry-repository.ts`
- Test: `packages/db/src/__tests__/registry-repository.test.ts`

- [ ] **Step 1: Write failing repository tests**

Append tests inside `describe.skipIf(!runDatabaseTests)('KyselyRegistryRepository', () => { ... })` in `packages/db/src/__tests__/registry-repository.test.ts`:

```ts
  it('returns admin registry summary including inactive objects', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await seedAdminRegistry(repository);

    await repository.upsertMcpEndpoint({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      environment: 'uat',
      endpointUrl: 'https://uat.example.invalid/mcp',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'mcp-auth-config:swiggy-mock-uat',
      status: 'draft',
    });

    const summary = await repository.getAdminRegistrySummary('local');

    expect(summary).toEqual({
      environment: 'local',
      providerCount: 2,
      mcpServerCount: 2,
      endpointCount: 1,
      toolCount: 3,
      disabledObjectCount: 2,
    });
  });

  it('lists admin providers with registry counts', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await seedAdminRegistry(repository);

    await expect(repository.listAdminProviders('local')).resolves.toEqual([
      {
        providerSlug: 'disabled-provider',
        providerDisplayName: 'Disabled Provider',
        description: null,
        status: 'disabled',
        mcpServerCount: 0,
        activeMcpServerCount: 0,
        toolCount: 0,
        endpointEnvironmentCount: 0,
      },
      {
        providerSlug: 'pinecommerce',
        providerDisplayName: 'Pine Commerce',
        description: 'Local commerce provider.',
        status: 'active',
        mcpServerCount: 2,
        activeMcpServerCount: 1,
        toolCount: 3,
        endpointEnvironmentCount: 1,
      },
    ]);
  });

  it('lists admin MCP servers with risk counts', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await seedAdminRegistry(repository);

    await expect(repository.listAdminMcpServers('pinecommerce', 'local')).resolves.toEqual([
      {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'disabled-mcp',
        mcpServerDisplayName: 'Disabled MCP',
        description: null,
        categorySlug: 'quick_commerce',
        authBoundary: 'mcp_server',
        status: 'disabled',
        endpointCount: 0,
        activeEndpointCount: 0,
        toolCount: 0,
        highRiskToolCount: 0,
        restrictedToolCount: 0,
      },
      {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        mcpServerDisplayName: 'Swiggy Mock',
        description: 'Local no-auth MCP fixture.',
        categorySlug: 'quick_commerce',
        authBoundary: 'mcp_server',
        status: 'active',
        endpointCount: 1,
        activeEndpointCount: 1,
        toolCount: 3,
        highRiskToolCount: 1,
        restrictedToolCount: 1,
      },
    ]);
  });
```

Add this helper near the bottom of the test file:

```ts
async function seedAdminRegistry(repository: Pick<
  import('@pine-connect/registry').RegistryRepository,
  'upsertCategory' | 'upsertProvider' | 'upsertMcpServer' | 'upsertMcpEndpoint' | 'upsertMcpTool'
>) {
  await repository.upsertCategory({
    slug: 'quick_commerce',
    displayName: 'Quick Commerce',
    description: null,
    status: 'active',
  });
  await repository.upsertProvider({
    slug: 'pinecommerce',
    displayName: 'Pine Commerce',
    description: 'Local commerce provider.',
    status: 'active',
  });
  await repository.upsertProvider({
    slug: 'disabled-provider',
    displayName: 'Disabled Provider',
    description: null,
    status: 'disabled',
  });
  await repository.upsertMcpServer({
    providerSlug: 'pinecommerce',
    slug: 'swiggy-mock',
    displayName: 'Swiggy Mock',
    description: 'Local no-auth MCP fixture.',
    categorySlug: 'quick_commerce',
    authBoundary: 'mcp_server',
    status: 'active',
  });
  await repository.upsertMcpServer({
    providerSlug: 'pinecommerce',
    slug: 'disabled-mcp',
    displayName: 'Disabled MCP',
    description: null,
    categorySlug: 'quick_commerce',
    authBoundary: 'mcp_server',
    status: 'disabled',
  });
  await repository.upsertMcpEndpoint({
    providerSlug: 'pinecommerce',
    mcpServerSlug: 'swiggy-mock',
    environment: 'local',
    endpointUrl: 'http://localhost:4500/mcp',
    transport: 'streamable_http',
    authType: 'none',
    authConfigRef: null,
    status: 'active',
  });
  await repository.upsertMcpTool({
    providerSlug: 'pinecommerce',
    mcpServerSlug: 'swiggy-mock',
    name: 'search_products',
    wireName: 'pinecommerce_swiggy_mock__search_products',
    displayName: 'Search products',
    description: null,
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    requiredScopes: [],
    riskLevel: 'low',
    defaultPermission: 'allow_after_connection',
    defaultVisibility: 'visible',
    status: 'active',
  });
  await repository.upsertMcpTool({
    providerSlug: 'pinecommerce',
    mcpServerSlug: 'swiggy-mock',
    name: 'place_order',
    wireName: 'pinecommerce_swiggy_mock__place_order',
    displayName: 'Place order',
    description: null,
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    requiredScopes: ['orders.write'],
    riskLevel: 'high',
    defaultPermission: 'ask_user',
    defaultVisibility: 'visible',
    status: 'active',
  });
  await repository.upsertMcpTool({
    providerSlug: 'pinecommerce',
    mcpServerSlug: 'swiggy-mock',
    name: 'internal_reprice',
    wireName: 'pinecommerce_swiggy_mock__internal_reprice',
    displayName: 'Internal reprice',
    description: null,
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    requiredScopes: ['pricing.write'],
    riskLevel: 'restricted',
    defaultPermission: 'deny',
    defaultVisibility: 'hidden',
    status: 'disabled',
  });
}
```

- [ ] **Step 2: Run repository tests and confirm red**

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
```

Expected:

```text
FAIL packages/db/src/__tests__/registry-repository.test.ts
repository.getAdminRegistrySummary is not a function
```

- [ ] **Step 3: Implement admin read methods**

Modify `packages/db/src/registry/kysely-registry-repository.ts` to import the new types and add methods on `KyselyRegistryRepository`.

Implementation rules:

- Count `endpointCount` only for the requested `environment`.
- Count tools across all MCP servers because tools are server metadata, not endpoint metadata.
- Include disabled providers and MCP servers for admin visibility.
- Sort providers and MCP servers by slug for stable UI and tests.
- Do not return endpoint URLs or `authConfigRef`.

Add helper:

```ts
function toCount(value: string | number | bigint | null | undefined): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'string') return Number.parseInt(value, 10);
  return 0;
}
```

Then implement methods with focused Kysely aggregate queries. Use explicit aliases and `toCount` for every aggregate result.

- [ ] **Step 4: Run repository tests and confirm green**

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
```

Expected:

```text
PASS packages/db/src/__tests__/registry-repository.test.ts
```

- [ ] **Step 5: Run typecheck**

Run:

```bash
pnpm typecheck
```

Expected:

```text
No TypeScript errors
```

- [ ] **Step 6: Commit Task 3**

```bash
git add packages/registry/src/registry-repository.ts packages/db/src/registry/kysely-registry-repository.ts packages/db/src/__tests__/registry-repository.test.ts
git commit -m "feat: add admin registry read models"
```

## Task 4: Admin API Routes

**Files:**

- Create: `apps/api/src/routes/admin-route.ts`
- Test: `apps/api/src/__tests__/admin-route.test.ts`
- Modify: `apps/api/src/app.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`

- [ ] **Step 1: Write failing API tests**

Create `apps/api/src/__tests__/admin-route.test.ts` using the service-stub style from `connector-route.test.ts`.

Required tests:

```ts
describe('admin routes', () => {
  it('rejects unauthenticated admin session access with 401', async () => {});
  it('rejects end users from admin registry summary with 403', async () => {});
  it.each(['pine_admin', 'pine_security_admin', 'pine_readonly_admin'] as const)(
    'allows %s to read admin session and registry summary',
    async (role) => {},
  );
  it('returns safe provider list without secrets or auth config refs', async () => {});
  it('returns 404 for missing admin provider details', async () => {});
  it('returns MCP servers for one provider without endpoint URLs', async () => {});
});
```

Use this expected admin session shape:

```ts
expect(response.json()).toEqual({
  authenticated: true,
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'local-admin@pineconnect.local',
    displayName: 'Local Admin',
    roles: [role],
  },
  adminAccess: {
    isAdmin: true,
    canReadRegistry: true,
    canMutateRegistry: role === 'pine_admin',
    canViewSecurity: role === 'pine_admin' || role === 'pine_security_admin',
    role,
  },
});
```

Use these safe denial bodies:

```ts
{
  error: 'authentication_required',
  message: 'Sign in to Pine Connect to access admin management.'
}
```

```ts
{
  error: 'insufficient_admin_role',
  message: 'Your Pine Connect account cannot access admin management.'
}
```

- [ ] **Step 2: Run admin route tests and confirm red**

Run:

```bash
pnpm --filter @pine-connect/api test -- admin-route.test.ts
```

Expected:

```text
FAIL apps/api/src/__tests__/admin-route.test.ts
expected 401 but received 404
```

- [ ] **Step 3: Implement `registerAdminRoute`**

Create `apps/api/src/routes/admin-route.ts`.

Required route behavior:

- Call `resolveCurrentUser`.
- Call `resolveAdminAccess`.
- Return 401 when no valid session exists.
- Return 403 when authenticated but not admin.
- Return 503 when `CurrentUserResolutionError` is thrown.
- Never include secrets in route responses.
- Use `config.environment` for repository admin reads.

Route outline:

```ts
export function registerAdminRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: Pick<ApiServiceBundle, 'authService' | 'registryRepository'>,
): Promise<void> {
  app.get('/admin/session', async (request, reply) => {
    const admin = await requireAdmin(request, config, services);
    if (!admin.authenticated) return reply.code(admin.statusCode).send(admin.body);
    return reply.send({
      authenticated: true,
      user: admin.user,
      adminAccess: admin.adminAccess,
    });
  });

  app.get('/admin/registry/summary', async (request, reply) => {
    const admin = await requireAdmin(request, config, services);
    if (!admin.authenticated) return reply.code(admin.statusCode).send(admin.body);
    return reply.send({
      summary: await services.registryRepository.getAdminRegistrySummary(config.environment),
    });
  });

  return Promise.resolve();
}
```

Add the remaining provider routes with the same `requireAdmin` guard.

- [ ] **Step 4: Register route in API app**

Modify `apps/api/src/app.ts`:

```ts
import { registerAdminRoute } from './routes/admin-route.js';
```

Add inside `buildApiApp` after auth route registration:

```ts
await registerAdminRoute(app, config, services);
```

- [ ] **Step 5: Update service factory method validation**

Modify `apps/api/src/runtime/api-service-factory.ts` and add the new repository method names to `REQUIRED_REGISTRY_REPOSITORY_METHODS`:

```ts
'getAdminRegistrySummary',
'listAdminProviders',
'getAdminProvider',
'listAdminMcpServers',
```

- [ ] **Step 6: Run API tests and confirm green**

Run:

```bash
pnpm --filter @pine-connect/api test -- admin-rbac.test.ts admin-route.test.ts
```

Expected:

```text
PASS apps/api/src/__tests__/admin-rbac.test.ts
PASS apps/api/src/__tests__/admin-route.test.ts
```

- [ ] **Step 7: Audit and observability review for Task 4**

Record in implementation notes:

```text
Audit eligibility: not applicable for read-only admin registry views because no registry state changes are made.
Observability eligibility: applicable because admin authorization denial is a security-sensitive decision.
Observability compliance: passed if denied route logs include Fastify request IDs and responses avoid secrets.
```

- [ ] **Step 8: Commit Task 4**

```bash
git add apps/api/src/routes/admin-route.ts apps/api/src/__tests__/admin-route.test.ts apps/api/src/app.ts apps/api/src/runtime/api-service-factory.ts
git commit -m "feat: add read-only admin registry routes"
```

## Task 5: Admin Web API Client

**Files:**

- Create: `apps/web/src/lib/admin-api-client.ts`
- Test: Covered by component tests in Task 6.

- [ ] **Step 1: Implement admin API client types and safe errors**

Create `apps/web/src/lib/admin-api-client.ts`:

```ts
import { fetchJson, type SessionResponse } from './connector-api-client.js';

const genericAdminApiErrorMessage = 'Pine Connect could not load admin data. Please try again.';

export class AdminApiError extends Error {
  readonly userMessage: string;

  constructor(userMessage: string) {
    super(userMessage);
    this.name = 'AdminApiError';
    this.userMessage = userMessage;
  }
}

export interface AdminSessionResponse extends SessionResponse {
  readonly adminAccess?: {
    readonly isAdmin: boolean;
    readonly canReadRegistry: boolean;
    readonly canMutateRegistry: boolean;
    readonly canViewSecurity: boolean;
    readonly role: string | null;
  };
}

export interface AdminRegistrySummaryResponse {
  readonly summary: {
    readonly environment: string;
    readonly providerCount: number;
    readonly mcpServerCount: number;
    readonly endpointCount: number;
    readonly toolCount: number;
    readonly disabledObjectCount: number;
  };
}

export interface AdminProvidersResponse {
  readonly providers: readonly AdminProviderSummary[];
}

export interface AdminProviderSummary {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly status: string;
  readonly mcpServerCount: number;
  readonly activeMcpServerCount: number;
  readonly toolCount: number;
  readonly endpointEnvironmentCount: number;
}

export interface AdminMcpServersResponse {
  readonly mcpServers: readonly AdminMcpServerSummary[];
}

export interface AdminMcpServerSummary {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: string;
  readonly status: string;
  readonly endpointCount: number;
  readonly activeEndpointCount: number;
  readonly toolCount: number;
  readonly highRiskToolCount: number;
  readonly restrictedToolCount: number;
}

export async function getAdminSession(): Promise<AdminSessionResponse> {
  return fetchJson('/admin/session', {}, isAdminSessionResponse);
}

export async function getAdminRegistrySummary(): Promise<AdminRegistrySummaryResponse> {
  return fetchJson('/admin/registry/summary', {}, isAdminRegistrySummaryResponse);
}

export async function getAdminProviders(): Promise<AdminProvidersResponse> {
  return fetchJson('/admin/providers', {}, isAdminProvidersResponse);
}

export async function getAdminProviderMcpServers(
  providerSlug: string,
): Promise<AdminMcpServersResponse> {
  return fetchJson(`/admin/providers/${providerSlug}/mcp-servers`, {}, isAdminMcpServersResponse);
}
```

Add local validators in the same file. Keep them narrow and reject unknown invalid shapes rather than displaying unknown data.

- [ ] **Step 2: Run web typecheck**

Run:

```bash
pnpm --filter @pine-connect/web typecheck
```

Expected:

```text
No TypeScript errors
```

- [ ] **Step 3: Commit Task 5**

```bash
git add apps/web/src/lib/admin-api-client.ts
git commit -m "feat: add admin web api client"
```

## Task 6: API-Backed Admin UI

**Files:**

- Create: `apps/web/src/components/admin/admin-shell.tsx`
- Create: `apps/web/src/components/admin/admin-access-state.tsx`
- Create: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Test: `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- Modify: `apps/web/src/app/admin/page.tsx`
- Modify or delete: `apps/web/src/components/admin-dashboard-view.tsx`

- [ ] **Step 1: Write failing UI tests**

Create `apps/web/src/components/admin/admin-registry-overview.test.tsx`:

```ts
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminRegistryOverview } from './admin-registry-overview.js';

vi.mock('../../lib/admin-api-client.js', () => ({
  getAdminSession: vi.fn(),
  getAdminRegistrySummary: vi.fn(),
  getAdminProviders: vi.fn(),
  getAdminProviderMcpServers: vi.fn(),
}));

const api = await import('../../lib/admin-api-client.js');

describe('AdminRegistryOverview', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('shows sign-in when unauthenticated', async () => {
    vi.mocked(api.getAdminSession).mockResolvedValue({ authenticated: false });

    render(<AdminRegistryOverview />);

    expect(await screen.findByRole('link', { name: /sign in/i })).toHaveAttribute(
      'href',
      '/auth/pine-connect',
    );
  });

  it('shows access denied for non-admin users', async () => {
    vi.mocked(api.getAdminSession).mockResolvedValue({
      authenticated: true,
      user: {
        id: 'user-id',
        email: 'end-user@pineconnect.local',
        displayName: 'End User',
        roles: ['end_user'],
      },
      adminAccess: {
        isAdmin: false,
        canReadRegistry: false,
        canMutateRegistry: false,
        canViewSecurity: false,
        role: null,
      },
    });

    render(<AdminRegistryOverview />);

    expect(await screen.findByText(/cannot access admin management/i)).toBeInTheDocument();
  });

  it('renders live admin registry data without hardcoded Swiggy demo values', async () => {
    vi.mocked(api.getAdminSession).mockResolvedValue({
      authenticated: true,
      user: {
        id: 'admin-id',
        email: 'admin@pineconnect.local',
        displayName: 'Admin User',
        roles: ['pine_admin'],
      },
      adminAccess: {
        isAdmin: true,
        canReadRegistry: true,
        canMutateRegistry: true,
        canViewSecurity: true,
        role: 'pine_admin',
      },
    });
    vi.mocked(api.getAdminRegistrySummary).mockResolvedValue({
      summary: {
        environment: 'local',
        providerCount: 1,
        mcpServerCount: 1,
        endpointCount: 1,
        toolCount: 2,
        disabledObjectCount: 0,
      },
    });
    vi.mocked(api.getAdminProviders).mockResolvedValue({
      providers: [
        {
          providerSlug: 'pinecommerce',
          providerDisplayName: 'Pine Commerce',
          description: 'Local commerce provider.',
          status: 'active',
          mcpServerCount: 1,
          activeMcpServerCount: 1,
          toolCount: 2,
          endpointEnvironmentCount: 1,
        },
      ],
    });
    vi.mocked(api.getAdminProviderMcpServers).mockResolvedValue({
      mcpServers: [
        {
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy-mock',
          mcpServerDisplayName: 'Swiggy Mock',
          description: 'Local no-auth MCP fixture.',
          categorySlug: 'quick_commerce',
          authBoundary: 'mcp_server',
          status: 'active',
          endpointCount: 1,
          activeEndpointCount: 1,
          toolCount: 2,
          highRiskToolCount: 1,
          restrictedToolCount: 0,
        },
      ],
    });

    render(<AdminRegistryOverview />);

    expect(await screen.findByText('Pine Commerce')).toBeInTheDocument();
    expect(screen.getByText('Swiggy Mock')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.queryByText('Food MCP')).not.toBeInTheDocument();
    expect(screen.queryByText('Instamart MCP')).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run UI test and confirm red**

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx
```

Expected:

```text
FAIL apps/web/src/components/admin/admin-registry-overview.test.tsx
Cannot find module './admin-registry-overview.js'
```

- [ ] **Step 3: Build admin shell and access states**

Create `apps/web/src/components/admin/admin-shell.tsx` with a full-page admin shell based on current customer/admin design tokens. It must not use hardcoded registry counts.

Create `apps/web/src/components/admin/admin-access-state.tsx`:

```tsx
export function AdminSignInState() {
  return (
    <section className="pc-hero-panel">
      <p className="eyebrow">Admin management</p>
      <h2>Sign in to Pine Connect admin</h2>
      <p>Use an account with a Pine Connect admin role to continue.</p>
      <a className="auth-primary-action" href="/auth/pine-connect">
        Sign in
      </a>
    </section>
  );
}

export function AdminAccessDeniedState() {
  return (
    <section className="pc-hero-panel">
      <p className="eyebrow">Access denied</p>
      <h2>Admin access required</h2>
      <p>Your Pine Connect account cannot access admin management.</p>
    </section>
  );
}
```

- [ ] **Step 4: Implement `AdminRegistryOverview`**

Create `apps/web/src/components/admin/admin-registry-overview.tsx`.

Implementation requirements:

- Use `useEffect` and the admin API client.
- Load admin session first.
- If unauthenticated, show `AdminSignInState`.
- If authenticated without `adminAccess.isAdmin`, show `AdminAccessDeniedState`.
- Load summary and providers in parallel after admin access succeeds.
- Load first provider MCP servers after providers load.
- Render counts from API responses only.
- Hide mutation buttons unless `adminAccess.canMutateRegistry` is true.
- Use disabled-looking text for future actions if they are not implemented.

- [ ] **Step 5: Wire `/admin` page**

Modify `apps/web/src/app/admin/page.tsx`:

```tsx
import { AdminRegistryOverview } from '../../components/admin/admin-registry-overview.js';

export default function AdminPage() {
  return <AdminRegistryOverview />;
}
```

If `apps/web/src/components/admin-dashboard-view.tsx` is no longer imported anywhere, delete it:

```bash
rg "admin-dashboard-view|AdminDashboardView" apps/web/src
```

Expected before delete:

```text
apps/web/src/app/admin/page.tsx:...
```

Expected after route update:

```text
no matches
```

- [ ] **Step 6: Run UI tests**

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx
```

Expected:

```text
PASS apps/web/src/components/admin/admin-registry-overview.test.tsx
```

- [ ] **Step 7: Run web typecheck**

Run:

```bash
pnpm --filter @pine-connect/web typecheck
```

Expected:

```text
No TypeScript errors
```

- [ ] **Step 8: Commit Task 6**

```bash
git add apps/web/src/app/admin/page.tsx apps/web/src/components/admin apps/web/src/components/admin-dashboard-view.tsx
git commit -m "feat: back admin overview with registry data"
```

If `admin-dashboard-view.tsx` was deleted, `git add` still stages the deletion.

## Task 7: Docs And OpenAPI Notes

**Files:**

- Create: `apps/docs/docs/operations/admin-dashboard.md`
- Modify: `apps/docs/sidebars.ts`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`

- [ ] **Step 1: Add operations docs page**

Create `apps/docs/docs/operations/admin-dashboard.md`:

```md
# Admin Dashboard

The Pine Connect admin dashboard is the internal management surface for registry and operational workflows.

Slice 21 enables read-only registry visibility and server-side admin RBAC.

## Roles

- `pine_admin` can read registry views and is the only role that will mutate registry objects in later slices.
- `pine_security_admin` can read registry views and security-oriented views.
- `pine_readonly_admin` can read admin views without mutation controls.
- `end_user` cannot access admin APIs or admin pages.

## Read-only APIs

- `GET /admin/session`
- `GET /admin/registry/summary`
- `GET /admin/providers`
- `GET /admin/providers/:providerSlug`
- `GET /admin/providers/:providerSlug/mcp-servers`

## Masking boundary

The read-only admin overview does not expose provider tokens, refresh tokens, authorization codes, session cookies, callback state, raw provider response bodies, endpoint query strings, or auth config references.
```

- [ ] **Step 2: Add doc to sidebar**

Modify `apps/docs/sidebars.ts` and add `operations/admin-dashboard` under the Operations section.

- [ ] **Step 3: Update tracker after implementation is actually done**

Modify `docs/product/2026-05-05-pine-connect-phase-tracker.md` only after Tasks 1 through 7 pass:

```md
- [x] Complete Slice 21 Admin RBAC And Read-Only Registry Overview.
```

Do not mark Slice 21 complete until focused tests, typecheck, lint, docs build, and compliance review pass.

- [ ] **Step 4: Run docs build**

Run:

```bash
pnpm --filter @pine-connect/docs build
```

Expected:

```text
[SUCCESS] Generated static files
```

- [ ] **Step 5: Commit Task 7**

```bash
git add apps/docs/docs/operations/admin-dashboard.md apps/docs/sidebars.ts docs/product/2026-05-05-pine-connect-phase-tracker.md
git commit -m "docs: document admin dashboard rbac overview"
```

## Task 8: Final Verification And Compliance

**Files:**

- No new files unless verification uncovers a bug.

- [ ] **Step 1: Run focused tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- admin-rbac.test.ts admin-route.test.ts
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx
```

Expected:

```text
PASS apps/api/src/__tests__/admin-rbac.test.ts
PASS apps/api/src/__tests__/admin-route.test.ts
PASS apps/web/src/components/admin/admin-registry-overview.test.tsx
```

- [ ] **Step 2: Run repository tests when database is available**

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
```

Expected:

```text
PASS packages/db/src/__tests__/registry-repository.test.ts
```

If local Postgres is not available, record the exact failure and run:

```bash
pnpm --filter @pine-connect/db typecheck
```

- [ ] **Step 3: Run broad checks**

Run:

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm --filter @pine-connect/docs build
```

Expected:

```text
All tests pass
No TypeScript errors
No lint errors
Docusaurus build succeeds
```

- [ ] **Step 4: Manual smoke**

Start services using the existing local runtime command documented in `docs/development/local-runtime.md`.

Then verify:

```text
1. Open http://localhost:3000/admin without a session.
   Expected: sign-in state.
2. Sign in as local end user.
   Expected: admin access denied.
3. Reset login session.
4. Sign in as local-admin.
   Expected: admin registry overview with real provider/MCP counts.
5. Confirm hardcoded Food MCP and Instamart MCP demo values are absent unless they exist in the database.
```

- [ ] **Step 5: Compliance review**

Record in the implementation notes:

```text
Spec compliance: passed. Slice 21 delivers admin route shell, admin session API, server-side admin RBAC, read-only registry overview, and access-denied states.
Audit eligibility: not applicable for read-only registry views because no admin mutation is performed.
Audit compliance: not applicable.
Observability eligibility: applicable for admin authorization decisions and admin route failures.
Observability compliance: passed if route failures are logged with request IDs and no secrets appear in responses or logs.
Code quality: passed if routes delegate policy to admin RBAC and persistence to the registry repository.
```

- [ ] **Step 6: Final commit if needed**

If verification fixes changed files:

```bash
git add <changed-files>
git commit -m "fix: stabilize admin registry overview"
```

## Self-Review Checklist

- [x] The plan follows `docs/engineering/agent-development-process.md`.
- [x] All admin authorization is server-side.
- [x] End users are denied from admin APIs.
- [x] Read-only admin APIs do not expose endpoint URLs, auth config refs, tokens, cookies, auth codes, callback state, or provider raw responses.
- [x] UI no longer depends on hardcoded admin dashboard data.
- [x] Slice 21 does not add mutations.
- [x] Audit eligibility is explicitly reviewed.
- [x] Observability eligibility is explicitly reviewed.
- [x] Tests cover `pine_admin`, `pine_security_admin`, `pine_readonly_admin`, `end_user`, and unauthenticated access.

## Implementation Result

Status: complete.

Verification completed:

- `pnpm --filter @pine-connect/api test`
- `pnpm --filter @pine-connect/web test`
- `pnpm --filter @pine-connect/web typecheck`
- `pnpm --filter @pine-connect/web lint`
- `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts`
- `PINE_ENV=local ... pnpm --filter @pine-connect/docs build`

Compliance notes:

- Spec compliance passed: Slice 21 delivers server-side admin RBAC, read-only admin registry APIs, generated OpenAPI admin docs, and an API-backed admin registry overview UI.
- Audit eligibility reviewed: this slice is read-only and adds no admin mutations. Auth denial and route failure observability remain route-level concerns.
- Observability compliance passed: admin denial and session resolution failures are logged server-side without sensitive payloads.
- Data masking compliance passed: admin route tests enforce route-boundary filtering for rogue endpoint URLs, auth config refs, tokens, cookies, auth codes, and callback state.
