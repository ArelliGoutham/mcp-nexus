# Slice 8 Connections, Vault, And Permissions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add durable user connection, encrypted vault token, and per-tool permission persistence without adding external provider OAuth callbacks or downstream MCP routing.

**Architecture:** Keep Pine Connect as a modular monolith. Add focused `connections`, `vault`, and `permissions` packages for domain rules and ports; add Kysely-backed persistence adapters in `packages/db`; wire authenticated end-user APIs through `apps/api`; update the user portal and local smoke only after backend persistence is in place.

**Tech Stack:** TypeScript, Zod, Fastify, Kysely/PostgreSQL, Vitest, Next.js App Router, Pino redaction, Pine Connect audit writer.

---

## Required Repo Standards

Every implementation agent must read and follow:

- `docs/engineering/agent-development-process.md`
- `docs/engineering/module-boundaries.md`
- `docs/product/2026-05-05-pine-connect-product.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/superpowers/specs/2026-05-06-phase-1-mcp-gateway-architecture-design.md`
- `docs/superpowers/specs/2026-05-07-slice-8-connections-vault-permissions-design.md`

Required gates for every task:

- TDD red, green, refactor.
- Focused tests before broad tests.
- Audit eligibility check.
- Observability eligibility check.
- Code quality and module-boundary check.
- Final verification before completion claims.

Each task completion report must include:

```text
Audit eligibility: applicable/not applicable
Audit compliance: passed/not applicable
Observability eligibility: applicable/not applicable
Observability compliance: passed/not applicable
```

## Scope Boundary

Build in this slice:

- `UserConnection`, `VaultToken`, and `UserToolPermission` domain schemas and services.
- Kysely migration, table types, and repository adapters.
- Local authenticated token cipher plus production/KMS interface boundary.
- Local-only connection completion for `PINE_ENV=local` and `AUTH_MODE=dev`.
- Authenticated connection status, disconnect, permission read, grant, and revoke APIs.
- User portal UI for local connection persistence and permission changes.
- Local smoke coverage for connection persistence and permission persistence.
- Audit events for connection, vault metadata, and permission mutations.

Do not build in this slice:

- Real external provider OAuth callbacks.
- Swiggy token exchange or refresh calls.
- Automatic provider token refresh execution.
- Partner-hosted MCP proxy routing.
- Runtime MCP provider-tool filtering/enforcement.
- Admin registry mutation screens.
- Production KMS implementation.

## File Structure

Create:

- `packages/connections/package.json`
- `packages/connections/tsconfig.json`
- `packages/connections/tsconfig.build.json`
- `packages/connections/vitest.config.ts`
- `packages/connections/src/connection-schemas.ts`
- `packages/connections/src/connection-ports.ts`
- `packages/connections/src/connection-service.ts`
- `packages/connections/src/index.ts`
- `packages/connections/src/__tests__/connection-schemas.test.ts`
- `packages/connections/src/__tests__/connection-service.test.ts`
- `packages/vault/package.json`
- `packages/vault/tsconfig.json`
- `packages/vault/tsconfig.build.json`
- `packages/vault/vitest.config.ts`
- `packages/vault/src/vault-schemas.ts`
- `packages/vault/src/vault-ports.ts`
- `packages/vault/src/local-token-cipher.ts`
- `packages/vault/src/vault-token-service.ts`
- `packages/vault/src/index.ts`
- `packages/vault/src/__tests__/local-token-cipher.test.ts`
- `packages/vault/src/__tests__/vault-token-service.test.ts`
- `packages/permissions/package.json`
- `packages/permissions/tsconfig.json`
- `packages/permissions/tsconfig.build.json`
- `packages/permissions/vitest.config.ts`
- `packages/permissions/src/permission-schemas.ts`
- `packages/permissions/src/permission-ports.ts`
- `packages/permissions/src/permission-service.ts`
- `packages/permissions/src/index.ts`
- `packages/permissions/src/__tests__/permission-schemas.test.ts`
- `packages/permissions/src/__tests__/permission-service.test.ts`
- `packages/db/src/migrations/0006_create_connections_vault_permissions.ts`
- `packages/db/src/connections/kysely-connection-repository.ts`
- `packages/db/src/vault/kysely-vault-token-repository.ts`
- `packages/db/src/permissions/kysely-permission-repository.ts`
- `packages/db/src/__tests__/connections-migration-provider.test.ts`
- `packages/db/src/__tests__/connection-repository.test.ts`
- `packages/db/src/__tests__/vault-token-repository.test.ts`
- `packages/db/src/__tests__/permission-repository.test.ts`
- `apps/api/src/connections/connector-connection-route.ts`
- `apps/api/src/connections/connector-permission-route.ts`
- `apps/api/src/connections/connection-audit.ts`
- `apps/api/src/__tests__/connector-connection-route.test.ts`
- `apps/api/src/__tests__/connector-permission-route.test.ts`

Modify:

- `.env.example`
- `package.json`
- `pnpm-lock.yaml`
- `packages/config/src/config-schema.ts`
- `packages/config/src/__tests__/config-schema.test.ts`
- `packages/db/src/database.ts`
- `packages/db/src/migrator.ts`
- `packages/db/src/index.ts`
- `apps/api/package.json`
- `apps/api/src/app.ts`
- `apps/api/src/runtime/api-service-factory.ts`
- `apps/api/src/routes/connector-deep-link-route.ts`
- `apps/web/src/lib/connector-api-client.ts`
- `apps/web/src/components/connector-detail-view.tsx`
- `apps/web/src/components/connector-action-view.tsx`
- `apps/web/src/components/__tests__/connector-detail-view.test.tsx`
- `apps/web/src/components/__tests__/connector-action-view.test.tsx`
- `scripts/smoke/local-e2e-demo-smoke.mjs`
- `scripts/smoke/local-e2e-demo-smoke.test.mjs`
- `docs/development/local-runtime.md`
- `docs/development/mcp-local-testing.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`

## Task 1: Add Connection, Vault, And Permission Package Skeletons

**Files:**

- Create: `packages/connections/*`
- Create: `packages/vault/*`
- Create: `packages/permissions/*`
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`

- [ ] **Step 1: Write failing package schema tests**

Create `packages/connections/src/__tests__/connection-schemas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { connectionStatusSchema, userConnectionSchema } from '../connection-schemas.js';

describe('connection schemas', () => {
  it('accepts provider-level connections without an MCP server', () => {
    expect(
      userConnectionSchema.parse({
        id: '11111111-1111-4111-8111-111111111111',
        userId: '22222222-2222-4222-8222-222222222222',
        providerId: '33333333-3333-4333-8333-333333333333',
        mcpServerId: null,
        authBoundary: 'provider',
        environment: 'local',
        externalAccountRef: 'local-account',
        status: 'active',
        scopes: ['products.read'],
        connectedAt: new Date('2026-05-07T00:00:00.000Z'),
        createdAt: new Date('2026-05-07T00:00:00.000Z'),
        updatedAt: new Date('2026-05-07T00:00:00.000Z'),
        revokedAt: null,
      }),
    ).toMatchObject({ authBoundary: 'provider', mcpServerId: null });
  });

  it('rejects provider-level connections with an MCP server ID', () => {
    expect(() =>
      userConnectionSchema.parse({
        id: '11111111-1111-4111-8111-111111111111',
        userId: '22222222-2222-4222-8222-222222222222',
        providerId: '33333333-3333-4333-8333-333333333333',
        mcpServerId: '44444444-4444-4444-8444-444444444444',
        authBoundary: 'provider',
        environment: 'local',
        externalAccountRef: null,
        status: 'active',
        scopes: [],
        connectedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
        revokedAt: null,
      }),
    ).toThrow(/provider-level/i);
  });

  it('accepts all lifecycle statuses', () => {
    expect(connectionStatusSchema.options).toEqual([
      'active',
      'token_expired',
      'refresh_failed',
      'reconnect_required',
      'revoked_by_user',
      'revoked_by_provider',
      'disabled_by_admin',
    ]);
  });
});
```

Create `packages/vault/src/__tests__/local-token-cipher.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { LocalTokenCipher } from '../local-token-cipher.js';

describe('LocalTokenCipher', () => {
  it('encrypts and decrypts token values with context', async () => {
    const cipher = new LocalTokenCipher({
      secret: 'local-development-vault-secret-change-me-0001',
      keyVersion: 'local-v1',
    });

    const encrypted = await cipher.encrypt('provider-access-token', {
      userConnectionId: '11111111-1111-4111-8111-111111111111',
      tokenType: 'access_token',
    });

    expect(encrypted.ciphertext).not.toContain('provider-access-token');
    expect(encrypted.keyVersion).toBe('local-v1');
    await expect(
      cipher.decrypt(encrypted.ciphertext, {
        userConnectionId: '11111111-1111-4111-8111-111111111111',
        tokenType: 'access_token',
      }),
    ).resolves.toBe('provider-access-token');
  });
});
```

Create `packages/permissions/src/__tests__/permission-service.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { resolveEffectiveToolPermission } from '../permission-service.js';

describe('resolveEffectiveToolPermission', () => {
  it('allows allow_after_connection only when the connection is active', () => {
    expect(
      resolveEffectiveToolPermission({
        connectionStatus: 'active',
        defaultPermission: 'allow_after_connection',
        explicitPermission: null,
      }),
    ).toEqual({ permission: 'allow', source: 'default_allow_after_connection' });
  });

  it('requires explicit approval for ask_user tools', () => {
    expect(
      resolveEffectiveToolPermission({
        connectionStatus: 'active',
        defaultPermission: 'ask_user',
        explicitPermission: null,
      }),
    ).toEqual({ permission: 'deny', source: 'default_ask_user' });
  });
});
```

- [ ] **Step 2: Run focused package tests and confirm red**

Run:

```bash
pnpm --filter @pine-connect/connections test
pnpm --filter @pine-connect/vault test
pnpm --filter @pine-connect/permissions test
```

Expected: fail because the packages do not exist or exports are missing.

- [ ] **Step 3: Create package skeletons and schemas**

Create package manifests matching existing package scripts. Use `zod` and `vitest`.

In `packages/connections/src/connection-schemas.ts`, define:

```ts
import { z } from 'zod';

export const connectionStatuses = [
  'active',
  'token_expired',
  'refresh_failed',
  'reconnect_required',
  'revoked_by_user',
  'revoked_by_provider',
  'disabled_by_admin',
] as const;

export const connectionStatusSchema = z.enum(connectionStatuses);
export const connectionAuthBoundarySchema = z.enum(['provider', 'mcp_server']);
export const connectionEnvironmentSchema = z.enum(['local', 'dev', 'uat', 'prod']);

export const userConnectionSchema = z
  .object({
    id: z.uuid(),
    userId: z.uuid(),
    providerId: z.uuid(),
    mcpServerId: z.uuid().nullable(),
    authBoundary: connectionAuthBoundarySchema,
    environment: connectionEnvironmentSchema,
    externalAccountRef: z.string().min(1).nullable(),
    status: connectionStatusSchema,
    scopes: z.array(z.string().min(1)),
    connectedAt: z.date(),
    createdAt: z.date(),
    updatedAt: z.date(),
    revokedAt: z.date().nullable(),
  })
  .superRefine((value, context) => {
    if (value.authBoundary === 'provider' && value.mcpServerId !== null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mcpServerId'],
        message: 'A provider-level connection must not include an MCP server ID.',
      });
    }

    if (value.authBoundary === 'mcp_server' && value.mcpServerId === null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mcpServerId'],
        message: 'An MCP-server-level connection requires an MCP server ID.',
      });
    }
  });

export type ConnectionStatus = z.infer<typeof connectionStatusSchema>;
export type ConnectionAuthBoundary = z.infer<typeof connectionAuthBoundarySchema>;
export type ConnectionEnvironment = z.infer<typeof connectionEnvironmentSchema>;
export type UserConnection = z.infer<typeof userConnectionSchema>;
```

In `packages/vault/src/vault-ports.ts`, define `TokenCipher`:

```ts
export interface TokenCipherContext {
  readonly userConnectionId: string;
  readonly tokenType: 'access_token' | 'refresh_token';
}

export interface EncryptedTokenValue {
  readonly ciphertext: string;
  readonly keyVersion: string;
}

export interface TokenCipher {
  encrypt(plaintext: string, context: TokenCipherContext): Promise<EncryptedTokenValue>;
  decrypt(ciphertext: string, context: TokenCipherContext): Promise<string>;
}
```

In `packages/vault/src/local-token-cipher.ts`, implement AES-256-GCM using Node `crypto`, with ciphertext formatted as:

```text
local:v1:<base64url iv>:<base64url tag>:<base64url ciphertext>
```

Do not log plaintext, ciphertext, or key material.

In `packages/permissions/src/permission-service.ts`, implement `resolveEffectiveToolPermission`.

- [ ] **Step 4: Run focused package tests and confirm green**

Run:

```bash
pnpm --filter @pine-connect/connections test
pnpm --filter @pine-connect/vault test
pnpm --filter @pine-connect/permissions test
pnpm --filter @pine-connect/connections typecheck
pnpm --filter @pine-connect/vault typecheck
pnpm --filter @pine-connect/permissions typecheck
```

Expected: pass.

- [ ] **Step 5: Commit package skeletons**

```bash
git add package.json pnpm-lock.yaml packages/connections packages/vault packages/permissions
git commit -m "feat: add connection vault permission packages"
```

Audit eligibility: not applicable because this task adds domain types and local cipher behavior without persistence or user mutation routes.
Observability eligibility: applicable because token cipher errors are security-sensitive. Compliance passes if errors are safe and tests do not log token material.

## Task 2: Add Vault Configuration

**Files:**

- Modify: `.env.example`
- Modify: `packages/config/src/config-schema.ts`
- Test: `packages/config/src/__tests__/config-schema.test.ts`

- [ ] **Step 1: Write failing config tests**

Add tests:

```ts
it('loads local vault encryption settings', () => {
  const config = loadConfigFromEnv({
    ...validEnv,
    TOKEN_ENCRYPTION_MODE: 'local',
    TOKEN_ENCRYPTION_LOCAL_SECRET: 'local-development-vault-secret-change-me-0001',
    TOKEN_ENCRYPTION_KEY_VERSION: 'local-v1',
  });

  expect(config.vault).toEqual({
    encryptionMode: 'local',
    localSecret: 'local-development-vault-secret-change-me-0001',
    keyVersion: 'local-v1',
  });
});

it('rejects local vault encryption outside local and dev', () => {
  expect(() =>
    loadConfigFromEnv({
      ...validEnv,
      PINE_ENV: 'prod',
      NODE_ENV: 'production',
      AUTH_MODE: 'keycloak',
      SESSION_COOKIE_SECURE: 'true',
      APP_BASE_URL: 'https://app.pineconnect.example',
      API_PUBLIC_URL: 'https://api.pineconnect.example',
      TOKEN_ENCRYPTION_MODE: 'local',
      TOKEN_ENCRYPTION_LOCAL_SECRET: 'local-development-vault-secret-change-me-0001',
      TOKEN_ENCRYPTION_KEY_VERSION: 'local-v1',
    }),
  ).toThrow(/TOKEN_ENCRYPTION_MODE=local/);
});
```

- [ ] **Step 2: Run focused config tests and confirm red**

```bash
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
```

Expected: fail because `config.vault` does not exist.

- [ ] **Step 3: Implement vault config**

Add env vars:

```dotenv
TOKEN_ENCRYPTION_MODE=local
TOKEN_ENCRYPTION_LOCAL_SECRET=local-development-vault-secret-change-me-0001
TOKEN_ENCRYPTION_KEY_VERSION=local-v1
```

Add schemas:

```ts
const tokenEncryptionModeSchema = z.enum(['local', 'kms']);
```

Add to `PineConfig`:

```ts
readonly vault: {
  readonly encryptionMode: 'local' | 'kms';
  readonly localSecret: string | null;
  readonly keyVersion: string;
};
```

Rules:

- `TOKEN_ENCRYPTION_MODE=local` is allowed only for `PINE_ENV=local` or `PINE_ENV=dev`.
- `TOKEN_ENCRYPTION_MODE=kms` is required for `uat` and `prod`.
- `TOKEN_ENCRYPTION_LOCAL_SECRET` must be at least 32 characters when mode is `local`.
- No config parse errors may include the secret value.

- [ ] **Step 4: Run focused config tests and confirm green**

```bash
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/config typecheck
```

- [ ] **Step 5: Commit vault config**

```bash
git add .env.example packages/config/src/config-schema.ts packages/config/src/__tests__/config-schema.test.ts
git commit -m "feat: add vault encryption config"
```

Audit eligibility: not applicable because config parsing does not mutate security-sensitive records.
Observability eligibility: applicable because startup config failures affect operations. Compliance passes if startup errors remain safe and do not print secret values.

## Task 3: Add Connection, Vault, And Permission Persistence

**Files:**

- Create: `packages/db/src/migrations/0006_create_connections_vault_permissions.ts`
- Modify: `packages/db/src/database.ts`
- Modify: `packages/db/src/migrator.ts`
- Modify: `packages/db/src/index.ts`
- Create tests listed under DB file structure.

- [ ] **Step 1: Write failing migration provider tests**

Create `packages/db/src/__tests__/connections-migration-provider.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createMigrationProvider } from '../migrator.js';

describe('connections vault permissions migration provider', () => {
  it('exposes the connections vault permissions migration', async () => {
    const migrations = await createMigrationProvider().getMigrations();
    const migration = migrations['0006_create_connections_vault_permissions'];

    expect(migration).toBeDefined();
    expect(typeof migration?.up).toBe('function');
    expect(typeof migration?.down).toBe('function');
  });
});
```

- [ ] **Step 2: Run migration provider test and confirm red**

```bash
pnpm --filter @pine-connect/db test -- src/__tests__/connections-migration-provider.test.ts
```

Expected: fail because migration is not registered.

- [ ] **Step 3: Add migration and table types**

Create migration with:

```sql
create table if not exists user_connections (...)
create table if not exists vault_tokens (...)
create table if not exists user_tool_permissions (...)
```

Required constraints:

- `auth_boundary in ('provider', 'mcp_server')`.
- Provider boundary requires null `mcp_server_id`.
- MCP-server boundary requires non-null `mcp_server_id`.
- `status` values match `connectionStatuses`.
- `token_type in ('access_token', 'refresh_token')`.
- `permission in ('allow', 'deny')`.
- `source in ('user', 'default_allow_after_connection', 'admin_override')`.
- Partial unique index for current connection target:

```sql
create unique index if not exists user_connections_current_provider_idx
  on user_connections(user_id, provider_id, environment)
  where auth_boundary = 'provider' and revoked_at is null;

create unique index if not exists user_connections_current_mcp_server_idx
  on user_connections(user_id, provider_id, mcp_server_id, environment)
  where auth_boundary = 'mcp_server' and revoked_at is null;
```

- Partial unique index for current user tool permission:

```sql
create unique index if not exists user_tool_permissions_current_idx
  on user_tool_permissions(user_id, mcp_tool_id)
  where revoked_at is null;
```

Register the migration in `createMigrationProvider`.

Add `UserConnectionTable`, `VaultTokenTable`, and `UserToolPermissionTable` to `PineDatabase`.

- [ ] **Step 4: Write failing repository tests**

Create DB repository tests gated by `RUN_DB_TESTS=true`:

- `connection-repository.test.ts` proves provider-level and MCP-server-level connections can be created, read, and revoked.
- `vault-token-repository.test.ts` proves ciphertext persists and no repository method returns plaintext.
- `permission-repository.test.ts` proves grant, deny, and revoke behavior.

Use existing registry seed setup helpers from `registry-repository.test.ts` as a pattern.

- [ ] **Step 5: Implement Kysely repositories**

Implement:

- `KyselyConnectionRepository`
- `KyselyVaultTokenRepository`
- `KyselyPermissionRepository`

Repositories must map snake_case rows to package DTOs and throw safe errors without raw token/ciphertext values.

- [ ] **Step 6: Run focused DB tests**

Always run:

```bash
pnpm --filter @pine-connect/db test -- src/__tests__/connections-migration-provider.test.ts
pnpm --filter @pine-connect/db typecheck
```

When local PostgreSQL is available, also run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- src/__tests__/connection-repository.test.ts src/__tests__/vault-token-repository.test.ts src/__tests__/permission-repository.test.ts
```

- [ ] **Step 7: Commit persistence**

```bash
git add packages/db/src/migrations/0006_create_connections_vault_permissions.ts packages/db/src/database.ts packages/db/src/migrator.ts packages/db/src/index.ts packages/db/src/connections packages/db/src/vault packages/db/src/permissions packages/db/src/__tests__
git commit -m "feat: add connection vault permission persistence"
```

Audit eligibility: applicable because connection, token, and permission records are security-sensitive. Compliance passes if repositories do not emit audit directly and plan notes audit is handled at service/API boundary.
Observability eligibility: applicable because database behavior affects request handling. Compliance passes if errors are safe and repository tests cover failure boundaries.

## Task 4: Add Connection, Vault, And Permission Services

**Files:**

- Modify/create files in `packages/connections`, `packages/vault`, and `packages/permissions`

- [ ] **Step 1: Write failing service tests**

`packages/connections/src/__tests__/connection-service.test.ts` should prove:

- local completion creates provider-level or MCP-server-level connection according to registry auth boundary.
- disconnect marks `revoked_by_user`.
- no public result includes tokens.
- audit events are written for connection completion and disconnect.

`packages/vault/src/__tests__/vault-token-service.test.ts` should prove:

- raw token input is encrypted before repository write.
- returned records include metadata only.
- audit metadata does not contain `token`, `ciphertext`, or `secret` keys.

`packages/permissions/src/__tests__/permission-service.test.ts` should prove:

- permission grant writes `allow` or `deny`.
- revoke clears the explicit decision and returns effective default.
- provider-level connection can make `allow_after_connection` effective for multiple MCP servers under the same provider when active.
- MCP-server-level connection does not authorize sibling MCP servers.

- [ ] **Step 2: Run service tests and confirm red**

```bash
pnpm --filter @pine-connect/connections test -- src/__tests__/connection-service.test.ts
pnpm --filter @pine-connect/vault test -- src/__tests__/vault-token-service.test.ts
pnpm --filter @pine-connect/permissions test -- src/__tests__/permission-service.test.ts
```

- [ ] **Step 3: Implement service ports and services**

Required exported service classes:

```ts
ConnectionService;
VaultTokenService;
PermissionService;
```

Each service accepts repository ports, `AuditEventWriter`, `now`, and request context inputs.

Use audit event types:

```text
connection.local_completed
connection.disconnected
vault.token_stored
permission.granted
permission.revoked
```

Audit metadata may include provider slug, MCP server slug, auth boundary, token type, key version, permission, and source. It must not include raw tokens, ciphertext, session cookies, deep-link sessions, or auth codes.

- [ ] **Step 4: Run service tests and typechecks**

```bash
pnpm --filter @pine-connect/connections test
pnpm --filter @pine-connect/vault test
pnpm --filter @pine-connect/permissions test
pnpm --filter @pine-connect/connections typecheck
pnpm --filter @pine-connect/vault typecheck
pnpm --filter @pine-connect/permissions typecheck
```

- [ ] **Step 5: Commit services**

```bash
git add packages/connections packages/vault packages/permissions
git commit -m "feat: add connection vault permission services"
```

Audit eligibility: applicable because services mutate connection, token, and permission state. Compliance passes if tests assert audit event shape and sensitive metadata rejection.
Observability eligibility: applicable because services are request-path dependencies. Compliance passes if errors are typed/safe and request IDs flow through service inputs.

## Task 5: Wire API Services And Authenticated Routes

**Files:**

- Modify: `apps/api/package.json`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/app.ts`
- Create: `apps/api/src/connections/connector-connection-route.ts`
- Create: `apps/api/src/connections/connector-permission-route.ts`
- Create: `apps/api/src/connections/connection-audit.ts`
- Test: `apps/api/src/__tests__/connector-connection-route.test.ts`
- Test: `apps/api/src/__tests__/connector-permission-route.test.ts`

- [ ] **Step 1: Write failing connection route tests**

Add tests proving:

- unauthenticated requests to connection status return `401`.
- `GET /connectors/local_test/echo/connection` returns `{ connected: false }` before local completion.
- `POST /connectors/local_test/echo/connection/local-complete` creates a connection only in local dev-auth mode.
- response does not include `token`, `ciphertext`, `secret`, or `refresh`.
- `POST /connectors/local_test/echo/disconnect` marks the connection revoked.
- audit writer receives safe events.

- [ ] **Step 2: Write failing permission route tests**

Add tests proving:

- `GET /connectors/local_test/echo/permissions` returns tool effective permission state.
- `PUT /connectors/local_test/echo/permissions/:toolId` grants `allow` and `deny`.
- `DELETE /connectors/local_test/echo/permissions/:toolId` revokes explicit permission.
- tools from a different MCP server cannot be modified through this connector route.
- responses never include raw tokens or ciphertext.

- [ ] **Step 3: Run focused API route tests and confirm red**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/connector-connection-route.test.ts src/__tests__/connector-permission-route.test.ts
```

- [ ] **Step 4: Wire services into `ApiServiceBundle`**

Add to `ApiServiceBundle`:

```ts
readonly connectionService: Pick<ConnectionService, 'getConnectionStatus' | 'completeLocalConnection' | 'disconnect'>;
readonly permissionService: Pick<PermissionService, 'listToolPermissions' | 'setToolPermission' | 'revokeToolPermission'>;
```

Instantiate with:

- `KyselyConnectionRepository`
- `KyselyVaultTokenRepository`
- `KyselyPermissionRepository`
- `LocalTokenCipher` when config vault mode is `local`

Unsupported test service fallbacks should include safe unsupported stubs.

- [ ] **Step 5: Register routes in `buildApiApp`**

Routes must:

- use existing session resolution pattern.
- require `end_user`.
- validate route params and bodies with Zod.
- call services.
- map service errors to safe `400`, `401`, `403`, `404`, or `503` responses.
- not return token material.

- [ ] **Step 6: Run API route tests and typecheck**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/connector-connection-route.test.ts src/__tests__/connector-permission-route.test.ts
pnpm --filter @pine-connect/api typecheck
```

- [ ] **Step 7: Commit API wiring**

```bash
git add apps/api/package.json apps/api/src/runtime/api-service-factory.ts apps/api/src/app.ts apps/api/src/connections apps/api/src/__tests__/connector-connection-route.test.ts apps/api/src/__tests__/connector-permission-route.test.ts
git commit -m "feat: expose connection and permission APIs"
```

Audit eligibility: applicable because API routes mutate connection/token/permission state. Compliance passes if route tests assert safe audit events and no token/ciphertext response leakage.
Observability eligibility: applicable because routes are request handlers. Compliance passes if request IDs flow to services and safe errors are returned.

## Task 6: Replace Deep-Link Deferred Copy With Persisted Local Actions

**Files:**

- Modify: `apps/api/src/routes/connector-deep-link-route.ts`
- Test: `apps/api/src/__tests__/connector-deep-link-route.test.ts`

- [ ] **Step 1: Write failing deep-link response tests**

Update tests so:

- consumed `connect_connector` link returns `connectionPersistenceAvailable: true` in local dev mode.
- consumed `manage_permissions` link returns `permissionPersistenceAvailable: true`.
- stale "Slice 6" copy is gone from API responses.

- [ ] **Step 2: Run focused test and confirm red**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/connector-deep-link-route.test.ts
```

- [ ] **Step 3: Implement safe persisted-action copy**

Change response messages to:

```text
Connector authorization can be completed in this local demo.
Tool permissions can be managed in this local demo.
```

Do not auto-create the connection inside deep-link consumption. The browser connect page calls the local completion endpoint explicitly.

- [ ] **Step 4: Run focused test and typecheck**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/connector-deep-link-route.test.ts
pnpm --filter @pine-connect/api typecheck
```

- [ ] **Step 5: Commit deep-link copy**

```bash
git add apps/api/src/routes/connector-deep-link-route.ts apps/api/src/__tests__/connector-deep-link-route.test.ts
git commit -m "fix: align deep link copy with persisted local actions"
```

Audit eligibility: not applicable because deep-link audit behavior already exists and this task changes response copy only.
Observability eligibility: not applicable because request handling behavior is unchanged.

## Task 7: Update User Portal Connection And Permission UI

**Files:**

- Modify: `apps/web/src/lib/connector-api-client.ts`
- Modify: `apps/web/src/components/connector-detail-view.tsx`
- Modify: `apps/web/src/components/connector-action-view.tsx`
- Test: `apps/web/src/components/__tests__/connector-detail-view.test.tsx`
- Test: `apps/web/src/components/__tests__/connector-action-view.test.tsx`

- [ ] **Step 1: Write failing web client and component tests**

Add tests proving:

- connector detail page displays `Connected`, `Not connected`, or `Reconnect required`.
- connect action page calls local completion endpoint after a valid connect deep link.
- permissions action page fetches persisted permissions and renders allow/deny controls.
- clicking allow/deny/revoke calls the correct API client method.
- no UI renders token, ciphertext, or secret fields when the API returns unexpected extra fields.

- [ ] **Step 2: Run focused web tests and confirm red**

```bash
pnpm --filter @pine-connect/web test -- src/components/__tests__/connector-detail-view.test.tsx src/components/__tests__/connector-action-view.test.tsx
```

- [ ] **Step 3: Add web API client methods**

Add types and methods:

```ts
getConnectionStatus(providerSlug, mcpServerSlug);
completeLocalConnection(providerSlug, mcpServerSlug);
disconnectConnector(providerSlug, mcpServerSlug);
getConnectorPermissions(providerSlug, mcpServerSlug);
setConnectorToolPermission(providerSlug, mcpServerSlug, toolId, permission);
revokeConnectorToolPermission(providerSlug, mcpServerSlug, toolId);
```

Validators must ignore unknown fields and must not surface token/ciphertext fields.

- [ ] **Step 4: Update components**

`ConnectorDetailView` should show connection status and local actions.

`ConnectorActionView` should:

- for `connect_connector`, consume the deep link, then call local completion endpoint, then show persisted connection success.
- for `manage_permissions`, consume the deep link, then load permission state and render tool rows with allow/deny/revoke actions.

Keep text compact and operational. Do not add marketing copy.

- [ ] **Step 5: Run focused web tests and typecheck**

```bash
pnpm --filter @pine-connect/web test -- src/components/__tests__/connector-detail-view.test.tsx src/components/__tests__/connector-action-view.test.tsx
pnpm --filter @pine-connect/web typecheck
```

- [ ] **Step 6: Commit web UI**

```bash
git add apps/web/src/lib/connector-api-client.ts apps/web/src/components/connector-detail-view.tsx apps/web/src/components/connector-action-view.tsx apps/web/src/components/__tests__/connector-detail-view.test.tsx apps/web/src/components/__tests__/connector-action-view.test.tsx
git commit -m "feat: manage local connections and permissions in portal"
```

Audit eligibility: not applicable because UI does not write audit events directly.
Observability eligibility: not applicable because UI rendering is not the backend request path.

## Task 8: Expand Local Smoke And Documentation

**Files:**

- Modify: `scripts/smoke/local-e2e-demo-smoke.mjs`
- Modify: `scripts/smoke/local-e2e-demo-smoke.test.mjs`
- Modify: `docs/development/local-runtime.md`
- Modify: `docs/development/mcp-local-testing.md`

- [ ] **Step 1: Write failing smoke tests**

Extend `scripts/smoke/local-e2e-demo-smoke.test.mjs` so mocked fetch must observe:

- `POST /connectors/local_test/echo/connection/local-complete`
- `GET /connectors/local_test/echo/connection`
- `GET /connectors/local_test/echo/permissions`
- `PUT /connectors/local_test/echo/permissions/:toolId`
- `DELETE /connectors/local_test/echo/permissions/:toolId`

Assert the smoke runner logs only:

```text
Pine Connect local E2E smoke passed
```

- [ ] **Step 2: Run smoke test and confirm red**

```bash
node --test scripts/smoke/local-e2e-demo-smoke.test.mjs
```

- [ ] **Step 3: Expand smoke script**

After deep-link consumption, add calls that prove:

- local completion succeeds.
- connection status becomes active.
- permission list includes `local_test/echo`.
- allow, deny, and revoke flow works for one tool.

Do not log cookies, bearer tokens, deep-link sessions, raw response bodies, DB URLs, ciphertext, or secrets.

- [ ] **Step 4: Update docs**

Update local runtime docs with:

- migration note for `0006_create_connections_vault_permissions`.
- local connection completion explanation.
- permission grant/revoke smoke coverage.
- reminder that real provider OAuth and routing are still deferred.

- [ ] **Step 5: Run tests and docs checks**

```bash
node --test scripts/smoke/local-e2e-demo-smoke.test.mjs
pnpm exec prettier --check scripts/smoke/local-e2e-demo-smoke.mjs scripts/smoke/local-e2e-demo-smoke.test.mjs docs/development/local-runtime.md docs/development/mcp-local-testing.md
git diff --check
```

- [ ] **Step 6: Commit smoke and docs**

```bash
git add scripts/smoke/local-e2e-demo-smoke.mjs scripts/smoke/local-e2e-demo-smoke.test.mjs docs/development/local-runtime.md docs/development/mcp-local-testing.md
git commit -m "test: cover local connection and permission smoke"
```

Audit eligibility: applicable because smoke covers audited connection and permission mutations. Compliance passes if smoke output remains redacted and audit event checks are documented or verified.
Observability eligibility: applicable because smoke validates request-path behavior. Compliance passes if failures remain high-level and safe.

## Task 9: Tracker And Final Verification

**Files:**

- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`

- [ ] **Step 1: Run full verification before tracker completion**

Run:

```bash
pnpm verify
```

Expected: pass.

If Docker dependencies are available, run:

```bash
set -a; . ./.env; set +a; pnpm db:migrate
set -a; . ./.env; set +a; pnpm db:seed:registry
set -a; . ./.env; set +a; pnpm smoke:local
```

Expected: `Pine Connect local E2E smoke passed`.

- [ ] **Step 2: Update trackers**

In `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`, mark:

```markdown
- [x] Slice 8: Connections, Vault, And Permissions
```

Keep Slice 9 and Slice 10 unchecked.

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, add a checked active tracker item after Slice 7:

```markdown
- [x] Add durable connection, vault, and permission foundation. Slice 8 added user provider/MCP connection records, encrypted local vault token storage, permission persistence, and local-only connection/permission testing. External provider OAuth callbacks, runtime routing enforcement, and Swiggy validation remain follow-up work.
```

Do not mark:

```markdown
- [ ] Complete full Keycloak callback persistence.
- [ ] Validate local no-auth MCP in local/dev.
- [ ] Validate live Swiggy MCP.
```

- [ ] **Step 3: Run docs diff review**

```bash
git diff -- docs/product/2026-05-05-pine-connect-phase-tracker.md docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md
```

Expected: only Slice 8 completion is claimed; Slice 9, Slice 10, Keycloak callback, local MCP validation, and Swiggy validation remain unchecked.

- [ ] **Step 4: Commit tracker updates**

```bash
git add docs/product/2026-05-05-pine-connect-phase-tracker.md docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md
git commit -m "docs: mark slice 8 foundation complete"
```

- [ ] **Step 5: Final completion report**

Report:

```text
Files changed:
Behavior implemented:
Tests and checks run:
Audit eligibility: applicable
Audit compliance: passed
Observability eligibility: applicable
Observability compliance: passed
Working tree:
Residual risk:
```

Residual risk must mention that external provider OAuth callbacks, token refresh execution, partner MCP routing, runtime policy enforcement, Keycloak callback persistence, local MCP validation, and Swiggy validation remain future work.

Audit eligibility: applicable because tracker updates claim completion of audited connection/token/permission behavior.
Observability eligibility: applicable because final verification covers request-path behavior.
