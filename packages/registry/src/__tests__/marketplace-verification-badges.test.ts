import { describe, expect, it } from 'vitest';

import {
  canGrantMarketplaceBadgeForEnvironment,
  canGrantMarketplaceBadgeForListingStatus,
  getMarketplaceVerificationBadge,
  isMarketplaceVerificationBadgeKey,
  marketplaceVerificationBadgeCatalog,
  marketplaceVerificationBadgeKeys,
} from '../marketplace-verification-badges.js';

const requiredBadgeKeys = [
  'identity_verified',
  'oauth_verified',
  'security_reviewed',
  'production_ready',
  'data_handling_reviewed',
] as const;

const allEnvironments = ['local', 'dev', 'uat', 'prod'] as const;

describe('marketplace verification badge catalog', () => {
  it('contains exactly the required code-owned badge keys', () => {
    expect(marketplaceVerificationBadgeKeys).toEqual(requiredBadgeKeys);
    expect(Object.keys(marketplaceVerificationBadgeCatalog)).toEqual(requiredBadgeKeys);
  });

  it('defines stable catalog metadata for every badge', () => {
    expect(marketplaceVerificationBadgeCatalog).toMatchObject({
      identity_verified: {
        key: 'identity_verified',
        label: 'Identity verified',
        description: 'MCP Nexus verified the provider identity for the scoped environment.',
        sensitivity: 'standard',
        eligibleListingStatuses: ['approved', 'published'],
        allowedEnvironments: allEnvironments,
      },
      oauth_verified: {
        key: 'oauth_verified',
        label: 'OAuth verified',
        description: 'MCP Nexus verified the provider OAuth setup for the scoped environment.',
        sensitivity: 'standard',
        eligibleListingStatuses: ['approved', 'published'],
        allowedEnvironments: allEnvironments,
      },
      security_reviewed: {
        key: 'security_reviewed',
        label: 'Security reviewed',
        description: 'MCP Nexus security reviewed the listing for the scoped environment.',
        sensitivity: 'security_sensitive',
        eligibleListingStatuses: ['published'],
        allowedEnvironments: allEnvironments,
      },
      production_ready: {
        key: 'production_ready',
        label: 'Production ready',
        description: 'MCP Nexus security approved production marketplace readiness.',
        sensitivity: 'security_sensitive',
        eligibleListingStatuses: ['published'],
        allowedEnvironments: ['prod'],
      },
      data_handling_reviewed: {
        key: 'data_handling_reviewed',
        label: 'Data handling reviewed',
        description: 'MCP Nexus reviewed safe data handling for the scoped environment.',
        sensitivity: 'security_sensitive',
        eligibleListingStatuses: ['published'],
        allowedEnvironments: allEnvironments,
      },
    });
  });

  it('enforces eligible listing statuses from the catalog', () => {
    expect(canGrantMarketplaceBadgeForListingStatus('identity_verified', 'approved')).toBe(true);
    expect(canGrantMarketplaceBadgeForListingStatus('identity_verified', 'published')).toBe(true);
    expect(canGrantMarketplaceBadgeForListingStatus('identity_verified', 'submitted')).toBe(false);

    expect(canGrantMarketplaceBadgeForListingStatus('security_reviewed', 'published')).toBe(true);
    expect(canGrantMarketplaceBadgeForListingStatus('security_reviewed', 'approved')).toBe(false);

    expect(canGrantMarketplaceBadgeForListingStatus('production_ready', 'published')).toBe(true);
    expect(canGrantMarketplaceBadgeForListingStatus('production_ready', 'approved')).toBe(false);
  });

  it('enforces environment policy and keeps production_ready prod-only', () => {
    for (const environment of allEnvironments) {
      expect(canGrantMarketplaceBadgeForEnvironment('identity_verified', environment)).toBe(true);
      expect(canGrantMarketplaceBadgeForEnvironment('oauth_verified', environment)).toBe(true);
      expect(canGrantMarketplaceBadgeForEnvironment('security_reviewed', environment)).toBe(true);
      expect(canGrantMarketplaceBadgeForEnvironment('data_handling_reviewed', environment)).toBe(true);
    }

    expect(marketplaceVerificationBadgeCatalog.production_ready.sensitivity).toBe(
      'security_sensitive',
    );
    expect(marketplaceVerificationBadgeCatalog.production_ready.allowedEnvironments).toEqual([
      'prod',
    ]);
    expect(canGrantMarketplaceBadgeForEnvironment('production_ready', 'prod')).toBe(true);
    expect(canGrantMarketplaceBadgeForEnvironment('production_ready', 'local')).toBe(false);
    expect(canGrantMarketplaceBadgeForEnvironment('production_ready', 'dev')).toBe(false);
    expect(canGrantMarketplaceBadgeForEnvironment('production_ready', 'uat')).toBe(false);
  });

  it('does not use production-readiness language for lower-environment badge labels', () => {
    const lowerEnvironmentLabelPattern = /\b(?:prod|production|ready|readiness)\b/iu;

    for (const badge of Object.values(marketplaceVerificationBadgeCatalog)) {
      const isGrantableOutsideProd = badge.allowedEnvironments.some(
        (environment) => environment !== 'prod',
      );

      if (isGrantableOutsideProd) {
        expect(badge.label).not.toMatch(lowerEnvironmentLabelPattern);
      }
    }
  });

  it('rejects unknown badge keys', () => {
    expect(isMarketplaceVerificationBadgeKey('identity_verified')).toBe(true);
    expect(isMarketplaceVerificationBadgeKey('soc2_attested')).toBe(false);
    expect(getMarketplaceVerificationBadge('soc2_attested')).toBeNull();
    expect(canGrantMarketplaceBadgeForListingStatus('soc2_attested', 'published')).toBe(false);
    expect(canGrantMarketplaceBadgeForEnvironment('soc2_attested', 'prod')).toBe(false);
  });
});
