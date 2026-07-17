import type {
  EndpointAuthType,
  EndpointEnvironment,
  EndpointTransport,
  JsonObject,
} from '@mcp-nexus/registry';
import { sql, type Kysely, type Selectable } from 'kysely';
import type {
  McpEndpointSubmissionTable,
  McpToolPreviewItemTable,
  McpToolPreviewMaskingStatus,
  McpToolPreviewRunStatus,
  McpToolPreviewSuggestionTable,
  McpToolPreviewSuggestedDefaultPermission,
  McpToolPreviewSuggestedRiskLevel,
  McpToolPreviewRunTable,
  PineDatabase,
} from '../database.js';

const RUN_STATUSES = new Set<McpToolPreviewRunStatus>([
  'queued',
  'running',
  'completed',
  'failed',
  'blocked',
  'imported',
]);

const MASKING_STATUSES = new Set<McpToolPreviewMaskingStatus>([
  'clean',
  'masked',
  'rejected',
]);

/**
 * Sanitized preview item persisted from provider MCP tools/list output.
 */
export interface CreateMcpToolPreviewItemInput {
  readonly nativeName: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly inputSchema: JsonObject;
  readonly outputSchema: JsonObject;
  readonly schemaFingerprint: string;
  readonly maskingStatus: McpToolPreviewMaskingStatus;
  readonly safeWarnings: readonly string[];
}

/**
 * Input accepted when creating one preview run shell.
 */
export interface CreateMcpToolPreviewRunInput {
  readonly serverSubmissionId: string;
  readonly endpointSubmissionId: string;
  readonly validationRunId: string | null;
  readonly requestedByUserId: string;
  readonly requestId: string;
}

/**
 * Input accepted when completing a preview run with sanitized item evidence.
 */
export interface CompleteMcpToolPreviewRunWithItemsInput {
  readonly previewRunId: string;
  readonly status: string;
  readonly safeFailureCode: string | null;
  readonly safeFailureMessage: string | null;
  readonly items: readonly CreateMcpToolPreviewItemInput[];
}

/**
 * Developer suggestion input attached to one owned preview item.
 */
export interface UpsertMcpToolPreviewSuggestionInput {
  readonly previewItemId: string;
  readonly userId: string;
  readonly suggestedDisplayName: string | null;
  readonly suggestedDescription: string | null;
  readonly suggestedCategorySlug: string | null;
  readonly suggestedRiskLevel: McpToolPreviewSuggestedRiskLevel | null;
  readonly suggestedDefaultPermission: McpToolPreviewSuggestedDefaultPermission | null;
  readonly developerNotes: string | null;
}

/**
 * Input accepted when marking a preview run imported by a MCP Nexus admin.
 */
export interface MarkMcpToolPreviewRunImportedInput {
  readonly previewRunId: string;
  readonly importedByUserId: string;
}

/**
 * Safe developer suggestion read model.
 */
export interface StoredMcpToolPreviewSuggestion {
  readonly id: string;
  readonly previewItemId: string;
  readonly suggestedDisplayName: string | null;
  readonly suggestedDescription: string | null;
  readonly suggestedCategorySlug: string | null;
  readonly suggestedRiskLevel: McpToolPreviewSuggestedRiskLevel | null;
  readonly suggestedDefaultPermission: McpToolPreviewSuggestedDefaultPermission | null;
  readonly developerNotes: string | null;
  readonly updatedByUserId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Safe preview item read model. Schemas are already sanitized before
 * persistence and no raw provider response body is included.
 */
export interface StoredMcpToolPreviewItem {
  readonly id: string;
  readonly previewRunId: string;
  readonly nativeName: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly inputSchema: JsonObject;
  readonly outputSchema: JsonObject;
  readonly schemaFingerprint: string;
  readonly maskingStatus: McpToolPreviewMaskingStatus;
  readonly safeWarnings: readonly string[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly suggestion: StoredMcpToolPreviewSuggestion | null;
}

/**
 * Safe preview run read model.
 */
export interface StoredMcpToolPreviewRun {
  readonly id: string;
  readonly serverSubmissionId: string;
  readonly endpointSubmissionId: string;
  readonly validationRunId: string | null;
  readonly providerId: string;
  readonly requestedByUserId: string | null;
  readonly requestId: string;
  readonly status: McpToolPreviewRunStatus;
  readonly environment: EndpointEnvironment;
  readonly safeFailureCode: string | null;
  readonly safeFailureMessage: string | null;
  readonly toolCount: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly completedAt: Date | null;
  readonly importedAt: Date | null;
  readonly importedByUserId: string | null;
  readonly items: readonly StoredMcpToolPreviewItem[];
}

/**
 * Backend-only endpoint target used to call provider tools/list for preview.
 * Never return this type through API read methods.
 */
export interface McpToolPreviewBackendTarget {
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

/**
 * Safe admin import target for one completed preview run.
 *
 * This intentionally exposes slugs needed for registry import and the
 * sanitized preview run only. Endpoint URLs, auth references, auth metadata,
 * and provider response bodies stay out of the admin review handoff surface.
 */
export interface McpToolPreviewAdminImportTarget {
  readonly previewRun: StoredMcpToolPreviewRun;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}

type PreviewRunRow = Selectable<McpToolPreviewRunTable>;
type PreviewItemRow = Selectable<McpToolPreviewItemTable>;
type PreviewSuggestionRow = Selectable<McpToolPreviewSuggestionTable>;
type EndpointSubmissionRow = Selectable<McpEndpointSubmissionTable>;

/**
 * Kysely-backed repository for safe provider MCP tool preview evidence.
 *
 * Safe read methods expose sanitized tool metadata and advisory suggestions
 * only. Endpoint URLs, auth references, auth metadata, and provider response
 * bodies remain outside this repository's public read model.
 */
export class KyselyMcpToolPreviewRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  /**
   * Creates a running preview shell for one MCP endpoint submission.
   */
  async createRun(
    input: CreateMcpToolPreviewRunInput,
  ): Promise<StoredMcpToolPreviewRun> {
    const target = await this.findEndpointForRunCreation(input);
    if (!target) {
      throw new Error('Endpoint submission does not belong to the server submission.');
    }

    const row = await this.db
      .insertInto('mcp_tool_preview_runs')
      .values({
        server_submission_id: input.serverSubmissionId,
        endpoint_submission_id: input.endpointSubmissionId,
        validation_run_id: input.validationRunId,
        provider_id: target.providerId,
        requested_by_user_id: input.requestedByUserId,
        request_id: input.requestId,
        status: 'running',
        environment: target.environment,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapRun(row, []);
  }

  /**
   * Replaces sanitized preview items and moves the run to a terminal status.
   */
  async completeRunWithItems(
    input: CompleteMcpToolPreviewRunWithItemsInput,
  ): Promise<StoredMcpToolPreviewRun> {
    if (!RUN_STATUSES.has(input.status as McpToolPreviewRunStatus)) {
      throw new Error('Unsupported MCP tool preview run status.');
    }
    if (input.status === 'imported') {
      throw new Error('Use markImported to import a preview run.');
    }

    return this.db.transaction().execute(async (transaction) => {
      await transaction
        .deleteFrom('mcp_tool_preview_items')
        .where('preview_run_id', '=', input.previewRunId)
        .execute();

      if (input.items.length > 0) {
        await transaction
          .insertInto('mcp_tool_preview_items')
          .values(
            input.items.map((item) => {
              if (!MASKING_STATUSES.has(item.maskingStatus)) {
                throw new Error('Unsupported MCP tool preview masking status.');
              }

              return {
                preview_run_id: input.previewRunId,
                native_name: item.nativeName,
                wire_name: item.wireName,
                display_name: item.displayName,
                description: item.description,
                input_schema: sql`${JSON.stringify(item.inputSchema)}::jsonb`,
                output_schema: sql`${JSON.stringify(item.outputSchema)}::jsonb`,
                schema_fingerprint: item.schemaFingerprint,
                masking_status: item.maskingStatus,
                safe_warnings: sql`${JSON.stringify(item.safeWarnings)}::jsonb`,
              };
            }),
          )
          .execute();
      }

      const row = await transaction
        .updateTable('mcp_tool_preview_runs')
        .set({
          status: input.status as McpToolPreviewRunStatus,
          safe_failure_code: input.safeFailureCode,
          safe_failure_message: input.safeFailureMessage,
          tool_count: input.items.length,
          completed_at: sql<Date>`now()`,
          updated_at: sql<Date>`now()`,
        })
        .where('id', '=', input.previewRunId)
        .returningAll()
        .executeTakeFirstOrThrow();

      return mapRunWithItems(
        row,
        await findPreviewItemRows(transaction, input.previewRunId),
        [],
      );
    });
  }

  /**
   * Lists preview runs for one developer-owned MCP server submission.
   */
  async listForDeveloperSubmission(input: {
    readonly submissionId: string;
    readonly userId: string;
  }): Promise<readonly StoredMcpToolPreviewRun[]> {
    const rows = await this.db
      .selectFrom('mcp_tool_preview_runs')
      .innerJoin(
        'mcp_server_submissions',
        'mcp_server_submissions.id',
        'mcp_tool_preview_runs.server_submission_id',
      )
      .innerJoin(
        'provider_developer_memberships',
        'provider_developer_memberships.provider_id',
        'mcp_server_submissions.provider_id',
      )
      .selectAll('mcp_tool_preview_runs')
      .where('mcp_tool_preview_runs.server_submission_id', '=', input.submissionId)
      .where('provider_developer_memberships.user_id', '=', input.userId)
      .where('provider_developer_memberships.status', '=', 'active')
      .orderBy('mcp_tool_preview_runs.created_at', 'desc')
      .execute();

    return this.mapRunsWithItems(rows);
  }

  /**
   * Lists preview evidence for MCP Nexus admin review.
   */
  async listForAdminSubmission(
    submissionId: string,
  ): Promise<readonly StoredMcpToolPreviewRun[]> {
    const rows = await this.db
      .selectFrom('mcp_tool_preview_runs')
      .selectAll()
      .where('server_submission_id', '=', submissionId)
      .orderBy('created_at', 'desc')
      .execute();

    return this.mapRunsWithItems(rows);
  }

  /**
   * Finds one sanitized preview run and the registry slugs required for
   * admin import handoff.
   */
  async findImportTargetForAdminRun(
    previewRunId: string,
  ): Promise<McpToolPreviewAdminImportTarget | null> {
    const row = await this.db
      .selectFrom('mcp_tool_preview_runs')
      .innerJoin(
        'mcp_server_submissions',
        'mcp_server_submissions.id',
        'mcp_tool_preview_runs.server_submission_id',
      )
      .select([
        'mcp_tool_preview_runs.id as id',
        'mcp_tool_preview_runs.server_submission_id as server_submission_id',
        'mcp_tool_preview_runs.endpoint_submission_id as endpoint_submission_id',
        'mcp_tool_preview_runs.validation_run_id as validation_run_id',
        'mcp_tool_preview_runs.provider_id as provider_id',
        'mcp_tool_preview_runs.requested_by_user_id as requested_by_user_id',
        'mcp_tool_preview_runs.request_id as request_id',
        'mcp_tool_preview_runs.status as status',
        'mcp_tool_preview_runs.environment as environment',
        'mcp_tool_preview_runs.safe_failure_code as safe_failure_code',
        'mcp_tool_preview_runs.safe_failure_message as safe_failure_message',
        'mcp_tool_preview_runs.tool_count as tool_count',
        'mcp_tool_preview_runs.created_at as created_at',
        'mcp_tool_preview_runs.updated_at as updated_at',
        'mcp_tool_preview_runs.completed_at as completed_at',
        'mcp_tool_preview_runs.imported_at as imported_at',
        'mcp_tool_preview_runs.imported_by_user_id as imported_by_user_id',
        'mcp_server_submissions.provider_slug as providerSlug',
        'mcp_server_submissions.mcp_server_slug as mcpServerSlug',
      ])
      .where('mcp_tool_preview_runs.id', '=', previewRunId)
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return {
      previewRun: await this.mapRunWithItems(row),
      providerSlug: row.providerSlug,
      mcpServerSlug: row.mcpServerSlug,
    };
  }

  /**
   * Upserts advisory developer suggestions for one owned preview item.
   */
  async upsertSuggestionForDeveloper(
    input: UpsertMcpToolPreviewSuggestionInput,
  ): Promise<StoredMcpToolPreviewSuggestion> {
    const ownedItem = await this.db
      .selectFrom('mcp_tool_preview_items')
      .innerJoin(
        'mcp_tool_preview_runs',
        'mcp_tool_preview_runs.id',
        'mcp_tool_preview_items.preview_run_id',
      )
      .innerJoin(
        'mcp_server_submissions',
        'mcp_server_submissions.id',
        'mcp_tool_preview_runs.server_submission_id',
      )
      .innerJoin(
        'provider_developer_memberships',
        'provider_developer_memberships.provider_id',
        'mcp_tool_preview_runs.provider_id',
      )
      .select('mcp_tool_preview_items.id as id')
      .where('mcp_tool_preview_items.id', '=', input.previewItemId)
      .where('provider_developer_memberships.user_id', '=', input.userId)
      .where('provider_developer_memberships.status', '=', 'active')
      .where('mcp_server_submissions.status', 'in', ['draft', 'changes_requested', 'submitted'])
      .executeTakeFirst();

    if (!ownedItem) {
      throw new Error('Preview item is not owned by the developer.');
    }

    const row = await this.db
      .insertInto('mcp_tool_preview_suggestions')
      .values({
        preview_item_id: input.previewItemId,
        suggested_display_name: input.suggestedDisplayName,
        suggested_description: input.suggestedDescription,
        suggested_category_slug: input.suggestedCategorySlug,
        suggested_risk_level: input.suggestedRiskLevel,
        suggested_default_permission: input.suggestedDefaultPermission,
        developer_notes: input.developerNotes,
        updated_by_user_id: input.userId,
      })
      .onConflict((oc) =>
        oc.column('preview_item_id').doUpdateSet({
          suggested_display_name: input.suggestedDisplayName,
          suggested_description: input.suggestedDescription,
          suggested_category_slug: input.suggestedCategorySlug,
          suggested_risk_level: input.suggestedRiskLevel,
          suggested_default_permission: input.suggestedDefaultPermission,
          developer_notes: input.developerNotes,
          updated_by_user_id: input.userId,
          updated_at: sql<Date>`now()`,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapSuggestion(row);
  }

  /**
   * Marks one preview run imported into the admin tool review workflow.
   */
  async markImported(
    input: MarkMcpToolPreviewRunImportedInput,
  ): Promise<StoredMcpToolPreviewRun | null> {
    const row = await this.db
      .updateTable('mcp_tool_preview_runs')
      .set({
        status: 'imported',
        imported_at: sql<Date>`now()`,
        imported_by_user_id: input.importedByUserId,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', input.previewRunId)
      .returningAll()
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return this.mapRunWithItems(row);
  }

  /**
   * Finds backend-only endpoint details for a developer preview request after
   * ownership checks have passed in the API service.
   */
  async findBackendTargetByEndpointSubmissionId(input: {
    readonly serverSubmissionId: string;
    readonly endpointSubmissionId: string;
  }): Promise<McpToolPreviewBackendTarget | null> {
    const row = await this.db
      .selectFrom('mcp_endpoint_submissions')
      .innerJoin(
        'mcp_server_submissions',
        'mcp_server_submissions.id',
        'mcp_endpoint_submissions.server_submission_id',
      )
      .select([
        'mcp_server_submissions.id as serverSubmissionId',
        'mcp_endpoint_submissions.id as endpointSubmissionId',
        'mcp_server_submissions.provider_id as providerId',
        'mcp_server_submissions.provider_slug as providerSlug',
        'mcp_server_submissions.mcp_server_slug as mcpServerSlug',
        'mcp_endpoint_submissions.environment as environment',
        'mcp_endpoint_submissions.endpoint_url as endpointUrl',
        'mcp_endpoint_submissions.transport as transport',
        'mcp_endpoint_submissions.auth_type as authType',
        'mcp_endpoint_submissions.auth_config_ref as authConfigRef',
        'mcp_endpoint_submissions.auth_metadata as authMetadata',
      ])
      .where('mcp_server_submissions.id', '=', input.serverSubmissionId)
      .where('mcp_endpoint_submissions.id', '=', input.endpointSubmissionId)
      .executeTakeFirst();

    return row
      ? {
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

  private async findEndpointForRunCreation(input: {
    readonly serverSubmissionId: string;
    readonly endpointSubmissionId: string;
  }): Promise<
    | {
        readonly providerId: string;
        readonly environment: EndpointSubmissionRow['environment'];
      }
    | null
  > {
    const row = await this.db
      .selectFrom('mcp_endpoint_submissions')
      .innerJoin(
        'mcp_server_submissions',
        'mcp_server_submissions.id',
        'mcp_endpoint_submissions.server_submission_id',
      )
      .select([
        'mcp_server_submissions.provider_id as providerId',
        'mcp_endpoint_submissions.environment as environment',
      ])
      .where('mcp_endpoint_submissions.id', '=', input.endpointSubmissionId)
      .where('mcp_endpoint_submissions.server_submission_id', '=', input.serverSubmissionId)
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return {
      providerId: row.providerId,
      environment: row.environment,
    };
  }

  private async mapRunsWithItems(
    rows: readonly PreviewRunRow[],
  ): Promise<readonly StoredMcpToolPreviewRun[]> {
    if (rows.length === 0) {
      return [];
    }

    const runIds = rows.map((row) => row.id);
    const itemRows = await this.db
      .selectFrom('mcp_tool_preview_items')
      .selectAll()
      .where('preview_run_id', 'in', runIds)
      .orderBy('created_at', 'asc')
      .execute();
    const suggestionRows =
      itemRows.length === 0
        ? []
        : await this.db
            .selectFrom('mcp_tool_preview_suggestions')
            .selectAll()
            .where(
              'preview_item_id',
              'in',
              itemRows.map((row) => row.id),
            )
            .execute();

    return rows.map((row) => mapRunWithItems(row, itemRows, suggestionRows));
  }

  private async mapRunWithItems(row: PreviewRunRow): Promise<StoredMcpToolPreviewRun> {
    const itemRows = await findPreviewItemRows(this.db, row.id);
    const suggestionRows =
      itemRows.length === 0
        ? []
        : await this.db
            .selectFrom('mcp_tool_preview_suggestions')
            .selectAll()
            .where(
              'preview_item_id',
              'in',
              itemRows.map((item) => item.id),
            )
            .execute();

    return mapRunWithItems(row, itemRows, suggestionRows);
  }
}

async function findPreviewItemRows(
  db: Kysely<PineDatabase>,
  previewRunId: string,
): Promise<readonly PreviewItemRow[]> {
  return db
    .selectFrom('mcp_tool_preview_items')
    .selectAll()
    .where('preview_run_id', '=', previewRunId)
    .orderBy('created_at', 'asc')
    .execute();
}

function mapRunWithItems(
  row: PreviewRunRow,
  itemRows: readonly PreviewItemRow[],
  suggestionRows: readonly PreviewSuggestionRow[],
): StoredMcpToolPreviewRun {
  return mapRun(
    row,
    itemRows
      .filter((item) => item.preview_run_id === row.id)
      .map((item) => {
        const suggestion =
          suggestionRows.find((candidate) => candidate.preview_item_id === item.id) ?? null;
        return mapItem(item, suggestion);
      }),
  );
}

function mapRun(
  row: PreviewRunRow,
  items: readonly StoredMcpToolPreviewItem[],
): StoredMcpToolPreviewRun {
  return {
    id: row.id,
    serverSubmissionId: row.server_submission_id,
    endpointSubmissionId: row.endpoint_submission_id,
    validationRunId: row.validation_run_id,
    providerId: row.provider_id,
    requestedByUserId: row.requested_by_user_id,
    requestId: row.request_id,
    status: row.status,
    environment: row.environment,
    safeFailureCode: row.safe_failure_code,
    safeFailureMessage: row.safe_failure_message,
    toolCount: row.tool_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
    importedAt: row.imported_at,
    importedByUserId: row.imported_by_user_id,
    items,
  };
}

function mapItem(
  row: PreviewItemRow,
  suggestion: PreviewSuggestionRow | null,
): StoredMcpToolPreviewItem {
  return {
    id: row.id,
    previewRunId: row.preview_run_id,
    nativeName: row.native_name,
    wireName: row.wire_name,
    displayName: row.display_name,
    description: row.description,
    inputSchema: row.input_schema,
    outputSchema: row.output_schema,
    schemaFingerprint: row.schema_fingerprint,
    maskingStatus: row.masking_status,
    safeWarnings: row.safe_warnings,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    suggestion: suggestion ? mapSuggestion(suggestion) : null,
  };
}

function mapSuggestion(row: PreviewSuggestionRow): StoredMcpToolPreviewSuggestion {
  return {
    id: row.id,
    previewItemId: row.preview_item_id,
    suggestedDisplayName: row.suggested_display_name,
    suggestedDescription: row.suggested_description,
    suggestedCategorySlug: row.suggested_category_slug,
    suggestedRiskLevel: row.suggested_risk_level,
    suggestedDefaultPermission: row.suggested_default_permission,
    developerNotes: row.developer_notes,
    updatedByUserId: row.updated_by_user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
