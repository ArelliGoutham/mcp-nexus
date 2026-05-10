# Slice 22 Provider And MCP Server Registry Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking. All workers must follow `docs/engineering/agent-development-process.md`, including TDD, spec compliance review, code quality review, audit eligibility review, observability eligibility review, verification, and final confirmation.

**Goal:** Let `pine_admin` create and update provider companies and MCP server metadata from the admin dashboard while blocking mutation access for readonly, security-only, end-user, and unauthenticated users.

**Architecture:** Extend the existing Slice 21 admin boundary instead of adding a new service. Registry mutation persistence belongs in `packages/registry` and `packages/db`; HTTP/RBAC/audit orchestration belongs in `apps/api/src/admin` and `apps/api/src/routes/admin-route.ts`; admin forms and API client code stay under `apps/web/src/components/admin` and `apps/web/src/lib/admin-api-client.ts`. Mutation responses must be route-whitelisted before returning to the browser, and audit events must contain safe metadata only.

**Tech Stack:** TypeScript, Fastify, Zod, Kysely, PostgreSQL, Vitest, Next.js React components, Docusaurus generated OpenAPI.

---

## Scope

Slice 22 covers provider company and MCP server metadata management only.

In scope:

- `pine_admin` can create provider companies.
- `pine_admin` can update provider company display name, description, and status.
- `pine_admin` can create MCP servers under an existing provider company.
- `pine_admin` can update MCP server display name, description, category, auth boundary, and status.
- `pine_readonly_admin`, `pine_security_admin`, `end_user`, and unauthenticated sessions cannot mutate registry objects.
- Mutation APIs validate input before persistence.
- Duplicate create requests return `409`.
- Missing update targets return `404`.
- Successful mutations write safe audit events.
- Admin UI shows mutation controls only when `adminAccess.canMutateRegistry === true`.
- Read-only admin UI remains usable without mutation controls.

Out of scope:

- Endpoint URL management.
- Tool discovery.
- Tool classification.
- Runtime policy enforcement changes.
- Provider self-service onboarding.
- Environment promotion.

## Existing Context

Slice 21 already provides:

- `apps/api/src/admin/admin-rbac.ts`
- `apps/api/src/routes/admin-route.ts`
- `packages/registry/src/registry-repository.ts`
- `packages/db/src/registry/kysely-registry-repository.ts`
- `apps/web/src/lib/admin-api-client.ts`
- `apps/web/src/components/admin/admin-registry-overview.tsx`
- Generated OpenAPI under `apps/docs/docs/api-reference/generated` and `apps/docs/static/openapi/pine-connect-api.json`

The current repository already has upsert methods for seeds and lower-level setup. Slice 22 must add strict admin mutation methods so admin update calls do not accidentally create records.

## File Map

Create:

- `apps/api/src/admin/admin-registry-audit.ts`
  Safe audit helper for admin provider and MCP server mutation events.
- `apps/api/src/admin/admin-registry-mutation-service.ts`
  Application service for provider/MCP create and update orchestration.
- `apps/api/src/admin/__tests__/admin-registry-mutation-service.test.ts`
  Unit tests for mutation orchestration and audit metadata.
- `apps/web/src/components/admin/admin-registry-management.test.tsx`
  Web tests for mutation controls and submit behavior.

Modify:

- `packages/registry/src/registry-schemas.ts`
  Add admin update schemas and types.
- `packages/registry/src/registry-repository.ts`
  Add strict create/update repository ports.
- `packages/db/src/registry/kysely-registry-repository.ts`
  Implement strict create/update methods.
- `packages/db/src/__tests__/registry-repository.test.ts`
  Add database tests for strict mutation behavior.
- `apps/api/src/routes/admin-route.ts`
  Add mutation endpoints, RBAC checks, response whitelisting, and OpenAPI schemas.
- `apps/api/src/__tests__/admin-route.test.ts`
  Add route-level RBAC, validation, masking, duplicate, not-found, and audit tests.
- API service stubs in `apps/api/src/__tests__/*.test.ts` that construct `registryRepository` objects.
- `apps/web/src/lib/admin-api-client.ts`
  Add mutation request/response client methods and validators.
- `apps/web/src/components/admin/admin-registry-overview.tsx`
  Add create/update entry points and refresh behavior.
- `apps/web/src/app/globals.css`
  Add focused admin form styles only if existing classes are insufficient.
- `apps/docs/sidebars.ts`, generated OpenAPI files, and operation docs if route generation changes.
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

## Public API Contract

Add these admin endpoints:

```text
POST  /admin/providers
PATCH /admin/providers/:providerSlug
POST  /admin/providers/:providerSlug/mcp-servers
PATCH /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug
```

Create provider body:

```json
{
  "slug": "swiggy",
  "displayName": "Swiggy",
  "description": "Food, grocery, and dining MCP services.",
  "status": "draft"
}
```

Update provider body:

```json
{
  "displayName": "Swiggy",
  "description": "Food, grocery, and dining MCP services.",
  "status": "active"
}
```

Create MCP server body:

```json
{
  "slug": "instamart",
  "displayName": "Instamart MCP",
  "description": "Quick commerce MCP server.",
  "categorySlug": "quick_commerce",
  "authBoundary": "provider",
  "status": "draft"
}
```

Update MCP server body:

```json
{
  "displayName": "Instamart MCP",
  "description": "Quick commerce MCP server.",
  "categorySlug": "quick_commerce",
  "authBoundary": "provider",
  "status": "active"
}
```

Response wrappers:

```ts
interface AdminProviderMutationResponse {
  readonly provider: AdminProviderDetails;
}

interface AdminMcpServerMutationResponse {
  readonly mcpServer: AdminMcpServerSummary;
}
```

Error mapping:

- `400`: invalid body or invalid path params.
- `401`: unauthenticated.
- `403`: authenticated but cannot mutate registry.
- `404`: update target or parent provider is missing.
- `409`: create target already exists.
- `503`: auth/session or persistence dependency unavailable.

## Audit Contract

Successful mutations write audit events with these values:

```ts
{
  eventType: 'admin.provider_created' | 'admin.provider_updated' |
    'admin.mcp_server_created' | 'admin.mcp_server_updated',
  actorUserId: currentAdmin.user.user.id,
  targetType: 'provider' | 'mcp_server',
  targetId: persistedRecord.id,
  requestId: request.id,
  environment: config.environment,
  decision: 'allow',
  reason: eventType,
  metadata: {
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    changedFields: ['displayName', 'status'],
    previousStatus: 'draft',
    newStatus: 'active',
    authBoundary: 'provider',
    categorySlug: 'quick_commerce'
  }
}
```

Audit metadata must never include `endpointUrl`, `authConfigRef`, `token`, `secret`, `cookie`, `code`, `state`, raw request bodies, or raw provider responses.

## Tasks

### Task 1: Add Strict Registry Mutation Contracts

**Files:**

- Modify: `packages/registry/src/registry-schemas.ts`
- Modify: `packages/registry/src/registry-repository.ts`
- Test: `packages/db/src/__tests__/registry-repository.test.ts`
- Modify: `packages/db/src/registry/kysely-registry-repository.ts`

- [x] **Step 1: Write failing DB tests for strict provider create/update**

Add these tests inside `describe.skipIf(!runDatabaseTests)('KyselyRegistryRepository', ...)` in `packages/db/src/__tests__/registry-repository.test.ts`:

```ts
it('creates and updates provider metadata without exposing upsert semantics to admin mutations', async () => {
  const { KyselyRegistryRepository } = await import(
    '../registry/kysely-registry-repository.js'
  );
  const repository = new KyselyRegistryRepository(db);

  const created = await repository.createAdminProvider({
    slug: 'zomato',
    displayName: 'Zomato',
    description: 'Food delivery MCP services.',
    status: 'draft',
  });
  const updated = await repository.updateAdminProvider('zomato', {
    displayName: 'Zomato Platform',
    description: 'Food delivery and dining MCP services.',
    status: 'active',
  });
  const duplicate = repository.createAdminProvider({
    slug: 'zomato',
    displayName: 'Duplicate Zomato',
    description: null,
    status: 'draft',
  });
  const missing = await repository.updateAdminProvider('missing-provider', {
    displayName: 'Missing',
    description: null,
    status: 'active',
  });

  await expect(duplicate).rejects.toThrow('Provider already exists: zomato');
  expect(created.slug).toBe('zomato');
  expect(updated).toMatchObject({
    slug: 'zomato',
    displayName: 'Zomato Platform',
    description: 'Food delivery and dining MCP services.',
    status: 'active',
  });
  expect(missing).toBeNull();
});
```

- [x] **Step 2: Write failing DB tests for strict MCP server create/update**

Add:

```ts
it('creates and updates MCP server metadata under an existing provider', async () => {
  const { KyselyRegistryRepository } = await import(
    '../registry/kysely-registry-repository.js'
  );
  const repository = new KyselyRegistryRepository(db);

  await repository.upsertCategory({
    slug: 'quick_commerce',
    displayName: 'Quick Commerce',
    description: null,
    status: 'active',
  });
  await repository.createAdminProvider({
    slug: 'swiggy',
    displayName: 'Swiggy',
    description: null,
    status: 'active',
  });

  const created = await repository.createAdminMcpServer({
    providerSlug: 'swiggy',
    slug: 'instamart',
    displayName: 'Instamart MCP',
    description: 'Quick commerce.',
    categorySlug: 'quick_commerce',
    authBoundary: 'provider',
    status: 'draft',
  });
  const updated = await repository.updateAdminMcpServer('swiggy', 'instamart', {
    displayName: 'Swiggy Instamart MCP',
    description: 'Quick commerce and groceries.',
    categorySlug: null,
    authBoundary: 'mcp_server',
    status: 'active',
  });
  const duplicate = repository.createAdminMcpServer({
    providerSlug: 'swiggy',
    slug: 'instamart',
    displayName: 'Duplicate Instamart',
    description: null,
    categorySlug: null,
    authBoundary: 'provider',
    status: 'draft',
  });
  const missing = await repository.updateAdminMcpServer('swiggy', 'missing-server', {
    displayName: 'Missing MCP',
    description: null,
    categorySlug: null,
    authBoundary: 'provider',
    status: 'active',
  });

  await expect(duplicate).rejects.toThrow('MCP server already exists: swiggy/instamart');
  expect(created.slug).toBe('instamart');
  expect(updated).toMatchObject({
    slug: 'instamart',
    displayName: 'Swiggy Instamart MCP',
    description: 'Quick commerce and groceries.',
    authBoundary: 'mcp_server',
    status: 'active',
  });
  expect(missing).toBeNull();
});
```

- [x] **Step 3: Run DB tests to verify failure**

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
```

Expected: fail because `createAdminProvider`, `updateAdminProvider`, `createAdminMcpServer`, and `updateAdminMcpServer` do not exist.

- [x] **Step 4: Add update schemas and repository methods**

In `packages/registry/src/registry-schemas.ts`, add:

```ts
export const providerUpdateInputSchema = z.object({
  displayName: trimmedText,
  description: optionalDescription,
  status: z.enum(providerStatuses),
});

export const mcpServerUpdateInputSchema = z.object({
  displayName: trimmedText,
  description: optionalDescription,
  categorySlug: slugSchema.nullable().optional().default(null),
  authBoundary: z.enum(authBoundaries),
  status: z.enum(providerStatuses),
});

export type ProviderUpdateInput = z.infer<typeof providerUpdateInputSchema>;
export type McpServerUpdateInput = z.infer<typeof mcpServerUpdateInputSchema>;
```

In `packages/registry/src/registry-repository.ts`, import the new types and add these methods to `RegistryRepository`:

```ts
createAdminProvider(input: ProviderInput): Promise<ProviderRecord>;
updateAdminProvider(
  providerSlug: string,
  input: ProviderUpdateInput,
): Promise<ProviderRecord | null>;
createAdminMcpServer(input: McpServerInput): Promise<McpServerRecord>;
updateAdminMcpServer(
  providerSlug: string,
  mcpServerSlug: string,
  input: McpServerUpdateInput,
): Promise<McpServerRecord | null>;
```

- [x] **Step 5: Implement strict methods in Kysely repository**

In `packages/db/src/registry/kysely-registry-repository.ts`, import:

```ts
  mcpServerUpdateInputSchema,
  providerUpdateInputSchema,
```

Then add methods near the existing upsert methods:

```ts
async createAdminProvider(input: unknown): Promise<ProviderRecord> {
  const provider = providerInputSchema.parse(input);
  const existing = await this.db
    .selectFrom('providers')
    .select('id')
    .where('slug', '=', provider.slug)
    .executeTakeFirst();

  if (existing) {
    throw new Error(`Provider already exists: ${provider.slug}`);
  }

  const row = await this.db
    .insertInto('providers')
    .values({
      slug: provider.slug,
      display_name: provider.displayName,
      description: provider.description,
      status: provider.status,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return mapProvider(row);
}

async updateAdminProvider(
  providerSlug: string,
  input: unknown,
): Promise<ProviderRecord | null> {
  const provider = providerUpdateInputSchema.parse(input);
  const row = await this.db
    .updateTable('providers')
    .set({
      display_name: provider.displayName,
      description: provider.description,
      status: provider.status,
      updated_at: sql<Date>`now()`,
    })
    .where('slug', '=', providerSlug)
    .returningAll()
    .executeTakeFirst();

  return row ? mapProvider(row) : null;
}
```

Add equivalent MCP server methods:

```ts
async createAdminMcpServer(input: unknown): Promise<McpServerRecord> {
  const server = mcpServerInputSchema.parse(input);
  const provider = await this.requireProvider(server.providerSlug);
  const existing = await this.db
    .selectFrom('mcp_servers')
    .select('id')
    .where('provider_id', '=', provider.id)
    .where('slug', '=', server.slug)
    .executeTakeFirst();

  if (existing) {
    throw new Error(`MCP server already exists: ${server.providerSlug}/${server.slug}`);
  }

  const categoryId = server.categorySlug
    ? (await this.requireCategory(server.categorySlug)).id
    : null;
  const row = await this.db
    .insertInto('mcp_servers')
    .values({
      provider_id: provider.id,
      category_id: categoryId,
      slug: server.slug,
      display_name: server.displayName,
      description: server.description,
      auth_boundary: server.authBoundary,
      status: server.status,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return mapMcpServer(row);
}

async updateAdminMcpServer(
  providerSlug: string,
  mcpServerSlug: string,
  input: unknown,
): Promise<McpServerRecord | null> {
  const server = mcpServerUpdateInputSchema.parse(input);
  const provider = await this.requireProvider(providerSlug);
  const categoryId = server.categorySlug
    ? (await this.requireCategory(server.categorySlug)).id
    : null;
  const row = await this.db
    .updateTable('mcp_servers')
    .set({
      category_id: categoryId,
      display_name: server.displayName,
      description: server.description,
      auth_boundary: server.authBoundary,
      status: server.status,
      updated_at: sql<Date>`now()`,
    })
    .where('provider_id', '=', provider.id)
    .where('slug', '=', mcpServerSlug)
    .returningAll()
    .executeTakeFirst();

  return row ? mapMcpServer(row) : null;
}
```

- [x] **Step 6: Run DB tests**

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
```

Expected: pass.

- [x] **Step 7: Commit registry contract changes**

```bash
git add packages/registry/src/registry-schemas.ts \
  packages/registry/src/registry-repository.ts \
  packages/db/src/registry/kysely-registry-repository.ts \
  packages/db/src/__tests__/registry-repository.test.ts
git commit -m "feat: add strict admin registry mutations"
```

### Task 2: Add Admin Mutation Service And Audit Helper

**Files:**

- Create: `apps/api/src/admin/admin-registry-audit.ts`
- Create: `apps/api/src/admin/admin-registry-mutation-service.ts`
- Test: `apps/api/src/admin/__tests__/admin-registry-mutation-service.test.ts`

- [x] **Step 1: Write failing service tests**

Create `apps/api/src/admin/__tests__/admin-registry-mutation-service.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { AdminRegistryMutationService } from '../admin-registry-mutation-service.js';

function createHarness() {
  const repository = {
    createAdminProvider: vi.fn(async () => ({
      id: 'provider-id',
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: 'Food and quick commerce.',
      status: 'draft' as const,
    })),
    updateAdminProvider: vi.fn(async () => ({
      id: 'provider-id',
      slug: 'swiggy',
      displayName: 'Swiggy Platform',
      description: 'Food, quick commerce, and dining.',
      status: 'active' as const,
    })),
    createAdminMcpServer: vi.fn(async () => ({
      id: 'mcp-server-id',
      providerId: 'provider-id',
      categoryId: null,
      slug: 'instamart',
      displayName: 'Instamart MCP',
      description: 'Quick commerce.',
      authBoundary: 'provider' as const,
      status: 'draft' as const,
    })),
    updateAdminMcpServer: vi.fn(async () => ({
      id: 'mcp-server-id',
      providerId: 'provider-id',
      categoryId: null,
      slug: 'instamart',
      displayName: 'Swiggy Instamart MCP',
      description: 'Quick commerce.',
      authBoundary: 'mcp_server' as const,
      status: 'active' as const,
    })),
  };
  const auditWriter = { write: vi.fn(async () => undefined) };
  const service = new AdminRegistryMutationService({
    registryRepository: repository,
    auditWriter,
    environment: 'local',
  });

  return { auditWriter, repository, service };
}

describe('AdminRegistryMutationService', () => {
  it('creates providers and writes safe audit metadata', async () => {
    const { auditWriter, service } = createHarness();

    const result = await service.createProvider({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      input: {
        slug: 'swiggy',
        displayName: 'Swiggy',
        description: 'Food and quick commerce.',
        status: 'draft',
      },
    });

    expect(result.slug).toBe('swiggy');
    expect(auditWriter.write).toHaveBeenCalledWith({
      eventType: 'admin.provider_created',
      actorUserId: 'admin-user-id',
      targetType: 'provider',
      targetId: 'provider-id',
      requestId: 'request-id',
      environment: 'local',
      decision: 'allow',
      reason: 'admin.provider_created',
      metadata: {
        providerSlug: 'swiggy',
        changedFields: ['slug', 'displayName', 'description', 'status'],
        newStatus: 'draft',
      },
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(
      /token|secret|cookie|code|state|endpointUrl|authConfigRef/iu,
    );
  });

  it('updates MCP servers and writes safe changed-field audit metadata', async () => {
    const { auditWriter, service } = createHarness();

    const result = await service.updateMcpServer({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      input: {
        displayName: 'Swiggy Instamart MCP',
        description: 'Quick commerce.',
        categorySlug: null,
        authBoundary: 'mcp_server',
        status: 'active',
      },
    });

    expect(result?.slug).toBe('instamart');
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'admin.mcp_server_updated',
        targetType: 'mcp_server',
        targetId: 'mcp-server-id',
        metadata: {
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          changedFields: ['displayName', 'description', 'categorySlug', 'authBoundary', 'status'],
          newStatus: 'active',
          authBoundary: 'mcp_server',
          categorySlug: null,
        },
      }),
    );
  });
});
```

- [x] **Step 2: Run service tests to verify failure**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/admin/__tests__/admin-registry-mutation-service.test.ts
```

Expected: fail because the service and audit helper do not exist.

- [x] **Step 3: Add audit helper**

Create `apps/api/src/admin/admin-registry-audit.ts`:

```ts
import type { AuditEventWriter } from '@pine-connect/audit';
import type { AuthEnvironment } from '@pine-connect/auth';
import type { AuthBoundary, ProviderStatus } from '@pine-connect/registry';

interface BaseAdminRegistryAuditInput {
  readonly auditWriter: AuditEventWriter;
  readonly actorUserId: string | null;
  readonly requestId: string;
  readonly environment: AuthEnvironment;
  readonly targetId: string | null;
}

export interface AdminProviderAuditInput extends BaseAdminRegistryAuditInput {
  readonly eventType: 'admin.provider_created' | 'admin.provider_updated';
  readonly providerSlug: string;
  readonly changedFields: readonly string[];
  readonly newStatus: ProviderStatus;
}

export interface AdminMcpServerAuditInput extends BaseAdminRegistryAuditInput {
  readonly eventType: 'admin.mcp_server_created' | 'admin.mcp_server_updated';
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly changedFields: readonly string[];
  readonly newStatus: ProviderStatus;
  readonly authBoundary: AuthBoundary;
  readonly categorySlug: string | null;
}

export async function writeAdminProviderAudit(input: AdminProviderAuditInput): Promise<void> {
  await input.auditWriter.write({
    eventType: input.eventType,
    actorUserId: input.actorUserId,
    targetType: 'provider',
    targetId: input.targetId,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'allow',
    reason: input.eventType,
    metadata: {
      providerSlug: input.providerSlug,
      changedFields: [...input.changedFields],
      newStatus: input.newStatus,
    },
  });
}

export async function writeAdminMcpServerAudit(input: AdminMcpServerAuditInput): Promise<void> {
  await input.auditWriter.write({
    eventType: input.eventType,
    actorUserId: input.actorUserId,
    targetType: 'mcp_server',
    targetId: input.targetId,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'allow',
    reason: input.eventType,
    metadata: {
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      changedFields: [...input.changedFields],
      newStatus: input.newStatus,
      authBoundary: input.authBoundary,
      categorySlug: input.categorySlug,
    },
  });
}
```

- [x] **Step 4: Add mutation service**

Create `apps/api/src/admin/admin-registry-mutation-service.ts`:

```ts
import type { AuditEventWriter } from '@pine-connect/audit';
import type { AuthEnvironment } from '@pine-connect/auth';
import type {
  McpServerInput,
  McpServerRecord,
  McpServerUpdateInput,
  ProviderInput,
  ProviderRecord,
  ProviderUpdateInput,
  RegistryRepository,
} from '@pine-connect/registry';
import { writeAdminMcpServerAudit, writeAdminProviderAudit } from './admin-registry-audit.js';

interface AdminRegistryMutationServiceOptions {
  readonly registryRepository: Pick<
    RegistryRepository,
    | 'createAdminProvider'
    | 'updateAdminProvider'
    | 'createAdminMcpServer'
    | 'updateAdminMcpServer'
  >;
  readonly auditWriter: AuditEventWriter;
  readonly environment: AuthEnvironment;
}

interface MutationContext {
  readonly actorUserId: string | null;
  readonly requestId: string;
}

export class AdminRegistryMutationService {
  constructor(private readonly options: AdminRegistryMutationServiceOptions) {}

  async createProvider(input: MutationContext & {
    readonly input: ProviderInput;
  }): Promise<ProviderRecord> {
    const provider = await this.options.registryRepository.createAdminProvider(input.input);
    await writeAdminProviderAudit({
      auditWriter: this.options.auditWriter,
      actorUserId: input.actorUserId,
      requestId: input.requestId,
      environment: this.options.environment,
      eventType: 'admin.provider_created',
      targetId: provider.id,
      providerSlug: provider.slug,
      changedFields: ['slug', 'displayName', 'description', 'status'],
      newStatus: provider.status,
    });
    return provider;
  }

  async updateProvider(input: MutationContext & {
    readonly providerSlug: string;
    readonly input: ProviderUpdateInput;
  }): Promise<ProviderRecord | null> {
    const provider = await this.options.registryRepository.updateAdminProvider(
      input.providerSlug,
      input.input,
    );
    if (provider === null) return null;
    await writeAdminProviderAudit({
      auditWriter: this.options.auditWriter,
      actorUserId: input.actorUserId,
      requestId: input.requestId,
      environment: this.options.environment,
      eventType: 'admin.provider_updated',
      targetId: provider.id,
      providerSlug: provider.slug,
      changedFields: ['displayName', 'description', 'status'],
      newStatus: provider.status,
    });
    return provider;
  }

  async createMcpServer(input: MutationContext & {
    readonly input: McpServerInput;
  }): Promise<McpServerRecord> {
    const server = await this.options.registryRepository.createAdminMcpServer(input.input);
    await writeAdminMcpServerAudit({
      auditWriter: this.options.auditWriter,
      actorUserId: input.actorUserId,
      requestId: input.requestId,
      environment: this.options.environment,
      eventType: 'admin.mcp_server_created',
      targetId: server.id,
      providerSlug: input.input.providerSlug,
      mcpServerSlug: server.slug,
      changedFields: ['slug', 'displayName', 'description', 'categorySlug', 'authBoundary', 'status'],
      newStatus: server.status,
      authBoundary: server.authBoundary,
      categorySlug: input.input.categorySlug,
    });
    return server;
  }

  async updateMcpServer(input: MutationContext & {
    readonly providerSlug: string;
    readonly mcpServerSlug: string;
    readonly input: McpServerUpdateInput;
  }): Promise<McpServerRecord | null> {
    const server = await this.options.registryRepository.updateAdminMcpServer(
      input.providerSlug,
      input.mcpServerSlug,
      input.input,
    );
    if (server === null) return null;
    await writeAdminMcpServerAudit({
      auditWriter: this.options.auditWriter,
      actorUserId: input.actorUserId,
      requestId: input.requestId,
      environment: this.options.environment,
      eventType: 'admin.mcp_server_updated',
      targetId: server.id,
      providerSlug: input.providerSlug,
      mcpServerSlug: server.slug,
      changedFields: ['displayName', 'description', 'categorySlug', 'authBoundary', 'status'],
      newStatus: server.status,
      authBoundary: server.authBoundary,
      categorySlug: input.input.categorySlug,
    });
    return server;
  }
}
```

- [x] **Step 5: Run service tests**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/admin/__tests__/admin-registry-mutation-service.test.ts
```

Expected: pass.

- [x] **Step 6: Commit service and audit helper**

```bash
git add apps/api/src/admin/admin-registry-audit.ts \
  apps/api/src/admin/admin-registry-mutation-service.ts \
  apps/api/src/admin/__tests__/admin-registry-mutation-service.test.ts
git commit -m "feat: add admin registry mutation service"
```

### Task 3: Add Admin Mutation Routes

**Files:**

- Modify: `apps/api/src/routes/admin-route.ts`
- Modify: `apps/api/src/__tests__/admin-route.test.ts`
- Modify: API test stubs that construct `registryRepository`

- [x] **Step 1: Extend admin route service dependencies**

Change:

```ts
type AdminRouteServices = Pick<ApiServiceBundle, 'authService' | 'registryRepository'>;
```

to:

```ts
type AdminRouteServices = Pick<ApiServiceBundle, 'authService' | 'registryRepository' | 'auditWriter'>;
```

Update test service stubs with:

```ts
auditWriter: {
  write: vi.fn(() => Promise.resolve()),
},
```

- [x] **Step 2: Write failing route tests for provider mutation RBAC**

Add to `apps/api/src/__tests__/admin-route.test.ts`:

```ts
it('allows pine_admin to create a provider and writes a safe audit event', async () => {
  const services = createServices();
  const app = await buildApiApp(config, { serviceFactory: () => services });

  const response = await app.inject({
    method: 'POST',
    url: '/admin/providers',
    headers: { cookie: sessionCookieHeader() },
    payload: {
      slug: 'zomato',
      displayName: 'Zomato',
      description: 'Food delivery MCP services.',
      status: 'draft',
    },
  });

  expect(response.statusCode).toBe(201);
  expect(response.json()).toEqual({
    provider: {
      id: 'provider-id',
      providerSlug: 'zomato',
      providerDisplayName: 'Zomato',
      description: 'Food delivery MCP services.',
      status: 'draft',
    },
  });
  expect(services.auditWriter.write).toHaveBeenCalledWith(
    expect.objectContaining({
      eventType: 'admin.provider_created',
      decision: 'allow',
      metadata: expect.objectContaining({ providerSlug: 'zomato' }),
    }),
  );
  expect(JSON.stringify(services.auditWriter.write.mock.calls)).not.toMatch(
    /token|secret|cookie|code|state|endpointUrl|authConfigRef/iu,
  );
  await app.close();
});

it.each(['pine_readonly_admin', 'pine_security_admin', 'end_user'] satisfies PineRole[])(
  'blocks %s from creating providers',
  async (role) => {
    const services = createServices({ roles: [role] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        slug: 'blocked-provider',
        displayName: 'Blocked Provider',
        description: null,
        status: 'draft',
      },
    });

    expect(response.statusCode).toBe(role === 'end_user' ? 403 : 403);
    expect(services.registryRepository.createAdminProvider).not.toHaveBeenCalled();
    await app.close();
  },
);
```

The provider response in this test intentionally returns only safe mutation fields. It does not include aggregate counts because create/update mutation responses should not rely on post-mutation aggregate reads.

- [x] **Step 3: Write failing route tests for MCP server mutation**

Add:

```ts
it('allows pine_admin to create an MCP server under a provider', async () => {
  const services = createServices();
  const app = await buildApiApp(config, { serviceFactory: () => services });

  const response = await app.inject({
    method: 'POST',
    url: '/admin/providers/swiggy/mcp-servers',
    headers: { cookie: sessionCookieHeader() },
    payload: {
      slug: 'instamart',
      displayName: 'Instamart MCP',
      description: 'Quick commerce MCP server.',
      categorySlug: 'quick_commerce',
      authBoundary: 'provider',
      status: 'draft',
    },
  });

  expect(response.statusCode).toBe(201);
  expect(response.json()).toEqual({
    mcpServer: {
      id: 'mcp-server-id',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      mcpServerDisplayName: 'Instamart MCP',
      description: 'Quick commerce MCP server.',
      categorySlug: 'quick_commerce',
      authBoundary: 'provider',
      status: 'draft',
    },
  });
  expect(JSON.stringify(response.json())).not.toMatch(
    /token|secret|cookie|code|state|endpointUrl|authConfigRef/iu,
  );
  await app.close();
});
```

- [x] **Step 4: Run route tests to verify failure**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/__tests__/admin-route.test.ts
```

Expected: fail because mutation routes do not exist.

- [x] **Step 5: Add route schemas and mutation handlers**

In `apps/api/src/routes/admin-route.ts`, add body schemas:

```ts
const providerCreateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['slug', 'displayName', 'status'],
  properties: {
    slug: { type: 'string', minLength: 2, maxLength: 80 },
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
    description: { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'null' }] },
    status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
  },
} as const;

const providerUpdateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['displayName', 'status'],
  properties: {
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
    description: { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'null' }] },
    status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
  },
} as const;
```

Add `mcpServerParamsJsonSchema` and MCP body schemas:

```ts
const mcpServerParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerSlug', 'mcpServerSlug'],
  properties: {
    providerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 80 },
  },
} as const;

const mcpServerCreateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['slug', 'displayName', 'authBoundary', 'status'],
  properties: {
    slug: { type: 'string', minLength: 2, maxLength: 80 },
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
    description: { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'null' }] },
    categorySlug: { anyOf: [{ type: 'string', minLength: 2, maxLength: 80 }, { type: 'null' }] },
    authBoundary: { type: 'string', enum: ['provider', 'mcp_server'] },
    status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
  },
} as const;
```

Add handlers that:

- call `requireAdmin`
- return `403` when `currentAdmin.adminAccess.canMutateRegistry === false`
- parse bodies with the Zod schemas from `@pine-connect/registry`
- call `AdminRegistryMutationService`
- map duplicate errors to `409`
- map `null` updates to `404`
- whitelist response fields through route mapper functions

- [x] **Step 6: Add safe mutation DTO mappers**

Add route-local mappers:

```ts
function toAdminProviderMutationResponse(provider: ProviderRecord) {
  return {
    id: provider.id,
    providerSlug: provider.slug,
    providerDisplayName: provider.displayName,
    description: provider.description,
    status: provider.status,
  };
}

function toAdminMcpServerMutationResponse(
  providerSlug: string,
  server: McpServerRecord,
  categorySlug: string | null,
) {
  return {
    id: server.id,
    providerSlug,
    mcpServerSlug: server.slug,
    mcpServerDisplayName: server.displayName,
    description: server.description,
    categorySlug,
    authBoundary: server.authBoundary,
    status: server.status,
  };
}
```

- [x] **Step 7: Run route tests**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/__tests__/admin-route.test.ts
```

Expected: pass.

- [x] **Step 8: Generate OpenAPI**

Run:

```bash
PINE_ENV=local \
PORT=4000 \
APP_BASE_URL=http://localhost:3000 \
API_BASE_URL=http://localhost:4000 \
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000 \
MCP_PUBLIC_URL=http://localhost:4000/mcp \
DATABASE_URL=postgres://pine:pinedev@localhost:5432/pine_connect \
REDIS_URL=redis://localhost:6379 \
KEYCLOAK_BASE_URL=http://localhost:8080 \
KEYCLOAK_REALM=pine-connect \
KEYCLOAK_CLIENT_ID=pine-connect-web \
KEYCLOAK_CLIENT_SECRET=local-keycloak-client-secret \
SESSION_SECRET=local-session-secret-at-least-32-characters \
DEEP_LINK_SECRET=local-deep-link-secret-at-least-32-characters \
MCP_OAUTH_ISSUER=http://localhost:4000 \
MCP_OAUTH_TOKEN_SECRET=local-mcp-token-secret-at-least-32-characters \
PROVIDER_OAUTH_STATE_SECRET=local-provider-oauth-secret-32chars \
VAULT_MASTER_KEY=local-vault-master-key-at-least-32-chars \
pnpm docs:openapi
```

Expected: OpenAPI generation succeeds and admin mutation endpoints appear.

- [x] **Step 9: Strip generated MDX trailing whitespace if needed**

Run:

```bash
perl -0pi -e 's/[ \t]+$//mg; s/\n+\z/\n/' apps/docs/docs/api-reference/generated/*.api.mdx
git diff --check
```

Expected: no whitespace errors.

- [x] **Step 10: Commit API mutation routes**

```bash
git add apps/api/src/routes/admin-route.ts \
  apps/api/src/__tests__/admin-route.test.ts \
  apps/docs/docs/api-reference/generated \
  apps/docs/static/openapi/pine-connect-api.json
git commit -m "feat: add admin registry mutation routes"
```

### Task 4: Add Admin UI Mutation Controls

**Files:**

- Modify: `apps/web/src/lib/admin-api-client.ts`
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Create: `apps/web/src/components/admin/admin-registry-management.test.tsx`
- Modify: `apps/web/src/app/globals.css`

- [x] **Step 1: Write failing web tests for mutation controls**

Create `apps/web/src/components/admin/admin-registry-management.test.tsx`:

```tsx
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminRegistryOverview } from './admin-registry-overview.js';

const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://localhost:4000');
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.unstubAllEnvs();
});

function mockFetch(canMutateRegistry: boolean) {
  const calls: string[] = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input.toString();
    calls.push(`${init?.method ?? 'GET'} ${url}`);

    if (url.endsWith('/admin/session')) {
      return Response.json({
        authenticated: true,
        user: { id: 'admin-user-id', email: 'admin@pineconnect.local', roles: ['pine_admin'] },
        adminAccess: {
          isAdmin: true,
          canReadRegistry: true,
          canMutateRegistry,
          canViewSecurity: true,
          role: canMutateRegistry ? 'pine_admin' : 'pine_readonly_admin',
        },
      });
    }
    if (url.endsWith('/admin/registry/summary')) {
      return Response.json({
        summary: {
          environment: 'local',
          providerCount: 0,
          mcpServerCount: 0,
          endpointCount: 0,
          toolCount: 0,
          disabledObjectCount: 0,
        },
      });
    }
    if (url.endsWith('/admin/providers') && init?.method === 'POST') {
      return Response.json(
        {
          provider: {
            id: 'provider-id',
            providerSlug: 'zomato',
            providerDisplayName: 'Zomato',
            description: 'Food delivery.',
            status: 'draft',
          },
        },
        { status: 201 },
      );
    }
    if (url.endsWith('/admin/providers')) {
      return Response.json({ providers: [] });
    }

    return Response.json({ mcpServers: [] });
  }) as typeof fetch;
  return calls;
}

describe('AdminRegistryOverview management controls', () => {
  it('shows create provider controls only for mutation-capable admins', async () => {
    mockFetch(true);

    render(<AdminRegistryOverview />);

    expect(await screen.findByRole('button', { name: /new provider/i })).toBeInTheDocument();
  });

  it('hides create provider controls for readonly admins', async () => {
    mockFetch(false);

    render(<AdminRegistryOverview />);

    await screen.findByText(/read-only/i);
    expect(screen.queryByRole('button', { name: /new provider/i })).not.toBeInTheDocument();
  });

  it('submits provider creation and refreshes the registry', async () => {
    const calls = mockFetch(true);
    const user = userEvent.setup();

    render(<AdminRegistryOverview />);

    await user.click(await screen.findByRole('button', { name: /new provider/i }));
    await user.type(screen.getByLabelText(/provider slug/i), 'zomato');
    await user.type(screen.getByLabelText(/display name/i), 'Zomato');
    await user.type(screen.getByLabelText(/description/i), 'Food delivery.');
    await user.click(screen.getByRole('button', { name: /create provider/i }));

    await waitFor(() => {
      expect(calls).toContain('POST http://localhost:4000/admin/providers');
    });
  });
});
```

- [x] **Step 2: Run web tests to verify failure**

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-management.test.tsx
```

Expected: fail because the controls and client methods do not exist.

- [x] **Step 3: Add admin API client mutation methods**

In `apps/web/src/lib/admin-api-client.ts`, add:

```ts
export interface CreateAdminProviderInput {
  readonly slug: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly status: string;
}

export async function createAdminProvider(
  input: CreateAdminProviderInput,
): Promise<{ readonly provider: AdminProviderDetails }> {
  return fetchAdminJson('/admin/providers', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  }, isAdminProviderMutationResponse);
}
```

Add matching `updateAdminProvider`, `createAdminMcpServer`, and `updateAdminMcpServer` methods. Validate mutation responses with safe DTO validators that do not accept endpoint URLs or auth config refs.

- [x] **Step 4: Add UI controls**

In `AdminRegistryOverview`, add:

- a `New provider` button when `registry.session.adminAccess.canMutateRegistry`
- an inline provider form with labels:
  - `Provider slug`
  - `Display name`
  - `Description`
  - `Status`
- a `Create provider` submit button
- provider card `Edit provider` and `New MCP server` buttons only for mutation-capable admins
- MCP card `Edit MCP server` button only for mutation-capable admins
- success state that reloads `getAdminRegistrySummary`, `listAdminProviders`, and `listAdminMcpServers`
- safe error state using `getAdminApiErrorMessage`

Keep forms inline and utilitarian. Do not add a modal unless the existing admin UI already has a modal pattern.

- [x] **Step 5: Run web tests**

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-management.test.tsx
```

Expected: pass.

- [x] **Step 6: Run full web checks**

Run:

```bash
pnpm --filter @pine-connect/web test
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

Expected: all pass.

- [x] **Step 7: Commit web mutation controls**

```bash
git add apps/web/src/lib/admin-api-client.ts \
  apps/web/src/components/admin/admin-registry-overview.tsx \
  apps/web/src/components/admin/admin-registry-management.test.tsx \
  apps/web/src/app/globals.css
git commit -m "feat: add admin registry management controls"
```

### Task 5: Documentation, Tracker, And Verification

**Files:**

- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `apps/docs/docs/operations/admin-dashboard.md`
- Modify: `docs/superpowers/plans/2026-05-10-slice-22-provider-mcp-registry-management.md`

- [x] **Step 1: Update operations docs**

Add a Slice 22 section to `apps/docs/docs/operations/admin-dashboard.md`:

```md
## Provider And MCP Server Management

`pine_admin` can create and update provider company metadata and MCP server metadata from the admin dashboard.

Readonly and security-admin roles can inspect registry state but cannot mutate it. Provider and MCP server changes write masked audit events and do not expose endpoint URLs, auth config references, provider tokens, auth codes, cookies, or callback state.
```

- [x] **Step 2: Update tracker**

Append these tracker items under Active Tracker:

```md
- [x] Create Slice 22 Provider And MCP Server Registry Management implementation plan.
- [x] Complete Slice 22 Provider And MCP Server Registry Management. Slice 22 added `pine_admin` create/update workflows for provider companies and MCP server metadata, server-side mutation RBAC, safe audit events, generated OpenAPI docs, and mutation-capable admin UI controls while preserving read-only admin access.
```

During implementation, keep the completion item unchecked until final verification passes.

- [x] **Step 3: Run full verification**

Run:

```bash
pnpm --filter @pine-connect/api test
pnpm --filter @pine-connect/web test
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
pnpm typecheck
git diff --check
```

Expected: all pass.

- [x] **Step 4: Build docs without leaking secrets**

Run:

```bash
PINE_ENV=local \
PORT=4000 \
APP_BASE_URL=http://localhost:3000 \
API_BASE_URL=http://localhost:4000 \
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000 \
MCP_PUBLIC_URL=http://localhost:4000/mcp \
DATABASE_URL=postgres://pine:pinedev@localhost:5432/pine_connect \
REDIS_URL=redis://localhost:6379 \
KEYCLOAK_BASE_URL=http://localhost:8080 \
KEYCLOAK_REALM=pine-connect \
KEYCLOAK_CLIENT_ID=pine-connect-web \
KEYCLOAK_CLIENT_SECRET=local-keycloak-client-secret \
SESSION_SECRET=local-session-secret-at-least-32-characters \
DEEP_LINK_SECRET=local-deep-link-secret-at-least-32-characters \
MCP_OAUTH_ISSUER=http://localhost:4000 \
MCP_OAUTH_TOKEN_SECRET=local-mcp-token-secret-at-least-32-characters \
PROVIDER_OAUTH_STATE_SECRET=local-provider-oauth-secret-32chars \
VAULT_MASTER_KEY=local-vault-master-key-at-least-32-chars \
pnpm --filter @pine-connect/docs build
```

Expected: docs build succeeds. Warnings are acceptable only if they match existing Docusaurus warnings and do not indicate broken generated admin docs.

- [x] **Step 5: Run audit and observability compliance checks**

Audit compliance:

- Confirm every successful mutation route writes one audit event.
- Confirm mutation denial is logged with request ID and role context.
- Confirm audit metadata excludes sensitive keys: `token`, `secret`, `cookie`, `code`, `state`, `endpointUrl`, `authConfigRef`.

Observability compliance:

- Confirm route failures use safe HTTP status codes.
- Confirm server logs include request ID through Fastify request logging.
- Confirm no raw request body is logged.
- Confirm no new telemetry dependency is required for this slice.

- [x] **Step 6: Commit docs and completion marker**

```bash
git add docs/product/2026-05-05-pine-connect-phase-tracker.md \
  apps/docs/docs/operations/admin-dashboard.md \
  docs/superpowers/plans/2026-05-10-slice-22-provider-mcp-registry-management.md
git commit -m "docs: mark slice 22 complete"
```

## Spec Compliance Checklist

- [x] Provider create/update APIs exist and require `pine_admin`.
- [x] MCP server create/update APIs exist and require `pine_admin`.
- [x] `pine_readonly_admin`, `pine_security_admin`, `end_user`, and unauthenticated requests cannot mutate.
- [x] Duplicate create returns `409`.
- [x] Missing update target returns `404`.
- [x] Mutation responses are whitelisted and safe.
- [x] Audit events are written for provider and MCP server mutations.
- [x] Audit metadata contains no secrets, tokens, endpoint URLs, auth config refs, cookies, codes, or state.
- [x] Admin UI mutation controls are visible only to mutation-capable admins.
- [x] Read-only admin UI still loads and remains read-only.
- [x] Generated OpenAPI docs include the new mutation endpoints.
- [x] `docs/engineering/agent-development-process.md` was followed.

## Code Quality Review Checklist

- [x] Route handlers remain thin; mutation orchestration lives in the admin service.
- [x] Registry package owns registry contracts.
- [x] DB package owns persistence logic.
- [x] Web client validates mutation responses before rendering.
- [x] No hardcoded demo provider data is added to admin UI.
- [x] Existing read-only admin behavior is preserved.
- [x] Tests cover RBAC, validation, masking, audit, duplicate, and missing-target behavior.

## Execution Strategy

Recommended subagent split:

- Worker A: Task 1 registry contracts and DB repository.
- Worker B: Task 2 admin mutation service and audit helper.
- Worker C: Task 3 API routes after Worker A and Worker B complete.
- Worker D: Task 4 web controls after Task 3 API contract stabilizes.
- Reviewer agents: one spec compliance review and one code quality review before merge.

Worker A and Worker B can run in parallel because their write sets are mostly disjoint. Worker C depends on both. Worker D depends on the API client contract from Worker C.
