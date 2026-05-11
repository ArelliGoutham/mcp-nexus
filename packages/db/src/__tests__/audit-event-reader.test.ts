import { sql, type Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyAuditEventReader } from '../audit/kysely-audit-event-reader.js';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import type { PineDatabase } from '../database.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyAuditEventReader', () => {
  let db: Kysely<PineDatabase>;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearTables(db);
  });

  afterEach(async () => {
    await clearTables(db);
    await db.destroy();
  });

  it('lists newest audit events with limit and supported filters', async () => {
    const actorId = '11111111-1111-4111-8111-111111111111';
    await insertUser(db, actorId);
    await insertAuditEvent(db, {
      eventType: 'runtime.tool_decision',
      actorUserId: actorId,
      targetType: 'mcp_tool',
      targetId: 'tool-1',
      requestId: 'request-1',
      environment: 'dev',
      decision: 'allow',
      reason: 'allowed by policy',
      createdAt: '2026-05-10T09:00:00.000Z',
    });
    await insertAuditEvent(db, {
      eventType: 'runtime.tool_decision',
      actorUserId: actorId,
      targetType: 'mcp_tool',
      targetId: 'tool-2',
      requestId: 'request-2',
      environment: 'dev',
      decision: 'deny',
      reason: 'requires approval',
      createdAt: '2026-05-10T10:00:00.000Z',
    });
    await insertAuditEvent(db, {
      eventType: 'auth.session_created',
      actorUserId: null,
      targetType: 'pine_session',
      targetId: 'session-1',
      requestId: 'request-3',
      environment: 'local',
      decision: 'allow',
      reason: 'local sign in',
      createdAt: '2026-05-10T11:00:00.000Z',
    });

    const reader = new KyselyAuditEventReader(db);

    const result = await reader.listAuditEvents({
      eventType: 'runtime.tool_decision',
      targetType: 'mcp_tool',
      targetId: 'tool-2',
      environment: 'dev',
      decision: 'deny',
      actorUserId: actorId,
      createdAfter: '2026-05-10T09:30:00.000Z',
      createdBefore: '2026-05-10T10:30:00.000Z',
      limit: 1,
    });

    expect(result.limit).toBe(1);
    expect(result.events).toHaveLength(1);
    expect(result.events[0]).toMatchObject({
      eventType: 'runtime.tool_decision',
      targetType: 'mcp_tool',
      requestId: 'request-2',
      environment: 'dev',
      decision: 'deny',
      reason: 'requires approval',
      createdAt: '2026-05-10T10:00:00.000Z',
    });
    expect(result.events[0]?.id).toMatch(/^event_[a-f0-9]{12}$/u);
    expect(result.events[0]?.targetId).toMatch(/^target_[a-f0-9]{12}$/u);
    expect(result.events[0]?.id).not.toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
    );
    expect(result.events[0]?.actorUserId).toMatch(/^user_[a-f0-9]{12}$/u);
    expect(result.events[0]?.actorUserId).not.toBe(actorId);
    expect(result.events[0]?.targetId).not.toBe('tool-2');
  });

  it('masks persisted unsafe metadata in audit read results', async () => {
    await insertAuditEvent(db, {
      eventType: 'runtime.tool_decision',
      actorUserId: null,
      targetType: 'mcp_tool',
      targetId: 'tool-1',
      requestId: 'request-unsafe',
      environment: 'prod',
      decision: 'error',
      reason: 'provider rejected request',
      metadata: {
        endpointUrl: 'https://mcp.swiggy.example/instamart',
        authConfigRef: 'provider-auth-config:swiggy',
        providerResponseBody: 'raw upstream response body',
        nested: {
          authorization: 'Bearer abcdefghijklmnopqrstuvwxyz123456',
          state: 'oauth-state-value',
          url: 'https://mcp.swiggy.example/instamart',
        },
        trace: 'FAKE_STRIPE_TEST_KEY_abcdefghijklmnopqrstuvwxyz123456',
        providerId: '11111111-1111-4111-8111-111111111111',
      },
      createdAt: '2026-05-10T12:00:00.000Z',
    });

    const reader = new KyselyAuditEventReader(db);

    const result = await reader.listAuditEvents({ requestId: 'request-unsafe' });

    expect(result.events).toHaveLength(1);
    expect(result.events[0]?.metadata).toEqual({
      redacted_2: '[redacted]',
      redacted_3: '[redacted]',
      redacted_4: '[redacted]',
      nested: {
        redacted_1: '[redacted]',
        redacted_2: '[redacted]',
        url: '[redacted]',
      },
      trace: '[redacted]',
      redacted_5: '[redacted]',
    });
    expect(JSON.stringify(result)).not.toContain('Bearer abcdefghijklmnopqrstuvwxyz123456');
    expect(JSON.stringify(result)).not.toContain('oauth-state-value');
    expect(JSON.stringify(result)).not.toContain('sk_live_');
    expect(JSON.stringify(result)).not.toContain('https://mcp.swiggy.example');
    expect(JSON.stringify(result)).not.toContain('provider-auth-config:swiggy');
    expect(JSON.stringify(result)).not.toContain('raw upstream response body');
    expect(JSON.stringify(result)).not.toContain('11111111-1111-4111-8111-111111111111');
  });

  it('summarizes registry operations health from active endpoints and audit signals only', async () => {
    const denySignalCreatedAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const errorSignalCreatedAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const activeProviderId = await insertProvider(db, {
      slug: 'swiggy',
      displayName: 'Swiggy',
      status: 'active',
    });
    const disabledProviderId = await insertProvider(db, {
      slug: 'paused_pay',
      displayName: 'Paused Pay',
      status: 'disabled',
    });
    const activeServerId = await insertMcpServer(db, activeProviderId, {
      slug: 'instamart',
      displayName: 'Instamart',
      status: 'active',
    });
    const disabledServerId = await insertMcpServer(db, disabledProviderId, {
      slug: 'payments',
      displayName: 'Payments',
      status: 'disabled',
    });
    await insertEndpoint(db, activeServerId, {
      environment: 'dev',
      endpointUrl: 'https://mcp.swiggy.example/instamart',
      status: 'active',
    });
    await insertEndpoint(db, disabledServerId, {
      environment: 'dev',
      endpointUrl: 'https://mcp.paused-pay.example/payments',
      status: 'disabled',
    });
    await insertTool(db, activeServerId, {
      name: 'search_products',
      wireName: 'swiggy_instamart__search_products',
      displayName: 'Search products',
      status: 'active',
    });
    const checkoutToolId = await insertTool(db, activeServerId, {
      name: 'checkout',
      wireName: 'swiggy_instamart__checkout',
      displayName: 'Checkout',
      status: 'active',
    });
    await insertTool(db, disabledServerId, {
      name: 'refund_payment',
      wireName: 'paused_pay_payments__refund_payment',
      displayName: 'Refund payment',
      status: 'disabled',
    });
    await insertAuditEvent(db, {
      eventType: 'runtime.tool_decision',
      actorUserId: null,
      targetType: 'mcp_tool',
      targetId: checkoutToolId,
      requestId: 'request-deny',
      environment: 'dev',
      decision: 'deny',
      reason: 'missing user approval',
      metadata: {
        endpointUrl: 'https://mcp.swiggy.example/instamart',
        authConfigRef: 'provider-auth-config:swiggy',
        providerResponseBody: 'raw upstream body',
      },
      createdAt: denySignalCreatedAt,
    });
    await insertAuditEvent(db, {
      eventType: 'runtime.tool_decision',
      actorUserId: null,
      targetType: 'mcp_server',
      targetId: activeServerId,
      requestId: 'request-error',
      environment: 'dev',
      decision: 'error',
      reason: 'provider unavailable at https://mcp.swiggy.example/instamart',
      metadata: {
        secret: 'do-not-return',
      },
      createdAt: errorSignalCreatedAt,
    });

    const reader = new KyselyAuditEventReader(db);

    const summary = await reader.getOperationsSummary('dev');

    expect(summary.environment).toBe('dev');
    expect(summary.totals).toEqual({
      providerCount: 2,
      mcpServerCount: 2,
      endpointCount: 1,
      toolCount: 3,
      healthyProviderCount: 0,
      degradedProviderCount: 1,
      unavailableProviderCount: 1,
    });
    expect(summary.providers).toHaveLength(2);
    expect(summary.providers[0]).toMatchObject({
      providerSlug: 'swiggy',
      displayName: 'Swiggy',
      environment: 'dev',
      status: 'degraded',
      enabled: true,
      mcpServerCount: 1,
      endpointCount: 1,
      toolCount: 2,
      recentDenyCount: 1,
      recentErrorCount: 1,
      lastSignal: {
        eventType: 'runtime.tool_decision',
        decision: 'error',
        reason: '[redacted]',
        createdAt: errorSignalCreatedAt,
      },
    });
    expect(summary.providers[0]?.providerId).toMatch(/^provider_[a-f0-9]{12}$/u);
    expect(summary.providers[1]).toMatchObject({
      providerSlug: 'paused_pay',
      status: 'unavailable',
      enabled: false,
    });
    expect(summary.providers[1]?.providerId).toMatch(/^provider_[a-f0-9]{12}$/u);
    expect(JSON.stringify(summary)).not.toContain('endpointUrl');
    expect(JSON.stringify(summary)).not.toContain('authConfigRef');
    expect(JSON.stringify(summary)).not.toContain('raw upstream body');
    expect(JSON.stringify(summary)).not.toContain('https://mcp.');
    expect(JSON.stringify(summary)).not.toContain(activeProviderId);
    expect(JSON.stringify(summary)).not.toContain(disabledProviderId);
  });

  it('marks active providers without active endpoints as degraded', async () => {
    const providerId = await insertProvider(db, {
      slug: 'draft_only',
      displayName: 'Draft Only',
      status: 'active',
    });
    const serverId = await insertMcpServer(db, providerId, {
      slug: 'draft_server',
      displayName: 'Draft Server',
      status: 'active',
    });
    await insertEndpoint(db, serverId, {
      environment: 'dev',
      endpointUrl: 'https://mcp.draft-only.example/mcp',
      status: 'disabled',
    });

    const reader = new KyselyAuditEventReader(db);

    const summary = await reader.getOperationsSummary('dev');

    expect(summary.providers).toEqual([
      expect.objectContaining({
        providerSlug: 'draft_only',
        endpointCount: 0,
        status: 'degraded',
      }),
    ]);
  });
});

type ProviderStatus = 'draft' | 'active' | 'disabled' | 'archived';

interface AuditEventSeed {
  readonly eventType: string;
  readonly actorUserId: string | null;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly requestId: string;
  readonly environment: 'local' | 'dev' | 'uat' | 'prod';
  readonly decision: 'allow' | 'deny' | 'error';
  readonly reason: string;
  readonly metadata?: Record<string, unknown>;
  readonly createdAt: string;
}

async function insertAuditEvent(db: Kysely<PineDatabase>, seed: AuditEventSeed): Promise<void> {
  await db
    .insertInto('audit_events')
    .values({
      event_type: seed.eventType,
      actor_user_id: seed.actorUserId,
      target_type: seed.targetType,
      target_id: seed.targetId,
      request_id: seed.requestId,
      environment: seed.environment,
      decision: seed.decision,
      reason: seed.reason,
      metadata: sql`${JSON.stringify(seed.metadata ?? {})}::jsonb`,
      created_at: new Date(seed.createdAt),
    })
    .executeTakeFirstOrThrow();
}

async function insertUser(db: Kysely<PineDatabase>, id: string): Promise<void> {
  await db
    .insertInto('pine_users')
    .values({
      id,
      auth_provider: 'dev',
      auth_subject: `dev|${id}`,
      email: `${id}@example.test`,
      display_name: 'Audit Test User',
      roles: sql`'["end_user"]'::jsonb`,
      status: 'active',
    })
    .executeTakeFirstOrThrow();
}

async function insertProvider(
  db: Kysely<PineDatabase>,
  seed: { readonly slug: string; readonly displayName: string; readonly status: ProviderStatus },
): Promise<string> {
  const row = await db
    .insertInto('providers')
    .values({
      slug: seed.slug,
      display_name: seed.displayName,
      description: null,
      status: seed.status,
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  return row.id;
}

async function insertMcpServer(
  db: Kysely<PineDatabase>,
  providerId: string,
  seed: { readonly slug: string; readonly displayName: string; readonly status: ProviderStatus },
): Promise<string> {
  const row = await db
    .insertInto('mcp_servers')
    .values({
      provider_id: providerId,
      category_id: null,
      slug: seed.slug,
      display_name: seed.displayName,
      description: null,
      auth_boundary: 'provider',
      status: seed.status,
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  return row.id;
}

async function insertEndpoint(
  db: Kysely<PineDatabase>,
  mcpServerId: string,
  seed: {
    readonly environment: 'local' | 'dev' | 'uat' | 'prod';
    readonly endpointUrl: string;
    readonly status: ProviderStatus;
  },
): Promise<void> {
  await db
    .insertInto('mcp_endpoints')
    .values({
      mcp_server_id: mcpServerId,
      environment: seed.environment,
      endpoint_url: seed.endpointUrl,
      transport: 'streamable_http',
      auth_type: 'oauth2',
      auth_config_ref: 'provider-auth-config:test',
      status: seed.status,
    })
    .executeTakeFirstOrThrow();
}

async function insertTool(
  db: Kysely<PineDatabase>,
  mcpServerId: string,
  seed: {
    readonly name: string;
    readonly wireName: string;
    readonly displayName: string;
    readonly status: ProviderStatus;
  },
): Promise<string> {
  const row = await db
    .insertInto('mcp_tools')
    .values({
      mcp_server_id: mcpServerId,
      name: seed.name,
      wire_name: seed.wireName,
      display_name: seed.displayName,
      description: null,
      input_schema: sql`'{}'::jsonb`,
      output_schema: sql`'{}'::jsonb`,
      required_scopes: sql`'[]'::jsonb`,
      risk_level: 'low',
      default_permission: 'allow_after_connection',
      default_visibility: 'visible',
      status: seed.status,
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  return row.id;
}

async function clearTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('audit_events').execute();
  await db.deleteFrom('mcp_tools').execute();
  await db.deleteFrom('mcp_endpoints').execute();
  await db.deleteFrom('mcp_servers').execute();
  await db.deleteFrom('providers').execute();
  await db.deleteFrom('provider_categories').execute();
  await db.deleteFrom('pine_users').execute();
}
