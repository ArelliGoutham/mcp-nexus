import { sql, Kysely, PostgresDialect, type LogEvent } from 'kysely';
import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type PineDatabase } from '../database.js';
import { KyselyProviderAnalyticsRepository } from '../developer/kysely-provider-analytics-repository.js';
import { createMigrator } from '../migrator.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyProviderAnalyticsRepository', () => {
  let db: Kysely<PineDatabase>;
  let repository: KyselyProviderAnalyticsRepository;
  let queryLog: string[];

  beforeEach(async () => {
    queryLog = [];
    db = createObservedDatabase(databaseUrl, queryLog);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearProviderAnalyticsTables(db);
    repository = new KyselyProviderAnalyticsRepository(db);
  });

  afterEach(async () => {
    await clearProviderAnalyticsTables(db);
    await db.destroy();
  });

  it('aggregates scoped provider events into day buckets without leaking raw audit data', async () => {
    const { provider, otherProvider, server, tool, user } = await seedProviderAnalyticsGraph(db);
    await seedValidationRun(db, {
      providerId: provider.id,
      userId: user.id,
      status: 'passed',
      environment: 'local',
      createdAt: '2026-05-15T18:00:00.000Z',
    });
    await seedValidationRun(db, {
      providerId: provider.id,
      userId: user.id,
      status: 'failed',
      environment: 'local',
      createdAt: '2026-05-15T19:00:00.000Z',
    });

    await insertAuditEvents(db, [
      toolEvent({
        targetId: tool.id,
        eventType: 'mcp.tool_call_completed',
        decision: 'allow',
        reason: 'ok',
        createdAt: '2026-05-15T01:00:00.000Z',
        metadata: {
          providerId: provider.id,
          durationMs: 120,
          actorUserId: user.id,
          requestId: 'req_raw_should_not_escape',
          endpointUrl: 'https://local.pinecommerce.example/mcp',
          rawPayload: { prompt: 'do not leak' },
        },
      }),
      toolEvent({
        targetId: tool.id,
        eventType: 'mcp.tool_call_completed',
        decision: 'allow',
        reason: 'ok',
        createdAt: '2026-05-15T02:00:00.000Z',
        metadata: { providerSlug: provider.slug, durationMs: 999 },
      }),
      toolEvent({
        targetId: tool.id,
        eventType: 'mcp.tool_call_failed',
        decision: 'error',
        reason: 'provider_unavailable',
        createdAt: '2026-05-15T03:00:00.000Z',
        metadata: { providerSlug: provider.slug, durationMs: 5000 },
      }),
      serverEvent({
        targetId: server.id,
        eventType: 'runtime.tool_call_denied',
        decision: 'deny',
        reason: 'permission_denied',
        createdAt: '2026-05-15T04:00:00.000Z',
        metadata: { durationMs: Number.NaN },
      }),
      providerEvent({
        targetId: provider.id,
        eventType: 'runtime.rate_limit_denied',
        decision: 'deny',
        reason: 'rate_limit_exceeded',
        createdAt: '2026-05-16T01:00:00.000Z',
        metadata: { durationMs: 2500 },
      }),
      providerEvent({
        targetId: provider.id,
        eventType: 'mcp.tool_call_decision',
        decision: 'deny',
        reason: 'requires_user_confirmation',
        createdAt: '2026-05-16T02:00:00.000Z',
      }),
      providerEvent({
        targetId: provider.id,
        eventType: 'mcp.tool_call_decision',
        decision: 'deny',
        reason: 'connection_reconnect_required',
        createdAt: '2026-05-16T03:00:00.000Z',
      }),
      providerEvent({
        targetId: provider.id,
        eventType: 'mcp.tool_call_completed',
        decision: 'allow',
        reason: 'ok',
        createdAt: '2026-05-14T23:59:59.000Z',
      }),
      providerEvent({
        targetId: provider.id,
        eventType: 'mcp.tool_call_completed',
        decision: 'allow',
        reason: 'ok',
        environment: 'dev',
        createdAt: '2026-05-15T06:00:00.000Z',
      }),
      providerEvent({
        targetId: otherProvider.id,
        eventType: 'mcp.tool_call_completed',
        decision: 'allow',
        reason: 'ok',
        createdAt: '2026-05-15T07:00:00.000Z',
      }),
      {
        eventType: 'mcp.tool_call_completed',
        actorUserId: null,
        targetType: 'unknown',
        targetId: null,
        requestId: 'req_unresolved',
        environment: 'local',
        decision: 'allow',
        reason: 'ok',
        metadata: {},
        createdAt: '2026-05-15T08:00:00.000Z',
      },
    ]);

    const summary = await repository.getProviderAnalyticsSummary({
      providerId: provider.id,
      environment: 'local',
      from: new Date('2026-05-15T00:00:00.000Z'),
      to: new Date('2026-05-17T00:00:00.000Z'),
      bucket: 'day',
      retentionDays: 30,
      smallCountThreshold: 0,
      now: new Date('2026-05-17T00:00:00.000Z'),
    });

    expect(summary.provider.id).toMatch(/^provider_[a-f0-9]{12}$/u);
    expect(summary.provider).toEqual({
      id: summary.provider.id,
      slug: 'pinecommerce',
      displayName: 'Pinecommerce',
    });
    expect(summary.totals).toMatchObject({
      toolCallCount: 7,
      allowedCount: 2,
      deniedCount: 4,
      errorCount: 1,
      confirmationRequiredCount: 1,
      reconnectRequiredCount: 1,
      listingViewCount: 0,
      connectStartCount: 0,
      validationPassCount: 1,
      validationFailCount: 1,
    });
    expect(summary.latencyBands).toMatchObject({
      under250Ms: 1,
      under1000Ms: 1,
      under5000Ms: 1,
      over5000Ms: 1,
      unknown: 3,
    });
    expect(summary.denialReasons).toEqual([
      { category: 'confirmation_required', count: 1, suppressed: false },
      { category: 'permission_denied', count: 1, suppressed: false },
      { category: 'rate_limited', count: 1, suppressed: false },
      { category: 'reconnect_required', count: 1, suppressed: false },
    ]);
    expect(summary.buckets).toEqual([
      expect.objectContaining({
        start: '2026-05-15T00:00:00.000Z',
        end: '2026-05-16T00:00:00.000Z',
        toolCallCount: 4,
        allowedCount: 2,
        deniedCount: 1,
        errorCount: 1,
        listingViewCount: 0,
        connectStartCount: 0,
        suppressed: false,
      }),
      expect.objectContaining({
        start: '2026-05-16T00:00:00.000Z',
        end: '2026-05-17T00:00:00.000Z',
        toolCallCount: 3,
        allowedCount: 0,
        deniedCount: 3,
        errorCount: 0,
        confirmationRequiredCount: 1,
        reconnectRequiredCount: 1,
        suppressed: false,
      }),
    ]);
    expect(summary.validationHealth).toEqual({
      latestStatus: 'failed',
      passedCount: 1,
      failedCount: 1,
      suppressed: false,
      lastRunAt: '2026-05-15T19:00:00.000Z',
    });
    expect(summary.freshness).toEqual({
      lastEventAt: '2026-05-16T03:00:00.000Z',
      stalenessSeconds: 75600,
    });
    expect(JSON.stringify(summary)).not.toMatch(unsafeAnalyticsPattern);
  });

  it('queries audit analytics as aggregate projections instead of raw event rows', async () => {
    const { provider } = await seedProviderAnalyticsGraph(db);
    await insertAuditEvents(db, [
      providerEvent({
        targetId: provider.id,
        eventType: 'mcp.tool_call_completed',
        decision: 'allow',
        reason: 'ok',
        createdAt: '2026-05-16T10:05:00.000Z',
        metadata: { durationMs: 120 },
      }),
      providerEvent({
        targetId: provider.id,
        eventType: 'runtime.tool_call_denied',
        decision: 'deny',
        reason: 'permission_denied',
        createdAt: '2026-05-16T11:15:00.000Z',
        metadata: { reasonCode: 'permission_scope_missing' },
      }),
    ]);

    queryLog.length = 0;
    await repository.getProviderAnalyticsSummary({
      providerId: provider.id,
      environment: 'local',
      from: new Date('2026-05-16T10:00:00.000Z'),
      to: new Date('2026-05-16T12:00:00.000Z'),
      bucket: 'hour',
      retentionDays: 30,
      smallCountThreshold: 0,
      now: new Date('2026-05-16T12:00:00.000Z'),
    });

    const auditSelects = queryLog
      .map((query) => query.replace(/\s+/gu, ' ').trim())
      .filter((query) => query.includes('from "audit_events"'));

    expect(auditSelects.length).toBeGreaterThan(0);
    for (const auditSelect of auditSelects) {
      expect(hasUnsafeRawAuditProjection(auditSelect), auditSelect).toBe(false);
      expect(/\b(count|max|date_trunc|case)\b/iu.test(auditSelect), auditSelect).toBe(true);
    }
  });

  it('buckets by hour and suppresses positive counts below the threshold only', async () => {
    const { provider } = await seedProviderAnalyticsGraph(db);
    await insertAuditEvents(db, [
      providerEvent({
        targetId: provider.id,
        eventType: 'mcp.tool_call_completed',
        decision: 'allow',
        reason: 'ok',
        createdAt: '2026-05-16T10:05:00.000Z',
      }),
      providerEvent({
        targetId: provider.id,
        eventType: 'mcp.tool_call_completed',
        decision: 'allow',
        reason: 'ok',
        createdAt: '2026-05-16T10:25:00.000Z',
      }),
      providerEvent({
        targetId: provider.id,
        eventType: 'mcp.tool_call_completed',
        decision: 'allow',
        reason: 'ok',
        createdAt: '2026-05-16T10:45:00.000Z',
      }),
      providerEvent({
        targetId: provider.id,
        eventType: 'runtime.tool_call_denied',
        decision: 'deny',
        reason: 'permission_denied',
        createdAt: '2026-05-16T11:15:00.000Z',
      }),
    ]);

    const summary = await repository.getProviderAnalyticsSummary({
      providerId: provider.id,
      environment: 'local',
      from: new Date('2026-05-16T10:00:00.000Z'),
      to: new Date('2026-05-16T12:00:00.000Z'),
      bucket: 'hour',
      retentionDays: 30,
      smallCountThreshold: 3,
      now: new Date('2026-05-16T12:00:00.000Z'),
    });

    expect(summary.privacy.suppressed).toBe(true);
    expect(summary.totals).toMatchObject({
      toolCallCount: 4,
      allowedCount: 3,
      deniedCount: 0,
      errorCount: 0,
      suppressed: true,
    });
    expect(summary.buckets).toEqual([
      expect.objectContaining({
        start: '2026-05-16T10:00:00.000Z',
        end: '2026-05-16T11:00:00.000Z',
        toolCallCount: 3,
        allowedCount: 3,
        deniedCount: 0,
        errorCount: 0,
        suppressed: false,
      }),
      expect.objectContaining({
        start: '2026-05-16T11:00:00.000Z',
        end: '2026-05-16T12:00:00.000Z',
        toolCallCount: 0,
        allowedCount: 0,
        deniedCount: 0,
        errorCount: 0,
        suppressed: true,
      }),
    ]);
    expect(summary.denialReasons).toEqual([
      { category: 'permission_denied', count: 0, suppressed: true },
    ]);
    expect(summary.validationHealth).toMatchObject({
      latestStatus: 'not_run',
      passedCount: 0,
      failedCount: 0,
      suppressed: false,
    });
  });

  it('aligns non-boundary hour buckets to the bounded window start', async () => {
    const { provider } = await seedProviderAnalyticsGraph(db);
    await insertAuditEvents(db, [
      providerEvent({
        targetId: provider.id,
        eventType: 'mcp.tool_call_completed',
        decision: 'allow',
        reason: 'ok',
        createdAt: '2026-05-16T10:20:00.000Z',
      }),
      providerEvent({
        targetId: provider.id,
        eventType: 'mcp.tool_call_completed',
        decision: 'allow',
        reason: 'ok',
        createdAt: '2026-05-16T10:45:00.000Z',
      }),
      providerEvent({
        targetId: provider.id,
        eventType: 'runtime.tool_call_denied',
        decision: 'deny',
        reason: 'permission_denied',
        createdAt: '2026-05-16T11:25:00.000Z',
      }),
    ]);

    const summary = await repository.getProviderAnalyticsSummary({
      providerId: provider.id,
      environment: 'local',
      from: new Date('2026-05-16T10:15:00.000Z'),
      to: new Date('2026-05-16T12:15:00.000Z'),
      bucket: 'hour',
      retentionDays: 30,
      smallCountThreshold: 0,
      now: new Date('2026-05-16T12:15:00.000Z'),
    });

    expect(summary.buckets).toEqual([
      expect.objectContaining({
        start: '2026-05-16T10:15:00.000Z',
        end: '2026-05-16T11:15:00.000Z',
        toolCallCount: 2,
        allowedCount: 2,
        deniedCount: 0,
      }),
      expect.objectContaining({
        start: '2026-05-16T11:15:00.000Z',
        end: '2026-05-16T12:15:00.000Z',
        toolCallCount: 1,
        allowedCount: 0,
        deniedCount: 1,
      }),
    ]);
  });

  it('aligns non-boundary day buckets to the bounded window start', async () => {
    const { provider } = await seedProviderAnalyticsGraph(db);
    await insertAuditEvents(db, [
      providerEvent({
        targetId: provider.id,
        eventType: 'mcp.tool_call_completed',
        decision: 'allow',
        reason: 'ok',
        createdAt: '2026-05-15T08:00:00.000Z',
      }),
      providerEvent({
        targetId: provider.id,
        eventType: 'runtime.tool_call_denied',
        decision: 'deny',
        reason: 'permission_denied',
        createdAt: '2026-05-16T05:00:00.000Z',
      }),
      providerEvent({
        targetId: provider.id,
        eventType: 'mcp.tool_call_failed',
        decision: 'error',
        reason: 'provider_unavailable',
        createdAt: '2026-05-16T07:00:00.000Z',
      }),
    ]);

    const summary = await repository.getProviderAnalyticsSummary({
      providerId: provider.id,
      environment: 'local',
      from: new Date('2026-05-15T06:00:00.000Z'),
      to: new Date('2026-05-17T06:00:00.000Z'),
      bucket: 'day',
      retentionDays: 30,
      smallCountThreshold: 0,
      now: new Date('2026-05-17T06:00:00.000Z'),
    });

    expect(summary.buckets).toEqual([
      expect.objectContaining({
        start: '2026-05-15T06:00:00.000Z',
        end: '2026-05-16T06:00:00.000Z',
        toolCallCount: 2,
        allowedCount: 1,
        deniedCount: 1,
        errorCount: 0,
      }),
      expect.objectContaining({
        start: '2026-05-16T06:00:00.000Z',
        end: '2026-05-17T06:00:00.000Z',
        toolCallCount: 1,
        allowedCount: 0,
        deniedCount: 0,
        errorCount: 1,
      }),
    ]);
  });

  it('reports the latest passing validation status without raw validation output', async () => {
    const { provider, user } = await seedProviderAnalyticsGraph(db);
    await seedValidationRun(db, {
      providerId: provider.id,
      userId: user.id,
      status: 'failed',
      environment: 'local',
      createdAt: '2026-05-15T12:00:00.000Z',
      safeFailureMessage: 'Safe failure message only',
    });
    await seedValidationRun(db, {
      providerId: provider.id,
      userId: user.id,
      status: 'passed',
      environment: 'local',
      createdAt: '2026-05-16T12:00:00.000Z',
      endpointHost: 'local.pinecommerce.example',
      endpointPath: '/hidden-endpoint-path',
    });

    const summary = await repository.getProviderAnalyticsSummary({
      providerId: provider.id,
      environment: 'local',
      from: new Date('2026-05-15T00:00:00.000Z'),
      to: new Date('2026-05-17T00:00:00.000Z'),
      bucket: 'day',
      retentionDays: 30,
      smallCountThreshold: 0,
      now: new Date('2026-05-17T00:00:00.000Z'),
    });

    expect(summary.validationHealth).toEqual({
      latestStatus: 'passed',
      passedCount: 1,
      failedCount: 1,
      suppressed: false,
      lastRunAt: '2026-05-16T12:00:00.000Z',
    });
    expect(JSON.stringify(summary)).not.toMatch(unsafeAnalyticsPattern);
  });
});

const unsafeAnalyticsPattern =
  /req_|actorUserId|actor_user_id|requestId|request_id|endpointUrl|endpoint_url|https:\/\/|rawPayload|raw_metadata|metadata|payload|hidden-endpoint-path|Safe failure message/iu;

function hasUnsafeRawAuditProjection(query: string): boolean {
  const selectList = extractAuditSelectList(query);
  if (selectList === null) {
    return false;
  }

  return splitTopLevelSelectItems(selectList).some(isUnsafeRawAuditSelectItem);
}

function extractAuditSelectList(query: string): string | null {
  const match = /^select (?<selectList>.*?) from "audit_events"/iu.exec(query);
  return match?.groups?.selectList ?? null;
}

function splitTopLevelSelectItems(selectList: string): string[] {
  const items: string[] = [];
  let current = '';
  let depth = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;

  for (let index = 0; index < selectList.length; index += 1) {
    const char = selectList[index];
    const next = selectList[index + 1];

    if (inSingleQuote) {
      current += char;
      if (char === "'" && next === "'") {
        current += next;
        index += 1;
      } else if (char === "'") {
        inSingleQuote = false;
      }
      continue;
    }

    if (inDoubleQuote) {
      current += char;
      if (char === '"' && next === '"') {
        current += next;
        index += 1;
      } else if (char === '"') {
        inDoubleQuote = false;
      }
      continue;
    }

    if (char === "'") {
      inSingleQuote = true;
      current += char;
      continue;
    }

    if (char === '"') {
      inDoubleQuote = true;
      current += char;
      continue;
    }

    if (char === '(') {
      depth += 1;
      current += char;
      continue;
    }

    if (char === ')') {
      depth = Math.max(0, depth - 1);
      current += char;
      continue;
    }

    if (char === ',' && depth === 0) {
      items.push(current.trim());
      current = '';
      continue;
    }

    current += char;
  }

  if (current.trim() !== '') {
    items.push(current.trim());
  }

  return items;
}

function isUnsafeRawAuditSelectItem(selectItem: string): boolean {
  const normalized = selectItem.replace(/\s+/gu, ' ').trim();
  if (/^(?:"audit_events"\.)?\*(?:\s|$)/iu.test(normalized)) {
    return true;
  }

  const sensitiveColumns = [
    'actor_user_id',
    'endpoint_host',
    'endpoint_id',
    'endpoint_path',
    'endpoint_url',
    'metadata',
    'payload',
    'raw_metadata',
    'raw_payload',
    'request_id',
  ];

  return sensitiveColumns.some((column) => {
    const columnReference = `(?:(?:"audit_events"\\.)?"${column}"|audit_events\\.${column}|${column})`;
    const rawProjectionSuffix = `(?:$|\\s+(?:as\\s+)?(?:"[^"]+"|\\w+)$|::)`;
    return new RegExp(`^${columnReference}${rawProjectionSuffix}`, 'iu').test(normalized);
  });
}

function createObservedDatabase(
  connectionString: string,
  queryLog: string[],
): Kysely<PineDatabase> {
  return new Kysely<PineDatabase>({
    dialect: new PostgresDialect({
      pool: new Pool({
        connectionString,
        max: 10,
      }),
    }),
    log(event: LogEvent): void {
      if (event.level === 'query') {
        queryLog.push(event.query.sql);
      }
    },
  });
}

interface SeededProvider {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
}

interface SeededServer {
  readonly id: string;
}

interface SeededTool {
  readonly id: string;
}

interface SeededUser {
  readonly id: string;
}

async function seedProviderAnalyticsGraph(db: Kysely<PineDatabase>): Promise<{
  readonly provider: SeededProvider;
  readonly otherProvider: SeededProvider;
  readonly server: SeededServer;
  readonly tool: SeededTool;
  readonly user: SeededUser;
}> {
  const user = await insertUser(db, 'analytics-user@example.test');
  const provider = await insertProvider(db, {
    slug: 'pinecommerce',
    displayName: 'Pinecommerce',
  });
  const otherProvider = await insertProvider(db, {
    slug: 'otherprovider',
    displayName: 'Other Provider',
  });
  const server = await insertMcpServer(db, provider.id, 'pinecommerce-server');
  const tool = await insertMcpTool(db, server.id, 'search');

  return { provider, otherProvider, server, tool, user };
}

async function insertUser(db: Kysely<PineDatabase>, email: string): Promise<SeededUser> {
  return db
    .insertInto('pine_users')
    .values({
      auth_provider: 'dev',
      auth_subject: `dev|${email}`,
      email,
      display_name: 'Analytics User',
      roles: sql`'["provider_developer"]'::jsonb`,
      status: 'active',
    })
    .returning('id')
    .executeTakeFirstOrThrow();
}

async function insertProvider(
  db: Kysely<PineDatabase>,
  seed: { readonly slug: string; readonly displayName: string },
): Promise<SeededProvider> {
  const row = await db
    .insertInto('providers')
    .values({
      slug: seed.slug,
      display_name: seed.displayName,
      description: null,
      status: 'active',
    })
    .returning(['id', 'slug', 'display_name as displayName'])
    .executeTakeFirstOrThrow();

  return row;
}

async function insertMcpServer(
  db: Kysely<PineDatabase>,
  providerId: string,
  slug: string,
): Promise<SeededServer> {
  return db
    .insertInto('mcp_servers')
    .values({
      provider_id: providerId,
      category_id: null,
      slug,
      display_name: 'Pinecommerce Server',
      description: null,
      auth_boundary: 'provider',
      status: 'active',
    })
    .returning('id')
    .executeTakeFirstOrThrow();
}

async function insertMcpTool(
  db: Kysely<PineDatabase>,
  mcpServerId: string,
  name: string,
): Promise<SeededTool> {
  return db
    .insertInto('mcp_tools')
    .values({
      mcp_server_id: mcpServerId,
      name,
      wire_name: `pinecommerce__${name}`,
      display_name: 'Search',
      description: null,
      input_schema: sql`'{}'::jsonb`,
      output_schema: sql`'{}'::jsonb`,
      required_scopes: sql`'[]'::jsonb`,
      risk_level: 'low',
      default_permission: 'allow_after_connection',
      default_visibility: 'visible',
      status: 'active',
    })
    .returning('id')
    .executeTakeFirstOrThrow();
}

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

function providerEvent(seed: Partial<AuditEventSeed> & Pick<AuditEventSeed, 'targetId'>): AuditEventSeed {
  return auditEvent({ ...seed, targetType: 'provider' });
}

function serverEvent(seed: Partial<AuditEventSeed> & Pick<AuditEventSeed, 'targetId'>): AuditEventSeed {
  return auditEvent({ ...seed, targetType: 'mcp_server' });
}

function toolEvent(seed: Partial<AuditEventSeed> & Pick<AuditEventSeed, 'targetId'>): AuditEventSeed {
  return auditEvent({ ...seed, targetType: 'mcp_tool' });
}

function auditEvent(seed: Partial<AuditEventSeed> & Pick<AuditEventSeed, 'targetId'>): AuditEventSeed {
  return {
    eventType: seed.eventType ?? 'mcp.tool_call_completed',
    actorUserId: seed.actorUserId ?? null,
    targetType: seed.targetType ?? 'provider',
    targetId: seed.targetId,
    requestId: seed.requestId ?? `req_${Math.random().toString(16).slice(2)}`,
    environment: seed.environment ?? 'local',
    decision: seed.decision ?? 'allow',
    reason: seed.reason ?? 'ok',
    metadata: seed.metadata ?? {},
    createdAt: seed.createdAt ?? '2026-05-16T00:00:00.000Z',
  };
}

async function insertAuditEvents(
  db: Kysely<PineDatabase>,
  events: readonly AuditEventSeed[],
): Promise<void> {
  if (events.length === 0) {
    return;
  }

  await db
    .insertInto('audit_events')
    .values(
      events.map((event) => ({
        event_type: event.eventType,
        actor_user_id: event.actorUserId,
        target_type: event.targetType,
        target_id: event.targetId,
        request_id: event.requestId,
        environment: event.environment,
        decision: event.decision,
        reason: event.reason,
        metadata: sql`${JSON.stringify(event.metadata ?? {})}::jsonb`,
        created_at: new Date(event.createdAt),
      })),
    )
    .execute();
}

async function seedValidationRun(
  db: Kysely<PineDatabase>,
  seed: {
    readonly providerId: string;
    readonly userId: string;
    readonly status: 'queued' | 'running' | 'passed' | 'failed' | 'blocked' | 'cancelled';
    readonly environment: 'local' | 'dev' | 'uat' | 'prod';
    readonly createdAt: string;
    readonly safeFailureMessage?: string;
    readonly endpointHost?: string;
    readonly endpointPath?: string;
  },
): Promise<void> {
  const serverSubmission = await db
    .insertInto('mcp_server_submissions')
    .values({
      provider_id: seed.providerId,
      mcp_server_id: null,
      created_by_user_id: seed.userId,
      updated_by_user_id: seed.userId,
      submitted_by_user_id: null,
      reviewed_by_user_id: null,
      status: 'submitted',
      provider_slug: 'pinecommerce',
      mcp_server_slug: `validation-${seed.status}-${Date.parse(seed.createdAt)}`,
      mcp_server_display_name: 'Validation Server',
      description: null,
      category_slug: null,
      auth_boundary: 'provider',
      review_comment: null,
      created_at: new Date(seed.createdAt),
      updated_at: new Date(seed.createdAt),
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  const endpointSubmission = await db
    .insertInto('mcp_endpoint_submissions')
    .values({
      server_submission_id: serverSubmission.id,
      environment: seed.environment,
      endpoint_url: 'https://local.pinecommerce.example/mcp',
      transport: 'streamable_http',
      auth_type: 'oauth2',
      auth_config_ref: 'provider-auth-config:pinecommerce',
      auth_metadata: sql`'{}'::jsonb`,
      auth_secret_fingerprint: null,
      auth_secret_last_provided_at: null,
      status: 'active',
      created_at: new Date(seed.createdAt),
      updated_at: new Date(seed.createdAt),
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  await db
    .insertInto('mcp_endpoint_validation_runs')
    .values({
      server_submission_id: serverSubmission.id,
      endpoint_submission_id: endpointSubmission.id,
      provider_id: seed.providerId,
      requested_by_user_id: seed.userId,
      request_id: `req_validation_${Date.parse(seed.createdAt)}`,
      queue_job_id: null,
      status: seed.status,
      environment: seed.environment,
      transport: 'streamable_http',
      auth_type: 'oauth2',
      endpoint_host: seed.endpointHost ?? 'local.pinecommerce.example',
      endpoint_path: seed.endpointPath ?? '/mcp',
      safe_summary: null,
      safe_failure_code: null,
      safe_failure_message: seed.safeFailureMessage ?? null,
      attempt_count: 1,
      duration_ms: null,
      started_at: new Date(seed.createdAt),
      completed_at: new Date(seed.createdAt),
      created_at: new Date(seed.createdAt),
      updated_at: new Date(seed.createdAt),
    })
    .executeTakeFirstOrThrow();
}

async function clearProviderAnalyticsTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('mcp_endpoint_validation_checks').execute();
  await db.deleteFrom('mcp_endpoint_validation_runs').execute();
  await db.deleteFrom('mcp_endpoint_submissions').execute();
  await db.deleteFrom('mcp_server_submissions').execute();
  await db.deleteFrom('audit_events').execute();
  await db.deleteFrom('mcp_tools').execute();
  await db.deleteFrom('mcp_endpoints').execute();
  await db.deleteFrom('mcp_servers').execute();
  await db.deleteFrom('providers').execute();
  await db.deleteFrom('pine_users').execute();
}
