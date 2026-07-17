import {
  isSensitiveMetadataStringValue,
  type AuditDecision,
  type AuditEventType,
  type AuditEventWriter,
} from '@mcp-nexus/audit';
import type { PineEnvironment } from '@mcp-nexus/config';
import {
  MarketplaceListingPublishEligibilityError,
  MarketplaceListingTransitionError,
  type ListMarketplaceListingsForAdminInput,
  type MarketplaceListingPublishEligibility,
  type MarketplaceListingReviewDecision,
  type PublishMarketplaceListingInput,
  type ReviewMarketplaceListingInput,
  type StoredMarketplaceListing,
  type UnpublishMarketplaceListingInput,
} from '@mcp-nexus/db';
import type { CurrentUserDetails } from '../auth/current-user.js';
import { resolveAdminAccess } from './admin-rbac.js';
import { buildSafeReviewComment } from './admin-review-workflow-service.js';

/**
 * Repository surface needed by admin marketplace listing review APIs.
 */
export interface AdminMarketplaceListingRepository {
  listForAdmin(
    input?: ListMarketplaceListingsForAdminInput,
  ): Promise<readonly StoredMarketplaceListing[]>;

  findForAdmin(listingId: string): Promise<StoredMarketplaceListing | null>;

  reviewListing(input: ReviewMarketplaceListingInput): Promise<StoredMarketplaceListing>;

  publishListing(input: PublishMarketplaceListingInput): Promise<StoredMarketplaceListing>;

  unpublishListing(input: UnpublishMarketplaceListingInput): Promise<StoredMarketplaceListing>;

  getPublishEligibility(input: {
    readonly listingId: string;
    readonly hasSecurityAdminCapability: boolean;
  }): Promise<MarketplaceListingPublishEligibility | null>;
}

/**
 * Dependencies for admin marketplace listing review and publish operations.
 */
export interface AdminMarketplaceListingServiceOptions {
  readonly repository: AdminMarketplaceListingRepository;
  readonly auditWriter: AuditEventWriter;
  readonly environment: PineEnvironment;
}

/**
 * Authenticated admin actor context for marketplace listing operations.
 */
export interface AdminMarketplaceListingActor {
  readonly user: CurrentUserDetails;
  readonly requestId: string;
}

/**
 * Safe forbidden error used when an admin role cannot perform a listing action.
 */
export class AdminMarketplaceListingForbiddenError extends Error {
  readonly code = 'marketplace_listing_forbidden';

  constructor(readonly reasonCode: string) {
    super('Forbidden marketplace listing admin operation.');
    this.name = 'AdminMarketplaceListingForbiddenError';
  }
}

/**
 * Safe input error for review/unpublish summaries that contain sensitive material.
 */
export class AdminMarketplaceListingUnsafeSummaryError extends Error {
  readonly code = 'invalid_marketplace_listing_input';

  constructor(readonly reasonCode: string) {
    super('Unsafe marketplace listing summary.');
    this.name = 'AdminMarketplaceListingUnsafeSummaryError';
  }
}

/**
 * Application service for MCP Nexus admin marketplace listing review and publish operations.
 */
export class AdminMarketplaceListingService {
  private readonly repository: AdminMarketplaceListingRepository;
  private readonly auditWriter: AuditEventWriter;
  private readonly environment: PineEnvironment;

  constructor(options: AdminMarketplaceListingServiceOptions) {
    this.repository = options.repository;
    this.auditWriter = options.auditWriter;
    this.environment = options.environment;
  }

  /**
   * Lists safe marketplace listing records for admin review and operations.
   */
  async list(
    input: ListMarketplaceListingsForAdminInput,
  ): Promise<readonly StoredMarketplaceListing[]> {
    return this.repository.listForAdmin(input);
  }

  /**
   * Reads one safe marketplace listing and current publish eligibility evidence.
   */
  async getDetail(input: {
    readonly actor: AdminMarketplaceListingActor;
    readonly listingId: string;
  }): Promise<{
    readonly listing: StoredMarketplaceListing;
    readonly publishEligibility: MarketplaceListingPublishEligibility | null;
  } | null> {
    const listing = await this.repository.findForAdmin(input.listingId);
    if (listing === null) {
      return null;
    }

    const publishEligibility = await this.repository.getPublishEligibility({
      listingId: input.listingId,
      hasSecurityAdminCapability: hasSecurityAdminCapability(input.actor.user),
    });

    return { listing, publishEligibility };
  }

  /**
   * Applies an MCP Nexus admin review decision and emits safe allow/deny audit events.
   */
  async review(input: {
    readonly actor: AdminMarketplaceListingActor;
    readonly listingId: string;
    readonly decision: MarketplaceListingReviewDecision;
    readonly summary: string;
  }): Promise<StoredMarketplaceListing | null> {
    const listing = await this.repository.findForAdmin(input.listingId);
    if (listing === null) {
      return null;
    }

    const access = resolveAdminAccess(input.actor.user);
    if (!access.canMutateRegistry) {
      await this.writeAccessDeniedAudit({
        actor: input.actor,
        listing,
        reasonCode: 'marketplace_listing_review_denied',
      });
      throw new AdminMarketplaceListingForbiddenError('marketplace_listing_review_denied');
    }

    let safeSummary: string;
    try {
      safeSummary = normalizeMarketplaceListingSummary(input.summary);
    } catch (error) {
      if (error instanceof AdminMarketplaceListingUnsafeSummaryError) {
        await this.writeListingAudit({
          eventType: 'MARKETPLACE_LISTING_REVIEWED',
          auditDecision: 'deny',
          actor: input.actor,
          listing,
          listingDecision: input.decision,
          reasonCode: error.reasonCode,
        });
      }
      throw error;
    }

    try {
      const reviewed = await this.repository.reviewListing({
        listingId: input.listingId,
        reviewedByUserId: input.actor.user.id,
        decision: input.decision,
        summary: safeSummary,
      });
      await this.writeListingAudit({
        eventType: 'MARKETPLACE_LISTING_REVIEWED',
        auditDecision: 'allow',
        actor: input.actor,
        listing: reviewed,
        fromStatus: listing.status,
        toStatus: reviewed.status,
        listingDecision: input.decision,
        reasonCode: 'marketplace_listing_reviewed',
      });
      return reviewed;
    } catch (error) {
      if (error instanceof MarketplaceListingTransitionError) {
        await this.writeListingAudit({
          eventType: 'MARKETPLACE_LISTING_REVIEWED',
          auditDecision: 'deny',
          actor: input.actor,
          listing,
          fromStatus: error.fromStatus,
          listingDecision: input.decision,
          reasonCode: error.code,
        });
      }
      throw error;
    }
  }

  /**
   * Publishes an eligible listing after repository-backed publish eligibility checks.
   */
  async publish(input: {
    readonly actor: AdminMarketplaceListingActor;
    readonly listingId: string;
  }): Promise<StoredMarketplaceListing | null> {
    const listing = await this.repository.findForAdmin(input.listingId);
    if (listing === null) {
      return null;
    }

    const access = resolveAdminAccess(input.actor.user);
    const hasSecurityCapability = hasSecurityAdminCapability(input.actor.user);
    const requiresSecurityAdmin = isSecurityGatedMarketplaceListing(listing);
    if (requiresSecurityAdmin && !hasSecurityCapability) {
      await this.writePublishDeniedAudit({
        actor: input.actor,
        listing,
        reasonCode: 'marketplace_listing_security_admin_required',
      });
      throw new AdminMarketplaceListingForbiddenError(
        'marketplace_listing_security_admin_required',
      );
    }
    if (!access.canMutateRegistry && !(requiresSecurityAdmin && hasSecurityCapability)) {
      await this.writeAccessDeniedAudit({
        actor: input.actor,
        listing,
        reasonCode: 'marketplace_listing_publish_forbidden',
      });
      throw new AdminMarketplaceListingForbiddenError(
        'marketplace_listing_publish_forbidden',
      );
    }

    const eligibility = await this.repository.getPublishEligibility({
      listingId: input.listingId,
      hasSecurityAdminCapability: hasSecurityCapability,
    });
    if (eligibility === null) {
      return null;
    }
    if (!eligibility.eligible) {
      await this.writePublishDeniedAudit({
        actor: input.actor,
        listing,
        reasonCode: eligibility.reasons[0] ?? 'publish_not_eligible',
      });
      throw new MarketplaceListingPublishEligibilityError(
        input.listingId,
        eligibility.reasons,
      );
    }

    try {
      const published = await this.repository.publishListing({
        listingId: input.listingId,
        publishedByUserId: input.actor.user.id,
        hasSecurityAdminCapability: hasSecurityCapability,
      });
      await this.writeListingAudit({
        eventType: 'MARKETPLACE_LISTING_PUBLISHED',
        auditDecision: 'allow',
        actor: input.actor,
        listing: published,
        fromStatus: listing.status,
        toStatus: published.status,
        listingDecision: 'publish',
        reasonCode: 'marketplace_listing_published',
      });
      return published;
    } catch (error) {
      if (error instanceof MarketplaceListingTransitionError) {
        await this.writePublishDeniedAudit({
          actor: input.actor,
          listing,
          reasonCode: error.code,
        });
      }
      if (error instanceof MarketplaceListingPublishEligibilityError) {
        await this.writePublishDeniedAudit({
          actor: input.actor,
          listing,
          reasonCode: error.reasons[0] ?? error.code,
        });
      }
      throw error;
    }
  }

  /**
   * Unpublishes a currently published listing and emits safe allow/deny audit events.
   */
  async unpublish(input: {
    readonly actor: AdminMarketplaceListingActor;
    readonly listingId: string;
    readonly summary: string;
  }): Promise<StoredMarketplaceListing | null> {
    const listing = await this.repository.findForAdmin(input.listingId);
    if (listing === null) {
      return null;
    }

    const access = resolveAdminAccess(input.actor.user);
    if (!access.canMutateRegistry) {
      await this.writeAccessDeniedAudit({
        actor: input.actor,
        listing,
        reasonCode: 'marketplace_listing_unpublish_denied',
      });
      throw new AdminMarketplaceListingForbiddenError(
        'marketplace_listing_unpublish_denied',
      );
    }

    let safeSummary: string;
    try {
      safeSummary = normalizeMarketplaceListingSummary(input.summary);
    } catch (error) {
      if (error instanceof AdminMarketplaceListingUnsafeSummaryError) {
        await this.writeListingAudit({
          eventType: 'MARKETPLACE_LISTING_UNPUBLISHED',
          auditDecision: 'deny',
          actor: input.actor,
          listing,
          listingDecision: 'unpublish',
          reasonCode: error.reasonCode,
        });
      }
      throw error;
    }

    try {
      const unpublished = await this.repository.unpublishListing({
        listingId: input.listingId,
        unpublishedByUserId: input.actor.user.id,
        summary: safeSummary,
      });
      await this.writeListingAudit({
        eventType: 'MARKETPLACE_LISTING_UNPUBLISHED',
        auditDecision: 'allow',
        actor: input.actor,
        listing: unpublished,
        fromStatus: listing.status,
        toStatus: unpublished.status,
        listingDecision: 'unpublish',
        reasonCode: 'marketplace_listing_unpublished',
      });
      return unpublished;
    } catch (error) {
      if (error instanceof MarketplaceListingTransitionError) {
        await this.writeListingAudit({
          eventType: 'MARKETPLACE_LISTING_UNPUBLISHED',
          auditDecision: 'deny',
          actor: input.actor,
          listing,
          fromStatus: error.fromStatus,
          listingDecision: 'unpublish',
          reasonCode: error.code,
        });
      }
      throw error;
    }
  }

  private async writeAccessDeniedAudit(input: {
    readonly actor: AdminMarketplaceListingActor;
    readonly listing: StoredMarketplaceListing;
    readonly reasonCode: string;
  }): Promise<void> {
    await this.writeListingAudit({
      eventType: 'MARKETPLACE_LISTING_ACCESS_DENIED',
      auditDecision: 'deny',
      actor: input.actor,
      listing: input.listing,
      listingDecision: 'access_denied',
      reasonCode: input.reasonCode,
    });
  }

  private async writePublishDeniedAudit(input: {
    readonly actor: AdminMarketplaceListingActor;
    readonly listing: StoredMarketplaceListing;
    readonly reasonCode: string;
  }): Promise<void> {
    await this.writeListingAudit({
      eventType: 'MARKETPLACE_LISTING_PUBLISH_DENIED',
      auditDecision: 'deny',
      actor: input.actor,
      listing: input.listing,
      listingDecision: 'publish_denied',
      reasonCode: input.reasonCode,
    });
  }

  private async writeListingAudit(input: {
    readonly eventType: AuditEventType;
    readonly auditDecision: AuditDecision;
    readonly actor: AdminMarketplaceListingActor;
    readonly listing: StoredMarketplaceListing;
    readonly fromStatus?: StoredMarketplaceListing['status'];
    readonly toStatus?: StoredMarketplaceListing['status'];
    readonly listingDecision:
      | MarketplaceListingReviewDecision
      | 'publish'
      | 'unpublish'
      | 'access_denied'
      | 'publish_denied';
    readonly reasonCode: string;
  }): Promise<void> {
    await this.auditWriter.write({
      eventType: input.eventType,
      actorUserId: input.actor.user.id,
      targetType: 'marketplace_listing',
      targetId: input.listing.id,
      requestId: input.actor.requestId,
      environment: this.environment,
      decision: input.auditDecision,
      reason: input.reasonCode,
      metadata: {
        listingId: input.listing.id,
        providerId: input.listing.providerId,
        providerSlug: input.listing.providerSlug,
        mcpServerId: input.listing.mcpServerId,
        mcpServerSlug: input.listing.mcpServerSlug,
        status: input.listing.status,
        ...(input.fromStatus !== undefined ? { fromStatus: input.fromStatus } : {}),
        ...(input.toStatus !== undefined ? { toStatus: input.toStatus } : {}),
        decision: input.listingDecision,
        targetEnvironmentSlugs: [...input.listing.targetEnvironments],
        reasonCode: input.reasonCode,
      },
    });
  }
}

/**
 * Writes a safe marketplace listing access-denied audit event without listing context.
 */
export async function writeMarketplaceListingAccessDeniedAuditEvent(input: {
  readonly writer: AuditEventWriter;
  readonly actorUserId: string | null;
  readonly requestId: string;
  readonly environment: PineEnvironment;
  readonly reasonCode: string;
}): Promise<void> {
  await input.writer.write({
    eventType: 'MARKETPLACE_LISTING_ACCESS_DENIED',
    actorUserId: input.actorUserId,
    targetType: 'marketplace_listing',
    targetId: null,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'deny',
    reason: input.reasonCode,
    metadata: {
      decision: 'access_denied',
      reasonCode: input.reasonCode,
    },
  });
}

function hasSecurityAdminCapability(user: CurrentUserDetails): boolean {
  return user.roles.includes('pine_security_admin');
}

function isSecurityGatedMarketplaceListing(listing: StoredMarketplaceListing): boolean {
  return listing.securityReviewRequired || listing.targetEnvironments.includes('prod');
}

function normalizeMarketplaceListingSummary(summary: string): string {
  const result = buildSafeReviewComment({
    visibility: 'developer_visible',
    message: summary,
  });
  if (result.status === 'denied') {
    throw new AdminMarketplaceListingUnsafeSummaryError(result.reason);
  }
  if (isSensitiveMetadataStringValue(result.comment.safeMessage)) {
    throw new AdminMarketplaceListingUnsafeSummaryError(
      'review_comment_contains_sensitive_material',
    );
  }

  return result.comment.safeMessage;
}
