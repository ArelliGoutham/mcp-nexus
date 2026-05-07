import type { Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyAuthRepository } from '../auth/kysely-auth-repository.js';
import { KyselyMcpOAuthRepository } from '../auth/kysely-mcp-oauth-repository.js';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import type { PineDatabase } from '../database.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyMcpOAuthRepository', () => {
  let db: Kysely<PineDatabase>;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearAuthTables(db);
  });

  afterEach(async () => {
    await clearAuthTables(db);
    await db.destroy();
  });

  it('creates and finds a dynamic MCP OAuth client', async () => {
    const repository = new KyselyMcpOAuthRepository(db);
    const createdAt = new Date('2026-05-07T00:00:00.000Z');

    const client = await repository.createClient({
      clientId: 'pc_client_test',
      clientName: 'ChatGPT Dev Mode',
      redirectUris: ['https://chat.openai.com/aip/pine-connect/callback'],
      scope: ['mcp:tools.read', 'mcp:tools.call'],
      createdAt,
    });
    const found = await repository.findClient('pc_client_test');

    expect(client).toEqual({
      clientId: 'pc_client_test',
      clientName: 'ChatGPT Dev Mode',
      redirectUris: ['https://chat.openai.com/aip/pine-connect/callback'],
      scope: ['mcp:tools.read', 'mcp:tools.call'],
      createdAt,
    });
    expect(found).toEqual(client);
  });

  it('stores only hashed authorization codes and consumes each code once', async () => {
    const authRepository = new KyselyAuthRepository(db);
    const repository = new KyselyMcpOAuthRepository(db);
    const user = await authRepository.upsertUser({
      authProvider: 'dev',
      authSubject: 'oauth-code-user',
      email: 'oauth-code-user@pineconnect.local',
      displayName: 'OAuth Code User',
      roles: ['end_user'],
      status: 'active',
    });
    await repository.createClient({
      clientId: 'pc_client_code_test',
      clientName: 'Claude Local Test',
      redirectUris: ['http://localhost:8787/oauth/callback'],
      scope: ['mcp:tools.read'],
      createdAt: new Date('2026-05-07T00:00:00.000Z'),
    });

    await repository.createAuthorizationCode({
      codeHash: `sha256:${'a'.repeat(64)}`,
      clientId: 'pc_client_code_test',
      userId: user.id,
      roles: ['end_user'],
      redirectUri: 'http://localhost:8787/oauth/callback',
      resource: 'https://mcp.pineconnect.dev/mcp',
      scopes: ['mcp:tools.read'],
      codeChallenge: 's256-challenge',
      createdAt: new Date('2026-05-07T00:00:00.000Z'),
      expiresAt: new Date('2026-05-07T00:05:00.000Z'),
    });

    const storedRow = await db
      .selectFrom('mcp_oauth_authorization_codes')
      .select(['code_hash'])
      .where('code_hash', '=', `sha256:${'a'.repeat(64)}`)
      .executeTakeFirstOrThrow();
    const first = await repository.consumeAuthorizationCode({
      codeHash: `sha256:${'a'.repeat(64)}`,
      now: new Date('2026-05-07T00:01:00.000Z'),
    });
    const second = await repository.consumeAuthorizationCode({
      codeHash: `sha256:${'a'.repeat(64)}`,
      now: new Date('2026-05-07T00:02:00.000Z'),
    });

    expect(storedRow.code_hash).toBe(`sha256:${'a'.repeat(64)}`);
    expect(first).toMatchObject({
      codeHash: `sha256:${'a'.repeat(64)}`,
      clientId: 'pc_client_code_test',
      userId: user.id,
      roles: ['end_user'],
      redirectUri: 'http://localhost:8787/oauth/callback',
      resource: 'https://mcp.pineconnect.dev/mcp',
      scopes: ['mcp:tools.read'],
      codeChallenge: 's256-challenge',
    });
    expect(first?.consumedAt).toEqual(new Date('2026-05-07T00:01:00.000Z'));
    expect(second).toBeNull();
  });

  it('does not consume expired authorization codes', async () => {
    const authRepository = new KyselyAuthRepository(db);
    const repository = new KyselyMcpOAuthRepository(db);
    const user = await authRepository.upsertUser({
      authProvider: 'dev',
      authSubject: 'expired-oauth-code-user',
      email: 'expired-oauth-code-user@pineconnect.local',
      displayName: 'Expired OAuth Code User',
      roles: ['end_user'],
      status: 'active',
    });
    await repository.createClient({
      clientId: 'pc_client_expired_code_test',
      clientName: 'Expired Code Test',
      redirectUris: ['http://localhost:8787/oauth/callback'],
      scope: ['mcp:tools.read'],
      createdAt: new Date('2026-05-07T00:00:00.000Z'),
    });

    await repository.createAuthorizationCode({
      codeHash: `sha256:${'b'.repeat(64)}`,
      clientId: 'pc_client_expired_code_test',
      userId: user.id,
      roles: ['end_user'],
      redirectUri: 'http://localhost:8787/oauth/callback',
      resource: 'https://mcp.pineconnect.dev/mcp',
      scopes: ['mcp:tools.read'],
      codeChallenge: 's256-challenge',
      createdAt: new Date('2026-05-07T00:00:00.000Z'),
      expiresAt: new Date('2026-05-07T00:05:00.000Z'),
    });

    const consumed = await repository.consumeAuthorizationCode({
      codeHash: `sha256:${'b'.repeat(64)}`,
      now: new Date('2026-05-07T00:05:01.000Z'),
    });

    expect(consumed).toBeNull();
  });
});

async function clearAuthTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('mcp_oauth_authorization_codes').execute();
  await db.deleteFrom('mcp_oauth_clients').execute();
  await db.deleteFrom('audit_events').execute();
  await db.deleteFrom('ai_client_connections').execute();
  await db.deleteFrom('pine_sessions').execute();
  await db.deleteFrom('pine_users').execute();
}
