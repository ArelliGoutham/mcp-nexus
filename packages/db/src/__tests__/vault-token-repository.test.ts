import type { Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyAuthRepository } from '../auth/kysely-auth-repository.js';
import { KyselyRegistryRepository } from '../registry/kysely-registry-repository.js';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import type { PineDatabase } from '../database.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyVaultTokenRepository', () => {
  let db: Kysely<PineDatabase>;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearVaultTables(db);
  });

  afterEach(async () => {
    await clearVaultTables(db);
    await db.destroy();
  });

  it('persists ciphertext and never returns plaintext token material', async () => {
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
      externalAccountRef: 'vault-account-1',
      status: 'active',
      scopes: ['orders.read'],
      connectedAt: new Date('2026-05-07T00:00:00.000Z'),
    });
    const plaintext = 'plain-access-token-secret';
    const rotatedAt = new Date('2026-05-07T00:30:00.000Z');
    const encryptedToken = {
      ciphertext: 'kms:v1:ZmFrZQ:bm9uY2U:Y2lwaGVydGV4dA',
      keyId: 'fake-local-key',
      keyVersion: 'fake-v1',
      algorithm: 'FAKE-KMS-AES-256-GCM',
    };

    const stored = await vaultRepository.storeEncryptedToken({
      userConnectionId: connection.id,
      tokenType: 'access_token',
      encryptedToken,
      scopes: ['orders.read', 'profile.read'],
      expiresAt: new Date('2026-05-07T01:00:00.000Z'),
      rotatedAt,
      createdAt: new Date('2026-05-07T00:00:00.000Z'),
    });
    const row = await db
      .selectFrom('vault_tokens')
      .select([
        'ciphertext',
        'key_id',
        'key_version',
        'encryption_algorithm',
        'scopes',
        'rotated_at',
      ])
      .where('id', '=', stored.id)
      .executeTakeFirstOrThrow();
    const found = await vaultRepository.findCurrentToken({
      userConnectionId: connection.id,
      tokenType: 'access_token',
    });

    expect(row).toEqual({
      ciphertext: encryptedToken.ciphertext,
      key_id: encryptedToken.keyId,
      key_version: encryptedToken.keyVersion,
      encryption_algorithm: encryptedToken.algorithm,
      scopes: ['orders.read', 'profile.read'],
      rotated_at: rotatedAt,
    });
    expect(stored.scopes).toEqual(['orders.read', 'profile.read']);
    expect(stored.rotatedAt).toEqual(rotatedAt);
    expect(stored.encryptedToken).toEqual(encryptedToken);
    expect(found?.encryptedToken).toEqual(encryptedToken);
    expect(found).toEqual(stored);
    expect(JSON.stringify(stored)).not.toContain(plaintext);
    expect(JSON.stringify(found)).not.toContain(plaintext);
    expect(stored).not.toHaveProperty('plaintext');
    expect(found).not.toHaveProperty('plaintext');
  });

  it('does not return current tokens after connection token revocation', async () => {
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
      externalAccountRef: 'vault-account-1',
      status: 'active',
      scopes: ['orders.read'],
      connectedAt: new Date('2026-05-07T00:00:00.000Z'),
    });
    const encryptedToken = {
      ciphertext: 'kms:v1:ZmFrZQ:bm9uY2U:Y2lwaGVydGV4dA',
      keyId: 'fake-local-key',
      keyVersion: 'fake-v1',
      algorithm: 'FAKE-KMS-AES-256-GCM',
    };

    await vaultRepository.storeEncryptedToken({
      userConnectionId: connection.id,
      tokenType: 'access_token',
      encryptedToken,
      scopes: ['orders.read'],
      expiresAt: null,
      createdAt: new Date('2026-05-07T00:00:00.000Z'),
    });

    const revokedCount = await vaultRepository.revokeTokensForConnection({
      userConnectionId: connection.id,
      revokedAt: new Date('2026-05-07T01:00:00.000Z'),
    });
    const found = await vaultRepository.findCurrentToken({
      userConnectionId: connection.id,
      tokenType: 'access_token',
    });

    expect(revokedCount).toBe(1);
    expect(found).toBeNull();
  });

  it('returns the newest unrevoked rotated token after storing a replacement', async () => {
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
      externalAccountRef: 'vault-account-1',
      status: 'active',
      scopes: ['orders.read'],
      connectedAt: new Date('2026-05-07T00:00:00.000Z'),
    });
    const firstStored = await vaultRepository.storeEncryptedToken({
      userConnectionId: connection.id,
      tokenType: 'access_token',
      encryptedToken: {
        ciphertext: 'kms:v1:ZmFrZTE:bm9uY2Ux:Y2lwaGVydGV4dDE',
        keyId: 'fake-local-key',
        keyVersion: 'fake-v1',
        algorithm: 'FAKE-KMS-AES-256-GCM',
      },
      scopes: ['orders.read'],
      expiresAt: new Date('2026-05-07T01:00:00.000Z'),
      createdAt: new Date('2026-05-07T00:00:00.000Z'),
    });
    const rotatedAt = new Date('2026-05-07T00:30:00.000Z');
    const replacementStored = await vaultRepository.storeEncryptedToken({
      userConnectionId: connection.id,
      tokenType: 'access_token',
      encryptedToken: {
        ciphertext: 'kms:v1:ZmFrZTI:bm9uY2Uy:Y2lwaGVydGV4dDI',
        keyId: 'fake-local-key',
        keyVersion: 'fake-v2',
        algorithm: 'FAKE-KMS-AES-256-GCM',
      },
      scopes: ['orders.read', 'inventory.read'],
      expiresAt: new Date('2026-05-07T02:00:00.000Z'),
      rotatedAt,
      createdAt: new Date('2026-05-07T00:30:00.000Z'),
    });

    const found = await vaultRepository.findCurrentToken({
      userConnectionId: connection.id,
      tokenType: 'access_token',
    });
    const rows = await db
      .selectFrom('vault_tokens')
      .select(['id', 'revoked_at'])
      .where('user_connection_id', '=', connection.id)
      .where('token_type', '=', 'access_token')
      .orderBy('created_at', 'asc')
      .execute();

    expect(found).toEqual(replacementStored);
    expect(found?.rotatedAt).toEqual(rotatedAt);
    expect(found?.encryptedToken).toEqual({
      ciphertext: 'kms:v1:ZmFrZTI:bm9uY2Uy:Y2lwaGVydGV4dDI',
      keyId: 'fake-local-key',
      keyVersion: 'fake-v2',
      algorithm: 'FAKE-KMS-AES-256-GCM',
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]?.id).toBe(firstStored.id);
    expect(rows[0]?.revoked_at).toBeInstanceOf(Date);
    expect(rows[1]).toEqual({ id: replacementStored.id, revoked_at: null });
  });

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
    expect(
      await vaultRepository.findCurrentToken({
        userConnectionId: connection.id,
        tokenType: 'refresh_token',
      }),
    ).toEqual(currentRefresh);

    const oldAccessRow = await db
      .selectFrom('vault_tokens')
      .select(['revoked_at'])
      .where('id', '=', oldAccess.id)
      .executeTakeFirstOrThrow();
    expect(oldAccessRow.revoked_at).toBeInstanceOf(Date);
  });

  it('plans re-encryption for non-revoked stale tokens without exposing token material', async () => {
    const { KyselyConnectionRepository } = await import(
      '../connections/kysely-connection-repository.js'
    );
    const { KyselyVaultTokenRepository } = await import(
      '../vault/kysely-vault-token-repository.js'
    );
    const fixtures = await seedVaultFixtures(db);
    const connectionRepository = new KyselyConnectionRepository(db);
    const vaultRepository = new KyselyVaultTokenRepository(db);
    const staleConnection = await connectionRepository.createConnection({
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: null,
      authBoundary: 'provider',
      environment: 'dev',
      externalAccountRef: 'vault-account-stale',
      status: 'active',
      scopes: ['orders.read'],
      connectedAt: new Date('2026-05-07T00:00:00.000Z'),
    });
    const currentConnection = await connectionRepository.createConnection({
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: null,
      authBoundary: 'provider',
      environment: 'uat',
      externalAccountRef: 'vault-account-current',
      status: 'active',
      scopes: ['orders.read'],
      connectedAt: new Date('2026-05-07T00:00:00.000Z'),
    });
    const revokedConnection = await connectionRepository.createConnection({
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: null,
      authBoundary: 'provider',
      environment: 'prod',
      externalAccountRef: 'vault-account-revoked',
      status: 'active',
      scopes: ['orders.read'],
      connectedAt: new Date('2026-05-07T00:00:00.000Z'),
    });

    await vaultRepository.storeEncryptedToken({
      userConnectionId: staleConnection.id,
      tokenType: 'access_token',
      encryptedToken: {
        ciphertext: 'kms:v1:c3RhbGU:bm9uY2U:Y2lwaGVydGV4dA',
        keyId: 'fake-local-key',
        keyVersion: 'fake-v1',
        algorithm: 'FAKE-KMS-AES-256-GCM',
      },
      scopes: ['orders.read'],
      expiresAt: null,
      createdAt: new Date('2026-05-07T00:00:00.000Z'),
    });
    await vaultRepository.storeEncryptedToken({
      userConnectionId: currentConnection.id,
      tokenType: 'access_token',
      encryptedToken: {
        ciphertext: 'kms:v1:Y3VycmVudA:bm9uY2U:Y2lwaGVydGV4dA',
        keyId: 'fake-local-key',
        keyVersion: 'fake-v2',
        algorithm: 'FAKE-KMS-AES-256-GCM',
      },
      scopes: ['orders.read'],
      expiresAt: null,
      createdAt: new Date('2026-05-07T00:01:00.000Z'),
    });
    await vaultRepository.storeEncryptedToken({
      userConnectionId: revokedConnection.id,
      tokenType: 'access_token',
      encryptedToken: {
        ciphertext: 'kms:v1:cmV2b2tlZA:bm9uY2U:Y2lwaGVydGV4dA',
        keyId: 'retired-key',
        keyVersion: 'retired-v1',
        algorithm: 'FAKE-KMS-AES-256-GCM',
      },
      scopes: ['orders.read'],
      expiresAt: null,
      createdAt: new Date('2026-05-07T00:02:00.000Z'),
    });
    await vaultRepository.revokeTokensForConnection({
      userConnectionId: revokedConnection.id,
      revokedAt: new Date('2026-05-07T00:03:00.000Z'),
    });

    const plan = await vaultRepository.planTokenReencryption({
      currentKeyId: 'fake-local-key',
      currentKeyVersion: 'fake-v2',
    });

    expect(plan).toEqual({
      currentKeyId: 'fake-local-key',
      currentKeyVersion: 'fake-v2',
      staleTokenCount: 1,
      staleConnectionIds: [staleConnection.id],
    });
    expect(JSON.stringify(plan)).not.toMatch(/kms:v1|local:v1|provider-token|ciphertext/u);
  });

  it('counts stale token rows while returning distinct stale connection IDs', async () => {
    const { KyselyConnectionRepository } = await import(
      '../connections/kysely-connection-repository.js'
    );
    const { KyselyVaultTokenRepository } = await import(
      '../vault/kysely-vault-token-repository.js'
    );
    const fixtures = await seedVaultFixtures(db);
    const connectionRepository = new KyselyConnectionRepository(db);
    const vaultRepository = new KyselyVaultTokenRepository(db);
    const staleConnection = await connectionRepository.createConnection({
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: null,
      authBoundary: 'provider',
      environment: 'dev',
      externalAccountRef: 'vault-account-stale-token-counts',
      status: 'active',
      scopes: ['orders.read'],
      connectedAt: new Date('2026-05-07T00:00:00.000Z'),
    });

    await vaultRepository.storeEncryptedToken({
      userConnectionId: staleConnection.id,
      tokenType: 'access_token',
      encryptedToken: {
        ciphertext: 'kms:v1:c3RhbGUtYWNjZXNz:bm9uY2U:Y2lwaGVydGV4dA',
        keyId: 'fake-local-key',
        keyVersion: 'fake-v1',
        algorithm: 'FAKE-KMS-AES-256-GCM',
      },
      scopes: ['orders.read'],
      expiresAt: null,
      createdAt: new Date('2026-05-07T00:00:00.000Z'),
    });
    await vaultRepository.storeEncryptedToken({
      userConnectionId: staleConnection.id,
      tokenType: 'refresh_token',
      encryptedToken: {
        ciphertext: 'kms:v1:c3RhbGUtcmVmcmVzaA:bm9uY2U:Y2lwaGVydGV4dA',
        keyId: 'fake-local-key',
        keyVersion: 'fake-v1',
        algorithm: 'FAKE-KMS-AES-256-GCM',
      },
      scopes: ['orders.read'],
      expiresAt: null,
      createdAt: new Date('2026-05-07T00:01:00.000Z'),
    });

    const plan = await vaultRepository.planTokenReencryption({
      currentKeyId: 'fake-local-key',
      currentKeyVersion: 'fake-v2',
    });

    expect(plan.staleTokenCount).toBe(2);
    expect(plan.staleConnectionIds).toEqual([staleConnection.id]);
  });
});

async function seedVaultFixtures(db: Kysely<PineDatabase>): Promise<{
  readonly userId: string;
  readonly providerId: string;
}> {
  const authRepository = new KyselyAuthRepository(db);
  const registryRepository = new KyselyRegistryRepository(db);
  const user = await authRepository.upsertUser({
    authProvider: 'dev',
    authSubject: 'vault-token-repository-user',
    email: 'vault-token-repository-user@pineconnect.local',
    displayName: 'Vault Token Repository User',
    roles: ['end_user'],
    status: 'active',
  });
  const provider = await registryRepository.upsertProvider({
    slug: 'swiggy_vault_test',
    displayName: 'Swiggy Vault Test',
    description: null,
    status: 'active',
  });
  await registryRepository.upsertMcpServer({
    providerSlug: 'swiggy_vault_test',
    slug: 'instamart',
    displayName: 'Instamart',
    description: null,
    categorySlug: null,
    authBoundary: 'provider',
    status: 'active',
  });

  return { userId: user.id, providerId: provider.id };
}

async function clearVaultTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('vault_tokens').execute();
  await db.deleteFrom('user_connections').execute();
  await db.deleteFrom('user_tool_permissions').execute();
  await db.deleteFrom('mcp_tools').execute();
  await db.deleteFrom('mcp_endpoints').execute();
  await db.deleteFrom('mcp_servers').execute();
  await db.deleteFrom('providers').execute();
  await db.deleteFrom('provider_categories').execute();
  await db.deleteFrom('audit_events').execute();
  await db.deleteFrom('ai_client_connections').execute();
  await db.deleteFrom('pine_sessions').execute();
  await db.deleteFrom('pine_users').execute();
}

function encryptedValue(label: string) {
  return {
    ciphertext: `kms:v1:${Buffer.from(label).toString('base64url')}:bm9uY2U:Y2lwaGVydGV4dA`,
    keyId: 'fake-local-key',
    keyVersion: 'fake-v1',
    algorithm: 'FAKE-KMS-AES-256-GCM',
  };
}
