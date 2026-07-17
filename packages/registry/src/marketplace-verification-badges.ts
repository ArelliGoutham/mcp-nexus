import type { EndpointEnvironment } from './registry-schemas.js';

/**
 * Stable marketplace verification badge keys owned by MCP Nexus code.
 */
export const marketplaceVerificationBadgeKeys = [
  'identity_verified',
  'oauth_verified',
  'security_reviewed',
  'production_ready',
  'data_handling_reviewed',
] as const;

/**
 * Stable marketplace verification badge key.
 */
export type MarketplaceVerificationBadgeKey =
  (typeof marketplaceVerificationBadgeKeys)[number];

/**
 * Listing states used by marketplace verification badge grant policy.
 */
export type MarketplaceVerificationBadgeListingStatus =
  | 'draft'
  | 'submitted'
  | 'changes_requested'
  | 'approved'
  | 'published'
  | 'unpublished'
  | 'rejected';

/**
 * Sensitivity class for marketplace verification badge admin operations.
 */
export type MarketplaceVerificationBadgeSensitivity = 'standard' | 'security_sensitive';

/**
 * Code-owned marketplace verification badge definition.
 */
export interface MarketplaceVerificationBadgeDefinition {
  readonly key: MarketplaceVerificationBadgeKey;
  readonly label: string;
  readonly description: string;
  readonly sensitivity: MarketplaceVerificationBadgeSensitivity;
  readonly eligibleListingStatuses: readonly MarketplaceVerificationBadgeListingStatus[];
  readonly allowedEnvironments: readonly EndpointEnvironment[];
}

const approvedOrPublishedStatuses = ['approved', 'published'] as const;
const publishedOnlyStatuses = ['published'] as const;
const allMarketplaceBadgeEnvironments = ['local', 'dev', 'uat', 'prod'] as const;
const productionOnlyEnvironment = ['prod'] as const;

/**
 * Stable catalog of marketplace verification badges MCP Nexus can grant.
 */
export const marketplaceVerificationBadgeCatalog = {
  identity_verified: {
    key: 'identity_verified',
    label: 'Identity verified',
    description: 'MCP Nexus verified the provider identity for the scoped environment.',
    sensitivity: 'standard',
    eligibleListingStatuses: approvedOrPublishedStatuses,
    allowedEnvironments: allMarketplaceBadgeEnvironments,
  },
  oauth_verified: {
    key: 'oauth_verified',
    label: 'OAuth verified',
    description: 'MCP Nexus verified the provider OAuth setup for the scoped environment.',
    sensitivity: 'standard',
    eligibleListingStatuses: approvedOrPublishedStatuses,
    allowedEnvironments: allMarketplaceBadgeEnvironments,
  },
  security_reviewed: {
    key: 'security_reviewed',
    label: 'Security reviewed',
    description: 'MCP Nexus security reviewed the listing for the scoped environment.',
    sensitivity: 'security_sensitive',
    eligibleListingStatuses: publishedOnlyStatuses,
    allowedEnvironments: allMarketplaceBadgeEnvironments,
  },
  production_ready: {
    key: 'production_ready',
    label: 'Production ready',
    description: 'MCP Nexus security approved production marketplace readiness.',
    sensitivity: 'security_sensitive',
    eligibleListingStatuses: publishedOnlyStatuses,
    allowedEnvironments: productionOnlyEnvironment,
  },
  data_handling_reviewed: {
    key: 'data_handling_reviewed',
    label: 'Data handling reviewed',
    description: 'MCP Nexus reviewed safe data handling for the scoped environment.',
    sensitivity: 'security_sensitive',
    eligibleListingStatuses: publishedOnlyStatuses,
    allowedEnvironments: allMarketplaceBadgeEnvironments,
  },
} as const satisfies Record<
  MarketplaceVerificationBadgeKey,
  MarketplaceVerificationBadgeDefinition
>;

const marketplaceVerificationBadgeKeySet = new Set<string>(marketplaceVerificationBadgeKeys);

/**
 * Returns true when the input is a known code-owned marketplace verification badge key.
 */
export function isMarketplaceVerificationBadgeKey(
  value: string,
): value is MarketplaceVerificationBadgeKey {
  return marketplaceVerificationBadgeKeySet.has(value);
}

/**
 * Returns the catalog entry for a known marketplace verification badge key.
 */
export function getMarketplaceVerificationBadge(
  value: string,
): MarketplaceVerificationBadgeDefinition | null {
  if (!isMarketplaceVerificationBadgeKey(value)) {
    return null;
  }

  return marketplaceVerificationBadgeCatalog[value];
}

/**
 * Returns true when the badge can be granted for the supplied marketplace listing status.
 */
export function canGrantMarketplaceBadgeForListingStatus(
  badgeKey: string,
  listingStatus: string,
): boolean {
  const badge = getMarketplaceVerificationBadge(badgeKey);

  return (
    badge?.eligibleListingStatuses.includes(
      listingStatus as MarketplaceVerificationBadgeListingStatus,
    ) ?? false
  );
}

/**
 * Returns true when the badge can be granted for the supplied environment scope.
 */
export function canGrantMarketplaceBadgeForEnvironment(
  badgeKey: string,
  environment: string,
): boolean {
  const badge = getMarketplaceVerificationBadge(badgeKey);

  return badge?.allowedEnvironments.includes(environment as EndpointEnvironment) ?? false;
}
