import type { Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyAuthRepository } from '../auth/kysely-auth-repository.js';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import type { PineDatabase } from '../database.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyAuthRepository', () => {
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

  it('upserts the same auth provider and subject to one stable user ID', async () => {
    const repository = new KyselyAuthRepository(db);

    const first = await repository.upsertUser({
      authProvider: 'dev',
      authSubject: 'local-test-user',
      email: 'local-user@pineconnect.local',
      displayName: 'Local User',
      roles: ['end_user'],
      status: 'active',
    });
    const second = await repository.upsertUser({
      authProvider: 'dev',
      authSubject: 'local-test-user',
      email: 'updated-user@pineconnect.local',
      displayName: 'Updated User',
      roles: ['end_user', 'pine_readonly_admin'],
      status: 'active',
    });

    const rows = await db
      .selectFrom('pine_users')
      .select(['id', 'email'])
      .where('auth_provider', '=', 'dev')
      .where('auth_subject', '=', 'local-test-user')
      .execute();

    expect(second.id).toBe(first.id);
    expect(second.email).toBe('updated-user@pineconnect.local');
    expect(second.roles).toEqual(['end_user', 'pine_readonly_admin']);
    expect(rows).toEqual([{ id: first.id, email: 'updated-user@pineconnect.local' }]);
  });

  it('preserves disabled user status during auth upsert', async () => {
    const repository = new KyselyAuthRepository(db);
    const first = await repository.upsertUser({
      authProvider: 'keycloak',
      authSubject: 'disabled-keycloak-user',
      email: 'disabled@example.com',
      displayName: 'Disabled User',
      roles: ['end_user'],
      status: 'active',
    });

    await db
      .updateTable('pine_users')
      .set({ status: 'disabled' })
      .where('id', '=', first.id)
      .execute();

    const second = await repository.upsertUser({
      authProvider: 'keycloak',
      authSubject: 'disabled-keycloak-user',
      email: 'updated-disabled@example.com',
      displayName: 'Updated Disabled User',
      roles: ['end_user', 'pine_readonly_admin'],
      status: 'active',
    });

    expect(second.id).toBe(first.id);
    expect(second.email).toBe('updated-disabled@example.com');
    expect(second.roles).toEqual(['end_user', 'pine_readonly_admin']);
    expect(second.status).toBe('disabled');
  });

  it('upserts users and resolves active sessions with roles', async () => {
    const repository = new KyselyAuthRepository(db);
    const user = await repository.upsertUser({
      authProvider: 'dev',
      authSubject: 'local-test-user',
      email: 'local-user@pineconnect.local',
      displayName: 'Local User',
      roles: ['end_user'],
      status: 'active',
    });

    const session = await repository.createSession({
      userId: user.id,
      sessionBinding: 'sha256:test-session',
      roles: ['end_user'],
      createdAt: new Date('2026-05-06T00:00:00.000Z'),
      expiresAt: new Date('2026-05-06T01:00:00.000Z'),
    });

    const resolved = await repository.findSessionById(session.id);

    expect(resolved?.sessionBinding).toBe('sha256:test-session');
    expect(resolved?.user.roles).toEqual(['end_user']);
  });

  it('returns revoked sessions with revokedAt for auth service policy enforcement', async () => {
    const repository = new KyselyAuthRepository(db);
    const user = await repository.upsertUser({
      authProvider: 'dev',
      authSubject: 'revoked-session-user',
      email: 'revoked-user@pineconnect.local',
      displayName: 'Revoked User',
      roles: ['end_user'],
      status: 'active',
    });
    const session = await repository.createSession({
      userId: user.id,
      sessionBinding: 'sha256:revoked-session',
      roles: ['end_user'],
      createdAt: new Date('2026-05-06T00:00:00.000Z'),
      expiresAt: new Date('2026-05-06T01:00:00.000Z'),
    });

    await repository.revokeSession(session.id);

    const resolved = await repository.findSessionById(session.id);
    expect(resolved?.id).toBe(session.id);
    expect(resolved?.revokedAt).toBeInstanceOf(Date);
  });

  it('upserts one AI-client connection per user and client identity', async () => {
    const repository = new KyselyAuthRepository(db);
    const user = await repository.upsertUser({
      authProvider: 'dev',
      authSubject: 'ai-client-user',
      email: 'ai-client-user@pineconnect.local',
      displayName: 'AI Client User',
      roles: ['end_user'],
      status: 'active',
    });

    const first = await repository.createOrUpdateAiClientConnection({
      userId: user.id,
      clientName: 'ChatGPT',
      clientType: 'chatgpt',
      externalClientId: 'chatgpt-team-1',
      redirectUri: 'https://chat.openai.com/aip/pine-connect/callback',
      requestedScopes: ['mcp:tools.read'],
      grantedScopes: ['mcp:tools.read'],
      status: 'active',
    });
    const second = await repository.createOrUpdateAiClientConnection({
      userId: user.id,
      clientName: 'ChatGPT Updated',
      clientType: 'chatgpt',
      externalClientId: 'chatgpt-team-1',
      redirectUri: 'https://chat.openai.com/aip/pine-connect/updated',
      requestedScopes: ['mcp:tools.read', 'mcp:tools.call'],
      grantedScopes: ['mcp:tools.read'],
      status: 'revoked',
    });

    const rows = await db
      .selectFrom('ai_client_connections')
      .select(['id', 'status'])
      .where('user_id', '=', user.id)
      .where('client_type', '=', 'chatgpt')
      .execute();

    expect(second.id).toBe(first.id);
    expect(second.clientName).toBe('ChatGPT Updated');
    expect(second.redirectUri).toBe('https://chat.openai.com/aip/pine-connect/updated');
    expect(second.requestedScopes).toEqual(['mcp:tools.read', 'mcp:tools.call']);
    expect(second.grantedScopes).toEqual(['mcp:tools.read']);
    expect(second.status).toBe('revoked');
    expect(rows).toEqual([{ id: first.id, status: 'revoked' }]);
  });

  it('throws a safe repository error before creating sessions for missing users', async () => {
    const repository = new KyselyAuthRepository(db);
    const missingUserId = '00000000-0000-4000-8000-000000000001';

    await expect(
      repository.createSession({
        userId: missingUserId,
        sessionBinding: 'sha256:missing-user-session',
        roles: ['end_user'],
        createdAt: new Date('2026-05-06T00:00:00.000Z'),
        expiresAt: new Date('2026-05-06T01:00:00.000Z'),
      }),
    ).rejects.toThrow(`Pine user not found: ${missingUserId}`);
  });

  it('throws a safe repository error before creating AI-client connections for missing users', async () => {
    const repository = new KyselyAuthRepository(db);
    const missingUserId = '00000000-0000-4000-8000-000000000002';

    await expect(
      repository.createOrUpdateAiClientConnection({
        userId: missingUserId,
        clientName: 'Local Test',
        clientType: 'local_test',
        externalClientId: null,
        redirectUri: null,
        requestedScopes: ['mcp:tools.read'],
        grantedScopes: [],
        status: 'active',
      }),
    ).rejects.toThrow(`Pine user not found: ${missingUserId}`);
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
