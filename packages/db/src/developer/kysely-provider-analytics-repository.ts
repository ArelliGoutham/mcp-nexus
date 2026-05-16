import {
  providerAnalyticsSummarySchema,
  type ProviderAnalyticsSummary,
} from '@pine-connect/audit';
import { sql, type Kysely, type Selectable } from 'kysely';
import type { McpEndpointValidationRunTable, PineDatabase } from '../database.js';

export type ProviderAnalyticsEnvironment = 'local' | 'dev' | 'uat' | 'prod';
export type ProviderAnalyticsBucket = 'hour' | 'day';

/**
 * Input accepted by the provider analytics projection repository.
 */
export interface GetProviderAnalyticsSummaryInput {
  readonly providerId: string;
  readonly environment: ProviderAnalyticsEnvironment;
  readonly from: Date;
  readonly to: Date;
  readonly bucket: ProviderAnalyticsBucket;
  readonly retentionDays: number;
  readonly smallCountThreshold: number;
  readonly now: Date;
}

type ValidationStatus = Selectable<McpEndpointValidationRunTable>['status'];

interface ProviderRow {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
}

interface AuditEventCounts {
  readonly toolCallCount: number;
  readonly allowedCount: number;
  readonly deniedCount: number;
  readonly errorCount: number;
  readonly confirmationRequiredCount: number;
  readonly reconnectRequiredCount: number;
  readonly listingViewCount: number;
  readonly connectStartCount: number;
}

interface AuditTotalsRow extends AuditEventCounts {
  readonly under250Ms: number;
  readonly under1000Ms: number;
  readonly under5000Ms: number;
  readonly over5000Ms: number;
  readonly unknownLatency: number;
  readonly lastEventAt: Date | null;
}

interface AuditBucketRow extends AuditEventCounts {
  readonly bucketStart: Date;
}

interface DenialCategoryRow {
  readonly category: string;
  readonly count: number;
}

interface ValidationCountsRow {
  readonly passedCount: number;
  readonly failedCount: number;
}

interface LatestValidationRunRow {
  readonly status: ValidationStatus;
  readonly createdAt: Date;
  readonly completedAt: Date | null;
}

const toolCallEventTypes = [
  'mcp.tool_call_completed',
  'mcp.tool_call_failed',
  'mcp.tool_call_decision',
  'runtime.tool_call_denied',
  'runtime.kill_switch_denied',
  'runtime.rate_limit_denied',
] as const;

const denialCategoryOrder = [
  'confirmation_required',
  'permission_denied',
  'policy_denied',
  'provider_unavailable',
  'rate_limited',
  'reconnect_required',
  'runtime_safety_blocked',
  'not_found_or_disabled',
  'unknown',
] as const;

/**
 * Kysely-backed provider analytics aggregate projection.
 */
export class KyselyProviderAnalyticsRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  /**
   * Returns safe aggregate analytics for a provider, environment, and bounded time window.
   */
  async getProviderAnalyticsSummary(
    input: GetProviderAnalyticsSummaryInput,
  ): Promise<ProviderAnalyticsSummary> {
    const provider = await this.db
      .selectFrom('providers')
      .select(['id', 'slug', 'display_name as displayName'])
      .where('id', '=', input.providerId)
      .executeTakeFirst();

    if (provider === undefined) {
      return providerAnalyticsSummarySchema.parse(
        buildEmptySummary({
          input,
          provider: {
            id: input.providerId,
            slug: 'unknown',
            displayName: 'Unknown provider',
          },
          from: boundedFrom(input),
        }),
      );
    }

    const from = boundedFrom(input);
    const auditBucketStart = bucketStartExpression(input.bucket, from);
    const [
      auditTotals,
      auditBucketRows,
      denialCategoryRows,
      validationCounts,
      latestValidationRun,
    ] = await Promise.all([
      auditBaseQuery(this.db, input, provider, from)
        .select(auditTotalsSelections)
        .executeTakeFirstOrThrow(),
      auditBaseQuery(this.db, input, provider, from)
        .select([
          auditBucketStart.as('bucketStart'),
          ...auditEventCountSelections(),
        ])
        .groupBy(sql`1`)
        .orderBy('bucketStart', 'asc')
        .execute(),
      auditBaseQuery(this.db, input, provider, from)
        .select([
          denialCategoryExpression().as('category'),
          sql<number>`count(*)::int`.as('count'),
        ])
        .where('decision', '=', 'deny')
        .groupBy(denialCategoryExpression())
        .execute(),
      this.db
        .selectFrom('mcp_endpoint_validation_runs')
        .select([
          sql<number>`(count(*) filter (where status = 'passed'))::int`.as('passedCount'),
          sql<number>`(
            count(*) filter (where status in ('failed', 'blocked'))
          )::int`.as('failedCount'),
        ])
        .where('provider_id', '=', provider.id)
        .where('environment', '=', input.environment)
        .where('created_at', '>=', from)
        .where('created_at', '<', input.to)
        .executeTakeFirstOrThrow(),
      this.db
        .selectFrom('mcp_endpoint_validation_runs')
        .select(['status', 'created_at as createdAt', 'completed_at as completedAt'])
        .where('provider_id', '=', provider.id)
        .where('environment', '=', input.environment)
        .where('created_at', '>=', from)
        .where('created_at', '<', input.to)
        .orderBy('created_at', 'desc')
        .limit(1)
        .executeTakeFirst(),
    ]);

    return providerAnalyticsSummarySchema.parse(
      buildSummary({
        input,
        provider,
        from,
        auditTotals,
        auditBucketRows,
        denialCategoryRows,
        validationCounts,
        latestValidationRun,
      }),
    );
  }
}

function auditBaseQuery(
  db: Kysely<PineDatabase>,
  input: GetProviderAnalyticsSummaryInput,
  provider: ProviderRow,
  from: Date,
) {
  return db
    .selectFrom('audit_events')
    .where('environment', '=', input.environment)
    .where('created_at', '>=', from)
    .where('created_at', '<', input.to)
    .where('event_type', 'in', [...toolCallEventTypes])
    .where(providerAuditScope(provider.id, provider.slug));
}

function providerAuditScope(providerId: string, providerSlug: string) {
  return sql<boolean>`(
    (target_type = 'provider' and target_id = ${providerId})
    or metadata->>'providerId' = ${providerId}
    or metadata->>'providerSlug' = ${providerSlug}
    or (
      target_type = 'mcp_server'
      and target_id in (
        select id::text from mcp_servers where provider_id = ${providerId}
      )
    )
    or (
      target_type = 'mcp_tool'
      and target_id in (
        select mcp_tools.id::text
        from mcp_tools
        inner join mcp_servers on mcp_servers.id = mcp_tools.mcp_server_id
        where mcp_servers.provider_id = ${providerId}
      )
    )
  )`;
}

function boundedFrom(input: GetProviderAnalyticsSummaryInput): Date {
  const retentionStart = new Date(input.now.getTime() - input.retentionDays * 24 * 60 * 60 * 1000);
  return input.from > retentionStart ? input.from : retentionStart;
}

function auditTotalsSelections() {
  return [
    ...auditEventCountSelections(),
    sql<number>`(
      count(*) filter (
        where ${validDurationMsExpression()} and (metadata->>'durationMs')::numeric < 250
      )
    )::int`.as('under250Ms'),
    sql<number>`(
      count(*) filter (
        where ${validDurationMsExpression()}
          and (metadata->>'durationMs')::numeric >= 250
          and (metadata->>'durationMs')::numeric < 1000
      )
    )::int`.as('under1000Ms'),
    sql<number>`(
      count(*) filter (
        where ${validDurationMsExpression()}
          and (metadata->>'durationMs')::numeric >= 1000
          and (metadata->>'durationMs')::numeric < 5000
      )
    )::int`.as('under5000Ms'),
    sql<number>`(
      count(*) filter (
        where ${validDurationMsExpression()} and (metadata->>'durationMs')::numeric >= 5000
      )
    )::int`.as('over5000Ms'),
    sql<number>`(
      count(*) filter (where not (${validDurationMsExpression()}))
    )::int`.as('unknownLatency'),
    sql<Date | null>`max(created_at)`.as('lastEventAt'),
  ];
}

function auditEventCountSelections() {
  return [
    sql<number>`count(*)::int`.as('toolCallCount'),
    sql<number>`(count(*) filter (where decision = 'allow'))::int`.as('allowedCount'),
    sql<number>`(count(*) filter (where decision = 'deny'))::int`.as('deniedCount'),
    sql<number>`(
      count(*) filter (where decision = 'error' or event_type = 'mcp.tool_call_failed')
    )::int`.as('errorCount'),
    sql<number>`(
      count(*) filter (
        where decision = 'deny' and ${denialCategoryExpression()} = 'confirmation_required'
      )
    )::int`.as('confirmationRequiredCount'),
    sql<number>`(
      count(*) filter (
        where decision = 'deny' and ${denialCategoryExpression()} = 'reconnect_required'
      )
    )::int`.as('reconnectRequiredCount'),
    sql<number>`0::int`.as('listingViewCount'),
    sql<number>`0::int`.as('connectStartCount'),
  ];
}

function validDurationMsExpression() {
  return sql<boolean>`coalesce((
    jsonb_typeof(metadata->'durationMs') = 'number'
    and (metadata->>'durationMs')::numeric >= 0
  ), false)`;
}

function bucketStartExpression(bucket: ProviderAnalyticsBucket, from: Date) {
  return bucket === 'hour'
    ? sql<Date>`(
        ${from}::timestamptz
        + (floor(extract(epoch from (created_at - ${from}::timestamptz)) / 3600)::int * interval '1 hour')
      )`
    : sql<Date>`(
        ${from}::timestamptz
        + (floor(extract(epoch from (created_at - ${from}::timestamptz)) / 86400)::int * interval '1 day')
      )`;
}

function denialCategoryExpression() {
  return sql<string>`case
    when lower(reason || ' ' || coalesce(metadata->>'reasonCode', '')) like '%confirm%'
      then 'confirmation_required'
    when lower(reason || ' ' || coalesce(metadata->>'reasonCode', '')) like '%reconnect%'
      or lower(reason || ' ' || coalesce(metadata->>'reasonCode', '')) like '%connection_required%'
      then 'reconnect_required'
    when lower(reason || ' ' || coalesce(metadata->>'reasonCode', '')) like '%rate%'
      then 'rate_limited'
    when lower(reason || ' ' || coalesce(metadata->>'reasonCode', '')) like '%permission%'
      or lower(reason || ' ' || coalesce(metadata->>'reasonCode', '')) like '%scope%'
      then 'permission_denied'
    when lower(reason || ' ' || coalesce(metadata->>'reasonCode', '')) like '%policy%'
      then 'policy_denied'
    when lower(reason || ' ' || coalesce(metadata->>'reasonCode', '')) like '%kill%'
      or lower(reason || ' ' || coalesce(metadata->>'reasonCode', '')) like '%safety%'
      then 'runtime_safety_blocked'
    when lower(reason || ' ' || coalesce(metadata->>'reasonCode', '')) like '%unavailable%'
      or lower(reason || ' ' || coalesce(metadata->>'reasonCode', '')) like '%timeout%'
      then 'provider_unavailable'
    when lower(reason || ' ' || coalesce(metadata->>'reasonCode', '')) like '%not_found%'
      or lower(reason || ' ' || coalesce(metadata->>'reasonCode', '')) like '%disabled%'
      then 'not_found_or_disabled'
    else 'unknown'
  end`;
}

function buildSummary(args: {
  readonly input: GetProviderAnalyticsSummaryInput;
  readonly provider: ProviderRow;
  readonly from: Date;
  readonly auditTotals: AuditTotalsRow;
  readonly auditBucketRows: readonly AuditBucketRow[];
  readonly denialCategoryRows: readonly DenialCategoryRow[];
  readonly validationCounts: ValidationCountsRow;
  readonly latestValidationRun: LatestValidationRunRow | undefined;
}) {
  const buckets = createBuckets(args.from, args.input.to, args.input.bucket);
  const bucketCounts = new Map(
    args.auditBucketRows.map((row) => [row.bucketStart.toISOString(), eventCountsFromRow(row)]),
  );
  const totals = {
    ...eventCountsFromRow(args.auditTotals),
    validationPassCount: args.validationCounts.passedCount,
    validationFailCount: args.validationCounts.failedCount,
  };
  const latencyBands = {
    under250Ms: args.auditTotals.under250Ms,
    under1000Ms: args.auditTotals.under1000Ms,
    under5000Ms: args.auditTotals.under5000Ms,
    over5000Ms: args.auditTotals.over5000Ms,
    unknown: args.auditTotals.unknownLatency,
  };
  const denialCounts = new Map(
    args.denialCategoryRows.map((row) => [row.category, row.count] as const),
  );
  const validationHealth = summarizeValidationProjection(
    args.validationCounts,
    args.latestValidationRun,
  );
  const lastEventAt = args.auditTotals.lastEventAt;

  return {
    provider: {
      id: args.provider.id,
      slug: args.provider.slug,
      displayName: args.provider.displayName,
    },
    environment: args.input.environment,
    window: {
      from: args.from.toISOString(),
      to: args.input.to.toISOString(),
      bucket: args.input.bucket,
      retentionDays: args.input.retentionDays,
    },
    generatedAt: args.input.now.toISOString(),
    freshness: {
      lastEventAt: lastEventAt?.toISOString() ?? null,
      stalenessSeconds:
        lastEventAt === null
          ? 0
          : Math.max(0, Math.floor((args.input.now.getTime() - lastEventAt.getTime()) / 1000)),
    },
    privacy: {
      smallCountThreshold: args.input.smallCountThreshold,
      suppressed: false,
    },
    totals,
    latencyBands,
    denialReasons: denialCategoryOrder
      .filter((category) => denialCounts.has(category))
      .map((category) => ({
        category,
        count: denialCounts.get(category) ?? 0,
        suppressed: false,
      })),
    buckets: buckets.map((bucket) => ({
      start: bucket.start.toISOString(),
      end: bucket.end.toISOString(),
      ...(bucketCounts.get(bucket.start.toISOString()) ?? emptyEventCounts()),
      suppressed: false,
    })),
    validationHealth,
  };
}

function buildEmptySummary(args: {
  readonly input: GetProviderAnalyticsSummaryInput;
  readonly provider: ProviderRow;
  readonly from: Date;
}) {
  return buildSummary({
    input: args.input,
    provider: args.provider,
    from: args.from,
    auditTotals: emptyAuditTotals(),
    auditBucketRows: [],
    denialCategoryRows: [],
    validationCounts: { passedCount: 0, failedCount: 0 },
    latestValidationRun: undefined,
  });
}

function eventCountsFromRow(row: AuditEventCounts): AuditEventCounts {
  return {
    toolCallCount: row.toolCallCount,
    allowedCount: row.allowedCount,
    deniedCount: row.deniedCount,
    errorCount: row.errorCount,
    confirmationRequiredCount: row.confirmationRequiredCount,
    reconnectRequiredCount: row.reconnectRequiredCount,
    listingViewCount: row.listingViewCount,
    connectStartCount: row.connectStartCount,
  };
}

function summarizeValidationProjection(
  counts: ValidationCountsRow,
  latestRun: LatestValidationRunRow | undefined,
) {
  return {
    latestStatus: latestRun === undefined ? 'not_run' : mapValidationStatus(latestRun.status),
    passedCount: counts.passedCount,
    failedCount: counts.failedCount,
    suppressed: false,
    lastRunAt:
      latestRun === undefined
        ? null
        : (latestRun.completedAt ?? latestRun.createdAt).toISOString(),
  };
}

function mapValidationStatus(status: ValidationStatus) {
  if (status === 'queued') {
    return 'pending';
  }
  if (status === 'blocked' || status === 'cancelled') {
    return 'failed';
  }
  if (status === 'passed' || status === 'failed' || status === 'running') {
    return status;
  }
  return 'unknown';
}

function createBuckets(from: Date, to: Date, bucket: ProviderAnalyticsBucket) {
  const buckets: Array<{
    readonly start: Date;
    readonly end: Date;
    readonly counts: AuditEventCounts;
  }> = [];
  let cursor = new Date(from);

  while (cursor < to && buckets.length < 744) {
    const end = addBucket(cursor, bucket);
    buckets.push({
      start: cursor,
      end: end < to ? end : new Date(to),
      counts: emptyEventCounts(),
    });
    cursor = end;
  }

  return buckets;
}

function addBucket(date: Date, bucket: ProviderAnalyticsBucket): Date {
  const next = new Date(date);
  if (bucket === 'hour') {
    next.setUTCHours(next.getUTCHours() + 1);
    return next;
  }

  next.setUTCDate(next.getUTCDate() + 1);
  return next;
}

function emptyAuditTotals(): AuditTotalsRow {
  return {
    ...emptyEventCounts(),
    under250Ms: 0,
    under1000Ms: 0,
    under5000Ms: 0,
    over5000Ms: 0,
    unknownLatency: 0,
    lastEventAt: null,
  };
}

function emptyEventCounts(): AuditEventCounts {
  return {
    toolCallCount: 0,
    allowedCount: 0,
    deniedCount: 0,
    errorCount: 0,
    confirmationRequiredCount: 0,
    reconnectRequiredCount: 0,
    listingViewCount: 0,
    connectStartCount: 0,
  };
}
