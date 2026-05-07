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
      ciphertext: 'local:v1:YWNjZXNz:bm9uY2U:Y2lwaGVydGV4dA',
      keyVersion: 'local-test-v1',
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
      .select(['ciphertext', 'key_version', 'scopes', 'rotated_at'])
      .where('id', '=', stored.id)
      .executeTakeFirstOrThrow();
    const found = await vaultRepository.findCurrentToken({
      userConnectionId: connection.id,
      tokenType: 'access_token',
    });

    expect(row).toEqual({
      ciphertext: encryptedToken.ciphertext,
      key_version: encryptedToken.keyVersion,
      scopes: ['orders.read', 'profile.read'],
      rotated_at: rotatedAt,
    });
    expect(stored.scopes).toEqual(['orders.read', 'profile.read']);
    expect(stored.rotatedAt).toEqual(rotatedAt);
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
      ciphertext: 'local:v1:YWNjZXNz:bm9uY2U:Y2lwaGVydGV4dA',
      keyVersion: 'local-test-v1',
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
