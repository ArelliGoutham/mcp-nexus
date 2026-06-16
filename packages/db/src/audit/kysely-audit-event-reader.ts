import {
  auditEventReadFilterSchema,
  maskedAuditEventSchema,
  maskAuditActorId,
  maskAuditMetadata,
  operationsSummarySchema,
  type MaskedAuditEventList,
  type OperationsProviderHealth,
  type OperationsSummary,
} from '@pine-connect/audit';
import { sql, type Kysely, type Selectable } from 'kysely';
import type { AuditEventTable, PineDatabase, ProviderTable } from '../database.js';

type AuditEventRow = Selectable<AuditEventTable>;
type ProviderRow = Selectable<ProviderTable>;
type CountValue = string | number | bigint;
type OperationsStatus = OperationsProviderHealth['status'];
type Environment = OperationsSummary['environment'];
const operationalUnsafeMetadataKeyPattern =
  /endpoint[_-]?url|auth[_-]?config[_-]?ref|provider[_-]?response[_-]?body|response[_-]?body/iu;

interface ProviderCountRow {
  readonly providerId: string;
  readonly count: CountValue;
}

interface AuditSignalRow {
  readonly providerId: string;
  readonly eventType: string;
  readonly decision: 'deny' | 'error';
  readonly reason: string;
  readonly createdAt: Date;
}

/**
 * Kysely-backed read adapter for masked audit events and operations summaries.
 */
export class KyselyAuditEventReader {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  /**
   * Lists masked audit events for admin audit views.
   */
  async listAuditEvents(input: unknown): Promise<MaskedAuditEventList> {
    const filter = auditEventReadFilterSchema.parse(input);
    let query = this.db
      .selectFrom('audit_events')
      .select([
        'id',
        'event_type',
        'actor_user_id',
        'target_type',
        'target_id',
        'request_id',
        'environment',
        'decision',
        'reason',
        'metadata',
        'created_at',
      ])
      .orderBy('created_at', 'desc')
      .orderBy('id', 'desc')
      .limit(filter.limit);

    if (filter.eventType !== undefined) {
      query = query.where('event_type', '=', filter.eventType);
    }

    if (filter.targetType !== undefined) {
      query = query.where('target_type', '=', filter.targetType);
    }

    if (filter.targetId !== undefined) {
      query = query.where('target_id', '=', filter.targetId);
    }

    if (filter.requestId !== undefined) {
      query = query.where('request_id', '=', filter.requestId);
    }

    if (filter.actorUserId !== undefined) {
      query = query.where('actor_user_id', '=', filter.actorUserId);
    }

    if (filter.environment !== undefined) {
      query = query.where('environment', '=', filter.environment);
    }

    if (filter.decision !== undefined) {
      query = query.where('decision', '=', filter.decision);
    }

    if (filter.createdAfter !== undefined) {
      query = query.where('created_at', '>=', new Date(filter.createdAfter));
    }

    if (filter.createdBefore !== undefined) {
      query = query.where('created_at', '<=', new Date(filter.createdBefore));
    }

    const rows = await query.execute();

    return {
      events: rows.map(mapAuditEventRow),
      limit: filter.limit,
    };
  }

  /**
   * Lists raw audit events attributed to one user for GDPR Article 15 SAR responses.
   */
  async listUserAuditEventsForSar(input: {
    readonly actorUserId: string;
    readonly createdAfter: Date;
    readonly limit: number;
  }): Promise<{
    readonly events: ReadonlyArray<{
      readonly event_type: string;
      readonly target_type: string;
      readonly decision: string;
      readonly reason: string;
      readonly environment: string;
      readonly created_at: Date;
    }>;
    readonly total: number;
  }> {
    const [rows, countRow] = await Promise.all([
      this.db
        .selectFrom('audit_events')
        .select([
          'event_type',
          'target_type',
          'decision',
          'reason',
          'environment',
          'created_at',
        ])
        .where('actor_user_id', '=', input.actorUserId)
        .where('created_at', '>=', input.createdAfter)
        .orderBy('created_at', 'desc')
        .limit(input.limit)
        .execute(),
      this.db
        .selectFrom('audit_events')
        .select(sql<CountValue>`count(*)`.as('count'))
        .where('actor_user_id', '=', input.actorUserId)
        .where('created_at', '>=', input.createdAfter)
        .executeTakeFirstOrThrow(),
    ]);

    return {
      events: rows,
      total: Number(countRow.count),
    };
  }

  /**
   * Summarizes provider operations health from registry state and recent audit signals only.
   */
  async getOperationsSummary(environment: string): Promise<OperationsSummary> {
    const parsedEnvironment = operationsSummarySchema.shape.environment.parse(environment);
    const [
      providers,
      serverCounts,
      endpointCounts,
      toolCounts,
      providerSignals,
      serverSignals,
      toolSignals,
    ] = await Promise.all([
      this.db
        .selectFrom('providers')
        .select(['id', 'slug', 'display_name', 'status'])
        .orderBy('slug', 'asc')
        .execute(),
      this.db
        .selectFrom('mcp_servers')
        .select(['provider_id as providerId', sql<CountValue>`count(*)`.as('count')])
        .groupBy('provider_id')
        .execute(),
      this.db
        .selectFrom('mcp_servers')
        .innerJoin('mcp_endpoints', 'mcp_endpoints.mcp_server_id', 'mcp_servers.id')
        .select(['mcp_servers.provider_id as providerId', sql<CountValue>`count(*)`.as('count')])
        .where('mcp_endpoints.environment', '=', parsedEnvironment)
        .where('mcp_endpoints.status', '=', 'active')
        .where('mcp_servers.status', '=', 'active')
        .groupBy('mcp_servers.provider_id')
        .execute(),
      this.db
        .selectFrom('mcp_servers')
        .innerJoin('mcp_tools', 'mcp_tools.mcp_server_id', 'mcp_servers.id')
        .select(['mcp_servers.provider_id as providerId', sql<CountValue>`count(*)`.as('count')])
        .groupBy('mcp_servers.provider_id')
        .execute(),
      this.db
        .selectFrom('audit_events')
        .select([
          'target_id as providerId',
          'event_type as eventType',
          'decision',
          'reason',
          'created_at as createdAt',
        ])
        .where('target_type', '=', 'provider')
        .where('target_id', 'is not', null)
        .where('environment', '=', parsedEnvironment)
        .where('decision', 'in', ['deny', 'error'])
        .where('created_at', '>=', sql<Date>`now() - interval '7 days'`)
        .orderBy('created_at', 'desc')
        .execute(),
      this.db
        .selectFrom('audit_events')
        .innerJoin('mcp_servers', (join) =>
          join.on(sql<boolean>`mcp_servers.id::text = audit_events.target_id`),
        )
        .select([
          'mcp_servers.provider_id as providerId',
          'audit_events.event_type as eventType',
          'audit_events.decision',
          'audit_events.reason',
          'audit_events.created_at as createdAt',
        ])
        .where('audit_events.target_type', '=', 'mcp_server')
        .where('audit_events.environment', '=', parsedEnvironment)
        .where('audit_events.decision', 'in', ['deny', 'error'])
        .where('audit_events.created_at', '>=', sql<Date>`now() - interval '7 days'`)
        .orderBy('audit_events.created_at', 'desc')
        .execute(),
      this.db
        .selectFrom('audit_events')
        .innerJoin('mcp_tools', (join) =>
          join.on(sql<boolean>`mcp_tools.id::text = audit_events.target_id`),
        )
        .innerJoin('mcp_servers', 'mcp_servers.id', 'mcp_tools.mcp_server_id')
        .select([
          'mcp_servers.provider_id as providerId',
          'audit_events.event_type as eventType',
          'audit_events.decision',
          'audit_events.reason',
          'audit_events.created_at as createdAt',
        ])
        .where('audit_events.target_type', '=', 'mcp_tool')
        .where('audit_events.environment', '=', parsedEnvironment)
        .where('audit_events.decision', 'in', ['deny', 'error'])
        .where('audit_events.created_at', '>=', sql<Date>`now() - interval '7 days'`)
        .orderBy('audit_events.created_at', 'desc')
        .execute(),
    ]);

    const serverCountByProvider = toCountMap(serverCounts);
    const endpointCountByProvider = toCountMap(endpointCounts);
    const toolCountByProvider = toCountMap(toolCounts);
    const signalByProvider = summarizeSignals([
      ...(providerSignals as readonly AuditSignalRow[]),
      ...(serverSignals as readonly AuditSignalRow[]),
      ...(toolSignals as readonly AuditSignalRow[]),
    ]);
    const providerSummaries = providers
      .map((provider) =>
        mapProviderHealth({
          provider,
          environment: parsedEnvironment,
          mcpServerCount: serverCountByProvider.get(provider.id) ?? 0,
          endpointCount: endpointCountByProvider.get(provider.id) ?? 0,
          toolCount: toolCountByProvider.get(provider.id) ?? 0,
          signal: signalByProvider.get(provider.id),
        }),
      )
      .sort(compareProviderHealth);

    return operationsSummarySchema.parse({
      environment: parsedEnvironment,
      generatedAt: new Date().toISOString(),
      totals: {
        providerCount: providers.length,
        mcpServerCount: sumCounts(serverCountByProvider),
        endpointCount: sumCounts(endpointCountByProvider),
        toolCount: sumCounts(toolCountByProvider),
        healthyProviderCount: providerSummaries.filter((provider) => provider.status === 'healthy')
          .length,
        degradedProviderCount: providerSummaries.filter(
          (provider) => provider.status === 'degraded',
        ).length,
        unavailableProviderCount: providerSummaries.filter(
          (provider) => provider.status === 'unavailable',
        ).length,
      },
      providers: providerSummaries,
    });
  }
}

function mapAuditEventRow(row: AuditEventRow): ReturnType<typeof maskedAuditEventSchema.parse> {
  return maskedAuditEventSchema.parse({
    id: row.id,
    eventType: row.event_type,
    actorUserId: maskAuditActorId(row.actor_user_id),
    targetType: row.target_type,
    targetId: row.target_id,
    requestId: row.request_id,
    environment: row.environment,
    decision: row.decision,
    reason: row.reason,
    metadata: maskOperationalMetadata(maskAuditMetadata(row.metadata)),
    createdAt: row.created_at.toISOString(),
  });
}

function maskOperationalMetadata(value: Record<string, unknown>): Record<string, unknown> {
  return maskOperationalMetadataValue(value) as Record<string, unknown>;
}

function maskOperationalMetadataValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => maskOperationalMetadataValue(item));
  }

  if (value === null || typeof value !== 'object') {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, nestedValue], index) => {
      if (operationalUnsafeMetadataKeyPattern.test(key)) {
        return [`redacted_${index}`, '[redacted]'];
      }

      return [key, maskOperationalMetadataValue(nestedValue)];
    }),
  );
}

function toCountMap(rows: readonly ProviderCountRow[]): Map<string, number> {
  return new Map(
    rows.map((row) => [
      row.providerId,
      typeof row.count === 'bigint' ? Number(row.count) : Number(row.count),
    ]),
  );
}

function sumCounts(counts: ReadonlyMap<string, number>): number {
  return [...counts.values()].reduce((total, count) => total + count, 0);
}

function summarizeSignals(
  rows: readonly AuditSignalRow[],
): Map<string, { denyCount: number; errorCount: number; lastSignal: AuditSignalRow | null }> {
  const summary = new Map<
    string,
    { denyCount: number; errorCount: number; lastSignal: AuditSignalRow | null }
  >();

  for (const row of rows) {
    const current = summary.get(row.providerId) ?? {
      denyCount: 0,
      errorCount: 0,
      lastSignal: null,
    };

    if (row.decision === 'deny') {
      current.denyCount += 1;
    } else {
      current.errorCount += 1;
    }

    if (
      current.lastSignal === null ||
      row.createdAt.getTime() > current.lastSignal.createdAt.getTime()
    ) {
      current.lastSignal = row;
    }
    summary.set(row.providerId, current);
  }

  return summary;
}

function mapProviderHealth(input: {
  readonly provider: Pick<ProviderRow, 'id' | 'slug' | 'display_name' | 'status'>;
  readonly environment: Environment;
  readonly mcpServerCount: number;
  readonly endpointCount: number;
  readonly toolCount: number;
  readonly signal:
    | { readonly denyCount: number; readonly errorCount: number; readonly lastSignal: AuditSignalRow | null }
    | undefined;
}): OperationsProviderHealth {
  const recentDenyCount = input.signal?.denyCount ?? 0;
  const recentErrorCount = input.signal?.errorCount ?? 0;
  const enabled = input.provider.status === 'active';
  const status = determineOperationsStatus({
    registryStatus: input.provider.status,
    endpointCount: input.endpointCount,
    recentDenyCount,
    recentErrorCount,
  });

  return {
    providerId: input.provider.id,
    providerSlug: input.provider.slug,
    displayName: input.provider.display_name,
    environment: input.environment,
    status,
    enabled,
    mcpServerCount: input.mcpServerCount,
    endpointCount: input.endpointCount,
    toolCount: input.toolCount,
    recentDenyCount,
    recentErrorCount,
    lastSignal: input.signal?.lastSignal
      ? {
          eventType: input.signal.lastSignal.eventType,
          decision: input.signal.lastSignal.decision,
          reason: input.signal.lastSignal.reason,
          createdAt: input.signal.lastSignal.createdAt.toISOString(),
        }
      : null,
  };
}

function determineOperationsStatus(input: {
  readonly registryStatus: ProviderRow['status'];
  readonly endpointCount: number;
  readonly recentDenyCount: number;
  readonly recentErrorCount: number;
}): OperationsStatus {
  if (input.registryStatus === 'disabled' || input.registryStatus === 'archived') {
    return 'unavailable';
  }

  if (
    input.registryStatus !== 'active' ||
    input.endpointCount === 0 ||
    input.recentDenyCount > 0 ||
    input.recentErrorCount > 0
  ) {
    return 'degraded';
  }

  return 'healthy';
}

function compareProviderHealth(
  left: OperationsProviderHealth,
  right: OperationsProviderHealth,
): number {
  if (left.enabled !== right.enabled) {
    return left.enabled ? -1 : 1;
  }

  return left.providerSlug.localeCompare(right.providerSlug);
}
