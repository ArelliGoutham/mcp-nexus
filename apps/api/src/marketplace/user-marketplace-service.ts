import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineEnvironment } from '@pine-connect/config';
import type {
  FindUserMarketplaceListingInput,
  ListUserMarketplaceListingsInput,
  OrganizationMarketplacePolicyForUser,
  UserMarketplaceListing,
  UserMarketplaceListingPage,
  UserMarketplaceVerificationBadge,
} from '@pine-connect/db';
import {
  evaluateOrganizationMarketplacePolicy,
  type EndpointEnvironment,
  type OrganizationMarketplacePolicyDecision,
  type OrganizationMarketplacePolicyRules,
  type OrganizationMarketplaceRiskClass,
} from '@pine-connect/registry';
import type { CurrentUserDetails } from '../auth/current-user.js';
import {
  hasUnsafeMarketplaceAssetRef,
  toSafeMarketplaceListingAssetRef,
  toSafeMarketplaceListingUrl,
} from './marketplace-listing-sanitizer.js';
import { writeUserMarketplaceDenyAuditEvent } from './user-marketplace-audit.js';

export interface UserMarketplaceListingRepository {
  readonly listForUserMarketplace: (
    input: ListUserMarketplaceListingsInput,
  ) => Promise<UserMarketplaceListingPage>;
  readonly findForUserMarketplace: (
    input: FindUserMarketplaceListingInput,
  ) => Promise<UserMarketplaceListing | null>;
}

export type MarketplaceVisibilityPolicyResult =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: 'insufficient_role' };

/**
 * Policy boundary for marketplace visibility decisions.
 */
export interface MarketplaceVisibilityPolicy {
  canBrowse(input: {
    readonly user: CurrentUserDetails;
    readonly environment: EndpointEnvironment;
  }): MarketplaceVisibilityPolicyResult;
}

/**
 * Organization policy resolver used to filter marketplace discovery server-side.
 */
export interface UserMarketplaceOrganizationPolicyResolver {
  readonly findPolicyForUser: (input: {
    readonly userId: string;
    readonly environment: EndpointEnvironment;
  }) => Promise<OrganizationMarketplacePolicyForUser | null>;
}

/**
 * Default Slice 47 marketplace visibility policy.
 */
export class DefaultMarketplaceVisibilityPolicy implements MarketplaceVisibilityPolicy {
  canBrowse(input: {
    readonly user: CurrentUserDetails;
    readonly environment: EndpointEnvironment;
  }): MarketplaceVisibilityPolicyResult {
    void input.environment;
    return input.user.roles.includes('end_user')
      ? { allowed: true }
      : { allowed: false, reason: 'insufficient_role' };
  }
}

/**
 * Safe user marketplace listing DTO returned by list routes.
 */
export interface UserMarketplaceListItemDto {
  readonly listingId: string;
  readonly listingSlug: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly title: string;
  readonly shortDescription: string;
  readonly categorySlugs: readonly string[];
  readonly tags: readonly string[];
  readonly targetEnvironments: readonly EndpointEnvironment[];
  readonly logoAssetRef: string | null;
  readonly availability: UserMarketplaceListing['availability'];
  readonly badges: readonly UserMarketplaceBadgeDto[];
  readonly visibleToolCount: number;
  readonly connectorHref: string;
  readonly connectHref: string;
  readonly permissionsHref: string;
}

/**
 * Public-safe marketplace verification badge DTO.
 */
export interface UserMarketplaceBadgeDto {
  readonly key: UserMarketplaceVerificationBadge['key'];
  readonly label: string;
  readonly environment: EndpointEnvironment;
  readonly environmentLabel: string;
  readonly summary: string;
  readonly grantedAt: string;
}

/**
 * Safe user marketplace listing detail DTO returned by detail routes.
 */
export interface UserMarketplaceDetailDto
  extends Omit<UserMarketplaceListItemDto, 'visibleToolCount'> {
  readonly longDescription: string;
  readonly documentationUrl: string | null;
  readonly supportUrl: string | null;
  readonly termsUrl: string | null;
  readonly privacyUrl: string | null;
  readonly screenshotAssetRefs: readonly string[];
  readonly securityReviewRequired: boolean;
  readonly publishedAt: string;
  readonly toolSummary: {
    readonly visibleToolCount: number;
    readonly highRiskToolCount: number;
  };
}

/**
 * Bounded list response returned by user marketplace discovery.
 */
export interface UserMarketplaceListResponseDto {
  readonly listings: readonly UserMarketplaceListItemDto[];
  readonly pagination: {
    readonly limit: number;
    readonly offset: number;
    readonly totalVisible: number;
    readonly hasMore: boolean;
  };
}

export type UserMarketplaceListResult =
  | { readonly status: 'allowed'; readonly response: UserMarketplaceListResponseDto }
  | {
      readonly status: 'denied';
      readonly reason: 'insufficient_role' | 'organization_policy_blocked';
    }
  | { readonly status: 'unavailable'; readonly reason: 'organization_policy_unavailable' };

export type UserMarketplaceDetailResult =
  | { readonly status: 'allowed'; readonly listing: UserMarketplaceDetailDto }
  | {
      readonly status: 'denied';
      readonly reason: 'insufficient_role' | 'organization_policy_blocked';
    }
  | { readonly status: 'unavailable'; readonly reason: 'organization_policy_unavailable' }
  | { readonly status: 'not_found'; readonly reason: 'not_found_or_not_visible' };

/**
 * Dependencies required by the user marketplace application service.
 */
export interface UserMarketplaceServiceDependencies {
  readonly repository: UserMarketplaceListingRepository;
  readonly auditWriter: AuditEventWriter;
  readonly organizationPolicyResolver?: UserMarketplaceOrganizationPolicyResolver;
  readonly visibilityPolicy?: MarketplaceVisibilityPolicy;
}

/**
 * Application service for authenticated user marketplace discovery.
 */
export class UserMarketplaceService {
  private readonly repository: UserMarketplaceListingRepository;
  private readonly auditWriter: AuditEventWriter;
  private readonly organizationPolicyResolver: UserMarketplaceOrganizationPolicyResolver | undefined;
  private readonly visibilityPolicy: MarketplaceVisibilityPolicy;

  /**
   * Creates a user marketplace service with safe repository and audit ports.
   */
  constructor(dependencies: UserMarketplaceServiceDependencies) {
    this.repository = dependencies.repository;
    this.auditWriter = dependencies.auditWriter;
    this.organizationPolicyResolver = dependencies.organizationPolicyResolver;
    this.visibilityPolicy =
      dependencies.visibilityPolicy ?? new DefaultMarketplaceVisibilityPolicy();
  }

  /**
   * Lists marketplace listings visible to an authenticated end user.
   */
  async listListings(input: {
    readonly user: CurrentUserDetails;
    readonly requestId: string;
    readonly environment: EndpointEnvironment;
    readonly query?: string;
    readonly categorySlug?: string;
    readonly tag?: string;
    readonly providerSlug?: string;
    readonly limit: number;
    readonly offset: number;
  }): Promise<UserMarketplaceListResult> {
    requireUserIdentity(input.user);
    const visibility = this.visibilityPolicy.canBrowse({
      user: input.user,
      environment: input.environment,
    });
    if (!visibility.allowed) {
      await writeUserMarketplaceDenyAuditEvent({
        writer: this.auditWriter,
        requestId: input.requestId,
        environment: input.environment,
        actorUserId: input.user.id,
        decision: 'deny',
        reason: visibility.reason,
      });
      return { status: 'denied', reason: visibility.reason };
    }

    const organizationPolicy = await this.resolveOrganizationPolicy({
      user: input.user,
      requestId: input.requestId,
      environment: input.environment,
    });

    if (organizationPolicy.status === 'blocked') {
      return { status: 'denied', reason: 'organization_policy_blocked' };
    }

    if (organizationPolicy.status === 'unavailable') {
      return { status: 'unavailable', reason: 'organization_policy_unavailable' };
    }

    const pageInput = {
      environment: input.environment,
      ...(input.query !== undefined ? { query: input.query } : {}),
      ...(input.categorySlug !== undefined ? { categorySlug: input.categorySlug } : {}),
      ...(input.tag !== undefined ? { tag: input.tag } : {}),
      ...(input.providerSlug !== undefined ? { providerSlug: input.providerSlug } : {}),
      limit: input.limit,
      offset: input.offset,
    } satisfies ListUserMarketplaceListingsInput;
    const resolvedPolicy = organizationPolicy.resolved.policy;
    if (resolvedPolicy === null) {
      return { status: 'denied', reason: 'organization_policy_blocked' };
    }

    const organizationPolicyRules = toOrganizationPolicyRules(resolvedPolicy);
    const page = await this.repository.listForUserMarketplace(
      isOrganizationPolicyUnfiltered(resolvedPolicy)
        ? pageInput
        : { ...pageInput, organizationPolicy: organizationPolicyRules },
    );
    const policyFilteredItems = page.items.filter(
      (listing) =>
        evaluateListingOrganizationPolicy(organizationPolicy.resolved, listing).allowed,
    );
    const repositoryReturnedBlockedRows = policyFilteredItems.length !== page.items.length;

    return {
      status: 'allowed',
      response: {
        listings: policyFilteredItems.map(toListItemDto),
        pagination: {
          limit: page.limit,
          offset: page.offset,
          totalVisible: repositoryReturnedBlockedRows
            ? input.offset + policyFilteredItems.length
            : page.totalVisible,
          hasMore: repositoryReturnedBlockedRows ? false : page.hasMore,
        },
      },
    };
  }

  /**
   * Reads one visible marketplace listing or returns safe not-found semantics.
   */
  async getListingDetail(input: {
    readonly user: CurrentUserDetails;
    readonly requestId: string;
    readonly environment: PineEnvironment;
    readonly providerSlug: string;
    readonly mcpServerSlug: string;
  }): Promise<UserMarketplaceDetailResult> {
    requireUserIdentity(input.user);
    const visibility = this.visibilityPolicy.canBrowse({
      user: input.user,
      environment: input.environment,
    });
    if (!visibility.allowed) {
      await writeUserMarketplaceDenyAuditEvent({
        writer: this.auditWriter,
        requestId: input.requestId,
        environment: input.environment,
        actorUserId: input.user.id,
        decision: 'deny',
        reason: visibility.reason,
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
      });
      return { status: 'denied', reason: visibility.reason };
    }

    const organizationPolicy = await this.resolveOrganizationPolicy({
      user: input.user,
      requestId: input.requestId,
      environment: input.environment,
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
    });

    if (organizationPolicy.status === 'blocked') {
      return { status: 'denied', reason: 'organization_policy_blocked' };
    }

    if (organizationPolicy.status === 'unavailable') {
      return { status: 'unavailable', reason: 'organization_policy_unavailable' };
    }

    const listing = await this.repository.findForUserMarketplace({
      environment: input.environment,
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
    });

    if (listing === null) {
      await writeUserMarketplaceDenyAuditEvent({
        writer: this.auditWriter,
        requestId: input.requestId,
        environment: input.environment,
        actorUserId: input.user.id,
        decision: 'deny',
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        reason: 'not_found_or_not_visible',
      });
      return { status: 'not_found', reason: 'not_found_or_not_visible' };
    }

    const listingPolicyDecision = evaluateListingOrganizationPolicy(
      organizationPolicy.resolved,
      listing,
    );
    if (!listingPolicyDecision.allowed) {
      await this.writeOrganizationPolicyAccessDeniedAudit({
        requestId: input.requestId,
        environment: input.environment,
        actorUserId: input.user.id,
        resolved: organizationPolicy.resolved,
        reason: listingPolicyDecision.reason,
        providerSlug: listing.providerSlug,
        mcpServerSlug: listing.mcpServerSlug,
        riskClass: listingRiskClass(listing),
      });
      return { status: 'not_found', reason: 'not_found_or_not_visible' };
    }

    return { status: 'allowed', listing: toDetailDto(listing) };
  }

  private async resolveOrganizationPolicy(input: {
    readonly user: CurrentUserDetails;
    readonly requestId: string;
    readonly environment: EndpointEnvironment;
    readonly providerSlug?: string;
    readonly mcpServerSlug?: string;
  }): Promise<
    | { readonly status: 'allowed'; readonly resolved: OrganizationMarketplacePolicyForUser }
    | { readonly status: 'blocked' }
    | { readonly status: 'unavailable' }
  > {
    if (this.organizationPolicyResolver === undefined) {
      await this.writeOrganizationPolicyAccessDeniedAudit({
        requestId: input.requestId,
        environment: input.environment,
        actorUserId: input.user.id,
        resolved: null,
        reason: 'organization_policy_access_denied',
        ...(input.providerSlug === undefined ? {} : { providerSlug: input.providerSlug }),
        ...(input.mcpServerSlug === undefined ? {} : { mcpServerSlug: input.mcpServerSlug }),
      });
      return { status: 'blocked' };
    }

    try {
      const resolved = await this.organizationPolicyResolver.findPolicyForUser({
        userId: input.user.id,
        environment: input.environment,
      });

      if (resolved === null) {
        await this.writeOrganizationPolicyAccessDeniedAudit({
          requestId: input.requestId,
          environment: input.environment,
          actorUserId: input.user.id,
          resolved: null,
          reason: 'organization_policy_access_denied',
          ...(input.providerSlug === undefined ? {} : { providerSlug: input.providerSlug }),
          ...(input.mcpServerSlug === undefined
            ? {}
            : { mcpServerSlug: input.mcpServerSlug }),
        });
        return { status: 'blocked' };
      }

      if (resolved.policy === null) {
        await this.writeOrganizationPolicyAccessDeniedAudit({
          requestId: input.requestId,
          environment: input.environment,
          actorUserId: input.user.id,
          resolved,
          reason: 'organization_policy_access_denied',
          ...(input.providerSlug === undefined ? {} : { providerSlug: input.providerSlug }),
          ...(input.mcpServerSlug === undefined
            ? {}
            : { mcpServerSlug: input.mcpServerSlug }),
        });
        return { status: 'blocked' };
      }

      return { status: 'allowed', resolved };
    } catch {
      return { status: 'unavailable' };
    }
  }

  private async writeOrganizationPolicyAccessDeniedAudit(input: {
    readonly requestId: string;
    readonly environment: EndpointEnvironment;
    readonly actorUserId: string;
    readonly resolved: OrganizationMarketplacePolicyForUser | null;
    readonly reason: Exclude<
      OrganizationMarketplacePolicyDecision,
      { readonly allowed: true }
    >['reason'] | 'organization_policy_access_denied';
    readonly providerSlug?: string;
    readonly mcpServerSlug?: string;
    readonly riskClass?: OrganizationMarketplaceRiskClass;
  }): Promise<void> {
    const organizationId = input.resolved?.organization.id ?? null;
    const organizationSlug = input.resolved?.organization.slug;

    await this.auditWriter.write({
      eventType: 'organization.marketplace_policy_access_denied',
      actorUserId: input.actorUserId,
      targetType: 'organization_marketplace_policy',
      targetId: organizationId,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'deny',
      reason: input.reason,
      metadata: {
        organizationResolved: organizationId !== null,
        organizationId,
        ...(organizationSlug === undefined ? {} : { organizationSlug }),
        environment: input.environment,
        ...(input.providerSlug !== undefined ? { providerSlug: input.providerSlug } : {}),
        ...(input.mcpServerSlug !== undefined
          ? { mcpServerSlug: input.mcpServerSlug }
          : {}),
        ...(input.riskClass !== undefined ? { riskClass: input.riskClass } : {}),
        decision: 'deny',
        reasonCode: input.reason,
      },
    });
  }
}

function requireUserIdentity(user: CurrentUserDetails): void {
  if (user.id.length === 0) {
    throw new Error('Authenticated marketplace user identity is required.');
  }
}

function isOrganizationPolicyUnfiltered(
  policy: OrganizationMarketplacePolicyForUser['policy'],
): boolean {
  return (
    policy !== null &&
    policy.status === 'active' &&
    policy.defaultListingAvailability === 'allow' &&
    isEmptyPolicyRule(policy.allowedCategorySlugs) &&
    isEmptyPolicyRule(policy.blockedCategorySlugs) &&
    isEmptyPolicyRule(policy.allowedProviderSlugs) &&
    isEmptyPolicyRule(policy.blockedProviderSlugs) &&
    isEmptyPolicyRule(policy.allowedMcpServerRefs) &&
    isEmptyPolicyRule(policy.blockedMcpServerRefs) &&
    isEmptyPolicyRule(policy.allowedRiskClasses) &&
    isEmptyPolicyRule(policy.blockedRiskClasses)
  );
}

function isEmptyPolicyRule(rule: readonly unknown[] | undefined): boolean {
  return rule === undefined || rule.length === 0;
}

function evaluateListingOrganizationPolicy(
  resolved: OrganizationMarketplacePolicyForUser,
  listing: UserMarketplaceListing,
): OrganizationMarketplacePolicyDecision {
  if (resolved.policy === null) {
    return {
      allowed: false,
      reason: 'organization_policy_default_block',
    };
  }

  return evaluateOrganizationMarketplacePolicy({
    policy: toOrganizationPolicyRules(resolved.policy),
    target: {
      providerSlug: listing.providerSlug,
      mcpServerRef: `${listing.providerSlug}/${listing.mcpServerSlug}`,
      categorySlugs: listing.categorySlugs,
      riskClass: listingRiskClass(listing),
    },
  });
}

function toOrganizationPolicyRules(
  policy: NonNullable<OrganizationMarketplacePolicyForUser['policy']>,
): OrganizationMarketplacePolicyRules {
  return {
    defaultListingAvailability: policy.defaultListingAvailability,
    status: policy.status,
    ...(policy.allowedCategorySlugs === undefined
      ? {}
      : { allowedCategorySlugs: policy.allowedCategorySlugs }),
    ...(policy.blockedCategorySlugs === undefined
      ? {}
      : { blockedCategorySlugs: policy.blockedCategorySlugs }),
    ...(policy.allowedProviderSlugs === undefined
      ? {}
      : { allowedProviderSlugs: policy.allowedProviderSlugs }),
    ...(policy.blockedProviderSlugs === undefined
      ? {}
      : { blockedProviderSlugs: policy.blockedProviderSlugs }),
    ...(policy.allowedMcpServerRefs === undefined
      ? {}
      : { allowedMcpServerRefs: policy.allowedMcpServerRefs }),
    ...(policy.blockedMcpServerRefs === undefined
      ? {}
      : { blockedMcpServerRefs: policy.blockedMcpServerRefs }),
    ...(policy.allowedRiskClasses === undefined
      ? {}
      : { allowedRiskClasses: policy.allowedRiskClasses }),
    ...(policy.blockedRiskClasses === undefined
      ? {}
      : { blockedRiskClasses: policy.blockedRiskClasses }),
  };
}

function listingRiskClass(listing: UserMarketplaceListing): OrganizationMarketplaceRiskClass {
  return listing.riskClass ?? 'restricted';
}

function toListItemDto(listing: UserMarketplaceListing): UserMarketplaceListItemDto {
  const hrefs = buildConnectorHrefs(listing);

  return {
    listingId: listing.listingId,
    listingSlug: listing.listingSlug,
    providerSlug: listing.providerSlug,
    providerDisplayName: listing.providerDisplayName,
    mcpServerSlug: listing.mcpServerSlug,
    mcpServerDisplayName: listing.mcpServerDisplayName,
    title: listing.title,
    shortDescription: listing.shortDescription,
    categorySlugs: listing.categorySlugs,
    tags: listing.tags,
    targetEnvironments: listing.targetEnvironments,
    logoAssetRef: toSafeMarketplaceListingAssetRef(listing.logoAssetRef),
    availability: listing.availability,
    badges: listing.badges.map(toUserMarketplaceBadgeDto),
    visibleToolCount: listing.visibleToolCount,
    ...hrefs,
  };
}

function toUserMarketplaceBadgeDto(
  badge: UserMarketplaceVerificationBadge,
): UserMarketplaceBadgeDto {
  return {
    key: badge.key,
    label: badge.label,
    environment: badge.environment,
    environmentLabel: toMarketplaceEnvironmentLabel(badge.environment),
    summary: badge.summary,
    grantedAt: badge.grantedAt.toISOString(),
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

function toDetailDto(listing: UserMarketplaceListing): UserMarketplaceDetailDto {
  const { visibleToolCount: _visibleToolCount, ...listItem } = toListItemDto(listing);

  return {
    ...listItem,
    longDescription: listing.longDescription,
    documentationUrl: toSafeMarketplaceListingUrl(listing.documentationUrl),
    supportUrl: toSafeMarketplaceListingUrl(listing.supportUrl),
    termsUrl: toSafeMarketplaceListingUrl(listing.termsUrl),
    privacyUrl: toSafeMarketplaceListingUrl(listing.privacyUrl),
    screenshotAssetRefs: listing.screenshotAssetRefs.filter(
      (assetRef) => !hasUnsafeMarketplaceAssetRef(assetRef),
    ),
    securityReviewRequired: listing.securityReviewRequired,
    publishedAt: listing.publishedAt.toISOString(),
    toolSummary: {
      visibleToolCount: listing.visibleToolCount,
      highRiskToolCount: listing.highRiskToolCount,
    },
  };
}

function buildConnectorHrefs(listing: UserMarketplaceListing): {
  readonly connectorHref: string;
  readonly connectHref: string;
  readonly permissionsHref: string;
} {
  const connectorHref = `/connectors/${listing.providerSlug}/${listing.mcpServerSlug}`;

  return {
    connectorHref,
    connectHref: `${connectorHref}/connect`,
    permissionsHref: `${connectorHref}/permissions`,
  };
}
