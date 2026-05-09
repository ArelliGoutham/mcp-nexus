# Slice 15 Provider Token Refresh And Reconnect Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. All workers must also follow `docs/engineering/agent-development-process.md`, including TDD, spec compliance review, audit compliance review, observability compliance review, code-quality review, and final verification.

**Goal:** Refresh expired external provider access tokens server-side when possible, mark connections as reconnect-required when refresh is unavailable or fails, and let reconnect reuse the existing connection without losing Pine Connect tool permissions.

**Architecture:** Keep token refresh behind ports so `packages/router` remains provider-agnostic. The API layer composes the provider OAuth config resolver, provider OAuth token client, vault token service, and connection service into a provider token resolver that the runtime router calls before downstream MCP routing. Reconnect updates the existing user connection and rotates vault tokens instead of creating a duplicate connection row.

**Tech Stack:** TypeScript, Fastify API service factory, Kysely-backed connection/vault repositories, existing vault encryption abstraction, provider OAuth token adapter, Zod/Vitest, Docusaurus docs, masked audit events.

---

## Baseline Evidence

Start from `main` at or after:

```text
405b1fa feat: add provider oauth connection flow
```

Baseline setup for this worktree:

```bash
pnpm install --frozen-lockfile
git status --short
pnpm --filter @pine-connect/connections test -- src/__tests__/connection-service.test.ts
pnpm --filter @pine-connect/vault test -- src/__tests__/vault-token-service.test.ts
pnpm --filter @pine-connect/router test -- src/__tests__/runtime-router-service.test.ts src/__tests__/runtime-policy-service.test.ts
pnpm --filter @pine-connect/api test -- src/__tests__/api-service-factory.test.ts src/__tests__/provider-oauth-route.test.ts
git diff --check
```

Expected baseline:

- Worktree has no unrelated user changes.
- Focused existing tests pass before behavior changes.
- Whitespace check exits `0`.

## Product Boundary

This slice implements provider token refresh and reconnect-required behavior. It does not:

- Execute live Swiggy validation.
- Commit real Swiggy credentials.
- Add scheduled proactive refresh jobs.
- Add provider token revocation API calls.
- Add admin UI or audit viewer screens.
- Change Pine Connect MCP OAuth token refresh semantics; this slice is for external provider tokens only.

Live Swiggy remains unchecked until the approved target environment runs the sanitized validation flow.

## Files

- Modify: `packages/connections/src/connection-ports.ts`
- Modify: `packages/connections/src/connection-service.ts`
- Modify: `packages/connections/src/__tests__/connection-service.test.ts`
- Modify: `packages/db/src/connections/kysely-connection-repository.ts`
- Modify: `packages/db/src/__tests__/connection-repository.test.ts`
- Modify: `packages/vault/src/vault-token-service.ts`
- Modify: `packages/vault/src/vault-ports.ts`
- Modify: `packages/vault/src/__tests__/vault-token-service.test.ts`
- Modify: `packages/db/src/vault/kysely-vault-token-repository.ts`
- Modify: `packages/db/src/__tests__/vault-token-repository.test.ts`
- Modify: `apps/api/src/provider-oauth/provider-oauth-client.ts`
- Create: `apps/api/src/provider-oauth/provider-token-refresh-service.ts`
- Create: `apps/api/src/__tests__/provider-token-refresh-service.test.ts`
- Modify: `packages/router/src/router-schemas.ts`
- Modify: `packages/router/src/runtime-router-service.ts`
- Modify: `packages/router/src/__tests__/runtime-router-service.test.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/__tests__/api-service-factory.test.ts`
- Modify: `apps/api/src/provider-oauth/provider-oauth-service.ts`
- Modify: `apps/api/src/__tests__/provider-oauth-route.test.ts`
- Modify: `apps/docs/docs/validation/slice-11b-runbook.md`
- Modify: `apps/docs/docs/validation/demo-readiness.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`
- Modify: this plan file

## Task 1: Connection Reconnect Mutation Surface

**Files:**

- Modify: `packages/connections/src/connection-ports.ts`
- Modify: `packages/connections/src/connection-service.ts`
- Modify: `packages/connections/src/__tests__/connection-service.test.ts`
- Modify: `packages/db/src/connections/kysely-connection-repository.ts`
- Modify: `packages/db/src/__tests__/connection-repository.test.ts`

- [x] **Step 1: Write failing connection service tests**

Add tests to `packages/connections/src/__tests__/connection-service.test.ts`:

```ts
it('marks an active OAuth connection as reconnect required with masked audit metadata', async () => {
  const harness = createConnectionHarness();
  const connection = createConnection({ status: 'active' });
  harness.repository.updateConnectionStatus.mockResolvedValueOnce({
    ...connection,
    status: 'reconnect_required',
    revokedAt: null,
  });

  const result = await harness.service.markReconnectRequired({
    requestId: 'request-1',
    environment: 'dev',
    actorUserId: userId,
    userConnectionId: connection.id,
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    reason: 'provider_refresh_token_missing',
  });

  expect(result.connection.status).toBe('reconnect_required');
  expect(harness.repository.updateConnectionStatus).toHaveBeenCalledWith({
    id: connection.id,
    status: 'reconnect_required',
    revokedAt: null,
  });
  expect(harness.auditWriter.events).toContainEqual(
    expect.objectContaining({
      eventType: 'connection.reconnect_required',
      actorUserId: userId,
      targetId: connection.id,
      decision: 'deny',
      reason: 'provider_refresh_token_missing',
      metadata: expect.objectContaining({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      }),
    }),
  );
  expect(JSON.stringify(harness.auditWriter.events)).not.toMatch(
    /access-token|refresh-token|client-secret|auth-code|ciphertext/iu,
  );
});

it('reactivates an existing OAuth connection during reconnect without changing the connection id', async () => {
  const harness = createConnectionHarness();
  const existing = createConnection({ status: 'reconnect_required', scopes: ['products.read'] });
  harness.repository.findCurrentConnection.mockResolvedValueOnce(existing);
  harness.repository.updateConnectionDetails.mockResolvedValueOnce({
    ...existing,
    status: 'active',
    scopes: ['products.read', 'inventory.read'],
    externalAccountRef: 'swiggy-user-ref-2',
  });

  const result = await harness.service.completeOAuthConnection({
    requestId: 'request-1',
    environment: 'dev',
    actorUserId: userId,
    userId,
    providerId,
    providerSlug: 'swiggy',
    mcpServerId,
    mcpServerSlug: 'instamart',
    authBoundary: 'mcp_server',
    externalAccountRef: 'swiggy-user-ref-2',
    scopes: ['products.read', 'inventory.read'],
  });

  expect(result.connection.id).toBe(existing.id);
  expect(result.connection.status).toBe('active');
  expect(harness.repository.createConnection).not.toHaveBeenCalled();
  expect(harness.repository.updateConnectionDetails).toHaveBeenCalledWith({
    id: existing.id,
    status: 'active',
    externalAccountRef: 'swiggy-user-ref-2',
    scopes: ['products.read', 'inventory.read'],
    connectedAt: now,
    revokedAt: null,
  });
});
```

- [x] **Step 2: Run failing connection tests**

```bash
pnpm --filter @pine-connect/connections test -- src/__tests__/connection-service.test.ts
```

Expected: fail because `markReconnectRequired` and `updateConnectionDetails` do not exist.

- [x] **Step 3: Add repository and service contracts**

In `packages/connections/src/connection-ports.ts`, extend `UserConnectionRepository`:

```ts
/** Updates tokenless connection details when provider OAuth reconnect or refresh succeeds. */
updateConnectionDetails(input: {
  readonly id: string;
  readonly status: ConnectionStatus;
  readonly externalAccountRef: string | null;
  readonly scopes: readonly string[];
  readonly connectedAt: Date;
  readonly revokedAt: Date | null;
}): Promise<UserConnection>;
```

In `packages/connections/src/connection-service.ts`, add:

```ts
export interface MarkReconnectRequiredInput extends ConnectionRequestContext {
  readonly userConnectionId: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly reason: 'provider_refresh_token_missing' | 'provider_token_refresh_failed';
}
```

Then update `completeOAuthConnection()` to first call `findCurrentConnection()` for the target boundary. If a connection exists, call `updateConnectionDetails()` instead of `createConnection()`.

Add `markReconnectRequired(input)` that updates status to `reconnect_required`, keeps `revokedAt: null`, and writes `connection.reconnect_required` with safe provider/MCP slugs and no token material.

- [x] **Step 4: Implement Kysely connection adapter update**

In `packages/db/src/connections/kysely-connection-repository.ts`, implement `updateConnectionDetails()`:

```ts
async updateConnectionDetails(input: {
  readonly id: string;
  readonly status: UserConnection['status'];
  readonly externalAccountRef: string | null;
  readonly scopes: readonly string[];
  readonly connectedAt: Date;
  readonly revokedAt: Date | null;
}): Promise<UserConnection> {
  const row = await this.db
    .updateTable('user_connections')
    .set({
      status: input.status,
      external_account_ref: input.externalAccountRef,
      scopes: sql`${JSON.stringify(input.scopes)}::jsonb`,
      connected_at: input.connectedAt,
      revoked_at: input.revokedAt,
      updated_at: sql<Date>`now()`,
    })
    .where('id', '=', input.id)
    .returningAll()
    .executeTakeFirst();

  if (!row) {
    throw new Error(`User connection not found: ${input.id}`);
  }

  return mapConnection(row);
}
```

- [x] **Step 5: Verify connection tests**

```bash
pnpm --filter @pine-connect/connections test -- src/__tests__/connection-service.test.ts
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- src/__tests__/connection-repository.test.ts
```

Expected: package tests pass. DB test can be skipped only if local PostgreSQL is not running; record that in final verification if skipped.

## Task 2: Vault Refresh Token Read And Rotation Metadata

**Files:**

- Modify: `packages/vault/src/vault-ports.ts`
- Modify: `packages/vault/src/vault-token-service.ts`
- Modify: `packages/vault/src/__tests__/vault-token-service.test.ts`
- Modify: `packages/db/src/vault/kysely-vault-token-repository.ts`
- Modify: `packages/db/src/__tests__/vault-token-repository.test.ts`

- [x] **Step 1: Write failing vault tests**

Add tests to `packages/vault/src/__tests__/vault-token-service.test.ts`:

```ts
it('reads a backend-only refresh token without exposing ciphertext in metadata', async () => {
  const harness = createVaultHarness();
  harness.repository.findCurrentToken.mockResolvedValueOnce(
    createVaultTokenRecord({
      tokenType: 'refresh_token',
      encryptedToken: { ciphertext: 'encrypted-refresh-token', keyVersion: 'local-v1' },
      expiresAt: null,
      scopes: ['offline_access'],
    }),
  );
  harness.cipher.decrypt.mockResolvedValueOnce('raw-refresh-token');

  const result = await harness.service.readRefreshToken({
    requestId: 'request-1',
    environment: 'dev',
    actorUserId: userId,
    userConnectionId,
  });

  expect(result).toEqual({
    available: true,
    rawToken: 'raw-refresh-token',
    tokenType: 'refresh_token',
    scopes: ['offline_access'],
    expiresAt: null,
  });
  expect(JSON.stringify(result)).not.toMatch(/encrypted-refresh-token|ciphertext/iu);
});

it('stores rotated tokens with rotatedAt for refresh flows', async () => {
  const harness = createVaultHarness();
  await harness.service.storeToken({
    requestId: 'request-1',
    environment: 'dev',
    actorUserId: userId,
    userConnectionId,
    tokenType: 'access_token',
    rawToken: 'new-access-token',
    scopes: ['products.read'],
    expiresAt: new Date('2026-05-09T10:00:00.000Z'),
    rotatedAt: now,
  });

  expect(harness.repository.storeEncryptedToken).toHaveBeenCalledWith(
    expect.objectContaining({
      tokenType: 'access_token',
      rotatedAt: now,
    }),
  );
});
```

- [x] **Step 2: Run failing vault tests**

```bash
pnpm --filter @pine-connect/vault test -- src/__tests__/vault-token-service.test.ts
```

Expected: fail because `readRefreshToken` and `rotatedAt` input are not supported.

- [x] **Step 3: Implement refresh-token read and rotatedAt input**

In `StoreVaultTokenInput`, add:

```ts
readonly rotatedAt?: Date | null;
```

In `storeToken()`, pass `rotatedAt: input.rotatedAt ?? null` to the repository.

Add `ReadVaultRefreshTokenInput` and `ReadVaultRefreshTokenResult`, mirroring access-token reads but using `tokenType: 'refresh_token'`. Return `provider_refresh_token_expired` when the current refresh token has expired.

- [x] **Step 4: Update DB vault tests**

Add DB coverage proving `rotated_at` is persisted when supplied and that `findCurrentToken()` returns the newest unrevoked rotated token after `storeEncryptedToken()` revokes the previous current token.

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- src/__tests__/vault-token-repository.test.ts
```

Expected: pass when PostgreSQL is available.

Local verification note: attempted on 2026-05-09, but local PostgreSQL was unavailable
(`connect ECONNREFUSED 127.0.0.1:5432` and `connect ECONNREFUSED ::1:5432`).
Fallback checks passed with `pnpm --filter @pine-connect/db typecheck` and
`pnpm --filter @pine-connect/db lint`.

- [x] **Step 5: Verify vault package tests**

```bash
pnpm --filter @pine-connect/vault test -- src/__tests__/vault-token-service.test.ts
```

Expected: pass.

## Task 3: Provider OAuth Refresh Adapter

**Files:**

- Modify: `apps/api/src/provider-oauth/provider-oauth-client.ts`
- Create or modify: `apps/api/src/__tests__/provider-oauth-client.test.ts`

- [x] **Step 1: Write failing refresh-client tests**

Create `apps/api/src/__tests__/provider-oauth-client.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FetchProviderOAuthClient } from '../provider-oauth/provider-oauth-client.js';

describe('FetchProviderOAuthClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('refreshes provider tokens with form encoding and safe failures', async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        access_token: 'new-access-token',
        refresh_token: 'rotated-refresh-token',
        expires_in: 3600,
        scope: 'products.read inventory.read',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = new FetchProviderOAuthClient({ now: () => new Date('2026-05-09T09:00:00.000Z') });

    const result = await client.refreshToken({
      tokenUrl: 'https://auth.swiggy.example/oauth/token',
      clientId: 'swiggy-client-id',
      clientSecret: 'swiggy-client-secret',
      refreshToken: 'existing-refresh-token',
      timeoutMs: 1000,
    });

    expect(result).toMatchObject({
      accessToken: 'new-access-token',
      refreshToken: 'rotated-refresh-token',
      scopes: ['products.read', 'inventory.read'],
      expiresAt: new Date('2026-05-09T10:00:00.000Z'),
    });
    const requestBody = fetchMock.mock.calls[0]?.[1]?.body as URLSearchParams;
    expect(requestBody.get('grant_type')).toBe('refresh_token');
    expect(requestBody.get('refresh_token')).toBe('existing-refresh-token');
  });

  it('returns a generic refresh failure without token values', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('bad secret', { status: 401 })));
    const client = new FetchProviderOAuthClient();

    await expect(
      client.refreshToken({
        tokenUrl: 'https://auth.swiggy.example/oauth/token',
        clientId: 'swiggy-client-id',
        clientSecret: 'swiggy-client-secret',
        refreshToken: 'existing-refresh-token',
        timeoutMs: 1000,
      }),
    ).rejects.toThrow('provider_oauth_token_refresh_failed');
  });
});
```

- [x] **Step 2: Run failing API client tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/provider-oauth-client.test.ts
```

Expected: fail because `refreshToken()` is not implemented.

- [x] **Step 3: Implement refresh support**

Add `ProviderTokenRefreshInput` to `provider-oauth-client.ts`:

```ts
export interface ProviderTokenRefreshInput {
  readonly tokenUrl: string;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly refreshToken: string;
  readonly timeoutMs: number;
}
```

Extend `ProviderOAuthClient`:

```ts
refreshToken(input: ProviderTokenRefreshInput): Promise<ProviderTokenExchangeResult>;
```

Implement `FetchProviderOAuthClient.refreshToken()` with `grant_type=refresh_token`, the existing timeout pattern, and generic `provider_oauth_token_refresh_failed` errors. Inject an optional clock into the class so `expires_in` tests are deterministic instead of using `Date.now()` directly.

- [x] **Step 4: Verify provider OAuth client tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/provider-oauth-client.test.ts
```

Expected: pass.

## Task 4: Provider Token Refresh Service

**Files:**

- Create: `apps/api/src/provider-oauth/provider-token-refresh-service.ts`
- Create: `apps/api/src/__tests__/provider-token-refresh-service.test.ts`

- [x] **Step 1: Write failing refresh-service tests**

Create `apps/api/src/__tests__/provider-token-refresh-service.test.ts` with tests for:

1. Current access token available returns it without refresh.
2. Expired access token plus refresh token refreshes, rotates vault tokens, updates connection scopes, and returns the new raw access token.
3. Missing refresh token marks the connection reconnect-required and returns `provider_reconnect_required`.
4. Refresh client failure marks reconnect-required and does not expose token/client-secret values in audit metadata or result.

Use this core assertion in the refresh-success test:

```ts
expect(result).toEqual({
  available: true,
  rawToken: 'new-access-token',
});
expect(vaultTokenService.storeToken).toHaveBeenCalledWith(
  expect.objectContaining({
    tokenType: 'access_token',
    rawToken: 'new-access-token',
    rotatedAt: now,
  }),
);
expect(connectionService.updateConnectionAfterRefresh).toHaveBeenCalledWith(
  expect.objectContaining({
    userConnectionId,
    scopes: ['products.read', 'inventory.read'],
  }),
);
expect(JSON.stringify(auditEvents)).not.toMatch(
  /old-refresh-token|new-access-token|rotated-refresh-token|swiggy-client-secret/iu,
);
```

- [x] **Step 2: Run failing refresh-service tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/provider-token-refresh-service.test.ts
```

Expected: fail because `ProviderTokenRefreshService` does not exist.

- [x] **Step 3: Implement refresh service**

Create `ProviderTokenRefreshService` with:

```ts
export interface ResolveProviderTokenInput {
  readonly requestId: string;
  readonly environment: PineConfig['environment'];
  readonly actorUserId: string;
  readonly userConnection: UserConnection;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly authConfigRef: string | null;
}

export type ResolveProviderTokenResult =
  | { readonly available: true; readonly rawToken: string }
  | {
      readonly available: false;
      readonly reason: 'missing_provider_token' | 'provider_reconnect_required';
      readonly reconnectUrl: string;
    };
```

Behavior:

- Read access token through `vaultTokenService.readAccessToken()`.
- If access token is available, return it.
- If missing access token, mark reconnect-required.
- If access token expired, read refresh token through `vaultTokenService.readRefreshToken()`.
- If refresh token is missing or expired, mark reconnect-required.
- Resolve provider OAuth config by `authConfigRef`.
- Call `oauthClient.refreshToken()`.
- Store refreshed access token with `rotatedAt`.
- Store rotated refresh token only when provider returned one.
- Update connection scopes to refreshed scopes when returned, otherwise preserve existing connection scopes.
- Return raw refreshed access token only to the backend runtime router.
- Write masked audit events:
  - `provider.token_refresh_started`
  - `provider.token_refresh_completed`
  - `provider.token_refresh_failed`

- [x] **Step 4: Verify refresh-service tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/provider-token-refresh-service.test.ts
```

Expected: pass.

## Task 5: Runtime Router Refresh And Reconnect Decisions

**Files:**

- Modify: `packages/router/src/router-schemas.ts`
- Modify: `packages/router/src/runtime-router-service.ts`
- Modify: `packages/router/src/__tests__/runtime-router-service.test.ts`

- [ ] **Step 1: Write failing runtime router tests**

Add tests to `packages/router/src/__tests__/runtime-router-service.test.ts`:

```ts
it('refreshes expired provider tokens through the resolver before calling the downstream MCP', async () => {
  const harness = createRuntimeRouterHarness();
  harness.providerTokenResolver.resolveProviderToken.mockResolvedValueOnce({
    available: true,
    rawToken: 'new-access-token',
  });

  const result = await harness.service.callExternalTool({
    requestId: 'request-1',
    user,
    toolName: 'swiggy_instamart__list_products',
    arguments: { query: 'milk' },
  });

  expect(result.isError).toBeUndefined();
  expect(harness.providerClient.callTool).toHaveBeenCalledWith(
    expect.objectContaining({ providerToken: 'new-access-token' }),
  );
  expect(JSON.stringify(harness.auditWriter.events)).not.toMatch(/new-access-token/iu);
});

it('returns reconnect-required without calling downstream MCP when refresh cannot recover', async () => {
  const harness = createRuntimeRouterHarness();
  harness.providerTokenResolver.resolveProviderToken.mockResolvedValueOnce({
    available: false,
    reason: 'provider_reconnect_required',
    reconnectUrl: 'https://app.dev.pineconnect.example/connectors/swiggy/instamart?intent=reconnect',
  });

  const result = await harness.service.callExternalTool({
    requestId: 'request-1',
    user,
    toolName: 'swiggy_instamart__list_products',
    arguments: { query: 'milk' },
  });

  expect(result).toMatchObject({
    isError: true,
    structuredContent: {
      error: {
        code: 'provider_reconnect_required',
        reconnectUrl:
          'https://app.dev.pineconnect.example/connectors/swiggy/instamart?intent=reconnect',
      },
    },
  });
  expect(harness.providerClient.callTool).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run failing runtime router tests**

```bash
pnpm --filter @pine-connect/router test -- src/__tests__/runtime-router-service.test.ts
```

Expected: fail because the router still calls `vaultTokenReader` directly and `provider_reconnect_required` is not a denial reason.

- [ ] **Step 3: Replace vault reader port with provider token resolver port**

In `runtime-router-service.ts`, replace `VaultAccessTokenReader` with:

```ts
export interface ProviderTokenResolver {
  resolveProviderToken(input: {
    readonly requestId: string;
    readonly environment: EndpointEnvironment;
    readonly actorUserId: string;
    readonly userConnection: UserConnection;
    readonly providerSlug: string;
    readonly mcpServerSlug: string;
    readonly authConfigRef: string | null;
  }): Promise<
    | { readonly available: true; readonly rawToken: string | null }
    | {
        readonly available: false;
        readonly reason:
          | 'missing_provider_token'
          | 'provider_token_expired'
          | 'provider_reconnect_required';
        readonly reconnectUrl?: string;
      }
  >;
}
```

For no-auth endpoints, return `{ available: true, rawToken: null }` without calling the resolver. For OAuth2 endpoints, call the resolver with the connection, provider slug, MCP server slug, and endpoint `authConfigRef`.

Add `provider_reconnect_required` to `runtimeDenialReasons`.

- [ ] **Step 4: Add safe reconnect result**

Update `safeErrorResult()` so `provider_reconnect_required` can include:

```ts
structuredContent: {
  error: {
    code: 'provider_reconnect_required',
    reason: 'provider_reconnect_required',
    reconnectUrl,
  },
}
```

Only include `reconnectUrl` when the resolver returned one. Do not include provider token state, token expiry timestamps, or auth config refs in model-visible content.

- [ ] **Step 5: Verify runtime router tests**

```bash
pnpm --filter @pine-connect/router test -- src/__tests__/runtime-router-service.test.ts src/__tests__/runtime-policy-service.test.ts
```

Expected: pass.

## Task 6: API Factory Wiring

**Files:**

- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/__tests__/api-service-factory.test.ts`

- [ ] **Step 1: Write failing API factory wiring tests**

Update `apps/api/src/__tests__/api-service-factory.test.ts` to assert:

```ts
expect(routerMocks.RuntimeRouterService).toHaveBeenCalledWith(
  expect.objectContaining({
    providerTokenResolver: expect.objectContaining({
      resolveProviderToken: expect.any(Function),
    }),
  }),
);
```

Also assert the resolver receives the provider OAuth config resolver, OAuth client, connection service, vault service, and config-driven app base URL.

- [ ] **Step 2: Run failing factory tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/api-service-factory.test.ts
```

Expected: fail because the factory still wires `vaultTokenService` directly into `RuntimeRouterService`.

- [ ] **Step 3: Wire `ProviderTokenRefreshService`**

In `apps/api/src/runtime/api-service-factory.ts`:

- Import `ProviderTokenRefreshService`.
- Construct it with:
  - `config`
  - `PineConfigProviderOAuthConfigResolver`
  - `FetchProviderOAuthClient`
  - `vaultTokenService`
  - `connectionService`
  - `auditWriter`
  - `now`
- Pass it as `providerTokenResolver` to `RuntimeRouterService`.

- [ ] **Step 4: Verify API factory tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/api-service-factory.test.ts
```

Expected: pass.

## Task 7: Provider OAuth Reconnect Callback Behavior

**Files:**

- Modify: `apps/api/src/provider-oauth/provider-oauth-service.ts`
- Modify: `apps/api/src/__tests__/provider-oauth-route.test.ts`

- [ ] **Step 1: Write failing reconnect callback test**

Add a route test proving OAuth callback reuses the existing connection:

```ts
it('reconnects an existing provider OAuth connection and stores rotated tokens against the same connection', async () => {
  const harness = await createProviderOAuthHarness({
    existingConnectionStatus: 'reconnect_required',
  });
  const start = await harness.app.inject({
    method: 'POST',
    url: '/connectors/swiggy/instamart/connection/oauth/start',
    headers: { cookie: 'pine_connect_session=signed-session-cookie-value' },
  });
  const state = new URL(start.json().authorizationUrl).searchParams.get('state');

  const response = await harness.app.inject({
    method: 'GET',
    url: `/provider-oauth/callback?code=auth-code&state=${state}`,
  });

  expect(response.statusCode).toBe(302);
  expect(harness.connectionService.completeOAuthConnection).toHaveBeenCalledWith(
    expect.objectContaining({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
    }),
  );
  expect(harness.vaultTokenService.storeToken).toHaveBeenCalledWith(
    expect.objectContaining({
      userConnectionId: connectionId,
      tokenType: 'access_token',
    }),
  );
});
```

- [ ] **Step 2: Run failing provider OAuth route tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/provider-oauth-route.test.ts
```

Expected: fail until connection service reconnect behavior and test harness support are updated.

- [ ] **Step 3: Update callback service only if required**

Prefer keeping `ProviderOAuthService` unchanged if `ConnectionService.completeOAuthConnection()` now returns the existing connection for reconnect. Only adjust provider OAuth callback orchestration if tests prove it cannot pass with the connection-service change.

- [ ] **Step 4: Verify provider OAuth route tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/provider-oauth-route.test.ts
```

Expected: pass.

## Task 8: Docs And Trackers

**Files:**

- Modify: `apps/docs/docs/validation/slice-11b-runbook.md`
- Modify: `apps/docs/docs/validation/demo-readiness.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`

- [ ] **Step 1: Update docs for refresh and reconnect behavior**

Document:

- Runtime refresh happens server-side only.
- Refresh tokens are read only inside backend runtime.
- Successful refresh rotates vault tokens and continues the MCP tool call.
- Missing or failed refresh marks the connection `reconnect_required`.
- Reconnect repeats provider OAuth and preserves existing Pine Connect tool permissions.
- Evidence must not include raw access tokens, refresh tokens, auth config values, callback codes, callback state, ciphertext, or provider response bodies.

- [ ] **Step 2: Update roadmap and tracker**

Add Slice 15 after Slice 14:

```markdown
### Slice 15: Provider Token Refresh And Reconnect

Goal: Refresh expired provider access tokens server-side when possible and mark connections reconnect-required when refresh is unavailable or fails.
```

Keep live Swiggy validation unchecked until target-environment evidence exists.

- [ ] **Step 3: Verify docs**

```bash
pnpm --filter @pine-connect/docs typecheck
set -a; . ./.env.example; set +a; pnpm build:docs
```

Expected: pass. A known non-blocking Docusaurus `SchemaTabs` warning may appear during production docs build; the command must still exit `0`.

## Task 9: Final Verification And Reviews

**Files:**

- All changed files from Tasks 1-8.

- [ ] **Step 1: Run focused tests**

```bash
pnpm --filter @pine-connect/connections test -- src/__tests__/connection-service.test.ts
pnpm --filter @pine-connect/vault test -- src/__tests__/vault-token-service.test.ts
pnpm --filter @pine-connect/router test -- src/__tests__/runtime-router-service.test.ts src/__tests__/runtime-policy-service.test.ts
pnpm --filter @pine-connect/api test -- src/__tests__/provider-oauth-client.test.ts src/__tests__/provider-token-refresh-service.test.ts src/__tests__/api-service-factory.test.ts src/__tests__/provider-oauth-route.test.ts
```

Expected: pass.

- [ ] **Step 2: Run broader checks**

```bash
pnpm --filter './packages/**' --workspace-concurrency=1 --if-present build
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/router test
pnpm --filter @pine-connect/api test -- src/__tests__/mcp-route.test.ts
pnpm --filter @pine-connect/docs typecheck
set -a; . ./.env.example; set +a; pnpm build:docs
git diff --check
```

Expected: pass.

- [ ] **Step 3: Spec compliance review**

Required result:

```text
Spec compliance: passed. Expired provider access tokens refresh server-side when refresh tokens are available; failed or unavailable refresh marks the connection reconnect-required; reconnect preserves Pine Connect tool permissions while rotating vault tokens.
```

- [ ] **Step 4: Audit and observability compliance review**

This slice is audit and observability eligible because it changes provider token refresh, reconnect-required state transitions, vault token reads/writes, external OAuth token calls, and runtime routing behavior.

Required result:

```text
Audit eligibility: applicable.
Audit compliance: passed. Refresh start, refresh success, refresh failure, reconnect-required connection updates, vault rotations, and runtime deny decisions emit masked events with request IDs, actors, environment, target identifiers, decisions, and safe reasons.
Observability eligibility: applicable.
Observability compliance: passed. Provider refresh calls use bounded timeout, safe error reasons, request IDs, and no token/client-secret/ciphertext/provider-body logging.
```

- [ ] **Step 5: Code quality review**

Check:

- Runtime router depends on a provider-token resolver port, not provider OAuth or DB details.
- Provider token refresh orchestration is isolated in one API service.
- Vault service exposes backend-only token reads and never public raw-token DTOs.
- Connection service owns connection status transitions.
- Route handlers remain unchanged unless required by tests.
- No raw access tokens, refresh tokens, authorization codes, callback state, cookies, client secrets, ciphertext, or provider response bodies are returned to browser JavaScript, MCP clients, logs, or audit metadata.

- [ ] **Step 6: Commit**

```bash
git add packages/connections/src/connection-ports.ts \
  packages/connections/src/connection-service.ts \
  packages/connections/src/__tests__/connection-service.test.ts \
  packages/db/src/connections/kysely-connection-repository.ts \
  packages/db/src/__tests__/connection-repository.test.ts \
  packages/vault/src/vault-ports.ts \
  packages/vault/src/vault-token-service.ts \
  packages/vault/src/__tests__/vault-token-service.test.ts \
  packages/db/src/vault/kysely-vault-token-repository.ts \
  packages/db/src/__tests__/vault-token-repository.test.ts \
  apps/api/src/provider-oauth/provider-oauth-client.ts \
  apps/api/src/provider-oauth/provider-token-refresh-service.ts \
  apps/api/src/__tests__/provider-oauth-client.test.ts \
  apps/api/src/__tests__/provider-token-refresh-service.test.ts \
  packages/router/src/router-schemas.ts \
  packages/router/src/runtime-router-service.ts \
  packages/router/src/__tests__/runtime-router-service.test.ts \
  apps/api/src/runtime/api-service-factory.ts \
  apps/api/src/__tests__/api-service-factory.test.ts \
  apps/api/src/provider-oauth/provider-oauth-service.ts \
  apps/api/src/__tests__/provider-oauth-route.test.ts \
  apps/docs/docs/validation/slice-11b-runbook.md \
  apps/docs/docs/validation/demo-readiness.md \
  docs/product/2026-05-05-pine-connect-phase-tracker.md \
  docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md \
  docs/superpowers/plans/2026-05-09-slice-15-provider-token-refresh-reconnect.md
git commit -m "feat: add provider token refresh reconnect flow"
```
