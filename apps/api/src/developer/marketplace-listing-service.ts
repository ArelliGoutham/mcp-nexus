import type { ProviderDeveloperMembership } from '@pine-connect/auth';
import { isSensitiveMetadataStringValue, type AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import {
  MarketplaceListingConflictError,
  MarketplaceListingNotFoundError,
  MarketplaceListingTransitionError,
  type CreateMarketplaceListingDraftInput,
  type DeveloperMarketplaceVerificationBadge,
  type ListMarketplaceListingsForDeveloperInput,
  type ListMarketplaceVerificationBadgesForDeveloperInput,
  type MarketplaceListingStatus,
  type StoredMarketplaceListing,
  type SubmitMarketplaceListingDraftInput,
  type UpdateMarketplaceListingDraftInput,
} from '@pine-connect/db';
import {
  endpointEnvironments,
  marketplaceVerificationBadgeCatalog,
  marketplaceVerificationBadgeKeys,
  type EndpointEnvironment,
  type MarketplaceVerificationBadgeDefinition,
} from '@pine-connect/registry';
import { z } from 'zod';
import { buildSafeReviewComment } from '../admin/admin-review-workflow-service.js';
import type { CurrentUserDetails } from '../auth/current-user.js';
import {
  hasUnsafeMarketplaceAssetRef,
  toSafeMarketplaceListingAssetRef,
  toSafeMarketplaceListingUrl,
} from '../marketplace/marketplace-listing-sanitizer.js';
import type { DeveloperMembershipRepository } from './developer-session-service.js';

/**
 * Repository surface required by developer marketplace listing APIs.
 */
export interface DeveloperMarketplaceListingRepository {
  /**
   * Creates a safe marketplace listing draft for an owned provider/MCP server pair.
   */
  createDraft(input: CreateMarketplaceListingDraftInput): Promise<StoredMarketplaceListing>;

  /**
   * Lists marketplace listings visible to active provider developer memberships.
   */
  listForDeveloper(
    input: ListMarketplaceListingsForDeveloperInput,
  ): Promise<readonly StoredMarketplaceListing[]>;

  /**
   * Finds one developer-owned listing without exposing unowned records.
   */
  findForDeveloper(input: {
    readonly listingId: string;
    readonly userId: string;
  }): Promise<StoredMarketplaceListing | null>;

  /**
   * Lists safe badge status for one developer-owned listing.
   */
  listBadgesForDeveloper(
    input: ListMarketplaceVerificationBadgesForDeveloperInput,
  ): Promise<readonly DeveloperMarketplaceVerificationBadge[]>;

  /**
   * Updates a developer-editable listing draft.
   */
  updateDeveloperDraft(
    input: UpdateMarketplaceListingDraftInput,
  ): Promise<StoredMarketplaceListing>;

  /**
   * Submits a developer-editable listing draft for Pine review.
   */
  submitDeveloperDraft(
    input: SubmitMarketplaceListingDraftInput,
  ): Promise<StoredMarketplaceListing>;
}

export const marketplaceListingStatuses = [
  'draft',
  'submitted',
  'changes_requested',
  'approved',
  'published',
  'unpublished',
  'rejected',
] as const satisfies readonly MarketplaceListingStatus[];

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

const safeSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/u);

const requiredTextSchema = z.string().trim().min(1).max(4000);
const shortTextSchema = z.string().trim().min(1).max(500);
const assetRefSchema = z
  .string()
  .trim()
  .min(1)
  .max(240)
  .refine((value) => !hasUnsafeMarketplaceAssetRef(value), {
    message: 'Asset reference must not contain sensitive material.',
  });
const stringListSchema = z.array(safeSlugSchema).max(24);
const nullableAssetRefSchema = assetRefSchema.nullable().optional().default(null);
const nullableHttpUrlSchema = z
  .preprocess((value) => (value === '' || value === undefined ? null : value), z.string().trim().url().max(2048).nullable())
  .refine(
    (value) => {
      if (value === null) {
        return true;
      }

      return toSafeMarketplaceListingUrl(value) === value;
    },
    { message: 'URL must use http or https and must not include credentials or sensitive material.' },
  );

const marketplaceListingBaseSchema = z
  .object({
    title: z.string().trim().min(1).max(240),
    slug: safeSlugSchema,
    shortDescription: shortTextSchema,
    longDescription: requiredTextSchema,
    categorySlugs: z.array(safeSlugSchema).min(1).max(12),
    tags: stringListSchema.default([]),
    targetEnvironments: z.array(z.enum(endpointEnvironments)).min(1).max(4).default(['local']),
    documentationUrl: nullableHttpUrlSchema.default(null),
    supportUrl: nullableHttpUrlSchema.default(null),
    termsUrl: nullableHttpUrlSchema.default(null),
    privacyUrl: nullableHttpUrlSchema.default(null),
    logoAssetRef: nullableAssetRefSchema,
    screenshotAssetRefs: z.array(assetRefSchema).max(12).default([]),
    securityReviewRequired: z.boolean().default(false),
  })
  .strict();

/**
 * Validates developer marketplace listing draft creation.
 */
export const developerMarketplaceListingCreateSchema = marketplaceListingBaseSchema.extend({
  providerId: z.string().uuid(),
  mcpServerId: z.string().uuid(),
});

/**
 * Validates developer marketplace listing draft updates.
 */
export const developerMarketplaceListingUpdateSchema =
  marketplaceListingBaseSchema.partial().strict();

/**
 * Validates developer marketplace listing list filters.
 */
export const developerMarketplaceListingListQuerySchema = z
  .object({
    providerSlug: safeSlugSchema.optional(),
    mcpServerSlug: safeSlugSchema.optional(),
    status: z.enum(marketplaceListingStatuses).optional(),
  })
  .strict();

type DeveloperMarketplaceListingListQuery = z.infer<
  typeof developerMarketplaceListingListQuerySchema
>;
type DeveloperMarketplaceListingUpdateBody = z.infer<
  typeof developerMarketplaceListingUpdateSchema
>;

/**
 * Safe marketplace listing DTO returned by developer APIs.
 */
export interface MarketplaceListingDto {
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
  readonly targetEnvironments: readonly string[];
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
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly submittedAt: string | null;
  readonly reviewedAt: string | null;
  readonly publishedAt: string | null;
  readonly unpublishedAt: string | null;
}

/**
 * Safe developer-facing marketplace verification badge status DTO.
 */
export interface DeveloperMarketplaceBadgeDto {
  readonly badgeKey: string;
  readonly label: string;
  readonly description: string;
  readonly environment: EndpointEnvironment;
  readonly environmentLabel: string;
  readonly status: DeveloperMarketplaceVerificationBadge['status'];
  readonly evidenceSummary: string | null;
  readonly grantedAt: string | null;
  readonly guidance: string;
  readonly blockedReason: DeveloperMarketplaceVerificationBadge['blockedReason'];
}

/**
 * Safe code-owned marketplace verification badge catalog DTO.
 */
export interface DeveloperMarketplaceBadgeCatalogEntryDto {
  readonly key: string;
  readonly label: string;
  readonly description: string;
  readonly sensitivity: string;
  readonly eligibleListingStatuses: readonly string[];
  readonly allowedEnvironments: readonly EndpointEnvironment[];
}

/**
 * Developer marketplace badge status response DTO.
 */
export interface DeveloperMarketplaceBadgeListDto {
  readonly badges: readonly DeveloperMarketplaceBadgeDto[];
  readonly catalog: readonly DeveloperMarketplaceBadgeCatalogEntryDto[];
}

/**
 * Developer marketplace listing service result.
 */
export type DeveloperMarketplaceListingResult =
  | { readonly status: 'listed'; readonly listings: readonly MarketplaceListingDto[] }
  | { readonly status: 'allowed'; readonly listing: MarketplaceListingDto }
  | { readonly status: 'denied'; readonly reason: string }
  | {
      readonly status: 'conflict';
      readonly reason: 'marketplace_listing_conflict' | 'invalid_state_transition';
      readonly listingStatus?: MarketplaceListingStatus;
    }
  | { readonly status: 'not_found' }
  | { readonly status: 'unavailable' };

/**
 * Developer marketplace badge status service result.
 */
export type DeveloperMarketplaceBadgeResult =
  | { readonly status: 'allowed'; readonly response: DeveloperMarketplaceBadgeListDto }
  | { readonly status: 'denied'; readonly reason: string }
  | { readonly status: 'not_found' }
  | { readonly status: 'unavailable' };

type OwnedListingLookupResult =
  | { readonly status: 'found'; readonly listing: StoredMarketplaceListing }
  | { readonly status: 'not_found' }
  | { readonly status: 'unavailable' };

type MarketplaceListingInactiveDependencyReason = 'provider_inactive' | 'mcp_server_inactive';
type MarketplaceListingAuditContext = {
  readonly listingId?: string;
  readonly providerId?: string;
  readonly providerSlug?: string;
  readonly mcpServerId?: string;
  readonly mcpServerSlug?: string;
};
type MaybeMarketplaceListingAuditContext = {
  readonly listingId?: string | undefined;
  readonly providerId?: string | undefined;
  readonly providerSlug?: string | undefined;
  readonly mcpServerId?: string | undefined;
  readonly mcpServerSlug?: string | undefined;
};

/**
 * Handles provider-developer marketplace listing draft and submission workflows.
 */
export class DeveloperMarketplaceListingService {
  constructor(
    private readonly options: {
      readonly config: Pick<PineConfig, 'environment'>;
      readonly membershipRepository: DeveloperMembershipRepository;
      readonly marketplaceListingRepository: DeveloperMarketplaceListingRepository;
      readonly auditWriter: AuditEventWriter;
    },
  ) {}

  /**
   * Lists marketplace listings visible to the developer's active provider memberships.
   */
  async list(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly query: z.infer<typeof developerMarketplaceListingListQuerySchema>;
  }): Promise<DeveloperMarketplaceListingResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    try {
      return {
        status: 'listed',
        listings: (
          await this.options.marketplaceListingRepository.listForDeveloper(
            toDeveloperMarketplaceListingListInput(input.user.id, input.query),
          )
        ).map(toMarketplaceListingDto),
      };
    } catch {
      return { status: 'unavailable' };
    }
  }

  /**
   * Lists marketplace verification badge status for a developer-owned listing.
   */
  async listBadges(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly listingId: string;
  }): Promise<DeveloperMarketplaceBadgeResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    try {
      const badges = await this.options.marketplaceListingRepository.listBadgesForDeveloper({
        listingId: input.listingId,
        userId: input.user.id,
      });

      return {
        status: 'allowed',
        response: {
          badges: badges.map(toDeveloperMarketplaceBadgeDto),
          catalog: marketplaceBadgeCatalogEntries(),
        },
      };
    } catch (error) {
      if (error instanceof MarketplaceListingNotFoundError) {
        await this.writeDeniedAudit({
          input,
          reasonCode: 'listing_not_found_or_not_owned',
          listingId: input.listingId,
        });
        return { status: 'not_found' };
      }

      return { status: 'unavailable' };
    }
  }

  /**
   * Creates an owned marketplace listing draft.
   */
  async createDraft(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly body: z.infer<typeof developerMarketplaceListingCreateSchema>;
  }): Promise<DeveloperMarketplaceListingResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    const membership = access.memberships.find(
      (candidate) => candidate.providerId === input.body.providerId,
    );
    if (!membership) {
      await this.writeDeniedAudit({
        input,
        reasonCode: 'provider_membership_required',
        providerId: input.body.providerId,
        mcpServerId: input.body.mcpServerId,
      });
      return { status: 'denied', reason: 'provider_membership_required' };
    }

    try {
      const listing = await this.options.marketplaceListingRepository.createDraft({
        providerId: membership.providerId,
        mcpServerId: input.body.mcpServerId,
        createdByUserId: input.user.id,
        updatedByUserId: input.user.id,
        title: input.body.title,
        slug: input.body.slug,
        shortDescription: input.body.shortDescription,
        longDescription: input.body.longDescription,
        categorySlugs: input.body.categorySlugs,
        tags: input.body.tags,
        targetEnvironments: input.body.targetEnvironments,
        documentationUrl: input.body.documentationUrl,
        supportUrl: input.body.supportUrl,
        termsUrl: input.body.termsUrl,
        privacyUrl: input.body.privacyUrl,
        logoAssetRef: input.body.logoAssetRef,
        screenshotAssetRefs: input.body.screenshotAssetRefs,
        securityReviewRequired: input.body.securityReviewRequired,
      });

      await this.writeSuccessAudit({
        input,
        eventType: 'MARKETPLACE_LISTING_CREATED',
        decision: 'create',
        listing,
        fromStatus: undefined,
        toStatus: listing.status,
      });
      return { status: 'allowed', listing: toMarketplaceListingDto(listing) };
    } catch (error) {
      return this.handleMutationError({
        input,
        error,
        providerId: membership.providerId,
        providerSlug: membership.providerSlug,
        mcpServerId: input.body.mcpServerId,
      });
    }
  }

  /**
   * Updates an owned developer-editable listing draft.
   */
  async updateDraft(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly listingId: string;
    readonly body: z.infer<typeof developerMarketplaceListingUpdateSchema>;
  }): Promise<DeveloperMarketplaceListingResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    const existingLookup = await this.findOwnedListing(input.listingId, input.user.id);
    if (existingLookup.status === 'unavailable') {
      return { status: 'unavailable' };
    }
    if (existingLookup.status === 'not_found') {
      await this.writeDeniedAudit({
        input,
        reasonCode: 'listing_not_found_or_not_owned',
        listingId: input.listingId,
      });
      return { status: 'not_found' };
    }
    const existing = existingLookup.listing;
    if (!editableStatuses.has(existing.status)) {
      await this.writeDeniedAudit({
        input,
        reasonCode: 'invalid_state_transition',
        listingId: existing.id,
        providerId: existing.providerId,
        providerSlug: existing.providerSlug,
        mcpServerId: existing.mcpServerId,
        mcpServerSlug: existing.mcpServerSlug,
        status: existing.status,
      });
      return {
        status: 'conflict',
        reason: 'invalid_state_transition',
        listingStatus: existing.status,
      };
    }

    try {
      const listing = await this.options.marketplaceListingRepository.updateDeveloperDraft(
        toUpdateMarketplaceListingDraftInput({
          listingId: input.listingId,
          userId: input.user.id,
          body: input.body,
        }),
      );
      await this.writeSuccessAudit({
        input,
        eventType: 'MARKETPLACE_LISTING_UPDATED',
        decision: 'update',
        listing,
        fromStatus: existing.status,
        toStatus: listing.status,
      });
      return { status: 'allowed', listing: toMarketplaceListingDto(listing) };
    } catch (error) {
      return this.handleMutationError({
        input,
        error,
        listingId: input.listingId,
        providerId: existing.providerId,
        providerSlug: existing.providerSlug,
        mcpServerId: existing.mcpServerId,
        mcpServerSlug: existing.mcpServerSlug,
      });
    }
  }

  /**
   * Submits an owned developer-editable listing for Pine review.
   */
  async submitDraft(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly listingId: string;
  }): Promise<DeveloperMarketplaceListingResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    const existingLookup = await this.findOwnedListing(input.listingId, input.user.id);
    if (existingLookup.status === 'unavailable') {
      return { status: 'unavailable' };
    }
    if (existingLookup.status === 'not_found') {
      await this.writeDeniedAudit({
        input,
        reasonCode: 'listing_not_found_or_not_owned',
        listingId: input.listingId,
      });
      return { status: 'not_found' };
    }
    const existing = existingLookup.listing;
    if (!submittableStatuses.has(existing.status)) {
      await this.writeDeniedAudit({
        input,
        reasonCode: 'invalid_state_transition',
        listingId: existing.id,
        providerId: existing.providerId,
        providerSlug: existing.providerSlug,
        mcpServerId: existing.mcpServerId,
        mcpServerSlug: existing.mcpServerSlug,
        status: existing.status,
      });
      return {
        status: 'conflict',
        reason: 'invalid_state_transition',
        listingStatus: existing.status,
      };
    }

    try {
      const listing = await this.options.marketplaceListingRepository.submitDeveloperDraft({
        listingId: input.listingId,
        userId: input.user.id,
        submittedByUserId: input.user.id,
      });
      await this.writeSuccessAudit({
        input,
        eventType: 'MARKETPLACE_LISTING_SUBMITTED',
        decision: 'submit',
        listing,
        fromStatus: existing.status,
        toStatus: listing.status,
      });
      return { status: 'allowed', listing: toMarketplaceListingDto(listing) };
    } catch (error) {
      return this.handleMutationError({
        input,
        error,
        listingId: input.listingId,
        providerId: existing.providerId,
        providerSlug: existing.providerSlug,
        mcpServerId: existing.mcpServerId,
        mcpServerSlug: existing.mcpServerSlug,
      });
    }
  }

  private async resolveAccess(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
  }): Promise<
    | { readonly status: 'allowed'; readonly memberships: readonly ProviderDeveloperMembership[] }
    | Extract<DeveloperMarketplaceListingResult, { readonly status: 'denied' | 'unavailable' }>
  > {
    if (!input.user.roles.includes('provider_developer')) {
      await this.writeDeniedAudit({ input, reasonCode: 'provider_developer_role_required' });
      return { status: 'denied', reason: 'provider_developer_role_required' };
    }

    try {
      const memberships = await this.options.membershipRepository.listActiveMembershipsForUser(
        input.user.id,
      );
      if (memberships.length === 0) {
        await this.writeDeniedAudit({ input, reasonCode: 'active_provider_membership_required' });
        return { status: 'denied', reason: 'active_provider_membership_required' };
      }

      return { status: 'allowed', memberships };
    } catch {
      return { status: 'unavailable' };
    }
  }

  private async findOwnedListing(
    listingId: string,
    userId: string,
  ): Promise<OwnedListingLookupResult> {
    try {
      const listing = await this.options.marketplaceListingRepository.findForDeveloper({
        listingId,
        userId,
      });
      return listing === null ? { status: 'not_found' } : { status: 'found', listing };
    } catch {
      return { status: 'unavailable' };
    }
  }

  private async handleMutationError(input: {
    readonly input: { readonly requestId: string; readonly user: CurrentUserDetails };
    readonly error: unknown;
    readonly listingId?: string;
    readonly providerId?: string;
    readonly providerSlug?: string;
    readonly mcpServerId?: string;
    readonly mcpServerSlug?: string;
  }): Promise<DeveloperMarketplaceListingResult> {
    if (input.error instanceof MarketplaceListingConflictError) {
      await this.writeDeniedAudit({
        input: input.input,
        reasonCode: 'marketplace_listing_conflict',
        ...toMarketplaceListingAuditContext(input),
      });
      return { status: 'conflict', reason: 'marketplace_listing_conflict' };
    }

    if (input.error instanceof MarketplaceListingTransitionError) {
      await this.writeDeniedAudit({
        input: input.input,
        reasonCode: 'invalid_state_transition',
        ...toMarketplaceListingAuditContext({
          listingId: input.listingId ?? input.error.listingId,
          providerId: input.providerId,
          providerSlug: input.providerSlug,
          mcpServerId: input.mcpServerId,
          mcpServerSlug: input.mcpServerSlug,
        }),
        status: input.error.fromStatus,
      });
      return {
        status: 'conflict',
        reason: 'invalid_state_transition',
        listingStatus: input.error.fromStatus,
      };
    }

    if (isMcpServerProviderMismatch(input.error)) {
      await this.writeDeniedAudit({
        input: input.input,
        reasonCode: 'mcp_server_provider_mismatch',
        ...toMarketplaceListingAuditContext(input),
      });
      return { status: 'denied', reason: 'mcp_server_provider_mismatch' };
    }

    const inactiveDependencyReason = getInactiveDependencyReason(input.error);
    if (inactiveDependencyReason !== null) {
      await this.writeDeniedAudit({
        input: input.input,
        reasonCode: inactiveDependencyReason,
        ...toMarketplaceListingAuditContext(input),
      });
      return { status: 'denied', reason: inactiveDependencyReason };
    }

    return { status: 'unavailable' };
  }

  private writeSuccessAudit(input: {
    readonly input: { readonly requestId: string; readonly user: CurrentUserDetails };
    readonly eventType:
      | 'MARKETPLACE_LISTING_CREATED'
      | 'MARKETPLACE_LISTING_UPDATED'
      | 'MARKETPLACE_LISTING_SUBMITTED';
    readonly decision: 'create' | 'update' | 'submit';
    readonly listing: StoredMarketplaceListing;
    readonly fromStatus: MarketplaceListingStatus | undefined;
    readonly toStatus: MarketplaceListingStatus;
  }): Promise<void> {
    return this.options.auditWriter.write({
      eventType: input.eventType,
      actorUserId: input.input.user.id,
      targetType: 'marketplace_listing',
      targetId: input.listing.id,
      requestId: input.input.requestId,
      environment: this.options.config.environment,
      decision: 'allow',
      reason: input.eventType.toLowerCase(),
      metadata: {
        listingId: input.listing.id,
        providerId: input.listing.providerId,
        providerSlug: input.listing.providerSlug,
        mcpServerId: input.listing.mcpServerId,
        mcpServerSlug: input.listing.mcpServerSlug,
        ...(input.fromStatus !== undefined ? { fromStatus: input.fromStatus } : {}),
        toStatus: input.toStatus,
        status: input.toStatus,
        decision: input.decision,
        targetEnvironmentSlugs: [...input.listing.targetEnvironments],
      },
    });
  }

  private writeDeniedAudit(input: {
    readonly input: { readonly requestId: string; readonly user: CurrentUserDetails };
    readonly reasonCode: string;
    readonly listingId?: string;
    readonly providerId?: string;
    readonly providerSlug?: string;
    readonly mcpServerId?: string;
    readonly mcpServerSlug?: string;
    readonly status?: MarketplaceListingStatus;
  }): Promise<void> {
    return this.options.auditWriter.write({
      eventType: 'MARKETPLACE_LISTING_ACCESS_DENIED',
      actorUserId: input.input.user.id,
      targetType: 'marketplace_listing',
      targetId: input.listingId ?? input.providerId ?? null,
      requestId: input.input.requestId,
      environment: this.options.config.environment,
      decision: 'deny',
      reason: input.reasonCode,
      metadata: {
        ...(input.listingId !== undefined ? { listingId: input.listingId } : {}),
        ...(input.providerId !== undefined ? { providerId: input.providerId } : {}),
        ...(input.providerSlug !== undefined ? { providerSlug: input.providerSlug } : {}),
        ...(input.mcpServerId !== undefined ? { mcpServerId: input.mcpServerId } : {}),
        ...(input.mcpServerSlug !== undefined ? { mcpServerSlug: input.mcpServerSlug } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        decision: 'deny',
        reasonCode: input.reasonCode,
      },
    });
  }
}

function toDeveloperMarketplaceListingListInput(
  userId: string,
  query: DeveloperMarketplaceListingListQuery,
): ListMarketplaceListingsForDeveloperInput {
  return {
    userId,
    ...(query.providerSlug !== undefined ? { providerSlug: query.providerSlug } : {}),
    ...(query.mcpServerSlug !== undefined ? { mcpServerSlug: query.mcpServerSlug } : {}),
    ...(query.status !== undefined ? { status: query.status } : {}),
  };
}

function toUpdateMarketplaceListingDraftInput(input: {
  readonly listingId: string;
  readonly userId: string;
  readonly body: DeveloperMarketplaceListingUpdateBody;
}): UpdateMarketplaceListingDraftInput {
  const { body } = input;
  return {
    listingId: input.listingId,
    userId: input.userId,
    updatedByUserId: input.userId,
    ...(body.title !== undefined ? { title: body.title } : {}),
    ...(body.slug !== undefined ? { slug: body.slug } : {}),
    ...(body.shortDescription !== undefined
      ? { shortDescription: body.shortDescription }
      : {}),
    ...(body.longDescription !== undefined ? { longDescription: body.longDescription } : {}),
    ...(body.categorySlugs !== undefined ? { categorySlugs: body.categorySlugs } : {}),
    ...(body.tags !== undefined ? { tags: body.tags } : {}),
    ...(body.targetEnvironments !== undefined
      ? { targetEnvironments: body.targetEnvironments }
      : {}),
    ...(body.documentationUrl !== undefined
      ? { documentationUrl: body.documentationUrl }
      : {}),
    ...(body.supportUrl !== undefined ? { supportUrl: body.supportUrl } : {}),
    ...(body.termsUrl !== undefined ? { termsUrl: body.termsUrl } : {}),
    ...(body.privacyUrl !== undefined ? { privacyUrl: body.privacyUrl } : {}),
    ...(body.logoAssetRef !== undefined ? { logoAssetRef: body.logoAssetRef } : {}),
    ...(body.screenshotAssetRefs !== undefined
      ? { screenshotAssetRefs: body.screenshotAssetRefs }
      : {}),
    ...(body.securityReviewRequired !== undefined
      ? { securityReviewRequired: body.securityReviewRequired }
      : {}),
  };
}

function toMarketplaceListingAuditContext(
  input: MaybeMarketplaceListingAuditContext,
): MarketplaceListingAuditContext {
  return {
    ...(input.listingId !== undefined ? { listingId: input.listingId } : {}),
    ...(input.providerId !== undefined ? { providerId: input.providerId } : {}),
    ...(input.providerSlug !== undefined ? { providerSlug: input.providerSlug } : {}),
    ...(input.mcpServerId !== undefined ? { mcpServerId: input.mcpServerId } : {}),
    ...(input.mcpServerSlug !== undefined ? { mcpServerSlug: input.mcpServerSlug } : {}),
  };
}

/**
 * Maps a stored marketplace listing to a safe JSON DTO.
 */
export function toMarketplaceListingDto(
  listing: StoredMarketplaceListing,
): MarketplaceListingDto {
  return {
    id: listing.id,
    providerId: listing.providerId,
    providerSlug: listing.providerSlug,
    providerDisplayName: listing.providerDisplayName,
    mcpServerId: listing.mcpServerId,
    mcpServerSlug: listing.mcpServerSlug,
    mcpServerDisplayName: listing.mcpServerDisplayName,
    status: listing.status,
    title: listing.title,
    slug: listing.slug,
    shortDescription: listing.shortDescription,
    longDescription: listing.longDescription,
    categorySlugs: [...listing.categorySlugs],
    tags: [...listing.tags],
    targetEnvironments: [...listing.targetEnvironments],
    documentationUrl: toSafeMarketplaceListingUrl(listing.documentationUrl),
    supportUrl: toSafeMarketplaceListingUrl(listing.supportUrl),
    termsUrl: toSafeMarketplaceListingUrl(listing.termsUrl),
    privacyUrl: toSafeMarketplaceListingUrl(listing.privacyUrl),
    logoAssetRef: toSafeMarketplaceListingAssetRef(listing.logoAssetRef),
    screenshotAssetRefs: listing.screenshotAssetRefs.filter(
      (assetRef) => !hasUnsafeMarketplaceAssetRef(assetRef),
    ),
    securityReviewRequired: listing.securityReviewRequired,
    createdByUserId: listing.createdByUserId,
    updatedByUserId: listing.updatedByUserId,
    submittedByUserId: listing.submittedByUserId,
    reviewedByUserId: listing.reviewedByUserId,
    publishedByUserId: listing.publishedByUserId,
    unpublishedByUserId: listing.unpublishedByUserId,
    reviewSummary: toSafeMarketplaceListingSummary(listing.reviewSummary),
    changeRequestSummary: toSafeMarketplaceListingSummary(listing.changeRequestSummary),
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
    submittedAt: listing.submittedAt?.toISOString() ?? null,
    reviewedAt: listing.reviewedAt?.toISOString() ?? null,
    publishedAt: listing.publishedAt?.toISOString() ?? null,
    unpublishedAt: listing.unpublishedAt?.toISOString() ?? null,
  };
}

function toDeveloperMarketplaceBadgeDto(
  badge: DeveloperMarketplaceVerificationBadge,
): DeveloperMarketplaceBadgeDto {
  return {
    badgeKey: badge.badgeKey,
    label: badge.label,
    description: badge.description,
    environment: badge.environment,
    environmentLabel: toMarketplaceEnvironmentLabel(badge.environment),
    status: badge.status,
    evidenceSummary: badge.evidenceSummary,
    grantedAt: badge.grantedAt?.toISOString() ?? null,
    guidance: badge.guidance,
    blockedReason: badge.blockedReason,
  };
}

function marketplaceBadgeCatalogEntries(): readonly DeveloperMarketplaceBadgeCatalogEntryDto[] {
  return marketplaceVerificationBadgeKeys.map((key) =>
    toDeveloperMarketplaceBadgeCatalogEntry(marketplaceVerificationBadgeCatalog[key]),
  );
}

function toDeveloperMarketplaceBadgeCatalogEntry(
  badge: MarketplaceVerificationBadgeDefinition,
): DeveloperMarketplaceBadgeCatalogEntryDto {
  return {
    key: badge.key,
    label: badge.label,
    description: badge.description,
    sensitivity: badge.sensitivity,
    eligibleListingStatuses: [...badge.eligibleListingStatuses],
    allowedEnvironments: [...badge.allowedEnvironments],
  };
}

function toMarketplaceEnvironmentLabel(environment: EndpointEnvironment): string {
  switch (environment) {
    case 'local':
      return 'Local';
    case 'dev':
      return 'Development';
    case 'uat':
      return 'UAT';
    case 'prod':
      return 'Production';
  }
}

function toSafeMarketplaceListingSummary(summary: string | null): string | null {
  if (summary === null) {
    return null;
  }
  if (isSensitiveMetadataStringValue(summary)) {
    return null;
  }

  const result = buildSafeReviewComment({
    visibility: 'developer_visible',
    message: summary,
  });

  return result.status === 'allowed' ? result.comment.safeMessage : null;
}

function isMcpServerProviderMismatch(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message === 'MCP server does not belong to the provider.'
  );
}

function getInactiveDependencyReason(
  error: unknown,
): MarketplaceListingInactiveDependencyReason | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return null;
  }

  const code = (error as { readonly code?: unknown }).code;
  return code === 'provider_inactive' || code === 'mcp_server_inactive' ? code : null;
}
