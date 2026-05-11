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

describe.skipIf(!runDatabaseTests)('KyselyConnectionRepository', () => {
  let db: Kysely<PineDatabase>;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearConnectionTables(db);
  });

  afterEach(async () => {
    await clearConnectionTables(db);
    await db.destroy();
  });

  it('creates, reads, and revokes provider-level and MCP-server-level connections', async () => {
    const { KyselyConnectionRepository } = await import(
      '../connections/kysely-connection-repository.js'
    );
    const fixtures = await seedConnectionFixtures(db);
    const repository = new KyselyConnectionRepository(db);
    const connectedAt = new Date('2026-05-07T00:00:00.000Z');
    const providerConnection = await repository.createConnection({
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: null,
      authBoundary: 'provider',
      environment: 'dev',
      externalAccountRef: 'provider-account-1',
      status: 'active',
      scopes: ['orders.read', 'profile.read'],
      connectedAt,
    });
    const serverConnection = await repository.createConnection({
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: fixtures.serverScopedMcpServerId,
      authBoundary: 'mcp_server',
      environment: 'dev',
      externalAccountRef: 'server-account-1',
      status: 'active',
      scopes: ['dineout.read'],
      connectedAt,
    });

    const foundProvider = await repository.findCurrentConnection({
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: null,
      authBoundary: 'provider',
      environment: 'dev',
    });
    const foundServer = await repository.findCurrentConnection({
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: fixtures.serverScopedMcpServerId,
      authBoundary: 'mcp_server',
      environment: 'dev',
    });
    const revokedAt = new Date('2026-05-07T00:05:00.000Z');
    const revokedProvider = await repository.updateConnectionStatus({
      id: providerConnection.id,
      status: 'revoked_by_user',
      revokedAt,
    });
    const providerAfterRevoke = await repository.findCurrentConnection({
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: null,
      authBoundary: 'provider',
      environment: 'dev',
    });

    expect(providerConnection).toMatchObject({
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: null,
      authBoundary: 'provider',
      environment: 'dev',
      externalAccountRef: 'provider-account-1',
      status: 'active',
      scopes: ['orders.read', 'profile.read'],
      connectedAt,
      revokedAt: null,
    });
    expect(foundProvider).toEqual(providerConnection);
    expect(serverConnection).toMatchObject({
      mcpServerId: fixtures.serverScopedMcpServerId,
      authBoundary: 'mcp_server',
      status: 'active',
      scopes: ['dineout.read'],
    });
    expect(foundServer).toEqual(serverConnection);
    expect(revokedProvider.status).toBe('revoked_by_user');
    expect(revokedProvider.revokedAt).toEqual(revokedAt);
    expect(providerAfterRevoke).toBeNull();
  });

  it('updates tokenless connection details during reconnect without changing the connection id', async () => {
    const { KyselyConnectionRepository } = await import(
      '../connections/kysely-connection-repository.js'
    );
    const fixtures = await seedConnectionFixtures(db);
    const repository = new KyselyConnectionRepository(db);
    const originalConnectedAt = new Date('2026-05-07T00:00:00.000Z');
    const reconnectedAt = new Date('2026-05-07T00:10:00.000Z');
    const existing = await repository.createConnection({
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: fixtures.serverScopedMcpServerId,
      authBoundary: 'mcp_server',
      environment: 'dev',
      externalAccountRef: 'server-account-old',
      status: 'reconnect_required',
      scopes: ['dineout.read'],
      connectedAt: originalConnectedAt,
    });

    const updated = await repository.updateConnectionDetails({
      id: existing.id,
      status: 'active',
      externalAccountRef: 'server-account-new',
      scopes: ['dineout.read', 'inventory.read'],
      connectedAt: reconnectedAt,
      revokedAt: null,
    });

    expect(updated).toMatchObject({
      id: existing.id,
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: fixtures.serverScopedMcpServerId,
      authBoundary: 'mcp_server',
      environment: 'dev',
      externalAccountRef: 'server-account-new',
      status: 'active',
      scopes: ['dineout.read', 'inventory.read'],
      connectedAt: reconnectedAt,
      revokedAt: null,
    });
  });

  it('does not update tokenless connection details when the guarded row is revoked', async () => {
    const { KyselyConnectionRepository } = await import(
      '../connections/kysely-connection-repository.js'
    );
    const fixtures = await seedConnectionFixtures(db);
    const repository = new KyselyConnectionRepository(db);
    const revokedAt = new Date('2026-05-07T00:05:00.000Z');
    const existing = await repository.createConnection({
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: fixtures.serverScopedMcpServerId,
      authBoundary: 'mcp_server',
      environment: 'dev',
      externalAccountRef: 'server-account-old',
      status: 'active',
      scopes: ['dineout.read'],
      connectedAt: new Date('2026-05-07T00:00:00.000Z'),
    });
    await repository.updateConnectionStatus({
      id: existing.id,
      status: 'revoked_by_user',
      revokedAt,
    });

    const updated = await repository.updateConnectionDetailsIfNotRevoked({
      id: existing.id,
      status: 'active',
      scopes: ['dineout.read', 'inventory.read'],
      revokedAt: null,
    });
    const row = await db
      .selectFrom('user_connections')
      .select(['status', 'revoked_at'])
      .where('id', '=', existing.id)
      .executeTakeFirstOrThrow();

    expect(updated).toBeNull();
    expect(row).toEqual({
      status: 'revoked_by_user',
      revoked_at: revokedAt,
    });
  });

  it('does not update connection status when the guarded row is revoked', async () => {
    const { KyselyConnectionRepository } = await import(
      '../connections/kysely-connection-repository.js'
    );
    const fixtures = await seedConnectionFixtures(db);
    const repository = new KyselyConnectionRepository(db);
    const revokedAt = new Date('2026-05-07T00:05:00.000Z');
    const existing = await repository.createConnection({
      userId: fixtures.userId,
      providerId: fixtures.providerId,
      mcpServerId: fixtures.serverScopedMcpServerId,
      authBoundary: 'mcp_server',
      environment: 'dev',
      externalAccountRef: 'server-account-old',
      status: 'active',
      scopes: ['dineout.read'],
      connectedAt: new Date('2026-05-07T00:00:00.000Z'),
    });
    await repository.updateConnectionStatus({
      id: existing.id,
      status: 'revoked_by_user',
      revokedAt,
    });

    const updated = await repository.updateConnectionStatusIfNotRevoked({
      id: existing.id,
      status: 'reconnect_required',
      revokedAt: null,
    });
    const row = await db
      .selectFrom('user_connections')
      .select(['status', 'revoked_at'])
      .where('id', '=', existing.id)
      .executeTakeFirstOrThrow();

    expect(updated).toBeNull();
    expect(row).toEqual({
      status: 'revoked_by_user',
      revoked_at: revokedAt,
    });
  });
});

async function seedConnectionFixtures(db: Kysely<PineDatabase>): Promise<{
  readonly userId: string;
  readonly providerId: string;
  readonly serverScopedMcpServerId: string;
}> {
  const authRepository = new KyselyAuthRepository(db);
  const registryRepository = new KyselyRegistryRepository(db);
  const user = await authRepository.upsertUser({
    authProvider: 'dev',
    authSubject: 'connection-repository-user',
    email: 'connection-repository-user@pineconnect.local',
    displayName: 'Connection Repository User',
    roles: ['end_user'],
    status: 'active',
  });
  const provider = await registryRepository.upsertProvider({
    slug: 'swiggy_connection_test',
    displayName: 'Swiggy Connection Test',
    description: null,
    status: 'active',
  });
  await registryRepository.upsertMcpServer({
    providerSlug: 'swiggy_connection_test',
    slug: 'food',
    displayName: 'Food',
    description: null,
    categorySlug: null,
    authBoundary: 'provider',
    status: 'active',
  });
  const serverScoped = await registryRepository.upsertMcpServer({
    providerSlug: 'swiggy_connection_test',
    slug: 'dineout',
    displayName: 'Dineout',
    description: null,
    categorySlug: null,
    authBoundary: 'mcp_server',
    status: 'active',
  });

  return {
    userId: user.id,
    providerId: provider.id,
    serverScopedMcpServerId: serverScoped.id,
  };
}

async function clearConnectionTables(db: Kysely<PineDatabase>): Promise<void> {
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
