import { createHash } from 'node:crypto';
import type {
  AuthBoundary,
  EndpointAuthType,
  EndpointEnvironment,
  EndpointTransport,
  JsonObject,
  ProviderStatus,
} from '@mcp-nexus/registry';
import { sql, type Kysely, type Selectable } from 'kysely';
import type {
  McpEndpointSubmissionTable,
  McpServerSubmissionTable,
  PineDatabase,
} from '../database.js';

/**
 * MCP server submission lifecycle states.
 */
export type McpServerSubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'changes_requested'
  | 'approved'
  | 'rejected';

/**
 * Safe endpoint submission record returned by developer and admin read methods.
 */
export interface StoredMcpEndpointSubmission {
  readonly id: string;
  readonly environment: EndpointEnvironment;
  readonly endpointHost: string;
  readonly endpointPath: string;
  readonly transport: EndpointTransport;
  readonly authType: EndpointAuthType;
  readonly hasAuthConfigRef: boolean;
  readonly hasAuthMetadata: boolean;
  readonly hasAuthSecret: boolean;
  readonly status: ProviderStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Safe MCP server submission record returned by developer and admin read methods.
 */
export interface StoredMcpServerSubmission {
  readonly id: string;
  readonly providerId: string;
  readonly mcpServerId: string | null;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly submittedByUserId: string | null;
  readonly reviewedByUserId: string | null;
  readonly status: McpServerSubmissionStatus;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly reviewComment: string | null;
  readonly endpoints: readonly StoredMcpEndpointSubmission[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly submittedAt: Date | null;
  readonly reviewedAt: Date | null;
}

/**
 * Endpoint fields accepted when creating or replacing an endpoint submission.
 */
export interface McpEndpointSubmissionDraftInput {
  readonly environment: EndpointEnvironment;
  readonly endpointUrl: string;
  readonly transport: EndpointTransport;
  readonly authType: EndpointAuthType;
  readonly authConfigRef: string | null;
  readonly authMetadata: JsonObject;
  readonly authSecret: string | null;
  readonly status: ProviderStatus;
}

/**
 * Input accepted when creating an MCP server submission draft.
 */
export interface CreateMcpServerSubmissionDraftInput {
  readonly providerId: string;
  readonly mcpServerId?: string | null;
  readonly createdByUserId: string;
  readonly updatedByUserId: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly endpoints: readonly McpEndpointSubmissionDraftInput[];
}

/**
 * Editable MCP server submission metadata accepted from developer updates.
 */
export interface UpdateMcpServerSubmissionDraftInput {
  readonly updatedByUserId: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly endpoints: readonly McpEndpointSubmissionDraftInput[];
}

/**
 * Input accepted for admin MCP server submission review transitions.
 */
export interface ReviewMcpServerSubmissionInput {
  readonly submissionId: string;
  readonly reviewedByUserId: string;
  readonly status: Extract<
    McpServerSubmissionStatus,
    'approved' | 'rejected' | 'changes_requested'
  >;
  readonly reviewComment: string | null;
}

/**
 * Backend-only endpoint promotion details. Do not return through API routes.
 */
export interface McpEndpointSubmissionPromotionDetails {
  readonly environment: EndpointEnvironment;
  readonly endpointUrl: string;
  readonly transport: EndpointTransport;
  readonly authType: EndpointAuthType;
  readonly authConfigRef: string | null;
  readonly status: ProviderStatus;
}

/**
 * Backend-only MCP server promotion details. Do not return through API routes.
 */
export interface McpServerSubmissionPromotionDetails {
  readonly id: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly status: McpServerSubmissionStatus;
  readonly endpoints: readonly McpEndpointSubmissionPromotionDetails[];
}

type McpServerSubmissionRow = Selectable<McpServerSubmissionTable>;
type McpEndpointSubmissionRow = Selectable<McpEndpointSubmissionTable>;

/**
 * Kysely-backed repository for MCP server and endpoint submission workflows.
 */
export class KyselyMcpServerSubmissionRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  /**
   * Creates an MCP server draft and its endpoint submissions transactionally.
   */
  async createDraft(
    input: CreateMcpServerSubmissionDraftInput,
  ): Promise<StoredMcpServerSubmission> {
    validateEndpointDrafts({
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      authBoundary: input.authBoundary,
      endpoints: input.endpoints,
    });

    return this.db.transaction().execute(async (transaction) => {
      const row = await transaction
        .insertInto('mcp_server_submissions')
        .values({
          provider_id: input.providerId,
          mcp_server_id: input.mcpServerId ?? null,
          created_by_user_id: input.createdByUserId,
          updated_by_user_id: input.updatedByUserId,
          status: 'draft',
          provider_slug: input.providerSlug,
          mcp_server_slug: input.mcpServerSlug,
          mcp_server_display_name: input.mcpServerDisplayName,
          description: input.description,
          category_slug: input.categorySlug,
          auth_boundary: input.authBoundary,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      await insertEndpointDrafts(transaction, row.id, input.endpoints);
      return mapSubmissionWithEndpoints(
        row,
        await findEndpointRows(transaction, row.id),
      );
    });
  }

  /**
   * Lists submissions for providers where the user has an active developer membership.
   */
  async listForDeveloper(userId: string): Promise<readonly StoredMcpServerSubmission[]> {
    const rows = await this.db
      .selectFrom('mcp_server_submissions')
      .innerJoin(
        'provider_developer_memberships',
        'provider_developer_memberships.provider_id',
        'mcp_server_submissions.provider_id',
      )
      .selectAll('mcp_server_submissions')
      .where('provider_developer_memberships.user_id', '=', userId)
      .where('provider_developer_memberships.status', '=', 'active')
      .orderBy('mcp_server_submissions.updated_at', 'desc')
      .execute();

    return this.mapRowsWithEndpoints(rows);
  }

  /**
   * Lists MCP server submissions for admin review and history views.
   */
  async listForAdminReview(): Promise<readonly StoredMcpServerSubmission[]> {
    const rows = await this.db
      .selectFrom('mcp_server_submissions')
      .selectAll()
      .orderBy('status', 'asc')
      .orderBy('updated_at', 'desc')
      .execute();

    return this.mapRowsWithEndpoints(rows);
  }

  /**
   * Finds one safe MCP server submission by ID.
   */
  async findById(submissionId: string): Promise<StoredMcpServerSubmission | null> {
    const row = await this.db
      .selectFrom('mcp_server_submissions')
      .selectAll()
      .where('id', '=', submissionId)
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return mapSubmissionWithEndpoints(row, await findEndpointRows(this.db, submissionId));
  }

  /**
   * Finds backend-only promotion details after admin RBAC checks pass.
   */
  async findPromotionDetailsById(
    submissionId: string,
  ): Promise<McpServerSubmissionPromotionDetails | null> {
    const row = await this.db
      .selectFrom('mcp_server_submissions')
      .selectAll()
      .where('id', '=', submissionId)
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return mapPromotionDetails(row, await findEndpointRows(this.db, submissionId));
  }

  /**
   * Updates editable MCP server metadata and replaces endpoint rows when owned by the user.
   */
  async updateDeveloperDraft(
    submissionId: string,
    userId: string,
    input: UpdateMcpServerSubmissionDraftInput,
  ): Promise<StoredMcpServerSubmission | null> {
    const existing = await this.findOwnedSubmissionForDeveloper(submissionId, userId);
    if (!existing || !isDeveloperEditable(existing.status)) {
      return null;
    }

    validateEndpointDrafts({
      providerSlug: existing.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      authBoundary: input.authBoundary,
      endpoints: input.endpoints,
    });

    return this.db.transaction().execute(async (transaction) => {
      const row = await transaction
        .updateTable('mcp_server_submissions')
        .set({
          status: 'draft',
          updated_by_user_id: input.updatedByUserId,
          mcp_server_slug: input.mcpServerSlug,
          mcp_server_display_name: input.mcpServerDisplayName,
          description: input.description,
          category_slug: input.categorySlug,
          auth_boundary: input.authBoundary,
          review_comment: null,
          submitted_at: null,
          submitted_by_user_id: null,
          updated_at: sql<Date>`now()`,
        })
        .where('id', '=', submissionId)
        .returningAll()
        .executeTakeFirst();

      if (!row) {
        return null;
      }

      await transaction
        .deleteFrom('mcp_endpoint_submissions')
        .where('server_submission_id', '=', submissionId)
        .execute();
      await insertEndpointDrafts(transaction, submissionId, input.endpoints);

      return mapSubmissionWithEndpoints(
        row,
        await findEndpointRows(transaction, submissionId),
      );
    });
  }

  /**
   * Submits an editable MCP server draft for MCP Nexus review.
   */
  async submitDeveloperDraft(
    submissionId: string,
    userId: string,
    submittedByUserId: string,
  ): Promise<StoredMcpServerSubmission | null> {
    const existing = await this.findOwnedSubmissionForDeveloper(submissionId, userId);
    if (!existing || !isDeveloperEditable(existing.status)) {
      return null;
    }

    const row = await this.db
      .updateTable('mcp_server_submissions')
      .set({
        status: 'submitted',
        updated_by_user_id: submittedByUserId,
        submitted_by_user_id: submittedByUserId,
        submitted_at: sql<Date>`now()`,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', submissionId)
      .returningAll()
      .executeTakeFirst();

    return row
      ? mapSubmissionWithEndpoints(row, await findEndpointRows(this.db, submissionId))
      : null;
  }

  /**
   * Applies an admin review transition to a submitted MCP server submission.
   */
  async reviewSubmission(
    input: ReviewMcpServerSubmissionInput,
  ): Promise<StoredMcpServerSubmission | null> {
    const existing = await this.findById(input.submissionId);
    if (!existing || existing.status !== 'submitted') {
      return null;
    }

    const row = await this.db
      .updateTable('mcp_server_submissions')
      .set({
        status: input.status,
        reviewed_by_user_id: input.reviewedByUserId,
        review_comment: input.reviewComment,
        reviewed_at: sql<Date>`now()`,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', input.submissionId)
      .returningAll()
      .executeTakeFirst();

    return row
      ? mapSubmissionWithEndpoints(row, await findEndpointRows(this.db, input.submissionId))
      : null;
  }

  private async findOwnedSubmissionForDeveloper(
    submissionId: string,
    userId: string,
  ): Promise<StoredMcpServerSubmission | null> {
    const row = await this.db
      .selectFrom('mcp_server_submissions')
      .innerJoin(
        'provider_developer_memberships',
        'provider_developer_memberships.provider_id',
        'mcp_server_submissions.provider_id',
      )
      .selectAll('mcp_server_submissions')
      .where('mcp_server_submissions.id', '=', submissionId)
      .where('provider_developer_memberships.user_id', '=', userId)
      .where('provider_developer_memberships.status', '=', 'active')
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return mapSubmissionWithEndpoints(row, await findEndpointRows(this.db, submissionId));
  }

  private async mapRowsWithEndpoints(
    rows: readonly McpServerSubmissionRow[],
  ): Promise<readonly StoredMcpServerSubmission[]> {
    const endpointsBySubmissionId = await findEndpointRowsBySubmissionIds(
      this.db,
      rows.map((row) => row.id),
    );

    return rows.map((row) =>
      mapSubmissionWithEndpoints(row, endpointsBySubmissionId.get(row.id) ?? []),
    );
  }
}

async function insertEndpointDrafts(
  db: Kysely<PineDatabase>,
  serverSubmissionId: string,
  endpoints: readonly McpEndpointSubmissionDraftInput[],
): Promise<void> {
  if (endpoints.length === 0) {
    return;
  }

  await db
    .insertInto('mcp_endpoint_submissions')
    .values(
      endpoints.map((endpoint) => ({
        server_submission_id: serverSubmissionId,
        environment: endpoint.environment,
        endpoint_url: endpoint.endpointUrl,
        transport: endpoint.transport,
        auth_type: endpoint.authType,
        auth_config_ref: endpoint.authConfigRef,
        auth_metadata: endpoint.authMetadata,
        auth_secret_fingerprint: endpoint.authSecret
          ? fingerprintSecret(endpoint.authSecret)
          : null,
        auth_secret_last_provided_at: endpoint.authSecret ? sql<Date>`now()` : null,
        status: endpoint.status,
      })),
    )
    .execute();
}

async function findEndpointRows(
  db: Kysely<PineDatabase>,
  submissionId: string,
): Promise<readonly McpEndpointSubmissionRow[]> {
  return db
    .selectFrom('mcp_endpoint_submissions')
    .selectAll()
    .where('server_submission_id', '=', submissionId)
    .orderBy('environment', 'asc')
    .execute();
}

async function findEndpointRowsBySubmissionIds(
  db: Kysely<PineDatabase>,
  submissionIds: readonly string[],
): Promise<ReadonlyMap<string, readonly McpEndpointSubmissionRow[]>> {
  if (submissionIds.length === 0) {
    return new Map();
  }

  const rows = await db
    .selectFrom('mcp_endpoint_submissions')
    .selectAll()
    .where('server_submission_id', 'in', [...submissionIds])
    .orderBy('environment', 'asc')
    .execute();
  const grouped = new Map<string, McpEndpointSubmissionRow[]>();
  for (const row of rows) {
    const existing = grouped.get(row.server_submission_id);
    if (existing) {
      existing.push(row);
    } else {
      grouped.set(row.server_submission_id, [row]);
    }
  }

  return grouped;
}

function validateEndpointDrafts(input: {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly authBoundary: AuthBoundary;
  readonly endpoints: readonly McpEndpointSubmissionDraftInput[];
}): void {
  const environments = new Set<EndpointEnvironment>();
  for (const endpoint of input.endpoints) {
    if (environments.has(endpoint.environment)) {
      throw new Error(`Duplicate endpoint submission environment: ${endpoint.environment}.`);
    }
    environments.add(endpoint.environment);

    validateEndpointUrl(endpoint.endpointUrl);
    if (endpoint.environment === 'prod' && endpoint.authType === 'none') {
      throw new Error('No-auth MCP endpoints are not allowed in prod.');
    }
    if (endpoint.authType === 'none' && endpoint.authConfigRef !== null) {
      throw new Error('No-auth endpoints cannot have an auth config reference.');
    }
    if (endpoint.authType === 'oauth2') {
      validateAuthConfigRef(input, endpoint);
    }
  }
}

function validateEndpointUrl(endpointUrl: string): void {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(endpointUrl);
  } catch {
    throw new Error('Endpoint URL must use http or https and must not include credentials.');
  }
  if (
    (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') ||
    parsedUrl.username.length > 0 ||
    parsedUrl.password.length > 0
  ) {
    throw new Error('Endpoint URL must use http or https and must not include credentials.');
  }
}

function validateAuthConfigRef(
  input: {
    readonly providerSlug: string;
    readonly mcpServerSlug: string;
    readonly authBoundary: AuthBoundary;
  },
  endpoint: McpEndpointSubmissionDraftInput,
): void {
  if (endpoint.authConfigRef === null) {
    throw new Error('OAuth endpoints require an auth config reference.');
  }

  const expectedRef =
    input.authBoundary === 'provider'
      ? `provider-auth-config:${input.providerSlug}`
      : `mcp-auth-config:${input.mcpServerSlug}`;
  if (endpoint.authConfigRef !== expectedRef) {
    throw new Error('OAuth endpoint auth config reference must match the selected auth boundary.');
  }
}

function isDeveloperEditable(status: McpServerSubmissionStatus): boolean {
  return status === 'draft' || status === 'changes_requested';
}

function fingerprintSecret(secret: string): string {
  return `sha256:${createHash('sha256').update(secret).digest('hex')}`;
}

function mapSubmissionWithEndpoints(
  row: McpServerSubmissionRow,
  endpoints: readonly McpEndpointSubmissionRow[],
): StoredMcpServerSubmission {
  return {
    id: row.id,
    providerId: row.provider_id,
    mcpServerId: row.mcp_server_id,
    createdByUserId: row.created_by_user_id,
    updatedByUserId: row.updated_by_user_id,
    submittedByUserId: row.submitted_by_user_id,
    reviewedByUserId: row.reviewed_by_user_id,
    status: row.status,
    providerSlug: row.provider_slug,
    mcpServerSlug: row.mcp_server_slug,
    mcpServerDisplayName: row.mcp_server_display_name,
    description: row.description,
    categorySlug: row.category_slug,
    authBoundary: row.auth_boundary,
    reviewComment: row.review_comment,
    endpoints: endpoints.map(mapSafeEndpointRow),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at,
  };
}

function mapSafeEndpointRow(row: McpEndpointSubmissionRow): StoredMcpEndpointSubmission {
  const endpointUrl = new URL(row.endpoint_url);
  return {
    id: row.id,
    environment: row.environment,
    endpointHost: endpointUrl.host,
    endpointPath: endpointUrl.pathname,
    transport: row.transport,
    authType: row.auth_type,
    hasAuthConfigRef: row.auth_config_ref !== null,
    hasAuthMetadata: Object.keys(row.auth_metadata).length > 0,
    hasAuthSecret:
      row.auth_secret_fingerprint !== null || row.auth_secret_last_provided_at !== null,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPromotionDetails(
  row: McpServerSubmissionRow,
  endpoints: readonly McpEndpointSubmissionRow[],
): McpServerSubmissionPromotionDetails {
  return {
    id: row.id,
    providerSlug: row.provider_slug,
    mcpServerSlug: row.mcp_server_slug,
    mcpServerDisplayName: row.mcp_server_display_name,
    description: row.description,
    categorySlug: row.category_slug,
    authBoundary: row.auth_boundary,
    status: row.status,
    endpoints: endpoints.map((endpoint) => ({
      environment: endpoint.environment,
      endpointUrl: endpoint.endpoint_url,
      transport: endpoint.transport,
      authType: endpoint.auth_type,
      authConfigRef: endpoint.auth_config_ref,
      status: endpoint.status,
    })),
  };
}
