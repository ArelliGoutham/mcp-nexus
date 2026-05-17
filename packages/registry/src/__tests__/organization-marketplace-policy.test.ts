import { describe, expect, it } from 'vitest';

import {
  evaluateOrganizationMarketplacePolicy,
  getOrganizationMarketplacePolicyTemplate,
  organizationMarketplacePolicyRulesSchema,
  organizationMarketplacePolicyTemplateKeys,
  organizationMarketplacePolicyTemplates,
  organizationMarketplaceRiskClasses,
} from '../organization-marketplace-policy.js';

const marketplaceTarget = {
  providerSlug: 'pinecommerce',
  mcpServerRef: 'pinecommerce/swiggy-mock',
  categorySlugs: ['quick-commerce'],
  riskClass: 'low',
} as const;

describe('organization marketplace policy templates', () => {
  it('contains exactly the code-owned template catalog keys', () => {
    expect(organizationMarketplacePolicyTemplateKeys).toEqual([
      'balanced_marketplace',
      'low_risk_only',
      'approved_quick_commerce',
      'provider_allowlist',
      'category_allowlist',
    ]);
    expect(Object.keys(organizationMarketplacePolicyTemplates)).toEqual(
      organizationMarketplacePolicyTemplateKeys,
    );
  });

  it('defines stable template rules for the initial catalog', () => {
    expect(organizationMarketplacePolicyTemplates).toMatchObject({
      balanced_marketplace: {
        key: 'balanced_marketplace',
        defaultListingAvailability: 'allow',
        blockedRiskClasses: ['restricted'],
      },
      low_risk_only: {
        key: 'low_risk_only',
        defaultListingAvailability: 'block',
        allowedRiskClasses: ['low'],
      },
      approved_quick_commerce: {
        key: 'approved_quick_commerce',
        defaultListingAvailability: 'block',
        allowedCategorySlugs: ['quick-commerce'],
        blockedRiskClasses: ['high', 'restricted'],
      },
      provider_allowlist: {
        key: 'provider_allowlist',
        defaultListingAvailability: 'block',
        allowedProviderSlugs: [],
      },
      category_allowlist: {
        key: 'category_allowlist',
        defaultListingAvailability: 'block',
        allowedCategorySlugs: [],
      },
    });
  });

  it('keeps template entries immutable and code-owned', () => {
    const template = getOrganizationMarketplacePolicyTemplate('balanced_marketplace');

    expect(Object.isFrozen(organizationMarketplacePolicyTemplateKeys)).toBe(true);
    expect(Object.isFrozen(organizationMarketplaceRiskClasses)).toBe(true);
    expect(template).toBe(organizationMarketplacePolicyTemplates.balanced_marketplace);
    expect(Object.isFrozen(organizationMarketplacePolicyTemplates)).toBe(true);
    expect(Object.isFrozen(template)).toBe(true);
    expect(Object.isFrozen(template?.blockedRiskClasses)).toBe(true);
  });
});

describe('evaluateOrganizationMarketplacePolicy', () => {
  it('lets explicit blocks win over explicit allows', () => {
    const decision = evaluateOrganizationMarketplacePolicy({
      policy: {
        status: 'active',
        defaultListingAvailability: 'block',
        allowedProviderSlugs: ['pinecommerce'],
        blockedProviderSlugs: ['pinecommerce'],
      },
      target: marketplaceTarget,
    });

    expect(decision).toEqual({
      allowed: false,
      reason: 'organization_policy_provider_blocked',
    });
  });

  it('requires at least one explicit allow match when default availability blocks', () => {
    expect(
      evaluateOrganizationMarketplacePolicy({
        policy: organizationMarketplacePolicyTemplates.provider_allowlist,
        target: marketplaceTarget,
      }),
    ).toEqual({
      allowed: false,
      reason: 'organization_policy_default_block',
    });

    expect(
      evaluateOrganizationMarketplacePolicy({
        policy: {
          ...organizationMarketplacePolicyTemplates.provider_allowlist,
          allowedProviderSlugs: ['pinecommerce'],
        },
        target: marketplaceTarget,
      }),
    ).toEqual({
      allowed: true,
      reason: 'organization_policy_allowed',
    });
  });

  it('denies high and restricted risk classes when a template blocks them', () => {
    expect(
      evaluateOrganizationMarketplacePolicy({
        policy: organizationMarketplacePolicyTemplates.approved_quick_commerce,
        target: {
          ...marketplaceTarget,
          riskClass: 'high',
        },
      }),
    ).toEqual({
      allowed: false,
      reason: 'organization_policy_risk_class_blocked',
    });

    expect(
      evaluateOrganizationMarketplacePolicy({
        policy: organizationMarketplacePolicyTemplates.approved_quick_commerce,
        target: {
          ...marketplaceTarget,
          riskClass: 'restricted',
        },
      }),
    ).toEqual({
      allowed: false,
      reason: 'organization_policy_risk_class_blocked',
    });
  });

  it('supports category, provider, MCP server, and risk-class allow rules', () => {
    const policy = {
      status: 'active',
      defaultListingAvailability: 'block',
      allowedCategorySlugs: ['quick-commerce'],
      allowedProviderSlugs: ['another-provider'],
      allowedMcpServerRefs: ['another-provider/server'],
      allowedRiskClasses: ['medium'],
    } as const;

    expect(
      evaluateOrganizationMarketplacePolicy({
        policy,
        target: marketplaceTarget,
      }),
    ).toEqual({
      allowed: true,
      reason: 'organization_policy_allowed',
    });
  });

  it('supports category, provider, MCP server, and risk-class block rules with safe reasons', () => {
    const blockedTargets = [
      [
        { blockedCategorySlugs: ['quick-commerce'] },
        'organization_policy_category_blocked',
      ],
      [{ blockedProviderSlugs: ['pinecommerce'] }, 'organization_policy_provider_blocked'],
      [
        { blockedMcpServerRefs: ['pinecommerce/swiggy-mock'] },
        'organization_policy_mcp_server_blocked',
      ],
      [{ blockedRiskClasses: ['low'] }, 'organization_policy_risk_class_blocked'],
    ] as const;

    for (const [rules, reason] of blockedTargets) {
      expect(
        evaluateOrganizationMarketplacePolicy({
          policy: {
            status: 'active',
            defaultListingAvailability: 'allow',
            ...rules,
          },
          target: marketplaceTarget,
        }),
      ).toEqual({
        allowed: false,
        reason,
      });
    }
  });

  it('rejects unknown organization marketplace policy rule keys', () => {
    const result = organizationMarketplacePolicyRulesSchema.safeParse({
      status: 'active',
      defaultListingAvailability: 'allow',
      rawUploadedPolicy: {
        providerToken: 'Bearer abcdef1234567890abcdef1234567890',
      },
    });

    expect(result.success).toBe(false);
  });

  it('rejects unbounded or unsafe policy targets before returning a decision', () => {
    expect(() =>
      evaluateOrganizationMarketplacePolicy({
        policy: organizationMarketplacePolicyTemplates.balanced_marketplace,
        target: {
          ...marketplaceTarget,
          providerSlug: 'https://provider.example/mcp',
        },
      }),
    ).toThrow();

    expect(() =>
      evaluateOrganizationMarketplacePolicy({
        policy: organizationMarketplacePolicyTemplates.balanced_marketplace,
        target: {
          ...marketplaceTarget,
          riskClass: 'critical',
        } as never,
      }),
    ).toThrow();
  });
});
