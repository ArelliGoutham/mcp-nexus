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

describe.skipIf(!runDatabaseTests)('KyselyPermissionRepository', () => {
  let db: Kysely<PineDatabase>;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearPermissionTables(db);
  });

  afterEach(async () => {
    await clearPermissionTables(db);
    await db.destroy();
  });

  it('grants allow, changes to deny, and revokes the active tool permission', async () => {
    const { KyselyPermissionRepository } = await import(
      '../permissions/kysely-permission-repository.js'
    );
    const fixtures = await seedPermissionFixtures(db);
    const repository = new KyselyPermissionRepository(db);
    const grantedAt = new Date('2026-05-07T12:00:00.000Z');
    const updatedGrantAt = new Date('2026-05-07T12:05:00.000Z');
    const revokedAt = new Date('2026-05-07T12:10:00.000Z');

    const allowed = await repository.setPermission({
      userId: fixtures.userId,
      mcpToolId: fixtures.mcpToolId,
      permission: 'allow',
      grantedAt,
    });
    const activeAllow = await repository.findActivePermission({
      userId: fixtures.userId,
      mcpToolId: fixtures.mcpToolId,
    });
    const denied = await repository.setPermission({
      userId: fixtures.userId,
      mcpToolId: fixtures.mcpToolId,
      permission: 'deny',
      grantedAt: updatedGrantAt,
    });
    const sourceRow = await db
      .selectFrom('user_tool_permissions')
      .select('source')
      .where('id', '=', denied.id)
      .executeTakeFirstOrThrow();
    const revoked = await repository.revokePermission({
      userId: fixtures.userId,
      mcpToolId: fixtures.mcpToolId,
      revokedAt,
    });
    const activeAfterRevoke = await repository.findActivePermission({
      userId: fixtures.userId,
      mcpToolId: fixtures.mcpToolId,
    });

    expect(allowed).toMatchObject({
      userId: fixtures.userId,
      mcpToolId: fixtures.mcpToolId,
      permission: 'allow',
      grantedAt,
      revokedAt: null,
    });
    expect(activeAllow).toEqual(allowed);
    expect(denied.id).toBe(allowed.id);
    expect(denied.permission).toBe('deny');
    expect(denied.grantedAt).toEqual(updatedGrantAt);
    expect(sourceRow.source).toBe('user');
    expect(revoked).toMatchObject({
      id: allowed.id,
      permission: 'deny',
      revokedAt,
    });
    expect(activeAfterRevoke).toBeNull();
  });
});

async function seedPermissionFixtures(db: Kysely<PineDatabase>): Promise<{
  readonly userId: string;
  readonly mcpToolId: string;
}> {
  const authRepository = new KyselyAuthRepository(db);
  const registryRepository = new KyselyRegistryRepository(db);
  const user = await authRepository.upsertUser({
    authProvider: 'dev',
    authSubject: 'permission-repository-user',
    email: 'permission-repository-user@pineconnect.local',
    displayName: 'Permission Repository User',
    roles: ['end_user'],
    status: 'active',
  });
  await registryRepository.upsertProvider({
    slug: 'swiggy_permission_test',
    displayName: 'Swiggy Permission Test',
    description: null,
    status: 'active',
  });
  await registryRepository.upsertMcpServer({
    providerSlug: 'swiggy_permission_test',
    slug: 'instamart',
    displayName: 'Instamart',
    description: null,
    categorySlug: null,
    authBoundary: 'provider',
    status: 'active',
  });
  const tool = await registryRepository.upsertMcpTool({
    providerSlug: 'swiggy_permission_test',
    mcpServerSlug: 'instamart',
    name: 'search_products',
    wireName: 'swiggy_permission_test_instamart__search_products',
    displayName: 'Search Products',
    description: null,
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    requiredScopes: ['products.read'],
    riskLevel: 'low',
    defaultPermission: 'ask_user',
    defaultVisibility: 'visible',
    status: 'active',
  });

  return { userId: user.id, mcpToolId: tool.id };
}

async function clearPermissionTables(db: Kysely<PineDatabase>): Promise<void> {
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
