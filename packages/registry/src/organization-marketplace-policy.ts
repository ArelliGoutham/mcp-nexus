import { z } from 'zod';

/**
 * Stable organization marketplace policy template keys owned by Pine Connect code.
 */
export const organizationMarketplacePolicyTemplateKeys = [
  'balanced_marketplace',
  'low_risk_only',
  'approved_quick_commerce',
  'provider_allowlist',
  'category_allowlist',
] as const;
Object.freeze(organizationMarketplacePolicyTemplateKeys);

/**
 * Risk classes accepted by organization marketplace policy rules.
 */
export const organizationMarketplaceRiskClasses = [
  'low',
  'medium',
  'high',
  'restricted',
] as const;
Object.freeze(organizationMarketplaceRiskClasses);

/**
 * Safe marketplace policy slug accepted for categories, providers, and MCP server refs.
 */
export const organizationMarketplacePolicySlugSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/u);

/**
 * Safe MCP server reference accepted by organization marketplace policy rules.
 */
export const organizationMarketplacePolicyMcpServerRefSchema = z
  .string()
  .min(1)
  .max(256)
  .regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)?$/u);

/**
 * Organization marketplace policy risk class validator.
 */
export const organizationMarketplaceRiskClassSchema = z.enum(
  organizationMarketplaceRiskClasses,
);

const organizationMarketplaceSlugListSchema = z
  .array(organizationMarketplacePolicySlugSchema)
  .max(100);
const organizationMarketplaceMcpServerRefListSchema = z
  .array(organizationMarketplacePolicyMcpServerRefSchema)
  .max(100);
const organizationMarketplaceRiskClassListSchema = z
  .array(organizationMarketplaceRiskClassSchema)
  .max(4);

/**
 * Organization marketplace policy rule validator.
 */
export const organizationMarketplacePolicyRulesSchema = z
  .strictObject({
    status: z.enum(['active', 'inactive', 'disabled']).optional(),
    defaultListingAvailability: z.enum(['allow', 'block']),
    allowedCategorySlugs: organizationMarketplaceSlugListSchema.optional(),
    blockedCategorySlugs: organizationMarketplaceSlugListSchema.optional(),
    allowedProviderSlugs: organizationMarketplaceSlugListSchema.optional(),
    blockedProviderSlugs: organizationMarketplaceSlugListSchema.optional(),
    allowedMcpServerRefs: organizationMarketplaceMcpServerRefListSchema.optional(),
    blockedMcpServerRefs: organizationMarketplaceMcpServerRefListSchema.optional(),
    allowedRiskClasses: organizationMarketplaceRiskClassListSchema.optional(),
    blockedRiskClasses: organizationMarketplaceRiskClassListSchema.optional(),
  });

/**
 * Organization marketplace policy target validator.
 */
export const organizationMarketplacePolicyTargetSchema = z.strictObject({
  providerSlug: organizationMarketplacePolicySlugSchema,
  mcpServerRef: organizationMarketplacePolicyMcpServerRefSchema,
  categorySlugs: organizationMarketplaceSlugListSchema.max(20),
  riskClass: organizationMarketplaceRiskClassSchema,
});

/**
 * Stable organization marketplace policy template key.
 */
export type OrganizationMarketplacePolicyTemplateKey =
  (typeof organizationMarketplacePolicyTemplateKeys)[number];

/**
 * Risk class evaluated by organization marketplace policy.
 */
export type OrganizationMarketplaceRiskClass =
  (typeof organizationMarketplaceRiskClasses)[number];

/**
 * Default availability mode for marketplace listing and runtime policy evaluation.
 */
export type OrganizationMarketplaceDefaultListingAvailability = 'allow' | 'block';

/**
 * Safe decision returned by organization marketplace policy evaluation.
 */
export type OrganizationMarketplacePolicyDecision =
  | { readonly allowed: true; readonly reason: 'organization_policy_allowed' }
  | {
      readonly allowed: false;
      readonly reason:
        | 'organization_policy_default_block'
        | 'organization_policy_category_blocked'
        | 'organization_policy_provider_blocked'
        | 'organization_policy_mcp_server_blocked'
        | 'organization_policy_risk_class_blocked';
    };

/**
 * Minimal rule set evaluated for organization marketplace policy decisions.
 */
export interface OrganizationMarketplacePolicyRules {
  readonly status?: 'active' | 'inactive' | 'disabled';
  readonly defaultListingAvailability: OrganizationMarketplaceDefaultListingAvailability;
  readonly allowedCategorySlugs?: readonly string[];
  readonly blockedCategorySlugs?: readonly string[];
  readonly allowedProviderSlugs?: readonly string[];
  readonly blockedProviderSlugs?: readonly string[];
  readonly allowedMcpServerRefs?: readonly string[];
  readonly blockedMcpServerRefs?: readonly string[];
  readonly allowedRiskClasses?: readonly OrganizationMarketplaceRiskClass[];
  readonly blockedRiskClasses?: readonly OrganizationMarketplaceRiskClass[];
}

/**
 * Code-owned organization marketplace policy template.
 */
export interface OrganizationMarketplacePolicyTemplate
  extends OrganizationMarketplacePolicyRules {
  readonly key: OrganizationMarketplacePolicyTemplateKey;
  readonly name: string;
  readonly summary: string;
}

/**
 * Marketplace or runtime target evaluated by organization marketplace policy.
 */
export interface OrganizationMarketplacePolicyTarget {
  readonly providerSlug: string;
  readonly mcpServerRef: string;
  readonly categorySlugs: readonly string[];
  readonly riskClass: OrganizationMarketplaceRiskClass;
}

/**
 * Input accepted by organization marketplace policy evaluation.
 */
export interface EvaluateOrganizationMarketplacePolicyInput {
  readonly policy: OrganizationMarketplacePolicyRules | null | undefined;
  readonly target: OrganizationMarketplacePolicyTarget;
}

const organizationMarketplacePolicyTemplateKeySet = new Set<string>(
  organizationMarketplacePolicyTemplateKeys,
);

const createTemplate = <T extends OrganizationMarketplacePolicyTemplate>(template: T): T => {
  freezeRuleList(template.allowedCategorySlugs);
  freezeRuleList(template.blockedCategorySlugs);
  freezeRuleList(template.allowedProviderSlugs);
  freezeRuleList(template.blockedProviderSlugs);
  freezeRuleList(template.allowedMcpServerRefs);
  freezeRuleList(template.blockedMcpServerRefs);
  freezeRuleList(template.allowedRiskClasses);
  freezeRuleList(template.blockedRiskClasses);

  return Object.freeze(template);
};

/**
 * Stable catalog of code-owned organization marketplace policy templates.
 */
export const organizationMarketplacePolicyTemplates = Object.freeze({
  balanced_marketplace: createTemplate({
    key: 'balanced_marketplace',
    name: 'Balanced marketplace',
    summary: 'Allow approved marketplace entries while blocking restricted runtime risk.',
    status: 'active',
    defaultListingAvailability: 'allow',
    blockedRiskClasses: ['restricted'],
  }),
  low_risk_only: createTemplate({
    key: 'low_risk_only',
    name: 'Low risk only',
    summary: 'Only allow marketplace entries and tools classified as low risk.',
    status: 'active',
    defaultListingAvailability: 'block',
    allowedRiskClasses: ['low'],
  }),
  approved_quick_commerce: createTemplate({
    key: 'approved_quick_commerce',
    name: 'Approved quick commerce',
    summary: 'Allow quick commerce entries while blocking high and restricted risk.',
    status: 'active',
    defaultListingAvailability: 'block',
    allowedCategorySlugs: ['quick-commerce'],
    blockedRiskClasses: ['high', 'restricted'],
  }),
  provider_allowlist: createTemplate({
    key: 'provider_allowlist',
    name: 'Provider allowlist starter',
    summary: 'Block by default until organization admins add approved providers.',
    status: 'active',
    defaultListingAvailability: 'block',
    allowedProviderSlugs: [],
  }),
  category_allowlist: createTemplate({
    key: 'category_allowlist',
    name: 'Category allowlist starter',
    summary: 'Block by default until organization admins add approved categories.',
    status: 'active',
    defaultListingAvailability: 'block',
    allowedCategorySlugs: [],
  }),
} satisfies Record<
  OrganizationMarketplacePolicyTemplateKey,
  OrganizationMarketplacePolicyTemplate
>);

/**
 * Returns true when the input is a known code-owned organization policy template key.
 */
export function isOrganizationMarketplacePolicyTemplateKey(
  value: string,
): value is OrganizationMarketplacePolicyTemplateKey {
  return organizationMarketplacePolicyTemplateKeySet.has(value);
}

/**
 * Returns the code-owned template for a known organization marketplace policy key.
 */
export function getOrganizationMarketplacePolicyTemplate(
  value: string,
): OrganizationMarketplacePolicyTemplate | null {
  if (!isOrganizationMarketplacePolicyTemplateKey(value)) {
    return null;
  }

  return organizationMarketplacePolicyTemplates[value];
}

/**
 * Evaluates an organization marketplace policy against a marketplace or runtime target.
 */
export function evaluateOrganizationMarketplacePolicy(
  input: EvaluateOrganizationMarketplacePolicyInput,
): OrganizationMarketplacePolicyDecision {
  const target = organizationMarketplacePolicyTargetSchema.parse(input.target);
  const { policy } = input;

  if (!policy || policy.status === 'inactive' || policy.status === 'disabled') {
    return {
      allowed: false,
      reason: 'organization_policy_default_block',
    };
  }
  const parsedPolicy = organizationMarketplacePolicyRulesSchema.parse(
    getPolicyRulesInput(policy),
  );

  if (matchesAny(target.categorySlugs, parsedPolicy.blockedCategorySlugs)) {
    return {
      allowed: false,
      reason: 'organization_policy_category_blocked',
    };
  }

  if (matchesOne(target.providerSlug, parsedPolicy.blockedProviderSlugs)) {
    return {
      allowed: false,
      reason: 'organization_policy_provider_blocked',
    };
  }

  if (matchesOne(target.mcpServerRef, parsedPolicy.blockedMcpServerRefs)) {
    return {
      allowed: false,
      reason: 'organization_policy_mcp_server_blocked',
    };
  }

  if (matchesOne(target.riskClass, parsedPolicy.blockedRiskClasses)) {
    return {
      allowed: false,
      reason: 'organization_policy_risk_class_blocked',
    };
  }

  if (parsedPolicy.defaultListingAvailability === 'allow') {
    return {
      allowed: true,
      reason: 'organization_policy_allowed',
    };
  }

  if (
    matchesAny(target.categorySlugs, parsedPolicy.allowedCategorySlugs) ||
    matchesOne(target.providerSlug, parsedPolicy.allowedProviderSlugs) ||
    matchesOne(target.mcpServerRef, parsedPolicy.allowedMcpServerRefs) ||
    matchesOne(target.riskClass, parsedPolicy.allowedRiskClasses)
  ) {
    return {
      allowed: true,
      reason: 'organization_policy_allowed',
    };
  }

  return {
    allowed: false,
    reason: 'organization_policy_default_block',
  };
}

function getPolicyRulesInput(
  policy: OrganizationMarketplacePolicyRules,
): OrganizationMarketplacePolicyRules {
  if (!('key' in policy) && !('name' in policy) && !('summary' in policy)) {
    return policy;
  }

  const {
    key: _key,
    name: _name,
    summary: _summary,
    ...rules
  } = policy as OrganizationMarketplacePolicyTemplate;

  return rules;
}

function freezeRuleList<T>(values: readonly T[] | undefined): void {
  if (values !== undefined) {
    Object.freeze(values);
  }
}

function matchesOne<T extends string>(
  value: T,
  candidates: readonly T[] | readonly string[] | undefined,
): boolean {
  return candidates?.includes(value) ?? false;
}

function matchesAny(
  values: readonly string[],
  candidates: readonly string[] | undefined,
): boolean {
  return candidates?.some((candidate) => values.includes(candidate)) ?? false;
}
