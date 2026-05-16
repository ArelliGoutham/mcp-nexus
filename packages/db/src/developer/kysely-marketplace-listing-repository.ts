import { endpointEnvironments, type EndpointEnvironment } from '@pine-connect/registry';
import { sql, type Kysely, type Selectable } from 'kysely';
import type {
  MarketplaceListingStatus,
  MarketplaceListingTable,
  PineDatabase,
} from '../database.js';

export type MarketplaceListingReviewDecision = 'approve' | 'request_changes' | 'reject';

export type MarketplaceListingTransitionAction =
  | 'developer_update'
  | 'submit'
  | 'review_approve'
  | 'review_request_changes'
  | 'review_reject'
  | 'publish'
  | 'unpublish';

export type MarketplaceListingPublishEligibilityReason =
  | 'listing_not_approved'
  | 'provider_inactive'
  | 'mcp_server_inactive'
  | 'no_active_endpoint_for_target_environment'
  | 'security_admin_required';

export type MarketplaceListingInactiveDependencyReason =
  | 'provider_inactive'
  | 'mcp_server_inactive';

/**
 * Safe marketplace listing record returned by developer and admin repository reads.
 */
export interface StoredMarketplaceListing {
  readonly id: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerId: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly status: MarketplaceListingStatus;
  readonly title: string;
  readonly slug: string;
  readonly shortDescription: string;
  readonly longDescription: string;
  readonly categorySlugs: readonly string[];
  readonly tags: readonly string[];
  readonly targetEnvironments: readonly EndpointEnvironment[];
  readonly documentationUrl: string | null;
  readonly supportUrl: string | null;
  readonly termsUrl: string | null;
  readonly privacyUrl: string | null;
  readonly logoAssetRef: string | null;
  readonly screenshotAssetRefs: readonly string[];
  readonly securityReviewRequired: boolean;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly submittedByUserId: string | null;
  readonly reviewedByUserId: string | null;
  readonly publishedByUserId: string | null;
  readonly unpublishedByUserId: string | null;
  readonly reviewSummary: string | null;
  readonly changeRequestSummary: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly submittedAt: Date | null;
  readonly reviewedAt: Date | null;
  readonly publishedAt: Date | null;
  readonly unpublishedAt: Date | null;
}

/**
 * Safe user-facing marketplace availability status.
 */
export type UserMarketplaceAvailabilityStatus =
  | 'available'
  | 'temporarily_unavailable'
  | 'blocked_by_policy';

/**
 * Safe user-facing reason code for marketplace availability decisions.
 */
export type UserMarketplaceAvailabilityReason =
  | 'active_endpoint_available'
  | 'no_active_endpoint_for_environment'
  | 'no_visible_tools_for_environment'
  | 'runtime_safety_blocked'
  | 'organization_policy_blocked';

/**
 * Safe availability decision returned with user marketplace listings.
 */
export interface UserMarketplaceAvailability {
  readonly status: UserMarketplaceAvailabilityStatus;
  readonly reason: UserMarketplaceAvailabilityReason;
}

/**
 * Safe user marketplace listing projection.
 *
 * This projection intentionally excludes endpoint URLs, auth refs, token material,
 * raw review notes, and raw validation payloads.
 */
export interface UserMarketplaceListing {
  readonly listingId: string;
  readonly listingSlug: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly title: string;
  readonly shortDescription: string;
  readonly longDescription: string;
  readonly categorySlugs: readonly string[];
  readonly tags: readonly string[];
  readonly targetEnvironments: readonly EndpointEnvironment[];
  readonly documentationUrl: string | null;
  readonly supportUrl: string | null;
  readonly termsUrl: string | null;
  readonly privacyUrl: string | null;
  readonly logoAssetRef: string | null;
  readonly screenshotAssetRefs: readonly string[];
  readonly securityReviewRequired: boolean;
  readonly publishedAt: Date;
  readonly availability: UserMarketplaceAvailability;
  readonly connectable: boolean;
  readonly visibleToolCount: number;
  readonly highRiskToolCount: number;
}

/**
 * Input accepted when listing user-visible marketplace listings.
 */
export interface ListUserMarketplaceListingsInput {
  readonly environment: EndpointEnvironment;
  readonly query?: string;
  readonly categorySlug?: string;
  readonly tag?: string;
  readonly providerSlug?: string;
  readonly limit: number;
  readonly offset: number;
}

/**
 * Bounded page of safe user-visible marketplace listings.
 */
export interface UserMarketplaceListingPage {
  readonly items: readonly UserMarketplaceListing[];
  readonly limit: number;
  readonly offset: number;
  readonly totalVisible: number;
  readonly hasMore: boolean;
}

/**
 * Input accepted when finding one user-visible marketplace listing.
 */
export interface FindUserMarketplaceListingInput {
  readonly environment: EndpointEnvironment;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}

/**
 * Input accepted when creating a developer-owned marketplace listing draft.
 */
export interface CreateMarketplaceListingDraftInput {
  readonly providerId: string;
  readonly mcpServerId: string;
  readonly createdByUserId: string;
  readonly updatedByUserId: string;
  readonly title: string;
  readonly slug: string;
  readonly shortDescription: string;
  readonly longDescription: string;
  readonly categorySlugs: readonly string[];
  readonly tags: readonly string[];
  readonly targetEnvironments: readonly EndpointEnvironment[];
  readonly documentationUrl: string | null;
  readonly supportUrl: string | null;
  readonly termsUrl: string | null;
  readonly privacyUrl: string | null;
  readonly logoAssetRef: string | null;
  readonly screenshotAssetRefs: readonly string[];
  readonly securityReviewRequired: boolean;
}

/**
 * Input accepted when a developer edits an owned marketplace listing draft.
 */
export interface UpdateMarketplaceListingDraftInput {
  readonly listingId: string;
  readonly userId: string;
  readonly updatedByUserId: string;
  readonly title?: string;
  readonly slug?: string;
  readonly shortDescription?: string;
  readonly longDescription?: string;
  readonly categorySlugs?: readonly string[];
  readonly tags?: readonly string[];
  readonly targetEnvironments?: readonly EndpointEnvironment[];
  readonly documentationUrl?: string | null;
  readonly supportUrl?: string | null;
  readonly termsUrl?: string | null;
  readonly privacyUrl?: string | null;
  readonly logoAssetRef?: string | null;
  readonly screenshotAssetRefs?: readonly string[];
  readonly securityReviewRequired?: boolean;
}

/**
 * Input accepted when listing developer-owned marketplace listings.
 */
export interface ListMarketplaceListingsForDeveloperInput {
  readonly userId: string;
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly status?: MarketplaceListingStatus;
}

/**
 * Input accepted when finding one developer-owned marketplace listing.
 */
export interface FindMarketplaceListingForDeveloperInput {
  readonly listingId: string;
  readonly userId: string;
}

/**
 * Input accepted when listing marketplace listings for Pine admin operations.
 */
export interface ListMarketplaceListingsForAdminInput {
  readonly status?: MarketplaceListingStatus;
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly environment?: EndpointEnvironment;
}

/**
 * Input accepted when submitting a developer-owned listing for Pine review.
 */
export interface SubmitMarketplaceListingDraftInput {
  readonly listingId: string;
  readonly userId: string;
  readonly submittedByUserId: string;
}

/**
 * Input accepted when applying a Pine admin review decision.
 */
export interface ReviewMarketplaceListingInput {
  readonly listingId: string;
  readonly reviewedByUserId: string;
  readonly decision: MarketplaceListingReviewDecision;
  readonly summary: string;
}

/**
 * Input accepted when publishing an approved marketplace listing.
 */
export interface PublishMarketplaceListingInput {
  readonly listingId: string;
  readonly publishedByUserId: string;
  readonly hasSecurityAdminCapability: boolean;
}

/**
 * Input accepted when unpublishing a published marketplace listing.
 */
export interface UnpublishMarketplaceListingInput {
  readonly listingId: string;
  readonly unpublishedByUserId: string;
  readonly summary: string;
}

/**
 * Safe publish eligibility evidence for admin services.
 */
export interface MarketplaceListingPublishEligibility {
  readonly listingId: string;
  readonly eligible: boolean;
  readonly reasons: readonly MarketplaceListingPublishEligibilityReason[];
  readonly requiresSecurityAdmin: boolean;
  readonly activeEndpointEnvironments: readonly EndpointEnvironment[];
}

/**
 * Typed invalid state transition error for API services to map to 409 responses.
 */
export class MarketplaceListingTransitionError extends Error {
  readonly code = 'invalid_state_transition';

  constructor(
    readonly listingId: string,
    readonly action: MarketplaceListingTransitionAction,
    readonly fromStatus: MarketplaceListingStatus,
  ) {
    super(
      `Cannot ${action} marketplace listing ${listingId} from status ${fromStatus}.`,
    );
    this.name = 'MarketplaceListingTransitionError';
  }
}

/**
 * Typed publish eligibility error for API services to map to 409 responses.
 */
export class MarketplaceListingPublishEligibilityError extends Error {
  readonly code = 'publish_not_eligible';

  constructor(
    readonly listingId: string,
    readonly reasons: readonly MarketplaceListingPublishEligibilityReason[],
  ) {
    super(
      `Marketplace listing ${listingId} is not eligible to publish: ${reasons.join(', ')}`,
    );
    this.name = 'MarketplaceListingPublishEligibilityError';
  }
}

/**
 * Typed duplicate listing error for API services to map to 409 responses.
 */
export class MarketplaceListingConflictError extends Error {
  readonly code = 'marketplace_listing_conflict';

  constructor(message = 'Marketplace listing already exists for this provider and MCP server.') {
    super(message);
    this.name = 'MarketplaceListingConflictError';
  }
}

/**
 * Typed inactive dependency error for safe developer create denial responses.
 */
export class MarketplaceListingDependencyInactiveError extends Error {
  readonly code: MarketplaceListingInactiveDependencyReason;

  constructor(
    readonly dependency: 'provider' | 'mcp_server',
    readonly dependencyStatus: string,
  ) {
    super(
      `Cannot create marketplace listing because the ${dependency} record is not active.`,
    );
    this.name = 'MarketplaceListingDependencyInactiveError';
    this.code = dependency === 'provider' ? 'provider_inactive' : 'mcp_server_inactive';
  }
}

/**
 * Typed missing listing error for API services to map to safe 404 responses.
 */
export class MarketplaceListingNotFoundError extends Error {
  readonly code = 'marketplace_listing_not_found';

  constructor(readonly listingId: string) {
    super(`Marketplace listing not found: ${listingId}`);
    this.name = 'MarketplaceListingNotFoundError';
  }
}

type MarketplaceListingRow = Selectable<MarketplaceListingTable>;

interface MarketplaceListingProjectionRow {
  readonly id: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerId: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly status: MarketplaceListingStatus;
  readonly title: string;
  readonly slug: string;
  readonly shortDescription: string;
  readonly longDescription: string;
  readonly categorySlugs: readonly string[];
  readonly tags: readonly string[];
  readonly targetEnvironments: readonly EndpointEnvironment[];
  readonly documentationUrl: string | null;
  readonly supportUrl: string | null;
  readonly termsUrl: string | null;
  readonly privacyUrl: string | null;
  readonly logoAssetRef: string | null;
  readonly screenshotAssetRefs: readonly string[];
  readonly securityReviewRequired: boolean;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly submittedByUserId: string | null;
  readonly reviewedByUserId: string | null;
  readonly publishedByUserId: string | null;
  readonly unpublishedByUserId: string | null;
  readonly reviewSummary: string | null;
  readonly changeRequestSummary: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly submittedAt: Date | null;
  readonly reviewedAt: Date | null;
  readonly publishedAt: Date | null;
  readonly unpublishedAt: Date | null;
}

interface UserMarketplaceListingProjectionRow {
  readonly listingId: string;
  readonly listingSlug: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly title: string;
  readonly shortDescription: string;
  readonly longDescription: string;
  readonly categorySlugs: readonly string[];
  readonly tags: readonly string[];
  readonly targetEnvironments: readonly EndpointEnvironment[];
  readonly documentationUrl: string | null;
  readonly supportUrl: string | null;
  readonly termsUrl: string | null;
  readonly privacyUrl: string | null;
  readonly logoAssetRef: string | null;
  readonly screenshotAssetRefs: readonly string[];
  readonly securityReviewRequired: boolean;
  readonly publishedAt: Date | null;
  readonly activeEndpointCount: number;
  readonly visibleToolCount: number;
  readonly unblockedActiveEndpointCount: number;
  readonly unblockedVisibleToolCount: number;
  readonly highRiskToolCount: number;
}

interface UserMarketplaceListingFilters {
  readonly environment: EndpointEnvironment;
  readonly query?: string;
  readonly categorySlug?: string;
  readonly tag?: string;
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
}

const editableStatuses = new Set<MarketplaceListingStatus>([
  'draft',
  'changes_requested',
  'rejected',
  'unpublished',
]);

const submittableStatuses = new Set<MarketplaceListingStatus>([
  'draft',
  'changes_requested',
  'rejected',
]);

const publishableStatuses = new Set<MarketplaceListingStatus>(['approved', 'unpublished']);

const supportedTargetEnvironments = new Set<EndpointEnvironment>(endpointEnvironments);

/**
 * Kysely-backed repository for marketplace listing draft, review, and publish state.
 *
 * Returned DTOs intentionally exclude endpoint URLs, auth refs, token material,
 * secret identifiers, raw review notes, and raw validation payloads.
 */
export class KyselyMarketplaceListingRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  /**
   * Creates a developer-editable listing draft for one provider/MCP server pair.
   */
  async createDraft(
    input: CreateMarketplaceListingDraftInput,
  ): Promise<StoredMarketplaceListing> {
    validateDraftContent(input);
    await this.requireMcpServerBelongsToProvider(input.providerId, input.mcpServerId);

    try {
      const row = await this.db
        .insertInto('marketplace_listings')
        .values({
          provider_id: input.providerId,
          mcp_server_id: input.mcpServerId,
          status: 'draft',
          title: input.title,
          slug: input.slug,
          short_description: input.shortDescription,
          long_description: input.longDescription,
          category_slugs: jsonbArray(input.categorySlugs),
          tags: jsonbArray(input.tags),
          target_environments: jsonbArray(input.targetEnvironments),
          documentation_url: input.documentationUrl,
          support_url: input.supportUrl,
          terms_url: input.termsUrl,
          privacy_url: input.privacyUrl,
          logo_asset_ref: input.logoAssetRef,
          screenshot_asset_refs: jsonbArray(input.screenshotAssetRefs),
          security_review_required: input.securityReviewRequired,
          created_by_user_id: input.createdByUserId,
          updated_by_user_id: input.updatedByUserId,
        })
        .returning('id')
        .executeTakeFirstOrThrow();

      return this.requireSafeListing(row.id);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new MarketplaceListingConflictError();
      }
      throw error;
    }
  }

  /**
   * Lists listings for providers where the user has an active developer membership.
   */
  async listForDeveloper(
    input: ListMarketplaceListingsForDeveloperInput,
  ): Promise<readonly StoredMarketplaceListing[]> {
    let query = this.safeListingQuery()
      .innerJoin(
        'provider_developer_memberships',
        'provider_developer_memberships.provider_id',
        'marketplace_listings.provider_id',
      )
      .where('provider_developer_memberships.user_id', '=', input.userId)
      .where('provider_developer_memberships.status', '=', 'active');

    if (input.providerSlug !== undefined) {
      query = query.where('providers.slug', '=', input.providerSlug);
    }
    if (input.mcpServerSlug !== undefined) {
      query = query.where('mcp_servers.slug', '=', input.mcpServerSlug);
    }
    if (input.status !== undefined) {
      query = query.where('marketplace_listings.status', '=', input.status);
    }

    const rows = await query
      .orderBy('marketplace_listings.updated_at', 'desc')
      .orderBy('marketplace_listings.id', 'asc')
      .execute();

    return rows.map(mapListingRow);
  }

  /**
   * Finds one developer-owned listing or returns null without revealing unowned rows.
   */
  async findForDeveloper(
    input: FindMarketplaceListingForDeveloperInput,
  ): Promise<StoredMarketplaceListing | null> {
    const row = await this.safeListingQuery()
      .innerJoin(
        'provider_developer_memberships',
        'provider_developer_memberships.provider_id',
        'marketplace_listings.provider_id',
      )
      .where('marketplace_listings.id', '=', input.listingId)
      .where('provider_developer_memberships.user_id', '=', input.userId)
      .where('provider_developer_memberships.status', '=', 'active')
      .executeTakeFirst();

    return row ? mapListingRow(row) : null;
  }

  /**
   * Updates a developer-editable listing and resets review/publish state to draft.
   */
  async updateDeveloperDraft(
    input: UpdateMarketplaceListingDraftInput,
  ): Promise<StoredMarketplaceListing> {
    const existing = await this.requireOwnedListingRow(input.listingId, input.userId);
    if (!editableStatuses.has(existing.status)) {
      throw new MarketplaceListingTransitionError(
        input.listingId,
        'developer_update',
        existing.status,
      );
    }

    const nextContent = mergeDraftContent(existing, input);
    validateDraftContent(nextContent);

    try {
      await this.db
        .updateTable('marketplace_listings')
        .set({
          status: 'draft',
          title: nextContent.title,
          slug: nextContent.slug,
          short_description: nextContent.shortDescription,
          long_description: nextContent.longDescription,
          category_slugs: jsonbArray(nextContent.categorySlugs),
          tags: jsonbArray(nextContent.tags),
          target_environments: jsonbArray(nextContent.targetEnvironments),
          documentation_url: nextContent.documentationUrl,
          support_url: nextContent.supportUrl,
          terms_url: nextContent.termsUrl,
          privacy_url: nextContent.privacyUrl,
          logo_asset_ref: nextContent.logoAssetRef,
          screenshot_asset_refs: jsonbArray(nextContent.screenshotAssetRefs),
          security_review_required: nextContent.securityReviewRequired,
          updated_by_user_id: input.updatedByUserId,
          submitted_by_user_id: null,
          reviewed_by_user_id: null,
          published_by_user_id: null,
          unpublished_by_user_id: null,
          review_summary: null,
          change_request_summary: null,
          submitted_at: null,
          reviewed_at: null,
          published_at: null,
          unpublished_at: null,
          updated_at: sql<Date>`now()`,
        })
        .where('id', '=', input.listingId)
        .executeTakeFirstOrThrow();
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new MarketplaceListingConflictError();
      }
      throw error;
    }

    return this.requireSafeListing(input.listingId);
  }

  /**
   * Submits an editable developer-owned draft for Pine review.
   */
  async submitDeveloperDraft(
    input: SubmitMarketplaceListingDraftInput,
  ): Promise<StoredMarketplaceListing> {
    const existing = await this.requireOwnedListingRow(input.listingId, input.userId);
    if (!submittableStatuses.has(existing.status)) {
      throw new MarketplaceListingTransitionError(
        input.listingId,
        'submit',
        existing.status,
      );
    }
    validateReadyForSubmit(existing);

    await this.db
      .updateTable('marketplace_listings')
      .set({
        status: 'submitted',
        updated_by_user_id: input.submittedByUserId,
        submitted_by_user_id: input.submittedByUserId,
        reviewed_by_user_id: null,
        published_by_user_id: null,
        unpublished_by_user_id: null,
        review_summary: null,
        submitted_at: sql<Date>`now()`,
        reviewed_at: null,
        published_at: null,
        unpublished_at: null,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', input.listingId)
      .executeTakeFirstOrThrow();

    return this.requireSafeListing(input.listingId);
  }

  /**
   * Lists marketplace listings for Pine admin review and operation views.
   */
  async listForAdmin(
    input: ListMarketplaceListingsForAdminInput = {},
  ): Promise<readonly StoredMarketplaceListing[]> {
    let query = this.safeListingQuery();

    if (input.providerSlug !== undefined) {
      query = query.where('providers.slug', '=', input.providerSlug);
    }
    if (input.mcpServerSlug !== undefined) {
      query = query.where('mcp_servers.slug', '=', input.mcpServerSlug);
    }
    if (input.status !== undefined) {
      query = query.where('marketplace_listings.status', '=', input.status);
    }
    if (input.environment !== undefined) {
      query = query.where(
        sql<boolean>`marketplace_listings.target_environments @> ${JSON.stringify([
          input.environment,
        ])}::jsonb`,
      );
    }

    const rows = await query
      .orderBy('marketplace_listings.status', 'asc')
      .orderBy('marketplace_listings.updated_at', 'desc')
      .orderBy('marketplace_listings.id', 'asc')
      .execute();

    return rows.map(mapListingRow);
  }

  /**
   * Finds one listing for Pine admin operations.
   */
  async findForAdmin(listingId: string): Promise<StoredMarketplaceListing | null> {
    const row = await this.safeListingQuery()
      .where('marketplace_listings.id', '=', listingId)
      .executeTakeFirst();

    return row ? mapListingRow(row) : null;
  }

  /**
   * Lists published marketplace listings visible to end users in one environment.
   */
  async listForUserMarketplace(
    input: ListUserMarketplaceListingsInput,
  ): Promise<UserMarketplaceListingPage> {
    const limit = clampLimit(input.limit);
    const offset = clampOffset(input.offset);
    const filters: UserMarketplaceListingFilters = {
      environment: input.environment,
      ...(input.query !== undefined ? { query: input.query } : {}),
      ...(input.categorySlug !== undefined ? { categorySlug: input.categorySlug } : {}),
      ...(input.tag !== undefined ? { tag: input.tag } : {}),
      ...(input.providerSlug !== undefined ? { providerSlug: input.providerSlug } : {}),
    };

    const totalRow = await this.db
      .selectFrom('marketplace_listings')
      .innerJoin('providers', 'providers.id', 'marketplace_listings.provider_id')
      .innerJoin('mcp_servers', 'mcp_servers.id', 'marketplace_listings.mcp_server_id')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where(userMarketplaceListingWhere(filters))
      .executeTakeFirstOrThrow();

    const rows = await this.userMarketplaceListingQuery(input.environment)
      .where(userMarketplaceListingWhere(filters))
      .orderBy('marketplace_listings.published_at', 'desc')
      .orderBy('marketplace_listings.id', 'asc')
      .limit(limit)
      .offset(offset)
      .execute();
    const totalVisible = Number(totalRow.count);

    return {
      items: rows.map(mapUserMarketplaceListingRow),
      limit,
      offset,
      totalVisible,
      hasMore: offset + rows.length < totalVisible,
    };
  }

  /**
   * Finds one published marketplace listing visible to end users by registry slugs.
   */
  async findForUserMarketplace(
    input: FindUserMarketplaceListingInput,
  ): Promise<UserMarketplaceListing | null> {
    const row = await this.userMarketplaceListingQuery(input.environment)
      .where(
        userMarketplaceListingWhere({
          environment: input.environment,
          providerSlug: input.providerSlug,
          mcpServerSlug: input.mcpServerSlug,
        }),
      )
      .executeTakeFirst();

    return row ? mapUserMarketplaceListingRow(row) : null;
  }

  /**
   * Applies an admin review decision to a submitted listing.
   */
  async reviewListing(
    input: ReviewMarketplaceListingInput,
  ): Promise<StoredMarketplaceListing> {
    validateRequiredText('summary', input.summary);
    const existing = await this.requireListingRow(input.listingId);
    if (existing.status !== 'submitted') {
      throw new MarketplaceListingTransitionError(
        input.listingId,
        reviewActionForDecision(input.decision),
        existing.status,
      );
    }

    const nextStatus = statusForDecision(input.decision);
    await this.db
      .updateTable('marketplace_listings')
      .set({
        status: nextStatus,
        reviewed_by_user_id: input.reviewedByUserId,
        review_summary:
          input.decision === 'request_changes' ? existing.review_summary : input.summary,
        change_request_summary:
          input.decision === 'request_changes' ? input.summary : null,
        reviewed_at: sql<Date>`now()`,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', input.listingId)
      .executeTakeFirstOrThrow();

    return this.requireSafeListing(input.listingId);
  }

  /**
   * Publishes an approved or previously unpublished listing after eligibility checks.
   */
  async publishListing(
    input: PublishMarketplaceListingInput,
  ): Promise<StoredMarketplaceListing> {
    const existing = await this.requireListingRow(input.listingId);
    if (!publishableStatuses.has(existing.status)) {
      throw new MarketplaceListingTransitionError(
        input.listingId,
        'publish',
        existing.status,
      );
    }

    const eligibility = await this.requirePublishEligibility({
      listingId: input.listingId,
      hasSecurityAdminCapability: input.hasSecurityAdminCapability,
    });
    if (!eligibility.eligible) {
      throw new MarketplaceListingPublishEligibilityError(
        input.listingId,
        eligibility.reasons,
      );
    }

    await this.db
      .updateTable('marketplace_listings')
      .set({
        status: 'published',
        published_by_user_id: input.publishedByUserId,
        unpublished_by_user_id: null,
        published_at: sql<Date>`now()`,
        unpublished_at: null,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', input.listingId)
      .executeTakeFirstOrThrow();

    return this.requireSafeListing(input.listingId);
  }

  /**
   * Removes a published listing from marketplace read surfaces.
   */
  async unpublishListing(
    input: UnpublishMarketplaceListingInput,
  ): Promise<StoredMarketplaceListing> {
    validateRequiredText('summary', input.summary);
    const existing = await this.requireListingRow(input.listingId);
    if (existing.status !== 'published') {
      throw new MarketplaceListingTransitionError(
        input.listingId,
        'unpublish',
        existing.status,
      );
    }

    await this.db
      .updateTable('marketplace_listings')
      .set({
        status: 'unpublished',
        unpublished_by_user_id: input.unpublishedByUserId,
        review_summary: input.summary,
        unpublished_at: sql<Date>`now()`,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', input.listingId)
      .executeTakeFirstOrThrow();

    return this.requireSafeListing(input.listingId);
  }

  /**
   * Computes safe publish eligibility evidence without returning endpoint details.
   */
  async getPublishEligibility(input: {
    readonly listingId: string;
    readonly hasSecurityAdminCapability: boolean;
  }): Promise<MarketplaceListingPublishEligibility | null> {
    const row = await this.publishDependencyQuery(input.listingId).executeTakeFirst();
    if (!row) {
      return null;
    }

    const activeEndpointRows = await this.db
      .selectFrom('mcp_endpoints')
      .select('environment')
      .where('mcp_server_id', '=', row.id)
      .where('status', '=', 'active')
      .where('environment', 'in', row.targetEnvironments)
      .execute();
    const activeEndpointSet = new Set(
      activeEndpointRows.map((endpoint) => endpoint.environment),
    );
    const activeEndpointEnvironments = row.targetEnvironments.filter((environment) =>
      activeEndpointSet.has(environment),
    );
    const requiresSecurityAdmin =
      row.securityReviewRequired || row.targetEnvironments.includes('prod');
    const reasons: MarketplaceListingPublishEligibilityReason[] = [];

    if (!publishableStatuses.has(row.status)) {
      reasons.push('listing_not_approved');
    }
    if (row.providerStatus !== 'active') {
      reasons.push('provider_inactive');
    }
    if (row.mcpServerStatus !== 'active') {
      reasons.push('mcp_server_inactive');
    }
    if (activeEndpointEnvironments.length !== row.targetEnvironments.length) {
      reasons.push('no_active_endpoint_for_target_environment');
    }
    if (requiresSecurityAdmin && !input.hasSecurityAdminCapability) {
      reasons.push('security_admin_required');
    }

    return {
      listingId: input.listingId,
      eligible: reasons.length === 0,
      reasons,
      requiresSecurityAdmin,
      activeEndpointEnvironments,
    };
  }

  private async requirePublishEligibility(input: {
    readonly listingId: string;
    readonly hasSecurityAdminCapability: boolean;
  }): Promise<MarketplaceListingPublishEligibility> {
    const eligibility = await this.getPublishEligibility(input);
    if (!eligibility) {
      throw new MarketplaceListingNotFoundError(input.listingId);
    }
    return eligibility;
  }

  private async requireMcpServerBelongsToProvider(
    providerId: string,
    mcpServerId: string,
  ): Promise<void> {
    const row = await this.db
      .selectFrom('mcp_servers')
      .innerJoin('providers', 'providers.id', 'mcp_servers.provider_id')
      .select([
        'mcp_servers.id as id',
        'mcp_servers.provider_id as providerId',
        'mcp_servers.status as mcpServerStatus',
        'providers.status as providerStatus',
      ])
      .where('mcp_servers.id', '=', mcpServerId)
      .executeTakeFirst();

    if (!row || row.providerId !== providerId) {
      throw new Error('MCP server does not belong to the provider.');
    }
    if (row.providerStatus !== 'active') {
      throw new MarketplaceListingDependencyInactiveError(
        'provider',
        row.providerStatus,
      );
    }
    if (row.mcpServerStatus !== 'active') {
      throw new MarketplaceListingDependencyInactiveError(
        'mcp_server',
        row.mcpServerStatus,
      );
    }
  }

  private async requireOwnedListingRow(
    listingId: string,
    userId: string,
  ): Promise<MarketplaceListingRow> {
    const row = await this.db
      .selectFrom('marketplace_listings')
      .innerJoin(
        'provider_developer_memberships',
        'provider_developer_memberships.provider_id',
        'marketplace_listings.provider_id',
      )
      .selectAll('marketplace_listings')
      .where('marketplace_listings.id', '=', listingId)
      .where('provider_developer_memberships.user_id', '=', userId)
      .where('provider_developer_memberships.status', '=', 'active')
      .executeTakeFirst();

    if (!row) {
      throw new MarketplaceListingNotFoundError(listingId);
    }
    return row;
  }

  private async requireListingRow(listingId: string): Promise<MarketplaceListingRow> {
    const row = await this.db
      .selectFrom('marketplace_listings')
      .selectAll()
      .where('id', '=', listingId)
      .executeTakeFirst();

    if (!row) {
      throw new MarketplaceListingNotFoundError(listingId);
    }
    return row;
  }

  private async requireSafeListing(listingId: string): Promise<StoredMarketplaceListing> {
    const listing = await this.findForAdmin(listingId);
    if (!listing) {
      throw new MarketplaceListingNotFoundError(listingId);
    }
    return listing;
  }

  private safeListingQuery() {
    return this.db
      .selectFrom('marketplace_listings')
      .innerJoin('providers', 'providers.id', 'marketplace_listings.provider_id')
      .innerJoin('mcp_servers', 'mcp_servers.id', 'marketplace_listings.mcp_server_id')
      .select([
        'marketplace_listings.id as id',
        'marketplace_listings.provider_id as providerId',
        'providers.slug as providerSlug',
        'providers.display_name as providerDisplayName',
        'marketplace_listings.mcp_server_id as mcpServerId',
        'mcp_servers.slug as mcpServerSlug',
        'mcp_servers.display_name as mcpServerDisplayName',
        'marketplace_listings.status as status',
        'marketplace_listings.title as title',
        'marketplace_listings.slug as slug',
        'marketplace_listings.short_description as shortDescription',
        'marketplace_listings.long_description as longDescription',
        'marketplace_listings.category_slugs as categorySlugs',
        'marketplace_listings.tags as tags',
        'marketplace_listings.target_environments as targetEnvironments',
        'marketplace_listings.documentation_url as documentationUrl',
        'marketplace_listings.support_url as supportUrl',
        'marketplace_listings.terms_url as termsUrl',
        'marketplace_listings.privacy_url as privacyUrl',
        'marketplace_listings.logo_asset_ref as logoAssetRef',
        'marketplace_listings.screenshot_asset_refs as screenshotAssetRefs',
        'marketplace_listings.security_review_required as securityReviewRequired',
        'marketplace_listings.created_by_user_id as createdByUserId',
        'marketplace_listings.updated_by_user_id as updatedByUserId',
        'marketplace_listings.submitted_by_user_id as submittedByUserId',
        'marketplace_listings.reviewed_by_user_id as reviewedByUserId',
        'marketplace_listings.published_by_user_id as publishedByUserId',
        'marketplace_listings.unpublished_by_user_id as unpublishedByUserId',
        'marketplace_listings.review_summary as reviewSummary',
        'marketplace_listings.change_request_summary as changeRequestSummary',
        'marketplace_listings.created_at as createdAt',
        'marketplace_listings.updated_at as updatedAt',
        'marketplace_listings.submitted_at as submittedAt',
        'marketplace_listings.reviewed_at as reviewedAt',
        'marketplace_listings.published_at as publishedAt',
        'marketplace_listings.unpublished_at as unpublishedAt',
      ]);
  }

  private publishDependencyQuery(listingId: string) {
    return this.db
      .selectFrom('marketplace_listings')
      .innerJoin('providers', 'providers.id', 'marketplace_listings.provider_id')
      .innerJoin('mcp_servers', 'mcp_servers.id', 'marketplace_listings.mcp_server_id')
      .select([
        'marketplace_listings.mcp_server_id as id',
        'marketplace_listings.status as status',
        'marketplace_listings.target_environments as targetEnvironments',
        'marketplace_listings.security_review_required as securityReviewRequired',
        'providers.status as providerStatus',
        'mcp_servers.status as mcpServerStatus',
      ])
      .where('marketplace_listings.id', '=', listingId);
  }

  private userMarketplaceListingQuery(environment: EndpointEnvironment) {
    return this.db
      .selectFrom('marketplace_listings')
      .innerJoin('providers', 'providers.id', 'marketplace_listings.provider_id')
      .innerJoin('mcp_servers', 'mcp_servers.id', 'marketplace_listings.mcp_server_id')
      .select([
        'marketplace_listings.id as listingId',
        'marketplace_listings.slug as listingSlug',
        'providers.slug as providerSlug',
        'providers.display_name as providerDisplayName',
        'mcp_servers.slug as mcpServerSlug',
        'mcp_servers.display_name as mcpServerDisplayName',
        'marketplace_listings.title as title',
        'marketplace_listings.short_description as shortDescription',
        'marketplace_listings.long_description as longDescription',
        'marketplace_listings.category_slugs as categorySlugs',
        'marketplace_listings.tags as tags',
        'marketplace_listings.target_environments as targetEnvironments',
        'marketplace_listings.documentation_url as documentationUrl',
        'marketplace_listings.support_url as supportUrl',
        'marketplace_listings.terms_url as termsUrl',
        'marketplace_listings.privacy_url as privacyUrl',
        'marketplace_listings.logo_asset_ref as logoAssetRef',
        'marketplace_listings.screenshot_asset_refs as screenshotAssetRefs',
        'marketplace_listings.security_review_required as securityReviewRequired',
        'marketplace_listings.published_at as publishedAt',
      ])
      .select([
        sql<number>`(
          select count(*)::integer
          from mcp_endpoints
          where mcp_endpoints.mcp_server_id = marketplace_listings.mcp_server_id
            and mcp_endpoints.environment = ${environment}
            and mcp_endpoints.status = 'active'
        )`.as('activeEndpointCount'),
        sql<number>`(
          select count(*)::integer
          from mcp_endpoints
          where mcp_endpoints.mcp_server_id = marketplace_listings.mcp_server_id
            and mcp_endpoints.environment = ${environment}
            and mcp_endpoints.status = 'active'
            and not exists (
              select 1
              from runtime_kill_switches
              where runtime_kill_switches.environment = ${environment}
                and runtime_kill_switches.active = true
                and runtime_kill_switches.provider_slug = providers.slug
                and (
                  runtime_kill_switches.scope = 'provider'
                  or (
                    runtime_kill_switches.scope = 'mcp_server'
                    and runtime_kill_switches.mcp_server_slug = mcp_servers.slug
                  )
                  or (
                    runtime_kill_switches.scope = 'endpoint'
                    and runtime_kill_switches.mcp_server_slug = mcp_servers.slug
                    and runtime_kill_switches.endpoint_id = mcp_endpoints.id::text
                  )
                )
            )
        )`.as('unblockedActiveEndpointCount'),
        sql<number>`(
          select count(*)::integer
          from mcp_tools
          where mcp_tools.mcp_server_id = marketplace_listings.mcp_server_id
            and mcp_tools.status = 'active'
            and mcp_tools.default_visibility = 'visible'
        )`.as('visibleToolCount'),
        sql<number>`(
          select count(*)::integer
          from mcp_tools
          where mcp_tools.mcp_server_id = marketplace_listings.mcp_server_id
            and mcp_tools.status = 'active'
            and mcp_tools.default_visibility = 'visible'
            and not exists (
              select 1
              from runtime_kill_switches
              where runtime_kill_switches.environment = ${environment}
                and runtime_kill_switches.active = true
                and runtime_kill_switches.provider_slug = providers.slug
                and (
                  runtime_kill_switches.scope = 'provider'
                  or (
                    runtime_kill_switches.scope = 'mcp_server'
                    and runtime_kill_switches.mcp_server_slug = mcp_servers.slug
                  )
                  or (
                    runtime_kill_switches.scope = 'tool'
                    and runtime_kill_switches.mcp_server_slug = mcp_servers.slug
                    and runtime_kill_switches.tool_wire_name = mcp_tools.wire_name
                  )
                )
            )
        )`.as('unblockedVisibleToolCount'),
        sql<number>`(
          select count(*)::integer
          from mcp_tools
          where mcp_tools.mcp_server_id = marketplace_listings.mcp_server_id
            and mcp_tools.status = 'active'
            and mcp_tools.default_visibility = 'visible'
            and mcp_tools.risk_level = 'high'
        )`.as('highRiskToolCount'),
      ]);
  }
}

function mapListingRow(row: MarketplaceListingProjectionRow): StoredMarketplaceListing {
  return {
    id: row.id,
    providerId: row.providerId,
    providerSlug: row.providerSlug,
    providerDisplayName: row.providerDisplayName,
    mcpServerId: row.mcpServerId,
    mcpServerSlug: row.mcpServerSlug,
    mcpServerDisplayName: row.mcpServerDisplayName,
    status: row.status,
    title: row.title,
    slug: row.slug,
    shortDescription: row.shortDescription,
    longDescription: row.longDescription,
    categorySlugs: row.categorySlugs,
    tags: row.tags,
    targetEnvironments: row.targetEnvironments,
    documentationUrl: row.documentationUrl,
    supportUrl: row.supportUrl,
    termsUrl: row.termsUrl,
    privacyUrl: row.privacyUrl,
    logoAssetRef: row.logoAssetRef,
    screenshotAssetRefs: row.screenshotAssetRefs,
    securityReviewRequired: row.securityReviewRequired,
    createdByUserId: row.createdByUserId,
    updatedByUserId: row.updatedByUserId,
    submittedByUserId: row.submittedByUserId,
    reviewedByUserId: row.reviewedByUserId,
    publishedByUserId: row.publishedByUserId,
    unpublishedByUserId: row.unpublishedByUserId,
    reviewSummary: row.reviewSummary,
    changeRequestSummary: row.changeRequestSummary,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    submittedAt: row.submittedAt,
    reviewedAt: row.reviewedAt,
    publishedAt: row.publishedAt,
    unpublishedAt: row.unpublishedAt,
  };
}

function mapUserMarketplaceListingRow(
  row: UserMarketplaceListingProjectionRow,
): UserMarketplaceListing {
  if (row.publishedAt === null) {
    throw new Error(`Published marketplace listing is missing publishedAt: ${row.listingId}`);
  }

  const activeEndpointCount = toCount(row.activeEndpointCount);
  const visibleToolCount = toCount(row.visibleToolCount);
  const unblockedActiveEndpointCount = toCount(row.unblockedActiveEndpointCount);
  const unblockedVisibleToolCount = toCount(row.unblockedVisibleToolCount);
  const highRiskToolCount = toCount(row.highRiskToolCount);
  const availability = determineUserMarketplaceAvailability({
    activeEndpointCount,
    visibleToolCount,
    unblockedActiveEndpointCount,
    unblockedVisibleToolCount,
  });

  return {
    listingId: row.listingId,
    listingSlug: row.listingSlug,
    providerSlug: row.providerSlug,
    providerDisplayName: row.providerDisplayName,
    mcpServerSlug: row.mcpServerSlug,
    mcpServerDisplayName: row.mcpServerDisplayName,
    title: row.title,
    shortDescription: row.shortDescription,
    longDescription: row.longDescription,
    categorySlugs: row.categorySlugs,
    tags: row.tags,
    targetEnvironments: row.targetEnvironments,
    documentationUrl: row.documentationUrl,
    supportUrl: row.supportUrl,
    termsUrl: row.termsUrl,
    privacyUrl: row.privacyUrl,
    logoAssetRef: row.logoAssetRef,
    screenshotAssetRefs: row.screenshotAssetRefs,
    securityReviewRequired: row.securityReviewRequired,
    publishedAt: row.publishedAt,
    availability,
    connectable: availability.status === 'available',
    visibleToolCount,
    highRiskToolCount,
  };
}

function determineUserMarketplaceAvailability(input: {
  readonly activeEndpointCount: number;
  readonly visibleToolCount: number;
  readonly unblockedActiveEndpointCount: number;
  readonly unblockedVisibleToolCount: number;
}): UserMarketplaceAvailability {
  if (input.activeEndpointCount === 0) {
    return {
      status: 'temporarily_unavailable',
      reason: 'no_active_endpoint_for_environment',
    };
  }
  if (input.visibleToolCount === 0) {
    return {
      status: 'temporarily_unavailable',
      reason: 'no_visible_tools_for_environment',
    };
  }
  if (input.unblockedActiveEndpointCount === 0 || input.unblockedVisibleToolCount === 0) {
    return {
      status: 'temporarily_unavailable',
      reason: 'runtime_safety_blocked',
    };
  }
  return {
    status: 'available',
    reason: 'active_endpoint_available',
  };
}

function userMarketplaceListingWhere(filters: UserMarketplaceListingFilters) {
  const conditions = [
    sql<boolean>`marketplace_listings.status = 'published'`,
    sql<boolean>`providers.status = 'active'`,
    sql<boolean>`mcp_servers.status = 'active'`,
    sql<boolean>`marketplace_listings.target_environments @> ${JSON.stringify([
      filters.environment,
    ])}::jsonb`,
  ];

  if (filters.providerSlug !== undefined) {
    conditions.push(sql<boolean>`providers.slug = ${filters.providerSlug}`);
  }
  if (filters.mcpServerSlug !== undefined) {
    conditions.push(sql<boolean>`mcp_servers.slug = ${filters.mcpServerSlug}`);
  }
  if (filters.categorySlug !== undefined) {
    conditions.push(
      sql<boolean>`marketplace_listings.category_slugs @> ${JSON.stringify([
        filters.categorySlug,
      ])}::jsonb`,
    );
  }
  if (filters.tag !== undefined) {
    conditions.push(
      sql<boolean>`marketplace_listings.tags @> ${JSON.stringify([filters.tag])}::jsonb`,
    );
  }

  const query = filters.query?.trim().toLowerCase();
  if (query) {
    const likeQuery = `%${query}%`;
    conditions.push(sql<boolean>`(
      lower(marketplace_listings.title) like ${likeQuery}
      or lower(marketplace_listings.short_description) like ${likeQuery}
      or lower(providers.display_name) like ${likeQuery}
      or lower(mcp_servers.display_name) like ${likeQuery}
      or lower(marketplace_listings.category_slugs::text) like ${likeQuery}
      or lower(marketplace_listings.tags::text) like ${likeQuery}
    )`);
  }

  return sql<boolean>`(${sql.join(conditions, sql` and `)})`;
}

function clampLimit(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return Math.min(100, Math.max(1, Math.floor(value)));
}

function clampOffset(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.floor(value));
}

function toCount(value: number | string | bigint): number {
  return Number(value);
}

function mergeDraftContent(
  existing: MarketplaceListingRow,
  input: UpdateMarketplaceListingDraftInput,
): CreateMarketplaceListingDraftInput {
  return {
    providerId: existing.provider_id,
    mcpServerId: existing.mcp_server_id,
    createdByUserId: existing.created_by_user_id,
    updatedByUserId: input.updatedByUserId,
    title: input.title ?? existing.title,
    slug: input.slug ?? existing.slug,
    shortDescription: input.shortDescription ?? existing.short_description,
    longDescription: input.longDescription ?? existing.long_description,
    categorySlugs: input.categorySlugs ?? existing.category_slugs,
    tags: input.tags ?? existing.tags,
    targetEnvironments: input.targetEnvironments ?? existing.target_environments,
    documentationUrl:
      input.documentationUrl === undefined
        ? existing.documentation_url
        : input.documentationUrl,
    supportUrl: input.supportUrl === undefined ? existing.support_url : input.supportUrl,
    termsUrl: input.termsUrl === undefined ? existing.terms_url : input.termsUrl,
    privacyUrl:
      input.privacyUrl === undefined ? existing.privacy_url : input.privacyUrl,
    logoAssetRef:
      input.logoAssetRef === undefined ? existing.logo_asset_ref : input.logoAssetRef,
    screenshotAssetRefs: input.screenshotAssetRefs ?? existing.screenshot_asset_refs,
    securityReviewRequired:
      input.securityReviewRequired ?? existing.security_review_required,
  };
}

function validateDraftContent(input: CreateMarketplaceListingDraftInput): void {
  validateRequiredText('title', input.title);
  validateRequiredText('slug', input.slug);
  validateRequiredText('shortDescription', input.shortDescription);
  validateRequiredText('longDescription', input.longDescription);
  validateStringArray('categorySlugs', input.categorySlugs);
  validateStringArray('tags', input.tags);
  validateStringArray('screenshotAssetRefs', input.screenshotAssetRefs);
  validateTargetEnvironments(input.targetEnvironments);
  validateSafeUrl('documentationUrl', input.documentationUrl);
  validateSafeUrl('supportUrl', input.supportUrl);
  validateSafeUrl('termsUrl', input.termsUrl);
  validateSafeUrl('privacyUrl', input.privacyUrl);
}

function validateReadyForSubmit(row: MarketplaceListingRow): void {
  validateDraftContent({
    providerId: row.provider_id,
    mcpServerId: row.mcp_server_id,
    createdByUserId: row.created_by_user_id,
    updatedByUserId: row.updated_by_user_id ?? row.created_by_user_id,
    title: row.title,
    slug: row.slug,
    shortDescription: row.short_description,
    longDescription: row.long_description,
    categorySlugs: row.category_slugs,
    tags: row.tags,
    targetEnvironments: row.target_environments,
    documentationUrl: row.documentation_url,
    supportUrl: row.support_url,
    termsUrl: row.terms_url,
    privacyUrl: row.privacy_url,
    logoAssetRef: row.logo_asset_ref,
    screenshotAssetRefs: row.screenshot_asset_refs,
    securityReviewRequired: row.security_review_required,
  });
}

function validateRequiredText(fieldName: string, value: string): void {
  if (value.trim() === '') {
    throw new Error(`${fieldName} must be non-empty.`);
  }
}

function validateStringArray(fieldName: string, values: readonly string[]): void {
  for (const value of values) {
    if (value.trim() === '') {
      throw new Error(`${fieldName} cannot include empty values.`);
    }
  }
}

function validateTargetEnvironments(values: readonly EndpointEnvironment[]): void {
  if (values.length === 0) {
    throw new Error('targetEnvironments must include at least one environment.');
  }

  for (const value of values) {
    if (!supportedTargetEnvironments.has(value)) {
      throw new Error(`Unsupported target environment: ${value}`);
    }
  }
}

function validateSafeUrl(fieldName: string, value: string | null): void {
  if (value === null) {
    return;
  }

  const parsed = new URL(value);
  if (
    (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
    parsed.username !== '' ||
    parsed.password !== ''
  ) {
    throw new Error(`${fieldName} must be a safe http(s) URL.`);
  }
}

function statusForDecision(
  decision: MarketplaceListingReviewDecision,
): Extract<MarketplaceListingStatus, 'approved' | 'changes_requested' | 'rejected'> {
  switch (decision) {
    case 'approve':
      return 'approved';
    case 'request_changes':
      return 'changes_requested';
    case 'reject':
      return 'rejected';
  }
}

function reviewActionForDecision(
  decision: MarketplaceListingReviewDecision,
): MarketplaceListingTransitionAction {
  switch (decision) {
    case 'approve':
      return 'review_approve';
    case 'request_changes':
      return 'review_request_changes';
    case 'reject':
      return 'review_reject';
  }
}

function jsonbArray<T extends string>(values: readonly T[]) {
  return sql<readonly T[]>`${JSON.stringify(values)}::jsonb`;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { readonly code?: unknown }).code === '23505'
  );
}
