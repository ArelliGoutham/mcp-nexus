# Slice 29 Token Rotation Revoke Disconnect Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make provider credential refresh, rotation, revoke, and disconnect behavior production-safe without exposing provider token material.

**Architecture:** Keep plaintext provider credentials inside `packages/vault` and focused API provider-OAuth services. Add compare-and-swap token rotation at the DB repository boundary, expose a vault service method that atomically stores refreshed provider credentials, add a best-effort OAuth revocation adapter for configured providers, and order disconnect as upstream revoke attempt, local vault tombstone, then connection revoke. Routes keep parsing HTTP and delegate lifecycle decisions to services.

**Tech Stack:** TypeScript, Kysely/PostgreSQL transactions, Fastify, Zod config validation, Vitest, existing vault/token repositories, existing connection service, existing audit masking rules.

---

## Scope

Slice 29 covers provider credential lifecycle hardening.

In scope:

- Atomic access-token and refresh-token persistence after provider refresh.
- Compare-and-swap validation against the refresh token row used for the OAuth refresh grant.
- Safe reconnect-required behavior when refresh token rotation conflicts or refresh fails.
- Masked audit events for refresh failures, provider revoke attempts, provider revoke completion/failure, connection disconnect, and vault tombstone.
- Optional provider OAuth revocation endpoint support through environment-driven provider OAuth config.
- Best-effort upstream provider revoke during user disconnect.
- Local vault token tombstone with `revoked_at`; no physical token delete job.
- Disconnect tests proving local vault tombstone failure does not claim a clean disconnect.

Out of scope:

- Physical deletion of `vault_tokens` rows. Slice 29 uses `revoked_at` tombstones.
- Encrypted refresh-token grace windows. If a future provider requires grace, add an explicit encrypted grace policy in a later slice.
- Admin provider disable and emergency kill switches. Slice 31 owns those runtime blocks and must not delete user tokens by default.
- Immutable audit sink behavior. Slice 32 owns append-only audit evidence.
- Provider-specific SDKs. Slice 29 uses generic OAuth RFC7009-style revocation.

## Existing Implementation Facts

- `packages/db/src/vault/kysely-vault-token-repository.ts`
  - `storeEncryptedToken()` currently revokes current rows for `(user_connection_id, token_type)` and inserts one replacement inside a transaction.
  - `findCurrentToken()`, `revokeTokensForConnection()`, and `planTokenReencryption()` already exist.
  - `vault_tokens` rows have `id`, `user_connection_id`, `token_type`, `ciphertext`, `key_id`, `key_version`, `encryption_algorithm`, `expires_at`, `scopes`, `created_at`, `updated_at`, `rotated_at`, and `revoked_at`.
- `packages/vault/src/vault-token-service.ts`
  - `storeToken()`, `readAccessToken()`, `readRefreshToken()`, and `revokeTokensForConnection()` exist.
  - Read methods may return raw token material only to backend services.
- `apps/api/src/provider-oauth/provider-token-refresh-service.ts`
  - Reads access token; if expired, reads refresh token; calls `oauthClient.refreshToken()`; stores new access token and optional refresh token; calls `connectionService.updateConnectionAfterRefresh()`.
  - Missing/expired refresh token/config/provider failure already marks reconnect-required and writes masked refresh audit.
- `apps/api/src/connections/connector-connection-route.ts`
  - `POST /connectors/:providerSlug/:mcpServerSlug/disconnect` currently calls `connectionService.disconnect()` and then `vaultTokenService.revokeTokensForConnection()`.
  - There is no upstream provider revocation adapter today.
- Runtime routing already blocks revoked connections because `findCurrentConnection` excludes `revoked_at IS NOT NULL`, and missing provider tokens/reconnect-required return safe MCP errors.

## Expected File Map

- Modify: `packages/db/src/vault/kysely-vault-token-repository.ts`  
  Add repository-level `rotateTokensAfterRefresh(...)` with transaction-scoped compare-and-swap validation of the expected refresh-token row.
- Modify: `packages/db/src/__tests__/vault-token-repository.test.ts`  
  Add isolated Postgres coverage for atomic rotation, conflict, retained current refresh when provider omits refresh rotation, and plaintext/ciphertext boundaries.
- Modify: `packages/vault/src/vault-ports.ts`  
  Add rotation input/result repository port types and safe refresh-token ID metadata.
- Modify: `packages/vault/src/vault-token-service.ts`  
  Add `storeRefreshedProviderTokens(...)`; include safe `vaultTokenId` on backend refresh-token reads; write masked vault rotation audit.
- Modify: `packages/vault/src/__tests__/vault-token-service.test.ts`  
  Add tests for refresh-token read metadata and service-level atomic rotation.
- Modify: `apps/api/src/provider-oauth/provider-token-refresh-service.ts`  
  Replace separate `storeToken()` writes with one vault rotation call; handle rotation conflicts by marking reconnect-required and writing masked audit.
- Modify: `apps/api/src/__tests__/provider-token-refresh-service.test.ts`  
  Update success test and add rotation-conflict reconnect/audit coverage.
- Modify: `packages/config/src/config-schema.ts`  
  Add optional `revocationUrl` to provider OAuth config and validate it with the existing provider OAuth URL rules.
- Modify: `packages/config/src/__tests__/config-schema.test.ts`  
  Add `revocationUrl` parsing and unsafe production URL rejection coverage.
- Modify: `apps/api/src/provider-oauth/provider-oauth-config.ts`  
  No behavior change expected beyond consuming the expanded `ProviderOAuthRuntimeConfig`.
- Modify: `apps/api/src/provider-oauth/provider-oauth-client.ts`  
  Add RFC7009-style `revokeToken(...)` to the OAuth client port and fetch adapter with generic redacted errors.
- Modify: `apps/api/src/__tests__/provider-oauth-client.test.ts`  
  Add revocation request formatting and redaction tests.
- Create: `apps/api/src/provider-oauth/provider-token-revoke-service.ts`  
  Add best-effort provider revoke orchestration and masked provider revoke audit events.
- Create: `apps/api/src/__tests__/provider-token-revoke-service.test.ts`  
  Cover configured/missing revocation endpoint, refresh-first then access fallback, safe failure, and no token leakage.
- Modify: `apps/api/src/runtime/api-service-factory.ts`  
  Wire `ProviderTokenRevokeService` into the API bundle and route dependencies.
- Modify: `apps/api/src/connections/connector-connection-route.ts`  
  Order disconnect as provider revoke attempt, vault token tombstone, then connection disconnect; return safe `providerRevokeStatus`.
- Modify: `apps/api/src/__tests__/connector-connection-route.test.ts`  
  Cover provider revoke during disconnect, provider revoke failure still tombstones local vault, and vault tombstone failure returns failure without clean disconnect.
- Verify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`  
  Confirm the Slice 29 plan-created line exists. Do not mark implementation complete.

## Security And Masking Rules For Every Task

- Never log, audit, return, snapshot, or include in thrown errors raw access tokens, raw refresh tokens, OAuth authorization codes, client secrets, ciphertext, cookies, bearer tokens, or provider response bodies.
- Audit metadata keys must pass `packages/audit/src/audit-schemas.ts`; do not use keys containing `token`, `secret`, `code`, `credential`, `authorization`, `cookie`, `password`, `jwt`, `bearer`, or `apiKey`.
- Safe audit metadata keys for this slice: `providerSlug`, `mcpServerSlug`, `authBoundary`, `scopeCount`, `rotatedTypes`, `revokeTarget`, `providerRevokeStatus`, `failureStage`, `revokedCount`.
- Safe provider revoke statuses: `not_configured`, `completed`, `failed`, `skipped_no_credential`.
- Safe refresh conflict behavior: return `provider_reconnect_required` to runtime callers, mark the connection reconnect-required using existing connection service policy, and do not expose refresh-token IDs outside backend internals.
- `vaultTokenId` is safe backend metadata for compare-and-swap, but it must not appear in audit metadata or API responses.

## Task 1: Add Repository-Level Atomic Refresh Rotation

Security critical: yes. This task prevents stale refresh token rows from remaining current after successful provider refresh-token rotation.

**Files:**

- Modify: `packages/db/src/vault/kysely-vault-token-repository.ts`
- Modify: `packages/vault/src/vault-ports.ts`
- Test: `packages/db/src/__tests__/vault-token-repository.test.ts`

- [ ] **Step 1: Add failing DB tests for atomic access and refresh replacement**

In `packages/db/src/__tests__/vault-token-repository.test.ts`, add a test after the existing replacement test:

```ts
it('rotates access and refresh tokens atomically after provider refresh', async () => {
  const { KyselyConnectionRepository } = await import(
    '../connections/kysely-connection-repository.js'
  );
  const { KyselyVaultTokenRepository } = await import(
    '../vault/kysely-vault-token-repository.js'
  );
  const fixtures = await seedVaultFixtures(db);
  const connectionRepository = new KyselyConnectionRepository(db);
  const vaultRepository = new KyselyVaultTokenRepository(db);
  const connection = await connectionRepository.createConnection({
    userId: fixtures.userId,
    providerId: fixtures.providerId,
    mcpServerId: null,
    authBoundary: 'provider',
    environment: 'dev',
    externalAccountRef: 'vault-account-rotation',
    status: 'active',
    scopes: ['orders.read'],
    connectedAt: new Date('2026-05-11T00:00:00.000Z'),
  });

  const oldAccess = await vaultRepository.storeEncryptedToken({
    userConnectionId: connection.id,
    tokenType: 'access_token',
    encryptedToken: encryptedValue('old-access'),
    scopes: ['orders.read'],
    expiresAt: new Date('2026-05-11T01:00:00.000Z'),
    createdAt: new Date('2026-05-11T00:00:00.000Z'),
  });
  const oldRefresh = await vaultRepository.storeEncryptedToken({
    userConnectionId: connection.id,
    tokenType: 'refresh_token',
    encryptedToken: encryptedValue('old-refresh'),
    scopes: ['orders.read'],
    expiresAt: null,
    createdAt: new Date('2026-05-11T00:00:01.000Z'),
  });

  const rotatedAt = new Date('2026-05-11T00:10:00.000Z');
  const result = await vaultRepository.rotateTokensAfterRefresh({
    userConnectionId: connection.id,
    expectedRefreshTokenId: oldRefresh.id,
    accessToken: {
      encryptedToken: encryptedValue('new-access'),
      scopes: ['orders.read', 'inventory.read'],
      expiresAt: new Date('2026-05-11T01:10:00.000Z'),
    },
    refreshToken: {
      encryptedToken: encryptedValue('new-refresh'),
      scopes: ['orders.read', 'inventory.read'],
      expiresAt: null,
    },
    rotatedAt,
    createdAt: rotatedAt,
  });

  expect(result.rotated).toBe(true);
  if (!result.rotated) {
    throw new Error('expected rotation success');
  }
  expect(result.accessToken.tokenType).toBe('access_token');
  expect(result.refreshToken?.tokenType).toBe('refresh_token');
  expect(result.accessToken.encryptedToken).toEqual(encryptedValue('new-access'));
  expect(result.refreshToken?.encryptedToken).toEqual(encryptedValue('new-refresh'));

  const rows = await db
    .selectFrom('vault_tokens')
    .select(['id', 'token_type', 'ciphertext', 'revoked_at', 'rotated_at'])
    .where('user_connection_id', '=', connection.id)
    .orderBy('created_at', 'asc')
    .execute();

  expect(rows).toHaveLength(4);
  expect(rows.find((row) => row.id === oldAccess.id)?.revoked_at).toBeInstanceOf(Date);
  expect(rows.find((row) => row.id === oldRefresh.id)?.revoked_at).toBeInstanceOf(Date);
  expect(rows.filter((row) => row.revoked_at === null).map((row) => row.token_type).sort()).toEqual([
    'access_token',
    'refresh_token',
  ]);
  expect(JSON.stringify(result)).not.toMatch(/old-refresh-token|new-refresh-token|plaintext/u);
});
```

Add this helper near the existing test helpers:

```ts
function encryptedValue(label: string) {
  return {
    ciphertext: `kms:v1:${Buffer.from(label).toString('base64url')}:bm9uY2U:Y2lwaGVydGV4dA`,
    keyId: 'fake-local-key',
    keyVersion: 'fake-v1',
    algorithm: 'FAKE-KMS-AES-256-GCM',
  };
}
```

- [ ] **Step 2: Add failing DB tests for conflict and omitted refresh-token rotation**

Add:

```ts
it('returns a rotation conflict when the expected refresh token is not current', async () => {
  const { KyselyConnectionRepository } = await import(
    '../connections/kysely-connection-repository.js'
  );
  const { KyselyVaultTokenRepository } = await import(
    '../vault/kysely-vault-token-repository.js'
  );
  const fixtures = await seedVaultFixtures(db);
  const connectionRepository = new KyselyConnectionRepository(db);
  const vaultRepository = new KyselyVaultTokenRepository(db);
  const connection = await connectionRepository.createConnection({
    userId: fixtures.userId,
    providerId: fixtures.providerId,
    mcpServerId: null,
    authBoundary: 'provider',
    environment: 'dev',
    externalAccountRef: 'vault-account-conflict',
    status: 'active',
    scopes: ['orders.read'],
    connectedAt: new Date('2026-05-11T00:00:00.000Z'),
  });
  await vaultRepository.storeEncryptedToken({
    userConnectionId: connection.id,
    tokenType: 'access_token',
    encryptedToken: encryptedValue('old-access-conflict'),
    scopes: ['orders.read'],
    expiresAt: null,
    createdAt: new Date('2026-05-11T00:00:00.000Z'),
  });
  const currentRefresh = await vaultRepository.storeEncryptedToken({
    userConnectionId: connection.id,
    tokenType: 'refresh_token',
    encryptedToken: encryptedValue('current-refresh-conflict'),
    scopes: ['orders.read'],
    expiresAt: null,
    createdAt: new Date('2026-05-11T00:00:01.000Z'),
  });

  const result = await vaultRepository.rotateTokensAfterRefresh({
    userConnectionId: connection.id,
    expectedRefreshTokenId: '99999999-9999-4999-8999-999999999999',
    accessToken: {
      encryptedToken: encryptedValue('new-access-conflict'),
      scopes: ['orders.read'],
      expiresAt: null,
    },
    refreshToken: {
      encryptedToken: encryptedValue('new-refresh-conflict'),
      scopes: ['orders.read'],
      expiresAt: null,
    },
    rotatedAt: new Date('2026-05-11T00:10:00.000Z'),
    createdAt: new Date('2026-05-11T00:10:00.000Z'),
  });

  expect(result).toEqual({ rotated: false, reason: 'refresh_token_conflict' });
  await expect(
    vaultRepository.findCurrentToken({
      userConnectionId: connection.id,
      tokenType: 'refresh_token',
    }),
  ).resolves.toEqual(currentRefresh);
});

it('rotates access token while retaining current refresh token when provider omits rotation', async () => {
  const { KyselyConnectionRepository } = await import(
    '../connections/kysely-connection-repository.js'
  );
  const { KyselyVaultTokenRepository } = await import(
    '../vault/kysely-vault-token-repository.js'
  );
  const fixtures = await seedVaultFixtures(db);
  const connectionRepository = new KyselyConnectionRepository(db);
  const vaultRepository = new KyselyVaultTokenRepository(db);
  const connection = await connectionRepository.createConnection({
    userId: fixtures.userId,
    providerId: fixtures.providerId,
    mcpServerId: null,
    authBoundary: 'provider',
    environment: 'dev',
    externalAccountRef: 'vault-account-no-refresh-rotation',
    status: 'active',
    scopes: ['orders.read'],
    connectedAt: new Date('2026-05-11T00:00:00.000Z'),
  });
  const oldAccess = await vaultRepository.storeEncryptedToken({
    userConnectionId: connection.id,
    tokenType: 'access_token',
    encryptedToken: encryptedValue('old-access-only'),
    scopes: ['orders.read'],
    expiresAt: null,
    createdAt: new Date('2026-05-11T00:00:00.000Z'),
  });
  const currentRefresh = await vaultRepository.storeEncryptedToken({
    userConnectionId: connection.id,
    tokenType: 'refresh_token',
    encryptedToken: encryptedValue('refresh-retained'),
    scopes: ['orders.read'],
    expiresAt: null,
    createdAt: new Date('2026-05-11T00:00:01.000Z'),
  });

  const result = await vaultRepository.rotateTokensAfterRefresh({
    userConnectionId: connection.id,
    expectedRefreshTokenId: currentRefresh.id,
    accessToken: {
      encryptedToken: encryptedValue('new-access-only'),
      scopes: ['orders.read'],
      expiresAt: new Date('2026-05-11T01:00:00.000Z'),
    },
    refreshToken: null,
    rotatedAt: new Date('2026-05-11T00:10:00.000Z'),
    createdAt: new Date('2026-05-11T00:10:00.000Z'),
  });

  expect(result.rotated).toBe(true);
  if (!result.rotated) {
    throw new Error('expected rotation success');
  }
  expect(result.refreshToken).toBeNull();
  expect(await vaultRepository.findCurrentToken({
    userConnectionId: connection.id,
    tokenType: 'refresh_token',
  })).toEqual(currentRefresh);

  const oldAccessRow = await db
    .selectFrom('vault_tokens')
    .select(['revoked_at'])
    .where('id', '=', oldAccess.id)
    .executeTakeFirstOrThrow();
  expect(oldAccessRow.revoked_at).toBeInstanceOf(Date);
});
```

- [ ] **Step 3: Run DB tests and verify expected failure**

Run with an isolated local Postgres database:

```bash
createdb pine_connect_slice29 2>/dev/null || true
RUN_DB_TESTS=true DATABASE_URL=postgres://pine:pinedev@localhost:5432/pine_connect_slice29 pnpm --filter @pine-connect/db test -- src/__tests__/vault-token-repository.test.ts
```

Expected: fails with TypeScript or runtime errors because `rotateTokensAfterRefresh` and its port types do not exist.

- [ ] **Step 4: Add repository port types**

In `packages/vault/src/vault-ports.ts`, add:

```ts
/**
 * Encrypted token input for one refreshed provider credential row.
 */
export interface RefreshedEncryptedVaultTokenInput {
  /** Ciphertext and safe key metadata produced by a vault cipher port. */
  readonly encryptedToken: EncryptedTokenValue;
  /** Provider scopes represented by this token. */
  readonly scopes: readonly string[];
  /** Optional upstream token expiry timestamp. */
  readonly expiresAt: Date | null;
}

/**
 * Input for atomically storing refreshed provider credentials.
 */
export interface RotateTokensAfterRefreshInput {
  /** User connection ID that owns the tokens. */
  readonly userConnectionId: string;
  /** Current refresh token row ID used for the provider refresh grant. */
  readonly expectedRefreshTokenId: string;
  /** Replacement access token row. */
  readonly accessToken: RefreshedEncryptedVaultTokenInput;
  /** Replacement refresh token row, or null when the provider did not rotate it. */
  readonly refreshToken: RefreshedEncryptedVaultTokenInput | null;
  /** Timestamp applied to revoked old rows and new rotated rows. */
  readonly rotatedAt: Date;
  /** Deterministic creation timestamp for inserted rows. */
  readonly createdAt: Date;
}

/**
 * Result of atomic provider refresh credential rotation.
 */
export type RotateTokensAfterRefreshResult =
  | {
      /** Indicates the compare-and-swap succeeded. */
      readonly rotated: true;
      /** Newly inserted access token metadata. */
      readonly accessToken: VaultTokenRecord;
      /** Newly inserted refresh token metadata, or null when provider did not rotate it. */
      readonly refreshToken: VaultTokenRecord | null;
    }
  | {
      /** Indicates the expected refresh token row was no longer current. */
      readonly rotated: false;
      /** Safe conflict reason. */
      readonly reason: 'refresh_token_conflict';
    };
```

Extend `VaultTokenRepository`:

```ts
/** Atomically rotates provider credentials after a refresh-token grant. */
rotateTokensAfterRefresh(
  input: RotateTokensAfterRefreshInput,
): Promise<RotateTokensAfterRefreshResult>;
```

- [ ] **Step 5: Implement repository transaction**

In `packages/db/src/vault/kysely-vault-token-repository.ts`, import the new port types and implement:

```ts
async rotateTokensAfterRefresh(
  input: RotateTokensAfterRefreshInput,
): Promise<RotateTokensAfterRefreshResult> {
  const accessToken = parseEncryptedTokenValue(input.accessToken.encryptedToken);
  const refreshToken =
    input.refreshToken === null ? null : parseEncryptedTokenValue(input.refreshToken.encryptedToken);

  try {
    return await this.db.transaction().execute(async (trx) => {
      const currentRefresh = await trx
        .selectFrom('vault_tokens')
        .select(['id'])
        .where('user_connection_id', '=', input.userConnectionId)
        .where('token_type', '=', 'refresh_token')
        .where('revoked_at', 'is', null)
        .forUpdate()
        .executeTakeFirst();

      if (currentRefresh?.id !== input.expectedRefreshTokenId) {
        return { rotated: false, reason: 'refresh_token_conflict' };
      }

      await trx
        .updateTable('vault_tokens')
        .set({
          revoked_at: input.rotatedAt,
          updated_at: sql<Date>`now()`,
        })
        .where('user_connection_id', '=', input.userConnectionId)
        .where('token_type', '=', 'access_token')
        .where('revoked_at', 'is', null)
        .execute();

      if (refreshToken !== null) {
        await trx
          .updateTable('vault_tokens')
          .set({
            revoked_at: input.rotatedAt,
            updated_at: sql<Date>`now()`,
          })
          .where('user_connection_id', '=', input.userConnectionId)
          .where('token_type', '=', 'refresh_token')
          .where('revoked_at', 'is', null)
          .execute();
      }

      const insertedAccessToken = await trx
        .insertInto('vault_tokens')
        .values({
          user_connection_id: input.userConnectionId,
          token_type: 'access_token',
          ciphertext: accessToken.ciphertext,
          key_id: accessToken.keyId,
          key_version: accessToken.keyVersion,
          encryption_algorithm: accessToken.algorithm,
          expires_at: input.accessToken.expiresAt,
          scopes: sql`${JSON.stringify(input.accessToken.scopes)}::jsonb`,
          rotated_at: input.rotatedAt,
          created_at: input.createdAt,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      const insertedRefreshToken =
        refreshToken === null
          ? null
          : await trx
              .insertInto('vault_tokens')
              .values({
                user_connection_id: input.userConnectionId,
                token_type: 'refresh_token',
                ciphertext: refreshToken.ciphertext,
                key_id: refreshToken.keyId,
                key_version: refreshToken.keyVersion,
                encryption_algorithm: refreshToken.algorithm,
                expires_at: input.refreshToken?.expiresAt ?? null,
                scopes: sql`${JSON.stringify(input.refreshToken?.scopes ?? [])}::jsonb`,
                rotated_at: input.rotatedAt,
                created_at: input.createdAt,
              })
              .returningAll()
              .executeTakeFirstOrThrow();

      return {
        rotated: true,
        accessToken: mapVaultToken(insertedAccessToken),
        refreshToken: insertedRefreshToken === null ? null : mapVaultToken(insertedRefreshToken),
      };
    });
  } catch {
    throw new Error('Unable to rotate refreshed vault tokens.');
  }
}
```

Keep all plaintext out of repository inputs and outputs.

- [ ] **Step 6: Run DB tests and verify pass**

Run:

```bash
RUN_DB_TESTS=true DATABASE_URL=postgres://pine:pinedev@localhost:5432/pine_connect_slice29 pnpm --filter @pine-connect/db test -- src/__tests__/vault-token-repository.test.ts
```

Expected: vault token repository tests pass.

- [ ] **Step 7: Commit Task 1**

```bash
git add packages/vault/src/vault-ports.ts packages/db/src/vault/kysely-vault-token-repository.ts packages/db/src/__tests__/vault-token-repository.test.ts
git commit -m "feat: add atomic vault token refresh rotation"
```

## Task 2: Add Vault Service Refresh Rotation Boundary

Security critical: yes. Raw token material must stay inside `packages/vault` service methods and backend-only provider OAuth services.

**Files:**

- Modify: `packages/vault/src/vault-token-service.ts`
- Modify: `packages/vault/src/vault-ports.ts`
- Test: `packages/vault/src/__tests__/vault-token-service.test.ts`

- [ ] **Step 1: Add failing vault service tests**

In `packages/vault/src/__tests__/vault-token-service.test.ts`, update `InMemoryVaultTokenRepository` to record a future `rotateInputs` array and return configurable rotation results.

Add:

```ts
it('reads a refresh token for rotation with safe vault token id metadata', async () => {
  const { cipher, repository, service } = createService();
  repository.currentToken = createCurrentRefreshToken();
  cipher.decryptedPlaintext = 'provider-refresh-token';

  const result = await service.readRefreshToken({
    requestId: 'req-read-refresh-token',
    environment: 'local',
    actorUserId: '33333333-3333-4333-8333-333333333333',
    userConnectionId,
  });

  expect(result).toEqual({
    available: true,
    rawToken: 'provider-refresh-token',
    tokenType: 'refresh_token',
    vaultTokenId: '55555555-5555-4555-8555-555555555555',
    scopes: ['offline_access'],
    expiresAt: null,
  });
  expect(JSON.stringify(result)).not.toMatch(/local:v1:encrypted-refresh:tag:value|ciphertext/iu);
});

it('stores refreshed provider tokens through repository rotation and returns metadata only', async () => {
  const { auditWriter, cipher, repository, service } = createService();

  const result = await service.storeRefreshedProviderTokens({
    requestId: 'req-rotate-provider-tokens',
    environment: 'local',
    actorUserId: '33333333-3333-4333-8333-333333333333',
    userConnectionId,
    expectedRefreshTokenId: '55555555-5555-4555-8555-555555555555',
    accessToken: {
      rawToken: 'new-provider-access-token',
      scopes: ['catalog:read', 'inventory:read'],
      expiresAt: new Date('2026-05-07T13:00:00.000Z'),
    },
    refreshToken: {
      rawToken: 'new-provider-refresh-token',
      scopes: ['catalog:read', 'inventory:read'],
      expiresAt: null,
    },
    rotatedAt: now,
  });

  expect(cipher.encryptedPlaintexts).toEqual([
    'new-provider-access-token',
    'new-provider-refresh-token',
  ]);
  expect(repository.rotateInputs[0]).toMatchObject({
    userConnectionId,
    expectedRefreshTokenId: '55555555-5555-4555-8555-555555555555',
    accessToken: {
      encryptedToken: {
        ciphertext: 'local:v1:encrypted-1:tag:value',
        keyId: 'local',
        keyVersion: 'local-v1',
        algorithm: 'AES-256-GCM',
      },
      scopes: ['catalog:read', 'inventory:read'],
    },
    refreshToken: {
      encryptedToken: {
        ciphertext: 'local:v1:encrypted-2:tag:value',
        keyId: 'local',
        keyVersion: 'local-v1',
        algorithm: 'AES-256-GCM',
      },
      scopes: ['catalog:read', 'inventory:read'],
    },
    rotatedAt: now,
    createdAt: now,
  });
  expect(result.rotated).toBe(true);
  expect(JSON.stringify(result)).not.toMatch(
    /new-provider-access-token|new-provider-refresh-token|local:v1:encrypted-/iu,
  );
  expect(auditWriter.events).toContainEqual(
    expect.objectContaining({
      eventType: 'vault.tokens_rotated_after_refresh',
      decision: 'allow',
      reason: 'vault_values_rotated_after_refresh',
      metadata: {
        rotatedTypes: ['access', 'refresh'],
        scopeCount: 2,
      },
    }),
  );
});

it('returns rotation conflict without auditing token values', async () => {
  const { auditWriter, repository, service } = createService();
  repository.rotationResult = { rotated: false, reason: 'refresh_token_conflict' };

  const result = await service.storeRefreshedProviderTokens({
    requestId: 'req-rotate-conflict',
    environment: 'local',
    actorUserId: '33333333-3333-4333-8333-333333333333',
    userConnectionId,
    expectedRefreshTokenId: '55555555-5555-4555-8555-555555555555',
    accessToken: {
      rawToken: 'new-provider-access-token',
      scopes: ['catalog:read'],
      expiresAt: null,
    },
    refreshToken: null,
    rotatedAt: now,
  });

  expect(result).toEqual({ rotated: false, reason: 'refresh_token_conflict' });
  expect(JSON.stringify({ events: auditWriter.events, result })).not.toMatch(
    /new-provider-access-token|55555555-5555-4555-8555-555555555555|ciphertext/iu,
  );
});
```

- [ ] **Step 2: Run vault tests and verify expected failure**

Run:

```bash
pnpm --filter @pine-connect/vault test -- src/__tests__/vault-token-service.test.ts
```

Expected: fails because `vaultTokenId`, `storeRefreshedProviderTokens`, and repository rotation test double methods do not exist.

- [ ] **Step 3: Extend vault service types**

In `packages/vault/src/vault-token-service.ts`, add `vaultTokenId` to available `ReadVaultRefreshTokenResult`:

```ts
readonly vaultTokenId: string;
```

Add service input/result types:

```ts
export interface RefreshedRawVaultTokenInput {
  readonly rawToken: string;
  readonly scopes: readonly string[];
  readonly expiresAt: Date | null;
}

export interface StoreRefreshedProviderTokensInput extends VaultRequestContext {
  readonly userConnectionId: string;
  readonly expectedRefreshTokenId: string;
  readonly accessToken: RefreshedRawVaultTokenInput;
  readonly refreshToken: RefreshedRawVaultTokenInput | null;
  readonly rotatedAt: Date;
}

export type StoreRefreshedProviderTokensResult =
  | {
      readonly rotated: true;
      readonly accessToken: VaultTokenMetadata;
      readonly refreshToken: VaultTokenMetadata | null;
    }
  | {
      readonly rotated: false;
      readonly reason: 'refresh_token_conflict';
    };
```

- [ ] **Step 4: Implement vault service rotation**

In `VaultTokenService.readRefreshToken()`, include:

```ts
vaultTokenId: record.id,
```

Add method:

```ts
async storeRefreshedProviderTokens(
  input: StoreRefreshedProviderTokensInput,
): Promise<StoreRefreshedProviderTokensResult> {
  const encryptedAccessToken = await this.cipher.encrypt(input.accessToken.rawToken, {
    userConnectionId: input.userConnectionId,
    tokenType: 'access_token',
  });
  const encryptedRefreshToken =
    input.refreshToken === null
      ? null
      : await this.cipher.encrypt(input.refreshToken.rawToken, {
          userConnectionId: input.userConnectionId,
          tokenType: 'refresh_token',
        });

  const result = await this.repository.rotateTokensAfterRefresh({
    userConnectionId: input.userConnectionId,
    expectedRefreshTokenId: input.expectedRefreshTokenId,
    accessToken: {
      encryptedToken: encryptedAccessToken,
      scopes: [...input.accessToken.scopes],
      expiresAt: input.accessToken.expiresAt,
    },
    refreshToken:
      input.refreshToken === null || encryptedRefreshToken === null
        ? null
        : {
            encryptedToken: encryptedRefreshToken,
            scopes: [...input.refreshToken.scopes],
            expiresAt: input.refreshToken.expiresAt,
          },
    rotatedAt: input.rotatedAt,
    createdAt: this.now(),
  });

  if (!result.rotated) {
    return result;
  }

  await this.auditWriter.write({
    eventType: 'vault.tokens_rotated_after_refresh',
    actorUserId: input.actorUserId,
    targetType: 'user_connection',
    targetId: input.userConnectionId,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'allow',
    reason: 'vault_values_rotated_after_refresh',
    metadata: {
      rotatedTypes: result.refreshToken === null ? ['access'] : ['access', 'refresh'],
      scopeCount: input.accessToken.scopes.length,
    },
  });

  return {
    rotated: true,
    accessToken: toVaultTokenMetadata(result.accessToken),
    refreshToken: result.refreshToken === null ? null : toVaultTokenMetadata(result.refreshToken),
  };
}
```

- [ ] **Step 5: Update in-memory repository test double**

Implement `rotateTokensAfterRefresh(input)` in the test double:

```ts
readonly rotateInputs: RotateTokensAfterRefreshInput[] = [];
rotationResult: RotateTokensAfterRefreshResult | null = null;

rotateTokensAfterRefresh(
  input: RotateTokensAfterRefreshInput,
): Promise<RotateTokensAfterRefreshResult> {
  this.rotateInputs.push(input);
  if (this.rotationResult !== null) {
    return Promise.resolve(this.rotationResult);
  }

  return Promise.resolve({
    rotated: true,
    accessToken: createCurrentAccessToken({
      id: '77777777-7777-4777-8777-777777777777',
      encryptedToken: input.accessToken.encryptedToken,
      scopes: [...input.accessToken.scopes],
      expiresAt: input.accessToken.expiresAt,
      rotatedAt: input.rotatedAt,
    }),
    refreshToken:
      input.refreshToken === null
        ? null
        : createCurrentRefreshToken({
            id: '88888888-8888-4888-8888-888888888888',
            encryptedToken: input.refreshToken.encryptedToken,
            scopes: [...input.refreshToken.scopes],
            expiresAt: input.refreshToken.expiresAt,
            rotatedAt: input.rotatedAt,
          }),
  });
}
```

- [ ] **Step 6: Run vault tests and verify pass**

Run:

```bash
pnpm --filter @pine-connect/vault test -- src/__tests__/vault-token-service.test.ts
```

Expected: vault service tests pass and results contain no raw/ciphertext values except backend-only read results explicitly returning `rawToken`.

- [ ] **Step 7: Commit Task 2**

```bash
git add packages/vault/src/vault-ports.ts packages/vault/src/vault-token-service.ts packages/vault/src/__tests__/vault-token-service.test.ts
git commit -m "feat: add vault refresh rotation service"
```

## Task 3: Use Atomic Rotation In Provider Refresh Flow

Security critical: yes. Provider refresh must not store access and refresh rows in separate independent writes.

**Files:**

- Modify: `apps/api/src/provider-oauth/provider-token-refresh-service.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Test: `apps/api/src/__tests__/provider-token-refresh-service.test.ts`

- [ ] **Step 1: Add failing refresh-service tests**

In `apps/api/src/__tests__/provider-token-refresh-service.test.ts`, change the harness vault mock to expose `storeRefreshedProviderTokens`.

Update the success test expectation:

```ts
expect(harness.vaultTokenService.storeRefreshedProviderTokens).toHaveBeenCalledWith({
  requestId: 'request-1',
  environment: 'local',
  actorUserId: userId,
  userConnectionId,
  expectedRefreshTokenId: 'refresh-vault-token-id',
  accessToken: {
    rawToken: 'new-access-token',
    scopes: ['products.read', 'inventory.read'],
    expiresAt: new Date('2026-05-09T10:00:00.000Z'),
  },
  refreshToken: {
    rawToken: 'rotated-refresh-token',
    scopes: ['products.read', 'inventory.read'],
    expiresAt: null,
  },
  rotatedAt: now,
});
expect(harness.vaultTokenService.storeToken).not.toHaveBeenCalled();
```

Set refresh reads in refresh-path tests to include:

```ts
vaultTokenId: 'refresh-vault-token-id',
```

Add:

```ts
it('marks reconnect required and writes masked audit when refresh rotation conflicts', async () => {
  const harness = createProviderTokenRefreshHarness();
  harness.vaultTokenService.readAccessToken.mockResolvedValueOnce({
    available: false,
    reason: 'provider_token_expired',
  });
  harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
    available: true,
    rawToken: 'old-refresh-token',
    tokenType: 'refresh_token',
    vaultTokenId: 'refresh-vault-token-id',
    scopes: ['products.read'],
    expiresAt: null,
  });
  harness.oauthClient.refreshToken.mockResolvedValueOnce({
    accessToken: 'new-access-token',
    refreshToken: 'rotated-refresh-token',
    expiresAt: new Date('2026-05-09T10:00:00.000Z'),
    scopes: ['products.read'],
    externalAccountRef: null,
  });
  harness.vaultTokenService.storeRefreshedProviderTokens.mockResolvedValueOnce({
    rotated: false,
    reason: 'refresh_token_conflict',
  });

  const result = await harness.service.resolveProviderToken(createResolveInput());

  expect(result).toEqual({
    available: false,
    reason: 'provider_reconnect_required',
    reconnectUrl,
  });
  expect(harness.connectionService.markReconnectRequired).toHaveBeenCalledWith(
    expect.objectContaining({
      userConnectionId,
      reason: 'provider_token_refresh_failed',
    }),
  );
  expect(harness.connectionService.updateConnectionAfterRefresh).not.toHaveBeenCalled();
  expect(harness.auditEvents).toContainEqual(
    expect.objectContaining({
      eventType: 'provider.token_refresh_failed',
      decision: 'error',
      reason: 'provider_token_refresh_failed',
      metadata: expect.objectContaining({
        failureStage: 'vault_rotation_conflict',
      }),
    }),
  );
  expect(JSON.stringify({ auditEvents: harness.auditEvents, result })).not.toMatch(
    /old-refresh-token|new-access-token|rotated-refresh-token|refresh-vault-token-id|swiggy-client-secret/iu,
  );
});
```

- [ ] **Step 2: Run focused API test and verify expected failure**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/provider-token-refresh-service.test.ts
```

Expected: fails because the refresh service still calls `storeToken()` and `storeRefreshedProviderTokens()` is not in the service interface.

- [ ] **Step 3: Update provider refresh vault service interface**

In `apps/api/src/provider-oauth/provider-token-refresh-service.ts`, import `StoreRefreshedProviderTokensInput` and result types from `@pine-connect/vault`, then change:

```ts
export interface ProviderTokenRefreshVaultTokenService {
  readAccessToken(input: ReadVaultAccessTokenInput): Promise<ReadVaultAccessTokenResult>;
  readRefreshToken(input: ReadVaultRefreshTokenInput): Promise<ReadVaultRefreshTokenResult>;
  storeRefreshedProviderTokens(
    input: StoreRefreshedProviderTokensInput,
  ): Promise<StoreRefreshedProviderTokensResult>;
}
```

Remove `storeToken` from this interface for refresh-service use.

- [ ] **Step 4: Replace separate stores with one rotation call**

In `resolveProviderToken()` after provider refresh succeeds:

```ts
const hasRotatedRefreshValue =
  refreshed.refreshToken !== null && refreshed.refreshToken.trim().length > 0;
const rotation = await this.vaultTokenService.storeRefreshedProviderTokens({
  requestId: input.requestId,
  environment: input.environment,
  actorUserId: input.actorUserId,
  userConnectionId: input.userConnection.id,
  expectedRefreshTokenId: refreshToken.vaultTokenId,
  accessToken: {
    rawToken: refreshed.accessToken,
    scopes,
    expiresAt: refreshed.expiresAt,
  },
  refreshToken: hasRotatedRefreshValue
    ? {
        rawToken: refreshed.refreshToken,
        scopes,
        expiresAt: null,
      }
    : null,
  rotatedAt,
});

if (!rotation.rotated) {
  await this.writeRefreshAudit(input, 'error', 'provider_token_refresh_failed', {
    failureStage: 'vault_rotation_conflict',
  });
  return this.markReconnectRequired(input, 'provider_token_refresh_failed');
}
```

Then keep `updateConnectionAfterRefresh()`, success audit, and returning `refreshed.accessToken`.

- [ ] **Step 5: Update success audit metadata**

Keep:

```ts
metadata: {
  scopeCount: scopes.length,
  rotatedRefreshValue: hasRotatedRefreshValue,
}
```

Do not add `vaultTokenId`, `refreshTokenId`, or provider secrets to metadata.

- [ ] **Step 6: Update API factory types**

In `apps/api/src/runtime/api-service-factory.ts`, update `ApiVaultTokenService` and `ApiProviderRefreshVaultTokenService` so the runtime refresh service gets:

```ts
type ApiProviderRefreshVaultTokenService = ApiVaultTokenService &
  Pick<VaultTokenService, 'readRefreshToken' | 'storeRefreshedProviderTokens'>;
```

Keep route-facing `ApiVaultTokenService` limited to route needs:

```ts
export type ApiVaultTokenService = Pick<
  VaultTokenService,
  'storeToken' | 'readAccessToken' | 'revokeTokensForConnection'
>;
```

- [ ] **Step 7: Run focused API test and verify pass**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/provider-token-refresh-service.test.ts
```

Expected: provider refresh tests pass; no serialized test result/audit event includes raw refresh/access token, client secret, or refresh vault token ID.

- [ ] **Step 8: Commit Task 3**

```bash
git add apps/api/src/provider-oauth/provider-token-refresh-service.ts apps/api/src/runtime/api-service-factory.ts apps/api/src/__tests__/provider-token-refresh-service.test.ts
git commit -m "feat: rotate provider refresh credentials atomically"
```

## Task 4: Add Provider OAuth Revocation Config And Client

Security critical: yes. Provider revoke calls send raw provider credentials to upstream OAuth revocation endpoints, and failures must be redacted.

**Files:**

- Modify: `packages/config/src/config-schema.ts`
- Modify: `packages/config/src/__tests__/config-schema.test.ts`
- Modify: `apps/api/src/provider-oauth/provider-oauth-client.ts`
- Modify: `apps/api/src/__tests__/provider-oauth-client.test.ts`

- [ ] **Step 1: Add failing config tests for optional `revocationUrl`**

In `packages/config/src/__tests__/config-schema.test.ts`, extend the provider OAuth config parsing test with:

```ts
revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
```

and assert:

```ts
expect(config.providerOAuth.configs['provider-auth-config:swiggy']).toMatchObject({
  revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
});
```

Add:

```ts
it('rejects unsafe provider OAuth revocation URLs in production', () => {
  expect(() =>
    loadConfigFromEnv({
      ...validEnv,
      PINE_ENV: 'prod',
      NODE_ENV: 'production',
      AUTH_MODE: 'keycloak',
      SESSION_COOKIE_SECURE: 'true',
      APP_BASE_URL: 'https://app.pineconnect.example',
      API_PUBLIC_URL: 'https://api.pineconnect.example',
      PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
        'provider-auth-config:swiggy': {
          clientId: 'swiggy-client-id',
          clientSecret: 'swiggy-client-secret',
          authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
          tokenUrl: 'https://auth.swiggy.example/oauth/token',
          revocationUrl: 'http://auth.swiggy.example/oauth/revoke',
          scopes: ['products.read'],
        },
      }),
    }),
  ).toThrow(/provider OAuth URL/u);
});
```

- [ ] **Step 2: Add failing OAuth client revoke tests**

In `apps/api/src/__tests__/provider-oauth-client.test.ts`, add:

```ts
it('revokes provider tokens with RFC7009-style form encoding', async () => {
  const fetchMock = vi.fn((_input: string | URL | Request, _init?: RequestInit) =>
    Promise.resolve(new Response(null, { status: 200 })),
  );
  vi.stubGlobal('fetch', fetchMock);
  const client = new FetchProviderOAuthClient();

  await expect(
    client.revokeToken({
      revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
      clientId: 'swiggy-client-id',
      clientSecret: 'swiggy-client-secret',
      token: 'provider-refresh-token',
      tokenTypeHint: 'refresh_token',
      timeoutMs: 1000,
    }),
  ).resolves.toEqual({ revoked: true });

  expect(fetchMock).toHaveBeenCalledWith(
    'https://auth.swiggy.example/oauth/revoke',
    expect.objectContaining({
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
      },
    }),
  );
  const requestBody = fetchMock.mock.calls[0]?.[1]?.body;
  expect(requestBody).toBeInstanceOf(URLSearchParams);
  expect((requestBody as URLSearchParams).get('token')).toBe('provider-refresh-token');
  expect((requestBody as URLSearchParams).get('token_type_hint')).toBe('refresh_token');
  expect((requestBody as URLSearchParams).get('client_id')).toBe('swiggy-client-id');
  expect((requestBody as URLSearchParams).get('client_secret')).toBe('swiggy-client-secret');
});

it('throws a generic revoke failure without secret or token values', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.reject(
        new Error('failed request with token=provider-refresh-token and swiggy-client-secret'),
      ),
    ),
  );
  const client = new FetchProviderOAuthClient();

  const thrown = await captureError(() =>
    client.revokeToken({
      revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
      clientId: 'swiggy-client-id',
      clientSecret: 'swiggy-client-secret',
      token: 'provider-refresh-token',
      tokenTypeHint: 'refresh_token',
      timeoutMs: 1000,
    }),
  );

  expect(thrown.message).toBe('provider_oauth_token_revoke_failed');
  expect(JSON.stringify(thrown)).not.toMatch(
    /provider-refresh-token|swiggy-client-id|swiggy-client-secret/iu,
  );
});
```

- [ ] **Step 3: Run config and OAuth client tests and verify expected failures**

Run:

```bash
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/api test -- src/__tests__/provider-oauth-client.test.ts
```

Expected: config test fails because `revocationUrl` is not parsed; API test fails because `revokeToken()` is not implemented.

- [ ] **Step 4: Implement optional revocation URL config**

In `packages/config/src/config-schema.ts`, change `providerOAuthRuntimeConfigSchema`:

```ts
const providerOAuthRuntimeConfigSchema = z.object({
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
  authorizationUrl: z.string().url(),
  tokenUrl: z.string().url(),
  revocationUrl: z.string().url().optional(),
  scopes: z.array(z.string().trim().min(1)).default([]),
});
```

Update `ProviderOAuthRuntimeConfig`:

```ts
readonly revocationUrl: string | null;
```

In `parseProviderOAuthConfigs()`, validate and map:

```ts
if (config.data.revocationUrl !== undefined) {
  validateProviderOAuthUrl(config.data.revocationUrl, environment);
}

configs[authConfigRef] = {
  clientId: config.data.clientId,
  clientSecret: config.data.clientSecret,
  authorizationUrl: config.data.authorizationUrl,
  tokenUrl: config.data.tokenUrl,
  revocationUrl: config.data.revocationUrl ?? null,
  scopes: config.data.scopes,
};
```

- [ ] **Step 5: Implement OAuth client revoke method**

In `apps/api/src/provider-oauth/provider-oauth-client.ts`, add:

```ts
export interface ProviderTokenRevokeInput {
  readonly revocationUrl: string;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly token: string;
  readonly tokenTypeHint: 'access_token' | 'refresh_token';
  readonly timeoutMs: number;
}

export interface ProviderTokenRevokeResult {
  readonly revoked: true;
}
```

Extend `ProviderOAuthClient`:

```ts
revokeToken(input: ProviderTokenRevokeInput): Promise<ProviderTokenRevokeResult>;
```

Extend the failure code union:

```ts
| 'provider_oauth_token_revoke_failed'
```

Add implementation:

```ts
async revokeToken(input: ProviderTokenRevokeInput): Promise<ProviderTokenRevokeResult> {
  await this.requestTokenRevocation({
    revocationUrl: input.revocationUrl,
    timeoutMs: input.timeoutMs,
    body: new URLSearchParams({
      token: input.token,
      token_type_hint: input.tokenTypeHint,
      client_id: input.clientId,
      client_secret: input.clientSecret,
    }),
  });

  return { revoked: true };
}
```

Add private method modeled after `requestTokenGrant()` but without parsing response bodies:

```ts
private async requestTokenRevocation(input: {
  readonly revocationUrl: string;
  readonly timeoutMs: number;
  readonly body: URLSearchParams;
}): Promise<void> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), input.timeoutMs);

  try {
    const response = await fetch(input.revocationUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
      },
      body: input.body,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error('provider_oauth_token_revoke_failed');
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      await sleep(0);
    }
    if (error instanceof Error && error.message === 'provider_oauth_token_revoke_failed') {
      throw error;
    }
    throw new Error('provider_oauth_token_revoke_failed', {
      cause: createProviderTokenRequestFailureCause(),
    });
  } finally {
    clearTimeout(timeout);
  }
}
```

- [ ] **Step 6: Run config and OAuth client tests and verify pass**

Run:

```bash
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/api test -- src/__tests__/provider-oauth-client.test.ts
```

Expected: tests pass, and error serialization does not include token or client-secret values.

- [ ] **Step 7: Commit Task 4**

```bash
git add packages/config/src/config-schema.ts packages/config/src/__tests__/config-schema.test.ts apps/api/src/provider-oauth/provider-oauth-client.ts apps/api/src/__tests__/provider-oauth-client.test.ts
git commit -m "feat: add provider oauth token revocation adapter"
```

## Task 5: Add Provider Token Revoke Service

Security critical: yes. This service owns best-effort upstream revoke and masked lifecycle audit.

**Files:**

- Create: `apps/api/src/provider-oauth/provider-token-revoke-service.ts`
- Create: `apps/api/src/__tests__/provider-token-revoke-service.test.ts`

- [ ] **Step 1: Add failing service tests**

Create `apps/api/src/__tests__/provider-token-revoke-service.test.ts`:

```ts
import { auditEventSchema, type AuditEvent, type AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type { UserConnection } from '@pine-connect/connections';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { ProviderOAuthClient } from '../provider-oauth/provider-oauth-client.js';
import type { ProviderOAuthConfigResolver } from '../provider-oauth/provider-oauth-config.js';
import {
  ProviderTokenRevokeService,
  type ProviderTokenRevokeVaultTokenService,
} from '../provider-oauth/provider-token-revoke-service.js';
import { createApiTestConfig } from './api-test-config.js';

const now = new Date('2026-05-11T09:00:00.000Z');
const userId = '11111111-1111-4111-8111-111111111111';
const userConnectionId = '44444444-4444-4444-8444-444444444444';

describe('ProviderTokenRevokeService', () => {
  it('revokes refresh token when provider revocation endpoint is configured', async () => {
    const harness = createHarness();
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: true,
      rawToken: 'provider-refresh-token',
      tokenType: 'refresh_token',
      vaultTokenId: 'refresh-vault-token-id',
      scopes: ['products.read'],
      expiresAt: null,
    });

    const result = await harness.service.revokeForDisconnect(createInput());

    expect(result).toEqual({ status: 'completed' });
    expect(harness.oauthClient.revokeToken).toHaveBeenCalledWith({
      revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
      clientId: 'swiggy-client-id',
      clientSecret: 'swiggy-client-secret',
      token: 'provider-refresh-token',
      tokenTypeHint: 'refresh_token',
      timeoutMs: 5000,
    });
    expect(harness.auditEvents).toEqual([
      expect.objectContaining({
        eventType: 'provider.token_revoke_started',
        decision: 'allow',
        reason: 'provider_token_revoke_started',
        metadata: expect.objectContaining({
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          revokeTarget: 'refresh',
        }),
      }),
      expect.objectContaining({
        eventType: 'provider.token_revoke_completed',
        decision: 'allow',
        reason: 'provider_token_revoke_completed',
        metadata: expect.objectContaining({
          providerRevokeStatus: 'completed',
        }),
      }),
    ]);
    expect(JSON.stringify(harness.auditEvents)).not.toMatch(
      /provider-refresh-token|refresh-vault-token-id|swiggy-client-secret/iu,
    );
  });

  it('falls back to access token when refresh token is unavailable', async () => {
    const harness = createHarness();
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: false,
      reason: 'missing_provider_token',
    });
    harness.vaultTokenService.readAccessToken.mockResolvedValueOnce({
      available: true,
      rawToken: 'provider-access-token',
      tokenType: 'access_token',
      scopes: ['products.read'],
      expiresAt: new Date('2026-05-11T10:00:00.000Z'),
    });

    const result = await harness.service.revokeForDisconnect(createInput());

    expect(result).toEqual({ status: 'completed' });
    expect(harness.oauthClient.revokeToken).toHaveBeenCalledWith(
      expect.objectContaining({
        token: 'provider-access-token',
        tokenTypeHint: 'access_token',
      }),
    );
    expect(JSON.stringify(harness.auditEvents)).not.toMatch(/provider-access-token/iu);
  });

  it('returns not_configured without reading local vault when revocation endpoint is absent', async () => {
    const harness = createHarness({
      providerOAuth: {
        configs: {
          'provider-auth-config:swiggy': {
            clientId: 'swiggy-client-id',
            clientSecret: 'swiggy-client-secret',
            authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
            tokenUrl: 'https://auth.swiggy.example/oauth/token',
            revocationUrl: null,
            scopes: ['products.read'],
          },
        },
      },
    });

    const result = await harness.service.revokeForDisconnect(createInput());

    expect(result).toEqual({ status: 'not_configured' });
    expect(harness.vaultTokenService.readRefreshToken).not.toHaveBeenCalled();
    expect(harness.vaultTokenService.readAccessToken).not.toHaveBeenCalled();
    expect(harness.oauthClient.revokeToken).not.toHaveBeenCalled();
    expect(harness.auditEvents).toEqual([]);
  });

  it('records provider revoke failure safely and returns failed without throwing', async () => {
    const harness = createHarness();
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: true,
      rawToken: 'provider-refresh-token',
      tokenType: 'refresh_token',
      vaultTokenId: 'refresh-vault-token-id',
      scopes: ['products.read'],
      expiresAt: null,
    });
    harness.oauthClient.revokeToken.mockRejectedValueOnce(
      new Error('upstream leaked provider-refresh-token and swiggy-client-secret'),
    );

    const result = await harness.service.revokeForDisconnect(createInput());

    expect(result).toEqual({ status: 'failed' });
    expect(harness.auditEvents).toContainEqual(
      expect.objectContaining({
        eventType: 'provider.token_revoke_failed',
        decision: 'error',
        reason: 'provider_token_revoke_failed',
        metadata: expect.objectContaining({
          providerRevokeStatus: 'failed',
          failureStage: 'upstream_revoke',
        }),
      }),
    );
    expect(JSON.stringify({ result, auditEvents: harness.auditEvents })).not.toMatch(
      /provider-refresh-token|refresh-vault-token-id|swiggy-client-secret/iu,
    );
  });
});
```

Add helper functions in the same test file:

```ts
interface Harness {
  readonly service: ProviderTokenRevokeService;
  readonly auditEvents: AuditEvent[];
  readonly vaultTokenService: {
    readonly readRefreshToken: Mock;
    readonly readAccessToken: Mock;
  };
  readonly oauthClient: ProviderOAuthClient & {
    readonly revokeToken: Mock;
  };
}

function createHarness(configOverrides: Partial<PineConfig> = {}): Harness {
  const config = createApiTestConfig({
    ...configOverrides,
    providerOAuth: {
      configs: {
        'provider-auth-config:swiggy': {
          clientId: 'swiggy-client-id',
          clientSecret: 'swiggy-client-secret',
          authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
          tokenUrl: 'https://auth.swiggy.example/oauth/token',
          revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
          scopes: ['products.read'],
        },
      },
      ...configOverrides.providerOAuth,
    },
  });
  const auditWriter = createAuditWriter();
  const vaultTokenService = {
    readRefreshToken: vi.fn<ProviderTokenRevokeVaultTokenService['readRefreshToken']>(),
    readAccessToken: vi.fn<ProviderTokenRevokeVaultTokenService['readAccessToken']>(),
  };
  const oauthClient = {
    exchangeCode: vi.fn(),
    refreshToken: vi.fn(),
    revokeToken: vi.fn(() => Promise.resolve({ revoked: true })),
  };
  const configResolver: ProviderOAuthConfigResolver & { readonly resolve: Mock } = {
    resolve: vi.fn((authConfigRef: string) => config.providerOAuth.configs[authConfigRef] ?? null),
  };

  return {
    service: new ProviderTokenRevokeService({
      config,
      configResolver,
      oauthClient,
      vaultTokenService,
      auditWriter,
    }),
    auditEvents: auditWriter.events,
    vaultTokenService,
    oauthClient,
  };
}

function createInput() {
  return {
    requestId: 'request-1',
    environment: 'local' as const,
    actorUserId: userId,
    userConnection: createConnection(),
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    authBoundary: 'mcp_server' as const,
    authConfigRef: 'provider-auth-config:swiggy',
  };
}

function createConnection(): UserConnection {
  return {
    id: userConnectionId,
    userId,
    providerId: '22222222-2222-4222-8222-222222222222',
    mcpServerId: '33333333-3333-4333-8333-333333333333',
    authBoundary: 'mcp_server',
    environment: 'local',
    externalAccountRef: 'swiggy-user-ref',
    status: 'active',
    scopes: ['products.read'],
    connectedAt: now,
    createdAt: now,
    updatedAt: now,
    revokedAt: null,
  };
}

function createAuditWriter(): AuditEventWriter & { readonly events: AuditEvent[] } {
  const events: AuditEvent[] = [];
  return {
    events,
    write: vi.fn((event) => {
      events.push(auditEventSchema.parse(event));
      return Promise.resolve();
    }),
  };
}
```

- [ ] **Step 2: Run new service test and verify expected failure**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/provider-token-revoke-service.test.ts
```

Expected: fails because `provider-token-revoke-service.ts` does not exist.

- [ ] **Step 3: Implement provider token revoke service**

Create `apps/api/src/provider-oauth/provider-token-revoke-service.ts`:

```ts
import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type { UserConnection } from '@pine-connect/connections';
import type {
  ReadVaultAccessTokenInput,
  ReadVaultAccessTokenResult,
  ReadVaultRefreshTokenInput,
  ReadVaultRefreshTokenResult,
} from '@pine-connect/vault';
import type { ProviderOAuthClient } from './provider-oauth-client.js';
import type { ProviderOAuthConfigResolver } from './provider-oauth-config.js';

export interface RevokeProviderTokensForDisconnectInput {
  readonly requestId: string;
  readonly environment: PineConfig['environment'];
  readonly actorUserId: string;
  readonly userConnection: UserConnection;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly authBoundary: UserConnection['authBoundary'];
  readonly authConfigRef: string | null;
}

export type ProviderRevokeStatus =
  | 'not_configured'
  | 'completed'
  | 'failed'
  | 'skipped_no_credential';

export interface RevokeProviderTokensForDisconnectResult {
  readonly status: ProviderRevokeStatus;
}

export interface ProviderTokenRevokeVaultTokenService {
  readRefreshToken(input: ReadVaultRefreshTokenInput): Promise<ReadVaultRefreshTokenResult>;
  readAccessToken(input: ReadVaultAccessTokenInput): Promise<ReadVaultAccessTokenResult>;
}

export interface ProviderTokenRevokeServiceOptions {
  readonly config: PineConfig;
  readonly configResolver: ProviderOAuthConfigResolver;
  readonly oauthClient: ProviderOAuthClient;
  readonly vaultTokenService: ProviderTokenRevokeVaultTokenService;
  readonly auditWriter: AuditEventWriter;
}

export class ProviderTokenRevokeService {
  constructor(private readonly options: ProviderTokenRevokeServiceOptions) {}

  async revokeForDisconnect(
    input: RevokeProviderTokensForDisconnectInput,
  ): Promise<RevokeProviderTokensForDisconnectResult> {
    const providerConfig =
      input.authConfigRef === null ? null : this.options.configResolver.resolve(input.authConfigRef);

    if (providerConfig?.revocationUrl === null || providerConfig?.revocationUrl === undefined) {
      return { status: 'not_configured' };
    }

    const target = await this.resolveRevokeTarget(input);
    if (target === null) {
      await this.writeAudit(input, 'provider.token_revoke_failed', 'error', 'provider_token_revoke_failed', {
        providerRevokeStatus: 'skipped_no_credential',
        failureStage: 'local_read',
      });
      return { status: 'skipped_no_credential' };
    }

    await this.writeAudit(input, 'provider.token_revoke_started', 'allow', 'provider_token_revoke_started', {
      revokeTarget: target.revokeTarget,
    });

    try {
      await this.options.oauthClient.revokeToken({
        revocationUrl: providerConfig.revocationUrl,
        clientId: providerConfig.clientId,
        clientSecret: providerConfig.clientSecret,
        token: target.rawToken,
        tokenTypeHint: target.tokenTypeHint,
        timeoutMs: this.options.config.provider.callTimeoutMs,
      });
      await this.writeAudit(
        input,
        'provider.token_revoke_completed',
        'allow',
        'provider_token_revoke_completed',
        {
          revokeTarget: target.revokeTarget,
          providerRevokeStatus: 'completed',
        },
      );
      return { status: 'completed' };
    } catch {
      await this.writeAudit(input, 'provider.token_revoke_failed', 'error', 'provider_token_revoke_failed', {
        revokeTarget: target.revokeTarget,
        providerRevokeStatus: 'failed',
        failureStage: 'upstream_revoke',
      });
      return { status: 'failed' };
    }
  }

  private async resolveRevokeTarget(input: RevokeProviderTokensForDisconnectInput): Promise<
    | {
        readonly rawToken: string;
        readonly tokenTypeHint: 'access_token' | 'refresh_token';
        readonly revokeTarget: 'access' | 'refresh';
      }
    | null
  > {
    const refresh = await this.options.vaultTokenService.readRefreshToken({
      requestId: input.requestId,
      environment: input.environment,
      actorUserId: input.actorUserId,
      userConnectionId: input.userConnection.id,
    });
    if (refresh.available) {
      return {
        rawToken: refresh.rawToken,
        tokenTypeHint: 'refresh_token',
        revokeTarget: 'refresh',
      };
    }

    const access = await this.options.vaultTokenService.readAccessToken({
      requestId: input.requestId,
      environment: input.environment,
      actorUserId: input.actorUserId,
      userConnectionId: input.userConnection.id,
    });
    if (access.available) {
      return {
        rawToken: access.rawToken,
        tokenTypeHint: 'access_token',
        revokeTarget: 'access',
      };
    }

    return null;
  }

  private async writeAudit(
    input: RevokeProviderTokensForDisconnectInput,
    eventType: string,
    decision: 'allow' | 'error',
    reason: string,
    metadata: Record<string, string>,
  ): Promise<void> {
    await this.options.auditWriter.write({
      eventType,
      actorUserId: input.actorUserId,
      targetType: 'user_connection',
      targetId: input.userConnection.id,
      requestId: input.requestId,
      environment: input.environment,
      decision,
      reason,
      metadata: {
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        authBoundary: input.authBoundary,
        ...metadata,
      },
    });
  }
}
```

- [ ] **Step 4: Run service tests and verify pass**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/provider-token-revoke-service.test.ts
```

Expected: tests pass and audit schema rejects no metadata keys.

- [ ] **Step 5: Commit Task 5**

```bash
git add apps/api/src/provider-oauth/provider-token-revoke-service.ts apps/api/src/__tests__/provider-token-revoke-service.test.ts
git commit -m "feat: add provider token revoke service"
```

## Task 6: Harden Disconnect Route Ordering

Security critical: yes. User disconnect must best-effort revoke upstream provider credentials, tombstone local vault material, and avoid claiming success when local tombstone fails.

**Files:**

- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/connections/connector-connection-route.ts`
- Modify: `apps/api/src/__tests__/connector-connection-route.test.ts`

- [ ] **Step 1: Add failing route tests**

In `apps/api/src/__tests__/connector-connection-route.test.ts`, extend the route service bundle with `providerTokenRevokeService`:

```ts
readonly providerTokenRevokeService: {
  readonly revokeForDisconnect: Mock<ApiServiceBundle['providerTokenRevokeService']['revokeForDisconnect']>;
};
```

Set default mock:

```ts
const providerTokenRevokeService = {
  revokeForDisconnect: vi.fn<ApiServiceBundle['providerTokenRevokeService']['revokeForDisconnect']>(
    () => Promise.resolve({ status: 'not_configured' }),
  ),
};
```

Add tests:

```ts
it('disconnect attempts configured provider revoke before local vault tombstone and connection revoke', async () => {
  const services = createServices({
    connection: createConnection(),
    registry: {
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
    },
  });
  services.providerTokenRevokeService.revokeForDisconnect.mockResolvedValueOnce({
    status: 'completed',
  });
  const app = await buildApiApp(config, {
    serviceFactory: () => services,
  });

  const response = await app.inject({
    method: 'POST',
    url: '/connectors/local_test/echo/disconnect',
    headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
  });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    connected: false,
    status: 'revoked_by_user',
    providerRevokeStatus: 'completed',
  });
  expect(services.providerTokenRevokeService.revokeForDisconnect).toHaveBeenCalledWith(
    expect.objectContaining({
      actorUserId: userId,
      userConnection: expect.objectContaining({ id: connectionId }),
      providerSlug: 'local_test',
      mcpServerSlug: 'echo',
      authBoundary: 'mcp_server',
      authConfigRef: 'provider-auth-config:swiggy',
    }),
  );
  expect(services.providerTokenRevokeService.revokeForDisconnect.mock.invocationCallOrder[0]).toBeLessThan(
    services.vaultTokenService.revokeTokensForConnection.mock.invocationCallOrder[0] ?? 0,
  );
  expect(services.vaultTokenService.revokeTokensForConnection.mock.invocationCallOrder[0]).toBeLessThan(
    services.connectionService.disconnect.mock.invocationCallOrder[0] ?? 0,
  );
  expectNoSensitiveFields(response.json());
  await app.close();
});

it('disconnect continues local vault tombstone when provider revoke fails safely', async () => {
  const services = createServices({
    connection: createConnection(),
    registry: {
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
    },
  });
  services.providerTokenRevokeService.revokeForDisconnect.mockResolvedValueOnce({
    status: 'failed',
  });
  const app = await buildApiApp(config, {
    serviceFactory: () => services,
  });

  const response = await app.inject({
    method: 'POST',
    url: '/connectors/local_test/echo/disconnect',
    headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
  });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    connected: false,
    status: 'revoked_by_user',
    providerRevokeStatus: 'failed',
  });
  expect(services.vaultTokenService.revokeTokensForConnection).toHaveBeenCalledWith(
    expect.objectContaining({ userConnectionId: connectionId }),
  );
  expect(services.connectionService.disconnect).toHaveBeenCalled();
  expectNoSensitiveFields(response.json());
  await app.close();
});

it('disconnect returns failure and does not revoke connection when local vault tombstone fails', async () => {
  const services = createServices({ connection: createConnection() });
  services.vaultTokenService.revokeTokensForConnection.mockRejectedValueOnce(
    new Error('database failure with ciphertext local:v1:secret'),
  );
  const app = await buildApiApp(config, {
    serviceFactory: () => services,
  });

  const response = await app.inject({
    method: 'POST',
    url: '/connectors/local_test/echo/disconnect',
    headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
  });

  expect(response.statusCode).toBe(503);
  expect(response.json()).toEqual({
    error: 'connection_service_unavailable',
    message: 'Pine Connect could not update connector connection state. Try again shortly.',
  });
  expect(services.connectionService.disconnect).not.toHaveBeenCalled();
  expect(JSON.stringify(response.json())).not.toMatch(/ciphertext|local:v1:secret/iu);
  await app.close();
});
```

Update the existing disconnect test expected response to include:

```ts
providerRevokeStatus: 'not_configured',
```

- [ ] **Step 2: Run route test and verify expected failure**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/connector-connection-route.test.ts
```

Expected: fails because `providerTokenRevokeService` is not wired and disconnect ordering is still connection first, vault second.

- [ ] **Step 3: Wire provider token revoke service in API factory**

In `apps/api/src/runtime/api-service-factory.ts`:

Add import:

```ts
import { ProviderTokenRevokeService } from '../provider-oauth/provider-token-revoke-service.js';
```

Add service surface:

```ts
export type ApiProviderTokenRevokeService = Pick<
  ProviderTokenRevokeService,
  'revokeForDisconnect'
>;
```

Add to `ApiServiceBundle`:

```ts
readonly providerTokenRevokeService: ApiProviderTokenRevokeService;
```

Instantiate:

```ts
const providerOAuthClient = new FetchProviderOAuthClient();
const providerTokenRevokeService = new ProviderTokenRevokeService({
  config,
  configResolver: new PineConfigProviderOAuthConfigResolver(config),
  oauthClient: providerOAuthClient,
  vaultTokenService,
  auditWriter,
});
```

Use `providerOAuthClient` for `ProviderOAuthService` and `ProviderTokenRefreshService` as well if this reduces duplicate clients without adding shared state. Otherwise create separate `FetchProviderOAuthClient()` instances; both are stateless.

Return `providerTokenRevokeService` in the bundle.

- [ ] **Step 4: Update disconnect route dependencies and ordering**

In `apps/api/src/connections/connector-connection-route.ts`, update:

```ts
type ConnectorConnectionRouteServices = Pick<
  ApiServiceBundle,
  | 'authService'
  | 'registryRepository'
  | 'connectionService'
  | 'vaultTokenService'
  | 'providerTokenRevokeService'
>;
```

Replace disconnect body order after `status.connection` exists:

```ts
const providerRevoke = await services.providerTokenRevokeService.revokeForDisconnect({
  requestId: request.id,
  environment: config.environment,
  actorUserId: currentUser.user.id,
  userConnection: status.connection,
  providerSlug: context.params.providerSlug,
  mcpServerSlug: context.params.mcpServerSlug,
  authBoundary: context.connector.server.authBoundary,
  authConfigRef: context.connector.activeEndpoint.authConfigRef,
});

await services.vaultTokenService.revokeTokensForConnection({
  requestId: request.id,
  environment: config.environment,
  actorUserId: currentUser.user.id,
  userConnectionId: status.connection.id,
});

const result = await services.connectionService.disconnect({
  requestId: request.id,
  environment: config.environment,
  actorUserId: currentUser.user.id,
  userConnectionId: status.connection.id,
  providerSlug: context.params.providerSlug,
  mcpServerSlug: context.params.mcpServerSlug,
});

return reply.send({
  connected: false,
  status: result.connection.status,
  providerRevokeStatus: providerRevoke.status,
});
```

This order means:

- Upstream provider revoke is best-effort and safe to fail.
- Local vault tombstone must succeed before claiming disconnect success.
- Connection revoke happens only after local token material is invalidated.

- [ ] **Step 5: Run route tests and verify pass**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/connector-connection-route.test.ts
```

Expected: route tests pass, disconnect response contains only safe status enums, and vault failure does not return a clean disconnect response.

- [ ] **Step 6: Commit Task 6**

```bash
git add apps/api/src/runtime/api-service-factory.ts apps/api/src/connections/connector-connection-route.ts apps/api/src/__tests__/connector-connection-route.test.ts
git commit -m "feat: harden connector disconnect credential lifecycle"
```

## Task 7: Focused Integration Verification And Tracker Check

Security critical: yes. This task verifies Slice 29 acceptance criteria and documents plan tracking without marking implementation complete.

**Files:**

- Verify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`

- [ ] **Step 1: Run focused package tests**

Run:

```bash
pnpm --filter @pine-connect/vault test -- src/__tests__/vault-token-service.test.ts
RUN_DB_TESTS=true DATABASE_URL=postgres://pine:pinedev@localhost:5432/pine_connect_slice29 pnpm --filter @pine-connect/db test -- src/__tests__/vault-token-repository.test.ts
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/api test -- src/__tests__/provider-token-refresh-service.test.ts src/__tests__/provider-oauth-client.test.ts src/__tests__/provider-token-revoke-service.test.ts src/__tests__/connector-connection-route.test.ts
```

Expected: all focused tests pass.

- [ ] **Step 2: Run changed-scope typecheck and lint**

Run:

```bash
pnpm --filter @pine-connect/vault typecheck
pnpm --filter @pine-connect/db typecheck
pnpm --filter @pine-connect/config typecheck
pnpm --filter @pine-connect/api typecheck
pnpm exec eslint packages/vault/src/vault-ports.ts packages/vault/src/vault-token-service.ts packages/vault/src/__tests__/vault-token-service.test.ts
pnpm exec eslint packages/db/src/vault/kysely-vault-token-repository.ts packages/db/src/__tests__/vault-token-repository.test.ts
pnpm exec eslint packages/config/src/config-schema.ts packages/config/src/__tests__/config-schema.test.ts
pnpm exec eslint apps/api/src/provider-oauth/provider-token-refresh-service.ts apps/api/src/provider-oauth/provider-oauth-client.ts apps/api/src/provider-oauth/provider-token-revoke-service.ts apps/api/src/runtime/api-service-factory.ts apps/api/src/connections/connector-connection-route.ts apps/api/src/__tests__/provider-token-refresh-service.test.ts apps/api/src/__tests__/provider-oauth-client.test.ts apps/api/src/__tests__/provider-token-revoke-service.test.ts apps/api/src/__tests__/connector-connection-route.test.ts
```

Expected: changed-scope typecheck and lint are clean.

If repo-wide `pnpm lint` has pre-existing failures outside changed files, record the failing files and keep the changed-scope lint commands clean.

- [ ] **Step 3: Run root verification**

Run:

```bash
pnpm typecheck
git diff --check
```

Expected: root typecheck passes and `git diff --check` reports no whitespace errors.

Run root tests if runtime allows:

```bash
pnpm test
```

Expected: tests pass. If this is too slow for the execution window, record that focused package tests and root typecheck passed, and state residual risk from not running full root tests.

- [ ] **Step 4: Verify phase tracker plan-created line only**

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, confirm this checklist item exists near the Slice 28 Phase 3 tracker items:

```md
- [x] Create Slice 29 Token Rotation, Revoke, And Disconnect Hardening implementation plan.
```

Do not add or check an implementation-complete item for Slice 29 until code is implemented and verified.

- [ ] **Step 5: Commit Task 7 if implementation verification changed documentation**

```bash
git add docs/product/2026-05-05-pine-connect-phase-tracker.md
git commit -m "docs: track slice 29 verification"
```

Expected: no commit is needed if the tracker already has the Slice 29 plan-created line and implementation did not update documentation.

## Acceptance Criteria Mapping

- Refresh responses can replace access and refresh tokens atomically.
  - Covered by Task 1 repository transaction and Task 3 refresh-service integration.
- Previous refresh token versions are not retained after successful rotation unless an explicit encrypted grace policy exists.
  - Covered by Task 1 rotation test revoking the old refresh row when a replacement refresh token is supplied.
- Exhausted refresh failures mark the connection reconnect-required.
  - Existing behavior remains covered; Task 3 adds rotation-conflict reconnect-required coverage.
- Refresh failures write masked audit events.
  - Existing refresh failure tests remain; Task 3 adds masked conflict audit with `failureStage: 'vault_rotation_conflict'`.
- User disconnect can revoke provider tokens when a provider revocation endpoint exists.
  - Covered by Tasks 4, 5, and 6.
- User disconnect deletes or tombstones vault token material after best-effort provider revoke.
  - Covered by Task 6 ordering test: provider revoke attempt, vault tombstone, connection revoke.
- Admin disable and emergency kill switch do not delete user tokens by default; they block runtime use only.
  - Explicitly out of scope for Slice 29 and left unchanged for Slice 31.
- Deletion/revoke events are audit-recorded without token values.
  - Existing `connection.disconnected` and `vault.tokens_revoked` remain; Task 5 adds `provider.token_revoke_started`, `provider.token_revoke_completed`, and `provider.token_revoke_failed` with safe metadata.
- Verification: refresh rotation replaces stale refresh token material atomically.
  - Covered by DB and API refresh tests.
- Verification: disconnect removes or invalidates provider credentials.
  - Covered by route tests for upstream best-effort revoke plus local vault tombstone.
- Verification: revoke failures are recorded safely without exposing tokens.
  - Covered by OAuth client, provider revoke service, and disconnect route tests.
- Verification: existing reconnect-required behavior still works.
  - Covered by existing provider refresh tests plus Task 3 conflict coverage.

## Audit And Observability Compliance

Audit eligibility: applicable. Slice 29 touches provider token refresh, rotation, revoke, deletion/tombstone, and user connection state.

Audit compliance requirements:

- Keep existing `provider.token_refresh_started`, `provider.token_refresh_completed`, and `provider.token_refresh_failed`.
- Add `provider.token_revoke_started`, `provider.token_revoke_completed`, and `provider.token_revoke_failed`.
- Keep existing `connection.disconnected` and `vault.tokens_revoked`.
- Add `vault.tokens_rotated_after_refresh`.
- Every audit event includes request ID, actor user ID, target resource ID, environment, decision, reason, and safe provider/MCP metadata when relevant.
- Tests must serialize audit events and assert absence of raw provider tokens, refresh tokens, client secrets, ciphertext, auth config refs that include secrets, and provider response bodies.

Observability eligibility: applicable. Slice 29 touches external provider calls, token refresh, error handling, and disconnect lifecycle.

Observability compliance requirements:

- OAuth client errors remain generic and redacted.
- Provider revoke service returns safe status enums instead of throwing provider details for upstream failures.
- Disconnect route returns safe 503 on local vault tombstone failure.
- No logs or thrown errors may include raw token values, client secrets, ciphertext, or provider response bodies.
- Existing request IDs flow through audit events and service calls.

## Final Verification Commands

Run these before claiming Slice 29 implementation complete:

```bash
pnpm --filter @pine-connect/vault test -- src/__tests__/vault-token-service.test.ts
RUN_DB_TESTS=true DATABASE_URL=postgres://pine:pinedev@localhost:5432/pine_connect_slice29 pnpm --filter @pine-connect/db test -- src/__tests__/vault-token-repository.test.ts
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/api test -- src/__tests__/provider-token-refresh-service.test.ts src/__tests__/provider-oauth-client.test.ts src/__tests__/provider-token-revoke-service.test.ts src/__tests__/connector-connection-route.test.ts
pnpm --filter @pine-connect/vault typecheck
pnpm --filter @pine-connect/db typecheck
pnpm --filter @pine-connect/config typecheck
pnpm --filter @pine-connect/api typecheck
pnpm exec eslint packages/vault/src/vault-ports.ts packages/vault/src/vault-token-service.ts packages/vault/src/__tests__/vault-token-service.test.ts
pnpm exec eslint packages/db/src/vault/kysely-vault-token-repository.ts packages/db/src/__tests__/vault-token-repository.test.ts
pnpm exec eslint packages/config/src/config-schema.ts packages/config/src/__tests__/config-schema.test.ts
pnpm exec eslint apps/api/src/provider-oauth/provider-token-refresh-service.ts apps/api/src/provider-oauth/provider-oauth-client.ts apps/api/src/provider-oauth/provider-token-revoke-service.ts apps/api/src/runtime/api-service-factory.ts apps/api/src/connections/connector-connection-route.ts apps/api/src/__tests__/provider-token-refresh-service.test.ts apps/api/src/__tests__/provider-oauth-client.test.ts apps/api/src/__tests__/provider-token-revoke-service.test.ts apps/api/src/__tests__/connector-connection-route.test.ts
pnpm typecheck
git diff --check
```

Run if time permits:

```bash
pnpm test
pnpm lint
```

Known verification note: repo-wide lint may have pre-existing failures outside Slice 29 changed files. Changed-scope lint must be clean before completion.

## Completion Report Requirements

Use this report shape after implementation:

- `Status:` one of `DONE`, `DONE_WITH_CONCERNS`, `BLOCKED`, or `NEEDS_CONTEXT`.
- `Files changed:` list every changed file path.
- `Behavior implemented:` list the completed Slice 29 behaviors.
- `Verification:` list each command run and its pass/fail result.
- `Audit eligibility:` `applicable`.
- `Audit compliance:` `passed` only when all required masked audit tests and checks pass.
- `Observability eligibility:` `applicable`.
- `Observability compliance:` `passed` only when safe external-call and failure behavior is verified.
- `Working tree:` state whether it is clean or list remaining changed files.
- `Residual risk:` state `none` or list concise risks from skipped verification, pre-existing failures, or environment limits.
