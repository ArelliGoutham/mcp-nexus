import type {
  EndpointAuthType,
  EndpointEnvironment,
  EndpointTransport,
  JsonObject,
} from '@mcp-nexus/registry';
import { sql, type Kysely, type Selectable } from 'kysely';
import type {
  McpEndpointSubmissionTable,
  McpEndpointValidationCheckStatus,
  McpEndpointValidationCheckTable,
  McpEndpointValidationCheckType,
  McpEndpointValidationRunStatus,
  McpEndpointValidationRunTable,
  McpServerSubmissionTable,
  PineDatabase,
} from '../database.js';

const RUN_STATUSES = new Set<McpEndpointValidationRunStatus>([
  'queued',
  'running',
  'passed',
  'failed',
  'blocked',
  'cancelled',
]);
const TERMINAL_RUN_STATUSES = new Set<McpEndpointValidationRunStatus>([
  'passed',
  'failed',
  'blocked',
  'cancelled',
]);
const CHECK_STATUSES = new Set<McpEndpointValidationCheckStatus>([
  'queued',
  'running',
  'passed',
  'failed',
  'skipped',
]);

/**
 * Safe check evidence returned by developer/admin read methods.
 */
export interface StoredMcpEndpointValidationCheck {
  readonly id: string;
  readonly validationRunId: string;
  readonly checkType: McpEndpointValidationCheckType;
  readonly status: McpEndpointValidationCheckStatus;
  readonly safeCode: string | null;
  readonly safeMessage: string | null;
  readonly httpStatus: number | null;
  readonly retryable: boolean;
  readonly durationMs: number | null;
  readonly safeMetadata: JsonObject;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Safe validation run evidence returned by developer/admin read methods.
 */
export interface StoredMcpEndpointValidationRun {
  readonly id: string;
  readonly serverSubmissionId: string;
  readonly endpointSubmissionId: string;
  readonly providerId: string;
  readonly requestedByUserId: string | null;
  readonly requestId: string;
  readonly queueJobId: string | null;
  readonly status: McpEndpointValidationRunStatus;
  readonly environment: EndpointEnvironment;
  readonly transport: EndpointTransport;
  readonly authType: EndpointAuthType;
  readonly endpointHost: string;
  readonly endpointPath: string;
  readonly safeSummary: string | null;
  readonly safeFailureCode: string | null;
  readonly safeFailureMessage: string | null;
  readonly attemptCount: number;
  readonly durationMs: number | null;
  readonly startedAt: Date | null;
  readonly completedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly checks: readonly StoredMcpEndpointValidationCheck[];
}

/**
 * Input accepted when a developer requests validation for one endpoint draft.
 */
export interface CreateMcpEndpointValidationRunInput {
  readonly serverSubmissionId: string;
  readonly endpointSubmissionId: string;
  readonly requestedByUserId: string;
  readonly requestId: string;
}

/**
 * Input accepted when writing one validation check result.
 */
export interface WriteMcpEndpointValidationCheckResultInput {
  readonly validationRunId: string;
  readonly checkType: McpEndpointValidationCheckType;
  readonly status: string;
  readonly safeCode: string | null;
  readonly safeMessage: string | null;
  readonly httpStatus: number | null;
  readonly retryable: boolean;
  readonly durationMs: number | null;
  readonly safeMetadata: JsonObject;
}

/**
 * Input accepted when completing a validation run.
 */
export interface CompleteMcpEndpointValidationRunInput {
  readonly validationRunId: string;
  readonly status: string;
  readonly safeSummary: string | null;
  readonly safeFailureCode: string | null;
  readonly safeFailureMessage: string | null;
  readonly durationMs: number | null;
}

/**
 * Backend-only target details for the validation worker. Never return this type
 * through API routes or safe read methods.
 */
export interface McpEndpointValidationBackendTarget {
  readonly validationRunId: string;
  readonly serverSubmissionId: string;
  readonly endpointSubmissionId: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly environment: EndpointEnvironment;
  readonly endpointUrl: string;
  readonly transport: EndpointTransport;
  readonly authType: EndpointAuthType;
  readonly authConfigRef: string | null;
  readonly authMetadata: JsonObject;
}

type ValidationRunRow = Selectable<McpEndpointValidationRunTable>;
type ValidationCheckRow = Selectable<McpEndpointValidationCheckTable>;
type EndpointSubmissionRow = Selectable<McpEndpointSubmissionTable>;
type ServerSubmissionRow = Selectable<McpServerSubmissionTable>;

/**
 * Kysely-backed repository for provider-side MCP endpoint validation evidence.
 *
 * Safe read methods return only endpoint snapshots and sanitized check details.
 * Raw endpoint URLs/auth refs are available only through the backend target
 * method used by validation workers after authorization checks have passed.
 */
export class KyselyMcpEndpointValidationRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  /**
   * Creates a queued validation run and default check rows for one endpoint.
   */
  async createQueuedRun(
    input: CreateMcpEndpointValidationRunInput,
  ): Promise<StoredMcpEndpointValidationRun> {
    const target = await this.findEndpointForRunCreation(input);
    if (!target) {
      throw new Error('Endpoint submission does not belong to the server submission.');
    }

    const endpointSnapshot = safeEndpointSnapshot(target.endpoint.endpoint_url);
    return this.db.transaction().execute(async (transaction) => {
      const run = await transaction
        .insertInto('mcp_endpoint_validation_runs')
        .values({
          server_submission_id: input.serverSubmissionId,
          endpoint_submission_id: input.endpointSubmissionId,
          provider_id: target.server.provider_id,
          requested_by_user_id: input.requestedByUserId,
          request_id: input.requestId,
          status: 'queued',
          environment: target.endpoint.environment,
          transport: target.endpoint.transport,
          auth_type: target.endpoint.auth_type,
          endpoint_host: endpointSnapshot.host,
          endpoint_path: endpointSnapshot.path,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      await transaction
        .insertInto('mcp_endpoint_validation_checks')
        .values(
          checkTypesForEndpoint(target.endpoint.auth_type).map((checkType) => ({
            validation_run_id: run.id,
            check_type: checkType,
            status: 'queued' as const,
          })),
        )
        .execute();

      return mapRunWithChecks(run, await findCheckRows(transaction, run.id));
    });
  }

  /**
   * Lists safe validation history for a developer-owned MCP server submission.
   */
  async listForDeveloperSubmission(input: {
    readonly submissionId: string;
    readonly userId: string;
  }): Promise<readonly StoredMcpEndpointValidationRun[]> {
    const rows = await this.db
      .selectFrom('mcp_endpoint_validation_runs')
      .innerJoin(
        'mcp_server_submissions',
        'mcp_server_submissions.id',
        'mcp_endpoint_validation_runs.server_submission_id',
      )
      .innerJoin(
        'provider_developer_memberships',
        'provider_developer_memberships.provider_id',
        'mcp_server_submissions.provider_id',
      )
      .selectAll('mcp_endpoint_validation_runs')
      .where('mcp_endpoint_validation_runs.server_submission_id', '=', input.submissionId)
      .where('provider_developer_memberships.user_id', '=', input.userId)
      .where('provider_developer_memberships.status', '=', 'active')
      .orderBy('mcp_endpoint_validation_runs.created_at', 'desc')
      .execute();

    return this.mapRunsWithChecks(rows);
  }

  /**
   * Lists safe validation evidence for MCP Nexus admin review.
   */
  async listForAdminSubmission(
    submissionId: string,
  ): Promise<readonly StoredMcpEndpointValidationRun[]> {
    const rows = await this.db
      .selectFrom('mcp_endpoint_validation_runs')
      .selectAll()
      .where('server_submission_id', '=', submissionId)
      .orderBy('created_at', 'desc')
      .execute();

    return this.mapRunsWithChecks(rows);
  }

  /**
   * Claims one queued validation run for worker execution.
   */
  async claimQueuedRun(
    validationRunId: string,
    queueJobId: string,
  ): Promise<StoredMcpEndpointValidationRun | null> {
    const row = await this.db
      .updateTable('mcp_endpoint_validation_runs')
      .set({
        status: 'running',
        queue_job_id: queueJobId,
        started_at: sql<Date>`now()`,
        attempt_count: sql<number>`attempt_count + 1`,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', validationRunId)
      .where('status', '=', 'queued')
      .returningAll()
      .executeTakeFirst();

    return row ? mapRunWithChecks(row, await findCheckRows(this.db, row.id)) : null;
  }

  /**
   * Writes one sanitized check result.
   */
  async writeCheckResult(
    input: WriteMcpEndpointValidationCheckResultInput,
  ): Promise<StoredMcpEndpointValidationCheck | null> {
    assertSupportedCheckStatus(input.status);

    const row = await this.db
      .updateTable('mcp_endpoint_validation_checks')
      .set({
        status: input.status,
        safe_code: input.safeCode,
        safe_message: input.safeMessage,
        http_status: input.httpStatus,
        retryable: input.retryable,
        duration_ms: input.durationMs,
        safe_metadata: input.safeMetadata,
        updated_at: sql<Date>`now()`,
      })
      .where('validation_run_id', '=', input.validationRunId)
      .where('check_type', '=', input.checkType)
      .returningAll()
      .executeTakeFirst();

    return row ? mapCheckRow(row) : null;
  }

  /**
   * Completes a validation run with a terminal sanitized status.
   */
  async completeRun(
    input: CompleteMcpEndpointValidationRunInput,
  ): Promise<StoredMcpEndpointValidationRun | null> {
    assertSupportedTerminalRunStatus(input.status);

    const row = await this.db
      .updateTable('mcp_endpoint_validation_runs')
      .set({
        status: input.status,
        safe_summary: input.safeSummary,
        safe_failure_code: input.safeFailureCode,
        safe_failure_message: input.safeFailureMessage,
        duration_ms: input.durationMs,
        completed_at: sql<Date>`now()`,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', input.validationRunId)
      .returningAll()
      .executeTakeFirst();

    return row ? mapRunWithChecks(row, await findCheckRows(this.db, row.id)) : null;
  }

  /**
   * Finds raw backend-only endpoint details for a claimed validation run.
   */
  async findBackendTargetByRunId(
    validationRunId: string,
  ): Promise<McpEndpointValidationBackendTarget | null> {
    const row = await this.db
      .selectFrom('mcp_endpoint_validation_runs')
      .innerJoin(
        'mcp_endpoint_submissions',
        'mcp_endpoint_submissions.id',
        'mcp_endpoint_validation_runs.endpoint_submission_id',
      )
      .innerJoin(
        'mcp_server_submissions',
        'mcp_server_submissions.id',
        'mcp_endpoint_validation_runs.server_submission_id',
      )
      .select([
        'mcp_endpoint_validation_runs.id as validationRunId',
        'mcp_endpoint_validation_runs.server_submission_id as serverSubmissionId',
        'mcp_endpoint_validation_runs.endpoint_submission_id as endpointSubmissionId',
        'mcp_endpoint_validation_runs.provider_id as providerId',
        'mcp_server_submissions.provider_slug as providerSlug',
        'mcp_server_submissions.mcp_server_slug as mcpServerSlug',
        'mcp_endpoint_submissions.environment as environment',
        'mcp_endpoint_submissions.endpoint_url as endpointUrl',
        'mcp_endpoint_submissions.transport as transport',
        'mcp_endpoint_submissions.auth_type as authType',
        'mcp_endpoint_submissions.auth_config_ref as authConfigRef',
        'mcp_endpoint_submissions.auth_metadata as authMetadata',
      ])
      .where('mcp_endpoint_validation_runs.id', '=', validationRunId)
      .executeTakeFirst();

    return row
      ? {
          validationRunId: row.validationRunId,
          serverSubmissionId: row.serverSubmissionId,
          endpointSubmissionId: row.endpointSubmissionId,
          providerId: row.providerId,
          providerSlug: row.providerSlug,
          mcpServerSlug: row.mcpServerSlug,
          environment: row.environment,
          endpointUrl: row.endpointUrl,
          transport: row.transport,
          authType: row.authType,
          authConfigRef: row.authConfigRef,
          authMetadata: row.authMetadata,
        }
      : null;
  }

  /**
   * Finds the latest safe validation run for one endpoint submission.
   */
  async findLatestByEndpointSubmissionId(
    endpointSubmissionId: string,
  ): Promise<StoredMcpEndpointValidationRun | null> {
    const row = await this.db
      .selectFrom('mcp_endpoint_validation_runs')
      .selectAll()
      .where('endpoint_submission_id', '=', endpointSubmissionId)
      .orderBy(sql<Date>`coalesce(completed_at, created_at)`, 'desc')
      .orderBy('created_at', 'desc')
      .executeTakeFirst();

    return row ? mapRunWithChecks(row, await findCheckRows(this.db, row.id)) : null;
  }

  private async findEndpointForRunCreation(
    input: CreateMcpEndpointValidationRunInput,
  ): Promise<{
    readonly endpoint: EndpointSubmissionRow;
    readonly server: ServerSubmissionRow;
  } | null> {
    const row = await this.db
      .selectFrom('mcp_endpoint_submissions')
      .innerJoin(
        'mcp_server_submissions',
        'mcp_server_submissions.id',
        'mcp_endpoint_submissions.server_submission_id',
      )
      .selectAll('mcp_endpoint_submissions')
      .select([
        'mcp_server_submissions.id as server_id',
        'mcp_server_submissions.provider_id as server_provider_id',
        'mcp_server_submissions.mcp_server_id as server_mcp_server_id',
        'mcp_server_submissions.created_by_user_id as server_created_by_user_id',
        'mcp_server_submissions.updated_by_user_id as server_updated_by_user_id',
        'mcp_server_submissions.submitted_by_user_id as server_submitted_by_user_id',
        'mcp_server_submissions.reviewed_by_user_id as server_reviewed_by_user_id',
        'mcp_server_submissions.status as server_status',
        'mcp_server_submissions.provider_slug as server_provider_slug',
        'mcp_server_submissions.mcp_server_slug as server_mcp_server_slug',
        'mcp_server_submissions.mcp_server_display_name as server_mcp_server_display_name',
        'mcp_server_submissions.description as server_description',
        'mcp_server_submissions.category_slug as server_category_slug',
        'mcp_server_submissions.auth_boundary as server_auth_boundary',
        'mcp_server_submissions.review_comment as server_review_comment',
        'mcp_server_submissions.created_at as server_created_at',
        'mcp_server_submissions.updated_at as server_updated_at',
        'mcp_server_submissions.submitted_at as server_submitted_at',
        'mcp_server_submissions.reviewed_at as server_reviewed_at',
      ])
      .where('mcp_endpoint_submissions.id', '=', input.endpointSubmissionId)
      .where('mcp_endpoint_submissions.server_submission_id', '=', input.serverSubmissionId)
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return {
      endpoint: row,
      server: {
        id: row.server_id,
        provider_id: row.server_provider_id,
        mcp_server_id: row.server_mcp_server_id,
        created_by_user_id: row.server_created_by_user_id,
        updated_by_user_id: row.server_updated_by_user_id,
        submitted_by_user_id: row.server_submitted_by_user_id,
        reviewed_by_user_id: row.server_reviewed_by_user_id,
        status: row.server_status,
        provider_slug: row.server_provider_slug,
        mcp_server_slug: row.server_mcp_server_slug,
        mcp_server_display_name: row.server_mcp_server_display_name,
        description: row.server_description,
        category_slug: row.server_category_slug,
        auth_boundary: row.server_auth_boundary,
        review_comment: row.server_review_comment,
        created_at: row.server_created_at,
        updated_at: row.server_updated_at,
        submitted_at: row.server_submitted_at,
        reviewed_at: row.server_reviewed_at,
      },
    };
  }

  private async mapRunsWithChecks(
    rows: readonly ValidationRunRow[],
  ): Promise<readonly StoredMcpEndpointValidationRun[]> {
    const checksByRunId = await findCheckRowsByRunIds(
      this.db,
      rows.map((row) => row.id),
    );

    return rows.map((row) => mapRunWithChecks(row, checksByRunId.get(row.id) ?? []));
  }
}

async function findCheckRows(
  db: Kysely<PineDatabase>,
  validationRunId: string,
): Promise<readonly ValidationCheckRow[]> {
  return db
    .selectFrom('mcp_endpoint_validation_checks')
    .selectAll()
    .where('validation_run_id', '=', validationRunId)
    .orderBy('created_at', 'asc')
    .execute();
}

async function findCheckRowsByRunIds(
  db: Kysely<PineDatabase>,
  validationRunIds: readonly string[],
): Promise<ReadonlyMap<string, readonly ValidationCheckRow[]>> {
  if (validationRunIds.length === 0) {
    return new Map();
  }

  const rows = await db
    .selectFrom('mcp_endpoint_validation_checks')
    .selectAll()
    .where('validation_run_id', 'in', [...validationRunIds])
    .orderBy('created_at', 'asc')
    .execute();
  const grouped = new Map<string, ValidationCheckRow[]>();
  for (const row of rows) {
    const existing = grouped.get(row.validation_run_id);
    if (existing) {
      existing.push(row);
    } else {
      grouped.set(row.validation_run_id, [row]);
    }
  }

  return grouped;
}

function checkTypesForEndpoint(
  authType: EndpointAuthType,
): readonly McpEndpointValidationCheckType[] {
  return authType === 'oauth2'
    ? ['reachability', 'oauth_metadata']
    : ['reachability', 'mcp_initialize', 'mcp_tools_list'];
}

function safeEndpointSnapshot(endpointUrl: string): {
  readonly host: string;
  readonly path: string;
} {
  const parsedUrl = new URL(endpointUrl);
  return {
    host: parsedUrl.host,
    path: parsedUrl.pathname,
  };
}

function assertSupportedTerminalRunStatus(
  status: string,
): asserts status is McpEndpointValidationRunStatus {
  if (!RUN_STATUSES.has(status as McpEndpointValidationRunStatus)) {
    throw new Error('Unsupported validation run status.');
  }
  if (!TERMINAL_RUN_STATUSES.has(status as McpEndpointValidationRunStatus)) {
    throw new Error('Unsupported validation run status.');
  }
}

function assertSupportedCheckStatus(
  status: string,
): asserts status is McpEndpointValidationCheckStatus {
  if (!CHECK_STATUSES.has(status as McpEndpointValidationCheckStatus)) {
    throw new Error('Unsupported validation check status.');
  }
}

function mapRunWithChecks(
  row: ValidationRunRow,
  checks: readonly ValidationCheckRow[],
): StoredMcpEndpointValidationRun {
  return {
    id: row.id,
    serverSubmissionId: row.server_submission_id,
    endpointSubmissionId: row.endpoint_submission_id,
    providerId: row.provider_id,
    requestedByUserId: row.requested_by_user_id,
    requestId: row.request_id,
    queueJobId: row.queue_job_id,
    status: row.status,
    environment: row.environment,
    transport: row.transport,
    authType: row.auth_type,
    endpointHost: row.endpoint_host,
    endpointPath: row.endpoint_path,
    safeSummary: row.safe_summary,
    safeFailureCode: row.safe_failure_code,
    safeFailureMessage: row.safe_failure_message,
    attemptCount: row.attempt_count,
    durationMs: row.duration_ms,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    checks: checks.map(mapCheckRow),
  };
}

function mapCheckRow(row: ValidationCheckRow): StoredMcpEndpointValidationCheck {
  return {
    id: row.id,
    validationRunId: row.validation_run_id,
    checkType: row.check_type,
    status: row.status,
    safeCode: row.safe_code,
    safeMessage: row.safe_message,
    httpStatus: row.http_status,
    retryable: row.retryable,
    durationMs: row.duration_ms,
    safeMetadata: row.safe_metadata,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
