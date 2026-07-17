import type { JsonObject } from '@mcp-nexus/registry';
import { sql, type Kysely, type Selectable } from 'kysely';
import type { PineDatabase, ProviderSubmissionTable } from '../database.js';

/**
 * Provider submission lifecycle states.
 */
export type ProviderSubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'changes_requested'
  | 'approved'
  | 'rejected';

/**
 * Safe provider submission record returned by repository methods.
 */
export interface StoredProviderSubmission {
  readonly id: string;
  readonly providerId: string;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly submittedByUserId: string | null;
  readonly reviewedByUserId: string | null;
  readonly status: ProviderSubmissionStatus;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly supportEmail: string;
  readonly supportUrl: string | null;
  readonly businessWebsiteUrl: string | null;
  readonly documentationUrl: string | null;
  readonly categorySlug: string | null;
  readonly businessMetadata: JsonObject;
  readonly reviewComment: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly submittedAt: Date | null;
  readonly reviewedAt: Date | null;
}

/**
 * Input accepted when creating a provider metadata draft.
 */
export interface CreateProviderSubmissionDraftInput {
  readonly providerId: string;
  readonly createdByUserId: string;
  readonly updatedByUserId: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly supportEmail: string;
  readonly supportUrl: string | null;
  readonly businessWebsiteUrl: string | null;
  readonly documentationUrl: string | null;
  readonly categorySlug: string | null;
  readonly businessMetadata: JsonObject;
}

/**
 * Editable provider submission metadata accepted from developer updates.
 */
export interface UpdateProviderSubmissionDraftInput {
  readonly updatedByUserId: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly supportEmail: string;
  readonly supportUrl: string | null;
  readonly businessWebsiteUrl: string | null;
  readonly documentationUrl: string | null;
  readonly categorySlug: string | null;
  readonly businessMetadata: JsonObject;
}

/**
 * Input accepted for admin provider submission review transitions.
 */
export interface ReviewProviderSubmissionInput {
  readonly submissionId: string;
  readonly reviewedByUserId: string;
  readonly status: Extract<ProviderSubmissionStatus, 'approved' | 'rejected' | 'changes_requested'>;
  readonly reviewComment: string | null;
}

type ProviderSubmissionRow = Selectable<ProviderSubmissionTable>;

/**
 * Kysely-backed repository for provider profile submission workflows.
 */
export class KyselyProviderSubmissionRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  /**
   * Creates a metadata-only provider profile draft.
   */
  async createDraft(
    input: CreateProviderSubmissionDraftInput,
  ): Promise<StoredProviderSubmission> {
    const row = await this.db
      .insertInto('provider_submissions')
      .values({
        provider_id: input.providerId,
        created_by_user_id: input.createdByUserId,
        updated_by_user_id: input.updatedByUserId,
        status: 'draft',
        provider_slug: input.providerSlug,
        provider_display_name: input.providerDisplayName,
        description: input.description,
        support_email: input.supportEmail,
        support_url: input.supportUrl,
        business_website_url: input.businessWebsiteUrl,
        documentation_url: input.documentationUrl,
        category_slug: input.categorySlug,
        business_metadata: input.businessMetadata,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapSubmissionRow(row);
  }

  /**
   * Lists submissions for providers where the user has an active developer membership.
   */
  async listForDeveloper(userId: string): Promise<readonly StoredProviderSubmission[]> {
    const rows = await this.db
      .selectFrom('provider_submissions')
      .innerJoin(
        'provider_developer_memberships',
        'provider_developer_memberships.provider_id',
        'provider_submissions.provider_id',
      )
      .selectAll('provider_submissions')
      .where('provider_developer_memberships.user_id', '=', userId)
      .where('provider_developer_memberships.status', '=', 'active')
      .orderBy('provider_submissions.updated_at', 'desc')
      .execute();

    return rows.map(mapSubmissionRow);
  }

  /**
   * Lists provider submissions for admin review and history views.
   */
  async listForAdminReview(): Promise<readonly StoredProviderSubmission[]> {
    const rows = await this.db
      .selectFrom('provider_submissions')
      .selectAll()
      .orderBy('status', 'asc')
      .orderBy('updated_at', 'desc')
      .execute();

    return rows.map(mapSubmissionRow);
  }

  /**
   * Finds one provider submission by ID.
   */
  async findById(submissionId: string): Promise<StoredProviderSubmission | null> {
    const row = await this.db
      .selectFrom('provider_submissions')
      .selectAll()
      .where('id', '=', submissionId)
      .executeTakeFirst();

    return row ? mapSubmissionRow(row) : null;
  }

  /**
   * Updates editable metadata when the user owns the provider and the state is editable.
   */
  async updateDeveloperDraft(
    submissionId: string,
    userId: string,
    input: UpdateProviderSubmissionDraftInput,
  ): Promise<StoredProviderSubmission | null> {
    const existing = await this.findOwnedSubmissionForDeveloper(submissionId, userId);
    if (!existing || !isDeveloperEditable(existing.status)) {
      return null;
    }

    const row = await this.db
      .updateTable('provider_submissions')
      .set({
        status: 'draft',
        updated_by_user_id: input.updatedByUserId,
        provider_display_name: input.providerDisplayName,
        description: input.description,
        support_email: input.supportEmail,
        support_url: input.supportUrl,
        business_website_url: input.businessWebsiteUrl,
        documentation_url: input.documentationUrl,
        category_slug: input.categorySlug,
        business_metadata: input.businessMetadata,
        review_comment: null,
        submitted_at: null,
        submitted_by_user_id: null,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', submissionId)
      .returningAll()
      .executeTakeFirst();

    return row ? mapSubmissionRow(row) : null;
  }

  /**
   * Submits an editable provider draft for MCP Nexus review.
   */
  async submitDeveloperDraft(
    submissionId: string,
    userId: string,
    submittedByUserId: string,
  ): Promise<StoredProviderSubmission | null> {
    const existing = await this.findOwnedSubmissionForDeveloper(submissionId, userId);
    if (!existing || !isDeveloperEditable(existing.status)) {
      return null;
    }

    const row = await this.db
      .updateTable('provider_submissions')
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

    return row ? mapSubmissionRow(row) : null;
  }

  /**
   * Applies an admin review transition to a submitted provider profile.
   */
  async reviewSubmission(
    input: ReviewProviderSubmissionInput,
  ): Promise<StoredProviderSubmission | null> {
    const existing = await this.findById(input.submissionId);
    if (!existing || existing.status !== 'submitted') {
      return null;
    }

    const row = await this.db
      .updateTable('provider_submissions')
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

    return row ? mapSubmissionRow(row) : null;
  }

  private async findOwnedSubmissionForDeveloper(
    submissionId: string,
    userId: string,
  ): Promise<StoredProviderSubmission | null> {
    const row = await this.db
      .selectFrom('provider_submissions')
      .innerJoin(
        'provider_developer_memberships',
        'provider_developer_memberships.provider_id',
        'provider_submissions.provider_id',
      )
      .selectAll('provider_submissions')
      .where('provider_submissions.id', '=', submissionId)
      .where('provider_developer_memberships.user_id', '=', userId)
      .where('provider_developer_memberships.status', '=', 'active')
      .executeTakeFirst();

    return row ? mapSubmissionRow(row) : null;
  }
}

function isDeveloperEditable(status: ProviderSubmissionStatus): boolean {
  return status === 'draft' || status === 'changes_requested';
}

function mapSubmissionRow(row: ProviderSubmissionRow): StoredProviderSubmission {
  return {
    id: row.id,
    providerId: row.provider_id,
    createdByUserId: row.created_by_user_id,
    updatedByUserId: row.updated_by_user_id,
    submittedByUserId: row.submitted_by_user_id,
    reviewedByUserId: row.reviewed_by_user_id,
    status: row.status,
    providerSlug: row.provider_slug,
    providerDisplayName: row.provider_display_name,
    description: row.description,
    supportEmail: row.support_email,
    supportUrl: row.support_url,
    businessWebsiteUrl: row.business_website_url,
    documentationUrl: row.documentation_url,
    categorySlug: row.category_slug,
    businessMetadata: row.business_metadata,
    reviewComment: row.review_comment,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at,
  };
}
