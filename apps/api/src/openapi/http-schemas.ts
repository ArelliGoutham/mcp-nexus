import { highRiskConfirmationIdentifierPatternSource } from '@pine-connect/security';

export const errorResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['error', 'message'],
  properties: {
    error: { type: 'string' },
    message: { type: 'string' },
  },
} as const;

export const genericObjectResponseSchema = {
  type: 'object',
  additionalProperties: true,
} as const;

const pineEnvironmentJsonSchema = {
  type: 'string',
  enum: ['local', 'dev', 'uat', 'prod'],
} as const;

const positiveBoundedLimitQueryJsonSchema = {
  type: 'string',
  pattern: '^(?:[1-9]|[1-9]\\d|100)$',
  description: 'Positive integer page size from 1 to 100.',
} as const;

const boundedOffsetQueryJsonSchema = {
  type: 'string',
  pattern: '^(?:0|[1-9]\\d{0,3}|10000)$',
  description: 'Zero-based pagination offset from 0 to 10000.',
} as const;

const marketplaceSlugJsonSchema = {
  type: 'string',
  minLength: 1,
  maxLength: 80,
  pattern: '^[a-z0-9]+(?:[._-][a-z0-9]+)*$',
} as const;

const runtimeSafetyRiskClassJsonSchema = {
  type: 'string',
  enum: ['low', 'medium', 'high', 'restricted', 'unknown'],
} as const;

const organizationMarketplacePolicyRiskClassJsonSchema = {
  type: 'string',
  enum: ['low', 'medium', 'high', 'restricted'],
} as const;

const organizationMarketplacePolicyTemplateKeyJsonSchema = {
  type: 'string',
  enum: [
    'balanced_marketplace',
    'low_risk_only',
    'approved_quick_commerce',
    'provider_allowlist',
    'category_allowlist',
  ],
} as const;

const organizationMarketplacePolicySlugJsonSchema = {
  type: 'string',
  minLength: 1,
  maxLength: 128,
  pattern: '^[a-z0-9]+(?:[._-][a-z0-9]+)*$',
} as const;

const organizationMarketplacePolicyMcpServerRefJsonSchema = {
  type: 'string',
  minLength: 1,
  maxLength: 256,
  pattern:
    '^[a-z0-9]+(?:[._-][a-z0-9]+)*(?:/[a-z0-9]+(?:[._-][a-z0-9]+)*)?$',
} as const;

const highRiskConfirmationStatusJsonSchema = {
  type: 'string',
  enum: ['pending', 'approved', 'denied', 'consumed', 'expired'],
} as const;

const runtimeSafetyKillSwitchScopeJsonSchema = {
  type: 'string',
  enum: ['provider', 'mcp_server', 'endpoint', 'tool'],
} as const;

const runtimeSafetyRateLimitScopeKindJsonSchema = {
  type: 'string',
  enum: [
    'user',
    'user_provider',
    'user_provider_mcp',
    'user_provider_mcp_endpoint',
    'user_provider_mcp_tool',
  ],
} as const;

const nullableSafeStringJsonSchema = {
  anyOf: [{ type: 'string', minLength: 1, maxLength: 240 }, { type: 'null' }],
} as const;

const optionalDateTimeJsonSchema = {
  type: 'string',
  format: 'date-time',
} as const;

const marketplaceListingStatusJsonSchema = {
  type: 'string',
  enum: [
    'draft',
    'submitted',
    'changes_requested',
    'approved',
    'published',
    'unpublished',
    'rejected',
  ],
} as const;

export const marketplaceListingTransitionActionJsonSchema = {
  type: 'string',
  enum: [
    'developer_update',
    'submit',
    'review_approve',
    'review_request_changes',
    'review_reject',
    'publish',
    'unpublish',
  ],
} as const;

export const marketplaceListingPublishEligibilityReasonJsonSchema = {
  type: 'string',
  enum: [
    'listing_not_approved',
    'provider_inactive',
    'mcp_server_inactive',
    'no_active_endpoint_for_target_environment',
    'security_admin_required',
  ],
} as const;

export const marketplaceListingInvalidTransitionResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['error', 'message', 'code', 'action', 'fromStatus'],
  properties: {
    error: { type: 'string', const: 'marketplace_listing_invalid_transition' },
    message: {
      type: 'string',
      const: 'Marketplace listing cannot transition from its current status.',
    },
    code: { type: 'string', const: 'invalid_state_transition' },
    action: marketplaceListingTransitionActionJsonSchema,
    fromStatus: marketplaceListingStatusJsonSchema,
  },
} as const;

export const marketplaceListingPublishEligibilityFailureResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['error', 'message', 'code', 'reasons'],
  properties: {
    error: { type: 'string', const: 'marketplace_listing_publish_not_eligible' },
    message: {
      type: 'string',
      const: 'Marketplace listing is not eligible to publish.',
    },
    code: { type: 'string', const: 'publish_not_eligible' },
    reasons: {
      type: 'array',
      items: marketplaceListingPublishEligibilityReasonJsonSchema,
    },
  },
} as const;

export const marketplaceListingPublishConflictResponseJsonSchema = {
  anyOf: [
    marketplaceListingInvalidTransitionResponseJsonSchema,
    marketplaceListingPublishEligibilityFailureResponseJsonSchema,
  ],
} as const;

export const marketplaceListingForbiddenResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['error', 'message', 'reason'],
  properties: {
    error: { type: 'string', const: 'marketplace_listing_forbidden' },
    message: { type: 'string' },
    reason: { type: 'string' },
  },
} as const;

export const marketplaceBadgeForbiddenResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['error', 'message', 'reason'],
  properties: {
    error: { type: 'string', const: 'marketplace_badge_forbidden' },
    message: { type: 'string' },
    reason: { type: 'string' },
  },
} as const;

export const marketplaceBadgeNotGrantableResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['error', 'message', 'reasons'],
  properties: {
    error: { type: 'string', const: 'marketplace_badge_not_grantable' },
    message: {
      type: 'string',
      const: 'Marketplace verification badge cannot be granted for this listing.',
    },
    reasons: {
      type: 'array',
      items: {
        type: 'string',
        enum: [
          'listing_status_not_eligible',
          'environment_not_eligible',
          'listing_environment_not_targeted',
          'provider_inactive',
          'mcp_server_inactive',
        ],
      },
    },
  },
} as const;

export const marketplaceBadgeConflictResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['error', 'message', 'reason'],
  properties: {
    error: { type: 'string', const: 'marketplace_badge_conflict' },
    message: {
      type: 'string',
      const: 'A marketplace verification badge is already active for that scope.',
    },
    reason: { type: 'string' },
  },
} as const;

export const developerMarketplaceListingForbiddenResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['error', 'message', 'reason'],
  properties: {
    error: { type: 'string', const: 'developer_marketplace_listing_denied' },
    message: {
      type: 'string',
      const: 'Your Pine Connect account cannot manage that marketplace listing.',
    },
    reason: { type: 'string' },
  },
} as const;

export const developerMarketplaceListingConflictResponseJsonSchema = {
  anyOf: [
    {
      type: 'object',
      additionalProperties: false,
      required: ['error', 'message'],
      properties: {
        error: { type: 'string', const: 'marketplace_listing_conflict' },
        message: {
          type: 'string',
          const: 'A marketplace listing already exists for that provider MCP server.',
        },
      },
    },
    {
      type: 'object',
      additionalProperties: false,
      required: ['error', 'message', 'status'],
      properties: {
        error: { type: 'string', const: 'marketplace_listing_invalid_state' },
        message: {
          type: 'string',
          const: 'That marketplace listing cannot be changed from its current state.',
        },
        status: marketplaceListingStatusJsonSchema,
      },
    },
  ],
} as const;

export const developerMarketplaceListingUnavailableResponseJsonSchema = {
  anyOf: [
    {
      type: 'object',
      additionalProperties: false,
      required: ['error', 'message'],
      properties: {
        error: { type: 'string', const: 'session_lookup_failed' },
        message: {
          type: 'string',
          const: 'Pine Connect could not verify your session. Try again shortly.',
        },
      },
    },
    {
      type: 'object',
      additionalProperties: false,
      required: ['error', 'message'],
      properties: {
        error: { type: 'string', const: 'marketplace_listing_unavailable' },
        message: {
          type: 'string',
          const: 'Pine Connect could not verify marketplace listing access. Try again shortly.',
        },
      },
    },
  ],
} as const;

export const marketplaceListingUnavailableResponseJsonSchema = {
  anyOf: [
    {
      type: 'object',
      additionalProperties: false,
      required: ['error', 'message'],
      properties: {
        error: { type: 'string', const: 'authentication_unavailable' },
        message: {
          type: 'string',
          const: 'Pine Connect could not verify your admin session. Try again shortly.',
        },
      },
    },
    {
      type: 'object',
      additionalProperties: false,
      required: ['error', 'message'],
      properties: {
        error: { type: 'string', const: 'marketplace_listing_unavailable' },
        message: {
          type: 'string',
          const: 'Pine Connect could not complete that marketplace listing action right now.',
        },
      },
    },
  ],
} as const;

const marketplaceBadgeKeyJsonSchema = {
  type: 'string',
  enum: [
    'identity_verified',
    'oauth_verified',
    'security_reviewed',
    'production_ready',
    'data_handling_reviewed',
  ],
} as const;

const marketplaceBadgeStatusJsonSchema = {
  type: 'string',
  enum: ['active', 'revoked'],
} as const;

const marketplaceBadgeSensitivityJsonSchema = {
  type: 'string',
  enum: ['standard', 'security_sensitive'],
} as const;

const marketplaceBadgeEnvironmentLabelJsonSchema = {
  type: 'string',
  enum: ['Local', 'Development', 'UAT', 'Production'],
} as const;

export const adminMarketplaceBadgeJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'listingId',
    'badgeKey',
    'label',
    'environment',
    'evidenceSummary',
    'status',
    'grantedByUserId',
    'revokedByUserId',
    'grantedAt',
    'revokedAt',
    'updatedAt',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    listingId: { type: 'string', format: 'uuid' },
    badgeKey: marketplaceBadgeKeyJsonSchema,
    label: { type: 'string', minLength: 1, maxLength: 120 },
    environment: pineEnvironmentJsonSchema,
    evidenceSummary: { type: 'string', minLength: 1, maxLength: 500 },
    status: marketplaceBadgeStatusJsonSchema,
    grantedByUserId: { type: 'string', format: 'uuid' },
    revokedByUserId: { anyOf: [{ type: 'string', format: 'uuid' }, { type: 'null' }] },
    grantedAt: optionalDateTimeJsonSchema,
    revokedAt: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
    updatedAt: optionalDateTimeJsonSchema,
  },
} as const;

export const adminMarketplaceBadgeCatalogEntryJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'key',
    'label',
    'description',
    'sensitivity',
    'eligibleListingStatuses',
    'allowedEnvironments',
  ],
  properties: {
    key: marketplaceBadgeKeyJsonSchema,
    label: { type: 'string', minLength: 1, maxLength: 120 },
    description: { type: 'string', minLength: 1, maxLength: 500 },
    sensitivity: marketplaceBadgeSensitivityJsonSchema,
    eligibleListingStatuses: {
      type: 'array',
      items: marketplaceListingStatusJsonSchema,
    },
    allowedEnvironments: {
      type: 'array',
      items: pineEnvironmentJsonSchema,
    },
  },
} as const;

export const adminMarketplaceBadgeListResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['badges', 'catalog'],
  properties: {
    badges: { type: 'array', items: adminMarketplaceBadgeJsonSchema },
    catalog: { type: 'array', items: adminMarketplaceBadgeCatalogEntryJsonSchema },
  },
} as const;

export const adminMarketplaceBadgeMutationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['badge'],
  properties: {
    badge: adminMarketplaceBadgeJsonSchema,
  },
} as const;

const organizationMarketplacePolicyRuleListJsonSchema = {
  type: 'array',
  maxItems: 100,
  items: organizationMarketplacePolicySlugJsonSchema,
} as const;

const organizationMarketplacePolicyMcpServerRefListJsonSchema = {
  type: 'array',
  maxItems: 100,
  items: organizationMarketplacePolicyMcpServerRefJsonSchema,
} as const;

const organizationMarketplacePolicyRiskClassListJsonSchema = {
  type: 'array',
  maxItems: 4,
  items: organizationMarketplacePolicyRiskClassJsonSchema,
} as const;

const organizationMarketplacePolicyRulesJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['defaultListingAvailability'],
  properties: {
    defaultListingAvailability: { type: 'string', enum: ['allow', 'block'] },
    allowedCategorySlugs: organizationMarketplacePolicyRuleListJsonSchema,
    blockedCategorySlugs: organizationMarketplacePolicyRuleListJsonSchema,
    allowedProviderSlugs: organizationMarketplacePolicyRuleListJsonSchema,
    blockedProviderSlugs: organizationMarketplacePolicyRuleListJsonSchema,
    allowedMcpServerRefs: organizationMarketplacePolicyMcpServerRefListJsonSchema,
    blockedMcpServerRefs: organizationMarketplacePolicyMcpServerRefListJsonSchema,
    allowedRiskClasses: organizationMarketplacePolicyRiskClassListJsonSchema,
    blockedRiskClasses: organizationMarketplacePolicyRiskClassListJsonSchema,
    safeSummary: { type: 'string', minLength: 1, maxLength: 500 },
  },
} as const;

const organizationMarketplacePolicyOrganizationJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'slug', 'displayName', 'status'],
  properties: {
    id: { type: 'string', format: 'uuid' },
    slug: organizationMarketplacePolicySlugJsonSchema,
    displayName: { type: 'string', minLength: 1, maxLength: 160 },
    status: { type: 'string', enum: ['active', 'disabled'] },
  },
} as const;

const organizationMarketplacePolicyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'organizationId',
    'environment',
    'status',
    'templateKey',
    'defaultListingAvailability',
    'allowedCategorySlugs',
    'blockedCategorySlugs',
    'allowedProviderSlugs',
    'blockedProviderSlugs',
    'allowedMcpServerRefs',
    'blockedMcpServerRefs',
    'allowedRiskClasses',
    'blockedRiskClasses',
    'safeSummary',
    'createdAt',
    'updatedAt',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    organizationId: { type: 'string', format: 'uuid' },
    environment: pineEnvironmentJsonSchema,
    status: { type: 'string', enum: ['active', 'inactive'] },
    templateKey: {
      anyOf: [organizationMarketplacePolicyTemplateKeyJsonSchema, { type: 'null' }],
    },
    defaultListingAvailability: { type: 'string', enum: ['allow', 'block'] },
    allowedCategorySlugs: organizationMarketplacePolicyRuleListJsonSchema,
    blockedCategorySlugs: organizationMarketplacePolicyRuleListJsonSchema,
    allowedProviderSlugs: organizationMarketplacePolicyRuleListJsonSchema,
    blockedProviderSlugs: organizationMarketplacePolicyRuleListJsonSchema,
    allowedMcpServerRefs: organizationMarketplacePolicyMcpServerRefListJsonSchema,
    blockedMcpServerRefs: organizationMarketplacePolicyMcpServerRefListJsonSchema,
    allowedRiskClasses: organizationMarketplacePolicyRiskClassListJsonSchema,
    blockedRiskClasses: organizationMarketplacePolicyRiskClassListJsonSchema,
    safeSummary: { anyOf: [{ type: 'string', minLength: 1, maxLength: 500 }, { type: 'null' }] },
    createdAt: optionalDateTimeJsonSchema,
    updatedAt: optionalDateTimeJsonSchema,
  },
} as const;

const organizationMarketplacePolicyTemplateJsonSchema = {
  ...organizationMarketplacePolicyRulesJsonSchema,
  required: [
    'key',
    'name',
    'summary',
    'defaultListingAvailability',
  ],
  properties: {
    key: organizationMarketplacePolicyTemplateKeyJsonSchema,
    name: { type: 'string', minLength: 1, maxLength: 120 },
    summary: { type: 'string', minLength: 1, maxLength: 500 },
    status: { type: 'string', enum: ['active', 'inactive', 'disabled'] },
    ...organizationMarketplacePolicyRulesJsonSchema.properties,
  },
} as const;

export const organizationMarketplacePolicyTemplatesResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['templates'],
  properties: {
    templates: {
      type: 'array',
      items: organizationMarketplacePolicyTemplateJsonSchema,
    },
  },
} as const;

export const organizationMarketplacePolicyResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['organization', 'environment', 'policy'],
  properties: {
    organization: organizationMarketplacePolicyOrganizationJsonSchema,
    environment: pineEnvironmentJsonSchema,
    policy: {
      anyOf: [organizationMarketplacePolicyJsonSchema, { type: 'null' }],
    },
  },
} as const;

export const organizationMarketplacePolicyMutationResponseJsonSchema = {
  ...organizationMarketplacePolicyResponseJsonSchema,
  required: [
    ...organizationMarketplacePolicyResponseJsonSchema.required,
    'updateSummary',
  ],
  properties: {
    ...organizationMarketplacePolicyResponseJsonSchema.properties,
    updateSummary: {
      type: 'object',
      additionalProperties: false,
      required: ['status'],
      properties: {
        status: { type: 'string', enum: ['updated'] },
      },
    },
  },
} as const;

export const organizationMarketplacePolicyUpdateBodyJsonSchema =
  organizationMarketplacePolicyRulesJsonSchema;

export const organizationMarketplacePolicyTemplateApplyBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['templateKey'],
  properties: {
    templateKey: organizationMarketplacePolicyTemplateKeyJsonSchema,
  },
} as const;

export const organizationMarketplacePolicyForbiddenResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['error', 'message', 'reason'],
  properties: {
    error: { type: 'string', const: 'organization_marketplace_policy_forbidden' },
    message: { type: 'string' },
    reason: { type: 'string' },
  },
} as const;

const developerMarketplaceBadgeStatusJsonSchema = {
  type: 'string',
  enum: ['active', 'missing', 'blocked'],
} as const;

const developerMarketplaceBadgeBlockedReasonJsonSchema = {
  anyOf: [
    {
      type: 'string',
      enum: ['listing_status_not_eligible', 'environment_not_eligible'],
    },
    { type: 'null' },
  ],
} as const;

export const developerMarketplaceBadgeJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'badgeKey',
    'label',
    'description',
    'environment',
    'environmentLabel',
    'status',
    'evidenceSummary',
    'grantedAt',
    'guidance',
    'blockedReason',
  ],
  properties: {
    badgeKey: marketplaceBadgeKeyJsonSchema,
    label: { type: 'string', minLength: 1, maxLength: 120 },
    description: { type: 'string', minLength: 1, maxLength: 500 },
    environment: pineEnvironmentJsonSchema,
    environmentLabel: marketplaceBadgeEnvironmentLabelJsonSchema,
    status: developerMarketplaceBadgeStatusJsonSchema,
    evidenceSummary: { anyOf: [{ type: 'string', minLength: 1, maxLength: 500 }, { type: 'null' }] },
    grantedAt: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
    guidance: { type: 'string', minLength: 1, maxLength: 500 },
    blockedReason: developerMarketplaceBadgeBlockedReasonJsonSchema,
  },
} as const;

export const developerMarketplaceBadgeCatalogEntryJsonSchema = {
  ...adminMarketplaceBadgeCatalogEntryJsonSchema,
} as const;

export const developerMarketplaceBadgeListResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['badges', 'catalog'],
  properties: {
    badges: { type: 'array', items: developerMarketplaceBadgeJsonSchema },
    catalog: { type: 'array', items: developerMarketplaceBadgeCatalogEntryJsonSchema },
  },
} as const;

const nullableUriJsonSchema = {
  anyOf: [{ type: 'string', format: 'uri', maxLength: 2048 }, { type: 'null' }],
} as const;

const nullableAssetRefJsonSchema = {
  anyOf: [{ type: 'string', minLength: 1, maxLength: 240 }, { type: 'null' }],
} as const;

export const developerMarketplaceListingJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'providerId',
    'providerSlug',
    'providerDisplayName',
    'mcpServerId',
    'mcpServerSlug',
    'mcpServerDisplayName',
    'status',
    'title',
    'slug',
    'shortDescription',
    'longDescription',
    'categorySlugs',
    'tags',
    'targetEnvironments',
    'documentationUrl',
    'supportUrl',
    'termsUrl',
    'privacyUrl',
    'logoAssetRef',
    'screenshotAssetRefs',
    'securityReviewRequired',
    'createdByUserId',
    'updatedByUserId',
    'submittedByUserId',
    'reviewedByUserId',
    'publishedByUserId',
    'unpublishedByUserId',
    'reviewSummary',
    'changeRequestSummary',
    'createdAt',
    'updatedAt',
    'submittedAt',
    'reviewedAt',
    'publishedAt',
    'unpublishedAt',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    providerId: { type: 'string', format: 'uuid' },
    providerSlug: { type: 'string', minLength: 1, maxLength: 128 },
    providerDisplayName: { type: 'string', minLength: 1, maxLength: 240 },
    mcpServerId: { type: 'string', format: 'uuid' },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 128 },
    mcpServerDisplayName: { type: 'string', minLength: 1, maxLength: 240 },
    status: marketplaceListingStatusJsonSchema,
    title: { type: 'string', minLength: 1, maxLength: 240 },
    slug: { type: 'string', minLength: 1, maxLength: 128 },
    shortDescription: { type: 'string', minLength: 1, maxLength: 500 },
    longDescription: { type: 'string', minLength: 1, maxLength: 4000 },
    categorySlugs: {
      type: 'array',
      minItems: 1,
      maxItems: 12,
      items: { type: 'string', minLength: 1, maxLength: 128 },
    },
    tags: {
      type: 'array',
      maxItems: 24,
      items: { type: 'string', minLength: 1, maxLength: 128 },
    },
    targetEnvironments: {
      type: 'array',
      minItems: 1,
      maxItems: 4,
      items: pineEnvironmentJsonSchema,
    },
    documentationUrl: nullableUriJsonSchema,
    supportUrl: nullableUriJsonSchema,
    termsUrl: nullableUriJsonSchema,
    privacyUrl: nullableUriJsonSchema,
    logoAssetRef: nullableAssetRefJsonSchema,
    screenshotAssetRefs: {
      type: 'array',
      maxItems: 12,
      items: { type: 'string', minLength: 1, maxLength: 240 },
    },
    securityReviewRequired: { type: 'boolean' },
    createdByUserId: { type: 'string', format: 'uuid' },
    updatedByUserId: nullableSafeStringJsonSchema,
    submittedByUserId: nullableSafeStringJsonSchema,
    reviewedByUserId: nullableSafeStringJsonSchema,
    publishedByUserId: nullableSafeStringJsonSchema,
    unpublishedByUserId: nullableSafeStringJsonSchema,
    reviewSummary: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
    changeRequestSummary: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
    createdAt: optionalDateTimeJsonSchema,
    updatedAt: optionalDateTimeJsonSchema,
    submittedAt: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
    reviewedAt: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
    publishedAt: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
    unpublishedAt: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
  },
} as const;

export const developerMarketplaceListingsResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['listings'],
  properties: {
    listings: {
      type: 'array',
      items: developerMarketplaceListingJsonSchema,
    },
  },
} as const;

export const developerMarketplaceListingMutationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['listing'],
  properties: {
    listing: developerMarketplaceListingJsonSchema,
  },
} as const;

const providerAnalyticsMaskedProviderIdJsonSchema = {
  type: 'string',
  pattern: '^provider_[a-f0-9]{12}$',
} as const;

const providerAnalyticsWindowJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['from', 'to', 'bucket', 'retentionDays'],
  properties: {
    from: optionalDateTimeJsonSchema,
    to: optionalDateTimeJsonSchema,
    bucket: { type: 'string', enum: ['hour', 'day'] },
    retentionDays: { type: 'integer', minimum: 1, maximum: 366 },
  },
} as const;

const providerAnalyticsFreshnessJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['lastEventAt', 'stalenessSeconds'],
  properties: {
    lastEventAt: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
    stalenessSeconds: { type: 'integer', minimum: 0 },
  },
} as const;

const providerAnalyticsPrivacyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['smallCountThreshold', 'suppressed'],
  properties: {
    smallCountThreshold: { type: 'integer', minimum: 0, maximum: 20 },
    suppressed: { type: 'boolean' },
  },
} as const;

const providerAnalyticsProviderJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'slug', 'displayName'],
  properties: {
    id: providerAnalyticsMaskedProviderIdJsonSchema,
    slug: marketplaceSlugJsonSchema,
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
  },
} as const;

const providerAnalyticsCountProperties = {
  toolCallCount: { type: 'integer', minimum: 0 },
  allowedCount: { type: 'integer', minimum: 0 },
  deniedCount: { type: 'integer', minimum: 0 },
  errorCount: { type: 'integer', minimum: 0 },
  confirmationRequiredCount: { type: 'integer', minimum: 0 },
  reconnectRequiredCount: { type: 'integer', minimum: 0 },
  listingViewCount: { type: 'integer', minimum: 0 },
  connectStartCount: { type: 'integer', minimum: 0 },
} as const;

const providerAnalyticsTotalsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'toolCallCount',
    'allowedCount',
    'deniedCount',
    'errorCount',
    'confirmationRequiredCount',
    'reconnectRequiredCount',
    'listingViewCount',
    'connectStartCount',
    'validationPassCount',
    'validationFailCount',
  ],
  properties: {
    ...providerAnalyticsCountProperties,
    validationPassCount: { type: 'integer', minimum: 0 },
    validationFailCount: { type: 'integer', minimum: 0 },
    suppressed: { type: 'boolean' },
  },
} as const;

const providerAnalyticsLatencyBandsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['under250Ms', 'under1000Ms', 'under5000Ms', 'over5000Ms', 'unknown'],
  properties: {
    under250Ms: { type: 'integer', minimum: 0 },
    under1000Ms: { type: 'integer', minimum: 0 },
    under5000Ms: { type: 'integer', minimum: 0 },
    over5000Ms: { type: 'integer', minimum: 0 },
    unknown: { type: 'integer', minimum: 0 },
    suppressed: { type: 'boolean' },
  },
} as const;

const providerAnalyticsDenialReasonJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['category', 'count', 'suppressed'],
  properties: {
    category: {
      type: 'string',
      enum: [
        'confirmation_required',
        'permission_denied',
        'policy_denied',
        'provider_unavailable',
        'rate_limited',
        'reconnect_required',
        'runtime_safety_blocked',
        'not_found_or_disabled',
        'unknown',
      ],
    },
    count: { type: 'integer', minimum: 0 },
    suppressed: { type: 'boolean' },
  },
} as const;

const providerAnalyticsBucketJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'start',
    'end',
    'toolCallCount',
    'allowedCount',
    'deniedCount',
    'errorCount',
    'confirmationRequiredCount',
    'reconnectRequiredCount',
    'listingViewCount',
    'connectStartCount',
    'suppressed',
  ],
  properties: {
    start: optionalDateTimeJsonSchema,
    end: optionalDateTimeJsonSchema,
    ...providerAnalyticsCountProperties,
    suppressed: { type: 'boolean' },
  },
} as const;

const providerAnalyticsValidationHealthJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['latestStatus', 'passedCount', 'failedCount', 'suppressed', 'lastRunAt'],
  properties: {
    latestStatus: {
      type: 'string',
      enum: ['passed', 'failed', 'running', 'pending', 'not_run', 'unknown'],
    },
    passedCount: { type: 'integer', minimum: 0 },
    failedCount: { type: 'integer', minimum: 0 },
    suppressed: { type: 'boolean' },
    lastRunAt: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
  },
} as const;

export const providerAnalyticsSummaryResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'provider',
    'environment',
    'window',
    'generatedAt',
    'freshness',
    'privacy',
    'totals',
    'latencyBands',
    'denialReasons',
    'buckets',
    'validationHealth',
  ],
  properties: {
    provider: providerAnalyticsProviderJsonSchema,
    environment: pineEnvironmentJsonSchema,
    window: providerAnalyticsWindowJsonSchema,
    generatedAt: optionalDateTimeJsonSchema,
    freshness: providerAnalyticsFreshnessJsonSchema,
    privacy: providerAnalyticsPrivacyJsonSchema,
    totals: providerAnalyticsTotalsJsonSchema,
    latencyBands: providerAnalyticsLatencyBandsJsonSchema,
    denialReasons: {
      type: 'array',
      maxItems: 100,
      items: providerAnalyticsDenialReasonJsonSchema,
    },
    buckets: {
      type: 'array',
      maxItems: 744,
      items: providerAnalyticsBucketJsonSchema,
    },
    validationHealth: providerAnalyticsValidationHealthJsonSchema,
  },
} as const;

export const providerAnalyticsReportResponseJsonSchema = {
  ...providerAnalyticsSummaryResponseJsonSchema,
  required: [...providerAnalyticsSummaryResponseJsonSchema.required, 'report'],
  properties: {
    ...providerAnalyticsSummaryResponseJsonSchema.properties,
    report: {
      type: 'object',
      additionalProperties: false,
      required: [
        'kind',
        'format',
        'generatedBy',
        'containsUserLevelData',
        'containsRawPayloads',
        'containsSecrets',
      ],
      properties: {
        kind: { type: 'string', const: 'provider_analytics_summary' },
        format: { type: 'string', const: 'json' },
        generatedBy: { type: 'string', const: 'provider_developer' },
        containsUserLevelData: { type: 'boolean', const: false },
        containsRawPayloads: { type: 'boolean', const: false },
        containsSecrets: { type: 'boolean', const: false },
      },
    },
  },
} as const;

export const providerAnalyticsExportDisabledResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['error', 'message', 'reason'],
  properties: {
    error: { type: 'string', const: 'developer_provider_analytics_export_disabled' },
    message: {
      type: 'string',
      const: 'Provider analytics report export is disabled for this environment.',
    },
    reason: { type: 'string', const: 'provider_analytics_export_disabled' },
  },
} as const;

export const providerAnalyticsReportForbiddenResponseJsonSchema = {
  anyOf: [providerAnalyticsExportDisabledResponseJsonSchema, errorResponseSchema],
} as const;

const adminCommercialPlanKeyJsonSchema = {
  type: 'string',
  enum: ['sandbox', 'pilot', 'growth', 'enterprise'],
} as const;

const adminCommercialStatusJsonSchema = {
  type: 'string',
  enum: ['not_configured', 'evaluation', 'active', 'suspended', 'retired'],
} as const;

const adminCommercialBillingReferenceJsonSchema = {
  anyOf: [
    {
      type: 'string',
      minLength: 1,
      maxLength: 128,
      pattern: '^[a-z0-9]+(?:[._:-][a-z0-9]+)*$',
    },
    { type: 'null' },
  ],
} as const;

const adminCommercialReportKindJsonSchema = {
  type: 'string',
  const: 'provider_usage_summary',
} as const;

export const adminCommercialProviderParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerId'],
  properties: {
    providerId: { type: 'string', format: 'uuid' },
  },
} as const;

export const adminCommercialReportParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['reportId'],
  properties: {
    reportId: { type: 'string', format: 'uuid' },
  },
} as const;

export const adminCommercialProfileQueryJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['environment'],
  properties: {
    environment: pineEnvironmentJsonSchema,
  },
} as const;

export const adminCommercialProfileListQueryJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['environment'],
  properties: {
    environment: pineEnvironmentJsonSchema,
    status: adminCommercialStatusJsonSchema,
    limit: positiveBoundedLimitQueryJsonSchema,
    offset: boundedOffsetQueryJsonSchema,
  },
} as const;

export const adminCommercialProfileUpsertBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['environment', 'planKey', 'commercialStatus', 'effectiveFrom'],
  properties: {
    environment: pineEnvironmentJsonSchema,
    planKey: adminCommercialPlanKeyJsonSchema,
    commercialStatus: adminCommercialStatusJsonSchema,
    billingAccountRef: adminCommercialBillingReferenceJsonSchema,
    billingContactRef: adminCommercialBillingReferenceJsonSchema,
    effectiveFrom: optionalDateTimeJsonSchema,
    effectiveUntil: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
    safeNotes: { anyOf: [{ type: 'string', minLength: 1, maxLength: 500 }, { type: 'null' }] },
  },
} as const;

export const adminCommercialUsageReportGenerateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['environment', 'periodStart', 'periodEnd'],
  properties: {
    environment: pineEnvironmentJsonSchema,
    periodStart: optionalDateTimeJsonSchema,
    periodEnd: optionalDateTimeJsonSchema,
    reportKind: adminCommercialReportKindJsonSchema,
    format: { type: 'string', const: 'json' },
    bucket: { type: 'string', enum: ['hour', 'day'] },
  },
} as const;

const adminCommercialProfileJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'providerId',
    'environment',
    'planKey',
    'commercialStatus',
    'billingAccountRef',
    'billingContactRef',
    'effectiveFrom',
    'effectiveUntil',
    'safeNotes',
    'createdAt',
    'updatedAt',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    providerId: { type: 'string', format: 'uuid' },
    environment: pineEnvironmentJsonSchema,
    planKey: adminCommercialPlanKeyJsonSchema,
    commercialStatus: adminCommercialStatusJsonSchema,
    billingAccountRef: adminCommercialBillingReferenceJsonSchema,
    billingContactRef: adminCommercialBillingReferenceJsonSchema,
    effectiveFrom: optionalDateTimeJsonSchema,
    effectiveUntil: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
    safeNotes: { anyOf: [{ type: 'string', minLength: 1, maxLength: 500 }, { type: 'null' }] },
    createdAt: optionalDateTimeJsonSchema,
    updatedAt: optionalDateTimeJsonSchema,
  },
} as const;

export const adminCommercialProfileResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['profile'],
  properties: {
    profile: adminCommercialProfileJsonSchema,
  },
} as const;

export const adminCommercialProfileListResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['profiles'],
  properties: {
    profiles: {
      type: 'array',
      maxItems: 100,
      items: adminCommercialProfileJsonSchema,
    },
  },
} as const;

const adminCommercialReportArtifactJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'containsUserLevelData',
    'containsRawPayloads',
    'containsSecrets',
    'containsPaymentCredentials',
    'totals',
  ],
  properties: {
    containsUserLevelData: { type: 'boolean', const: false },
    containsRawPayloads: { type: 'boolean', const: false },
    containsSecrets: { type: 'boolean', const: false },
    containsPaymentCredentials: { type: 'boolean', const: false },
    provider: providerAnalyticsProviderJsonSchema,
    environment: pineEnvironmentJsonSchema,
    generatedAt: optionalDateTimeJsonSchema,
    window: providerAnalyticsWindowJsonSchema,
    privacy: providerAnalyticsPrivacyJsonSchema,
    freshness: providerAnalyticsFreshnessJsonSchema,
    totals: providerAnalyticsTotalsJsonSchema,
    latencyBands: providerAnalyticsLatencyBandsJsonSchema,
    denialReasons: {
      type: 'array',
      maxItems: 20,
      items: providerAnalyticsDenialReasonJsonSchema,
    },
    buckets: {
      type: 'array',
      maxItems: 100,
      items: providerAnalyticsBucketJsonSchema,
    },
    validationHealth: providerAnalyticsValidationHealthJsonSchema,
  },
} as const;

const adminCommercialUsageReportJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'providerId',
    'environment',
    'periodStart',
    'periodEnd',
    'reportKind',
    'format',
    'artifact',
    'generatedAt',
    'createdAt',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    providerId: { type: 'string', format: 'uuid' },
    environment: pineEnvironmentJsonSchema,
    periodStart: optionalDateTimeJsonSchema,
    periodEnd: optionalDateTimeJsonSchema,
    reportKind: adminCommercialReportKindJsonSchema,
    format: { type: 'string', const: 'json' },
    artifact: adminCommercialReportArtifactJsonSchema,
    generatedAt: optionalDateTimeJsonSchema,
    createdAt: optionalDateTimeJsonSchema,
  },
} as const;

export const adminCommercialUsageReportResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['report'],
  properties: {
    report: adminCommercialUsageReportJsonSchema,
  },
} as const;

const userMarketplaceAvailabilityJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'reason'],
  properties: {
    status: {
      type: 'string',
      enum: ['available', 'temporarily_unavailable', 'blocked_by_policy'],
    },
    reason: {
      type: 'string',
      enum: [
        'active_endpoint_available',
        'no_active_endpoint_for_environment',
        'no_visible_tools_for_environment',
        'runtime_safety_blocked',
        'organization_policy_blocked',
      ],
    },
  },
} as const;

const userMarketplaceBadgeJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['key', 'label', 'environment', 'environmentLabel', 'summary', 'grantedAt'],
  properties: {
    key: marketplaceBadgeKeyJsonSchema,
    label: { type: 'string', minLength: 1, maxLength: 120 },
    environment: pineEnvironmentJsonSchema,
    environmentLabel: marketplaceBadgeEnvironmentLabelJsonSchema,
    summary: { type: 'string', minLength: 1, maxLength: 500 },
    grantedAt: optionalDateTimeJsonSchema,
  },
} as const;

const userMarketplaceCommonListingProperties = {
  listingId: { type: 'string', format: 'uuid' },
  listingSlug: { type: 'string', minLength: 1, maxLength: 128 },
  providerSlug: { type: 'string', minLength: 1, maxLength: 128 },
  providerDisplayName: { type: 'string', minLength: 1, maxLength: 240 },
  mcpServerSlug: { type: 'string', minLength: 1, maxLength: 128 },
  mcpServerDisplayName: { type: 'string', minLength: 1, maxLength: 240 },
  title: { type: 'string', minLength: 1, maxLength: 240 },
  shortDescription: { type: 'string', minLength: 1, maxLength: 500 },
  categorySlugs: {
    type: 'array',
    items: { type: 'string', minLength: 1, maxLength: 128 },
  },
  tags: {
    type: 'array',
    items: { type: 'string', minLength: 1, maxLength: 128 },
  },
  targetEnvironments: {
    type: 'array',
    items: pineEnvironmentJsonSchema,
  },
  logoAssetRef: nullableAssetRefJsonSchema,
  availability: userMarketplaceAvailabilityJsonSchema,
  badges: {
    type: 'array',
    items: userMarketplaceBadgeJsonSchema,
  },
  visibleToolCount: { type: 'integer', minimum: 0 },
  connectorHref: { type: 'string', minLength: 1, maxLength: 260 },
  connectHref: { type: 'string', minLength: 1, maxLength: 260 },
  permissionsHref: { type: 'string', minLength: 1, maxLength: 260 },
} as const;

export const userMarketplaceListItemJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'listingId',
    'listingSlug',
    'providerSlug',
    'providerDisplayName',
    'mcpServerSlug',
    'mcpServerDisplayName',
    'title',
    'shortDescription',
    'categorySlugs',
    'tags',
    'targetEnvironments',
    'logoAssetRef',
    'availability',
    'badges',
    'visibleToolCount',
    'connectorHref',
    'connectHref',
    'permissionsHref',
  ],
  properties: userMarketplaceCommonListingProperties,
} as const;

export const userMarketplaceDetailJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'listingId',
    'listingSlug',
    'providerSlug',
    'providerDisplayName',
    'mcpServerSlug',
    'mcpServerDisplayName',
    'title',
    'shortDescription',
    'categorySlugs',
    'tags',
    'targetEnvironments',
    'logoAssetRef',
    'availability',
    'badges',
    'connectorHref',
    'connectHref',
    'permissionsHref',
    'longDescription',
    'documentationUrl',
    'supportUrl',
    'termsUrl',
    'privacyUrl',
    'screenshotAssetRefs',
    'securityReviewRequired',
    'publishedAt',
    'toolSummary',
  ],
  properties: {
    ...userMarketplaceCommonListingProperties,
    longDescription: { type: 'string', minLength: 1, maxLength: 4000 },
    documentationUrl: nullableUriJsonSchema,
    supportUrl: nullableUriJsonSchema,
    termsUrl: nullableUriJsonSchema,
    privacyUrl: nullableUriJsonSchema,
    screenshotAssetRefs: {
      type: 'array',
      maxItems: 12,
      items: { type: 'string', minLength: 1, maxLength: 240 },
    },
    securityReviewRequired: { type: 'boolean' },
    publishedAt: optionalDateTimeJsonSchema,
    toolSummary: {
      type: 'object',
      additionalProperties: false,
      required: ['visibleToolCount', 'highRiskToolCount'],
      properties: {
        visibleToolCount: { type: 'integer', minimum: 0 },
        highRiskToolCount: { type: 'integer', minimum: 0 },
      },
    },
  },
} as const;

export const userMarketplaceListResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['listings', 'pagination'],
  properties: {
    listings: {
      type: 'array',
      items: userMarketplaceListItemJsonSchema,
    },
    pagination: {
      type: 'object',
      additionalProperties: false,
      required: ['limit', 'offset', 'totalVisible', 'hasMore'],
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 100 },
        offset: { type: 'integer', minimum: 0, maximum: 10000 },
        totalVisible: { type: 'integer', minimum: 0 },
        hasMore: { type: 'boolean' },
      },
    },
  },
} as const;

export const userMarketplaceDetailResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['listing'],
  properties: {
    listing: userMarketplaceDetailJsonSchema,
  },
} as const;

export const userMarketplaceListQueryJsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    environment: pineEnvironmentJsonSchema,
    query: { type: 'string', minLength: 1, maxLength: 120 },
    categorySlug: { ...marketplaceSlugJsonSchema, maxLength: 128 },
    tag: { ...marketplaceSlugJsonSchema, maxLength: 128 },
    providerSlug: { ...marketplaceSlugJsonSchema, maxLength: 128 },
    limit: positiveBoundedLimitQueryJsonSchema,
    offset: boundedOffsetQueryJsonSchema,
  },
} as const;

export const userMarketplaceDetailParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerSlug', 'mcpServerSlug'],
  properties: {
    providerSlug: marketplaceSlugJsonSchema,
    mcpServerSlug: marketplaceSlugJsonSchema,
  },
} as const;

const submissionReviewResourceTypeJsonSchema = {
  type: 'string',
  enum: ['provider_submission', 'mcp_server_submission'],
} as const;

const submissionReviewDecisionJsonSchema = {
  type: 'string',
  enum: ['allow', 'deny', 'none'],
} as const;

const submissionReviewVisibilityJsonSchema = {
  type: 'string',
  enum: ['internal', 'developer_visible'],
} as const;

const submissionReviewStandardChecklistStatusJsonSchema = {
  type: 'string',
  enum: ['not_required', 'required', 'passed', 'blocked'],
} as const;

const submissionReviewValidationChecklistStatusJsonSchema = {
  type: 'string',
  enum: ['not_required', 'required', 'passed', 'blocked', 'overridden'],
} as const;

export const submissionReviewEventJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'resourceType',
    'resourceId',
    'providerId',
    'actorUserId',
    'eventType',
    'decision',
    'visibility',
    'safeMessage',
    'safeReasonCode',
    'metadata',
    'requestId',
    'createdAt',
  ],
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 240 },
    resourceType: submissionReviewResourceTypeJsonSchema,
    resourceId: { type: 'string', minLength: 1, maxLength: 240 },
    providerId: { type: 'string', minLength: 1, maxLength: 240 },
    actorUserId: nullableSafeStringJsonSchema,
    eventType: { type: 'string', minLength: 1, maxLength: 240 },
    decision: submissionReviewDecisionJsonSchema,
    visibility: submissionReviewVisibilityJsonSchema,
    safeMessage: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
    safeReasonCode: nullableSafeStringJsonSchema,
    metadata: { type: 'object', additionalProperties: true },
    requestId: { type: 'string', minLength: 1, maxLength: 128 },
    createdAt: optionalDateTimeJsonSchema,
  },
} as const;

export const submissionReviewChecklistJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'resourceType',
    'resourceId',
    'providerId',
    'securityReviewStatus',
    'validationReviewStatus',
    'toolPreviewReviewStatus',
    'riskReviewStatus',
    'productionGateStatus',
    'safeSummary',
    'updatedByUserId',
    'createdAt',
    'updatedAt',
  ],
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 240 },
    resourceType: submissionReviewResourceTypeJsonSchema,
    resourceId: { type: 'string', minLength: 1, maxLength: 240 },
    providerId: { type: 'string', minLength: 1, maxLength: 240 },
    securityReviewStatus: submissionReviewStandardChecklistStatusJsonSchema,
    validationReviewStatus: submissionReviewValidationChecklistStatusJsonSchema,
    toolPreviewReviewStatus: submissionReviewStandardChecklistStatusJsonSchema,
    riskReviewStatus: submissionReviewStandardChecklistStatusJsonSchema,
    productionGateStatus: submissionReviewStandardChecklistStatusJsonSchema,
    safeSummary: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
    updatedByUserId: nullableSafeStringJsonSchema,
    createdAt: optionalDateTimeJsonSchema,
    updatedAt: optionalDateTimeJsonSchema,
  },
} as const;

export const submissionReviewQueueItemJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'resourceType',
    'resourceId',
    'providerId',
    'providerSlug',
    'title',
    'status',
    'riskSummary',
    'validationStatus',
    'toolPreviewStatus',
    'securityReviewStatus',
    'lastActivityAt',
  ],
  properties: {
    resourceType: submissionReviewResourceTypeJsonSchema,
    resourceId: { type: 'string', minLength: 1, maxLength: 240 },
    providerId: { type: 'string', minLength: 1, maxLength: 240 },
    providerSlug: { type: 'string', minLength: 1, maxLength: 240 },
    title: { type: 'string', minLength: 1, maxLength: 240 },
    status: { type: 'string', minLength: 1, maxLength: 80 },
    riskSummary: { type: 'string', minLength: 1, maxLength: 240 },
    validationStatus: { type: 'string', minLength: 1, maxLength: 80 },
    toolPreviewStatus: { type: 'string', minLength: 1, maxLength: 80 },
    securityReviewStatus: { type: 'string', minLength: 1, maxLength: 80 },
    lastActivityAt: optionalDateTimeJsonSchema,
  },
} as const;

export const submissionReviewQueueResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['reviews'],
  properties: {
    reviews: {
      type: 'array',
      items: submissionReviewQueueItemJsonSchema,
    },
  },
} as const;

export const submissionReviewDetailResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['review'],
  properties: {
    review: {
      type: 'object',
      additionalProperties: false,
      required: ['item', 'checklist', 'validationSummary', 'toolPreviewSummary', 'events'],
      properties: {
        item: submissionReviewQueueItemJsonSchema,
        checklist: {
          anyOf: [submissionReviewChecklistJsonSchema, { type: 'null' }],
        },
        validationSummary: {
          type: 'object',
          additionalProperties: false,
          required: ['status'],
          properties: {
            status: { type: 'string', minLength: 1, maxLength: 80 },
          },
        },
        toolPreviewSummary: {
          type: 'object',
          additionalProperties: false,
          required: ['status'],
          properties: {
            status: { type: 'string', minLength: 1, maxLength: 80 },
          },
        },
        events: {
          type: 'array',
          items: submissionReviewEventJsonSchema,
        },
      },
    },
  },
} as const;

export const submissionReviewCommentBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['visibility', 'message'],
  properties: {
    visibility: submissionReviewVisibilityJsonSchema,
    message: { type: 'string', minLength: 1, maxLength: 2000 },
  },
} as const;

export const submissionReviewChecklistPatchBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    securityReviewStatus: submissionReviewStandardChecklistStatusJsonSchema,
    validationReviewStatus: submissionReviewValidationChecklistStatusJsonSchema,
    toolPreviewReviewStatus: submissionReviewStandardChecklistStatusJsonSchema,
    riskReviewStatus: submissionReviewStandardChecklistStatusJsonSchema,
    productionGateStatus: submissionReviewStandardChecklistStatusJsonSchema,
    safeSummary: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
  },
} as const;

export const submissionReviewDecisionBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['decision'],
  properties: {
    decision: { type: 'string', enum: ['approve', 'reject', 'request_changes'] },
    message: { type: 'string', minLength: 1, maxLength: 2000 },
  },
} as const;

export const adminRuntimeSafetyKillSwitchJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'scope',
    'environment',
    'providerSlug',
    'mcpServerSlug',
    'endpointId',
    'toolWireName',
    'active',
    'deactivatedAt',
  ],
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 240 },
    scope: runtimeSafetyKillSwitchScopeJsonSchema,
    environment: pineEnvironmentJsonSchema,
    providerSlug: { type: 'string', minLength: 1, maxLength: 240 },
    mcpServerSlug: nullableSafeStringJsonSchema,
    endpointId: nullableSafeStringJsonSchema,
    toolWireName: nullableSafeStringJsonSchema,
    active: { type: 'boolean' },
    createdAt: optionalDateTimeJsonSchema,
    deactivatedAt: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
  },
} as const;

export const adminRuntimeSafetyRateLimitPolicyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'environment',
    'riskClass',
    'scopeKind',
    'providerSlug',
    'mcpServerSlug',
    'endpointId',
    'toolWireName',
    'limit',
    'windowSeconds',
    'active',
  ],
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 240 },
    environment: pineEnvironmentJsonSchema,
    riskClass: runtimeSafetyRiskClassJsonSchema,
    scopeKind: runtimeSafetyRateLimitScopeKindJsonSchema,
    providerSlug: nullableSafeStringJsonSchema,
    mcpServerSlug: nullableSafeStringJsonSchema,
    endpointId: nullableSafeStringJsonSchema,
    toolWireName: nullableSafeStringJsonSchema,
    limit: { type: 'integer', minimum: 1 },
    windowSeconds: { type: 'integer', minimum: 1 },
    active: { type: 'boolean' },
    createdAt: optionalDateTimeJsonSchema,
    updatedAt: optionalDateTimeJsonSchema,
  },
} as const;

export const adminRuntimeSafetyControlsResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['killSwitches', 'rateLimitPolicies'],
  properties: {
    killSwitches: {
      type: 'array',
      items: adminRuntimeSafetyKillSwitchJsonSchema,
    },
    rateLimitPolicies: {
      type: 'array',
      items: adminRuntimeSafetyRateLimitPolicyJsonSchema,
    },
  },
} as const;

export const adminRuntimeSafetyKillSwitchMutationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['killSwitch'],
  properties: {
    killSwitch: adminRuntimeSafetyKillSwitchJsonSchema,
  },
} as const;

export const adminRuntimeSafetyRateLimitPolicyMutationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['rateLimitPolicy'],
  properties: {
    rateLimitPolicy: adminRuntimeSafetyRateLimitPolicyJsonSchema,
  },
} as const;

export const adminRuntimeSafetyKillSwitchCreateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['scope', 'providerSlug', 'reason'],
  properties: {
    scope: runtimeSafetyKillSwitchScopeJsonSchema,
    providerSlug: { type: 'string', minLength: 1, maxLength: 240 },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 240 },
    endpointId: { type: 'string', minLength: 1, maxLength: 240 },
    toolWireName: { type: 'string', minLength: 3, maxLength: 240 },
    reason: { type: 'string', minLength: 1, maxLength: 1000 },
    riskClass: runtimeSafetyRiskClassJsonSchema,
  },
} as const;

export const adminRuntimeSafetyRateLimitPolicyUpsertBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['riskClass', 'scopeKind', 'limit', 'windowSeconds', 'active'],
  properties: {
    policyId: { type: 'string', minLength: 1, maxLength: 240 },
    riskClass: runtimeSafetyRiskClassJsonSchema,
    scopeKind: runtimeSafetyRateLimitScopeKindJsonSchema,
    providerSlug: { type: 'string', minLength: 1, maxLength: 240 },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 240 },
    endpointId: { type: 'string', minLength: 1, maxLength: 240 },
    toolWireName: { type: 'string', minLength: 3, maxLength: 240 },
    limit: { type: 'integer', minimum: 1 },
    windowSeconds: { type: 'integer', minimum: 1 },
    active: { type: 'boolean' },
  },
} as const;

export const redirectResponseSchema = {
  'x-response-description': 'Redirect response. The response body is not used.',
  description: 'Redirect response. The response body is not used.',
} as const;

export const authSessionResponseSchema = {
  type: 'object',
  additionalProperties: true,
  required: ['authenticated'],
  properties: {
    authenticated: { type: 'boolean' },
    user: genericObjectResponseSchema,
  },
} as const;

export const currentUserDetailsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'email', 'displayName', 'roles'],
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 240 },
    email: { type: 'string', format: 'email', maxLength: 320 },
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
    roles: {
      type: 'array',
      items: { type: 'string', minLength: 1, maxLength: 80 },
    },
  },
} as const;

export const providerDeveloperMembershipJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'providerId',
    'providerSlug',
    'providerDisplayName',
    'userId',
    'userSubject',
    'userEmail',
    'displayName',
    'membershipRole',
    'status',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    providerId: { type: 'string', format: 'uuid' },
    providerSlug: { type: 'string', minLength: 1, maxLength: 240 },
    providerDisplayName: { type: 'string', minLength: 1, maxLength: 240 },
    userId: { type: 'string', format: 'uuid' },
    userSubject: { type: 'string', minLength: 1, maxLength: 240 },
    userEmail: { type: 'string', format: 'email', maxLength: 320 },
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
    membershipRole: { type: 'string', enum: ['developer', 'owner'] },
    status: { type: 'string', enum: ['active', 'inactive'] },
  },
} as const;

export const developerSessionResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['authenticated', 'user', 'capabilities', 'memberships'],
  properties: {
    authenticated: { type: 'boolean', const: true },
    user: currentUserDetailsJsonSchema,
    capabilities: {
      type: 'object',
      additionalProperties: false,
      required: ['canAccessDeveloperPortal', 'canManageProviderSubmissions', 'reason'],
      properties: {
        canAccessDeveloperPortal: { type: 'boolean' },
        canManageProviderSubmissions: { type: 'boolean', const: false },
        reason: {
          type: 'string',
          enum: [
            'active_provider_membership',
            'active_provider_membership_required',
            'provider_developer_role_required',
          ],
        },
      },
    },
    memberships: {
      type: 'array',
      items: providerDeveloperMembershipJsonSchema,
    },
  },
} as const;

export const adminProviderDeveloperMembershipJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'providerId',
    'providerSlug',
    'providerDisplayName',
    'userId',
    'userSubject',
    'userEmail',
    'displayName',
    'membershipRole',
    'status',
    'createdByUserId',
    'updatedByUserId',
    'createdAt',
    'updatedAt',
  ],
  properties: {
    ...providerDeveloperMembershipJsonSchema.properties,
    createdByUserId: nullableSafeStringJsonSchema,
    updatedByUserId: nullableSafeStringJsonSchema,
    createdAt: optionalDateTimeJsonSchema,
    updatedAt: optionalDateTimeJsonSchema,
  },
} as const;

export const adminProviderMembershipListResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['memberships'],
  properties: {
    memberships: {
      type: 'array',
      items: adminProviderDeveloperMembershipJsonSchema,
    },
  },
} as const;

export const adminProviderMembershipMutationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['membership'],
  properties: {
    membership: adminProviderDeveloperMembershipJsonSchema,
  },
} as const;

const mcpToolPreviewJsonObjectSchema = {
  type: 'object',
  additionalProperties: true,
} as const;

const mcpToolPreviewRunStatusJsonSchema = {
  type: 'string',
  enum: ['queued', 'running', 'completed', 'failed', 'blocked', 'imported'],
} as const;

const mcpToolPreviewMaskingStatusJsonSchema = {
  type: 'string',
  enum: ['clean', 'masked', 'rejected'],
} as const;

const mcpToolPreviewSuggestedRiskLevelJsonSchema = {
  anyOf: [
    { type: 'string', enum: ['low', 'medium', 'high', 'restricted', 'unknown'] },
    { type: 'null' },
  ],
} as const;

const mcpToolPreviewSuggestedDefaultPermissionJsonSchema = {
  anyOf: [{ type: 'string', enum: ['deny', 'allow_after_connection'] }, { type: 'null' }],
} as const;

export const mcpToolPreviewSuggestionResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'previewItemId',
    'suggestedDisplayName',
    'suggestedDescription',
    'suggestedCategorySlug',
    'suggestedRiskLevel',
    'suggestedDefaultPermission',
    'developerNotes',
    'updatedByUserId',
    'createdAt',
    'updatedAt',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    previewItemId: { type: 'string', format: 'uuid' },
    suggestedDisplayName: {
      anyOf: [{ type: 'string', minLength: 1, maxLength: 240 }, { type: 'null' }],
    },
    suggestedDescription: {
      anyOf: [{ type: 'string', minLength: 1, maxLength: 4000 }, { type: 'null' }],
    },
    suggestedCategorySlug: {
      anyOf: [{ type: 'string', minLength: 1, maxLength: 80 }, { type: 'null' }],
    },
    suggestedRiskLevel: mcpToolPreviewSuggestedRiskLevelJsonSchema,
    suggestedDefaultPermission: mcpToolPreviewSuggestedDefaultPermissionJsonSchema,
    developerNotes: {
      anyOf: [{ type: 'string', minLength: 1, maxLength: 4000 }, { type: 'null' }],
    },
    updatedByUserId: { type: 'string', format: 'uuid' },
    createdAt: optionalDateTimeJsonSchema,
    updatedAt: optionalDateTimeJsonSchema,
  },
} as const;

export const mcpToolPreviewItemResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'previewRunId',
    'nativeName',
    'wireName',
    'displayName',
    'description',
    'inputSchema',
    'outputSchema',
    'schemaFingerprint',
    'maskingStatus',
    'safeWarnings',
    'createdAt',
    'updatedAt',
    'suggestion',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    previewRunId: { type: 'string', format: 'uuid' },
    nativeName: { type: 'string', minLength: 1, maxLength: 240 },
    wireName: { type: 'string', minLength: 1, maxLength: 240 },
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
    description: {
      anyOf: [{ type: 'string', minLength: 1, maxLength: 4000 }, { type: 'null' }],
    },
    inputSchema: mcpToolPreviewJsonObjectSchema,
    outputSchema: mcpToolPreviewJsonObjectSchema,
    schemaFingerprint: { type: 'string', minLength: 1, maxLength: 120 },
    maskingStatus: mcpToolPreviewMaskingStatusJsonSchema,
    safeWarnings: {
      type: 'array',
      items: { type: 'string', minLength: 1, maxLength: 240 },
    },
    createdAt: optionalDateTimeJsonSchema,
    updatedAt: optionalDateTimeJsonSchema,
    suggestion: {
      anyOf: [mcpToolPreviewSuggestionResponseJsonSchema, { type: 'null' }],
    },
  },
} as const;

export const mcpToolPreviewRunResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'serverSubmissionId',
    'endpointSubmissionId',
    'validationRunId',
    'providerId',
    'requestedByUserId',
    'requestId',
    'status',
    'environment',
    'safeFailureCode',
    'safeFailureMessage',
    'toolCount',
    'createdAt',
    'updatedAt',
    'completedAt',
    'importedAt',
    'importedByUserId',
    'items',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    serverSubmissionId: { type: 'string', format: 'uuid' },
    endpointSubmissionId: { type: 'string', format: 'uuid' },
    validationRunId: { anyOf: [{ type: 'string', format: 'uuid' }, { type: 'null' }] },
    providerId: { type: 'string', format: 'uuid' },
    requestedByUserId: { anyOf: [{ type: 'string', format: 'uuid' }, { type: 'null' }] },
    requestId: { type: 'string', minLength: 1, maxLength: 240 },
    status: mcpToolPreviewRunStatusJsonSchema,
    environment: pineEnvironmentJsonSchema,
    safeFailureCode: {
      anyOf: [{ type: 'string', minLength: 1, maxLength: 240 }, { type: 'null' }],
    },
    safeFailureMessage: {
      anyOf: [{ type: 'string', minLength: 1, maxLength: 1000 }, { type: 'null' }],
    },
    toolCount: { type: 'integer', minimum: 0 },
    createdAt: optionalDateTimeJsonSchema,
    updatedAt: optionalDateTimeJsonSchema,
    completedAt: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
    importedAt: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
    importedByUserId: { anyOf: [{ type: 'string', format: 'uuid' }, { type: 'null' }] },
    items: {
      type: 'array',
      items: mcpToolPreviewItemResponseJsonSchema,
    },
  },
} as const;

export const mcpToolPreviewRunsResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['previewRuns'],
  properties: {
    previewRuns: {
      type: 'array',
      items: mcpToolPreviewRunResponseJsonSchema,
    },
  },
} as const;

export const mcpToolPreviewRunMutationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['previewRun'],
  properties: {
    previewRun: mcpToolPreviewRunResponseJsonSchema,
  },
} as const;

export const mcpToolPreviewSuggestionMutationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['suggestion'],
  properties: {
    suggestion: mcpToolPreviewSuggestionResponseJsonSchema,
  },
} as const;

const adminMcpToolSummaryResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'providerSlug',
    'mcpServerSlug',
    'name',
    'wireName',
    'displayName',
    'description',
    'inputSchema',
    'outputSchema',
    'requiredScopes',
    'riskLevel',
    'defaultPermission',
    'defaultVisibility',
    'status',
    'discoveredAt',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    providerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    name: { type: 'string', minLength: 1, maxLength: 240 },
    wireName: { type: 'string', minLength: 1, maxLength: 240 },
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
    description: {
      anyOf: [{ type: 'string', minLength: 1, maxLength: 4000 }, { type: 'null' }],
    },
    inputSchema: mcpToolPreviewJsonObjectSchema,
    outputSchema: mcpToolPreviewJsonObjectSchema,
    requiredScopes: {
      type: 'array',
      items: { type: 'string', minLength: 1, maxLength: 160 },
    },
    riskLevel: runtimeSafetyRiskClassJsonSchema,
    defaultPermission: { type: 'string', enum: ['allow_after_connection', 'ask_user', 'deny'] },
    defaultVisibility: { type: 'string', enum: ['visible', 'hidden'] },
    status: { type: 'string', enum: ['active', 'disabled', 'archived', 'draft'] },
    discoveredAt: { anyOf: [optionalDateTimeJsonSchema, { type: 'null' }] },
  },
} as const;

export const adminMcpToolPreviewImportResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['previewRun', 'tools'],
  properties: {
    previewRun: mcpToolPreviewRunResponseJsonSchema,
    tools: {
      type: 'array',
      items: adminMcpToolSummaryResponseJsonSchema,
    },
  },
} as const;

export const healthResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'service', 'environment'],
  properties: {
    status: { type: 'string', const: 'ok' },
    service: { type: 'string', const: 'pine-connect-api' },
    environment: { type: 'string', enum: ['local', 'dev', 'uat', 'prod'] },
  },
} as const;

export const readinessCheckResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'component', 'status', 'summary'],
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 120 },
    component: {
      type: 'string',
      enum: [
        'alerts',
        'audit',
        'config',
        'database',
        'identity_provider',
        'kms',
        'metadata',
        'redis',
        'runtime',
        'validation_queue',
      ],
    },
    status: { type: 'string', enum: ['pass', 'warn', 'blocked'] },
    summary: { type: 'string', minLength: 1, maxLength: 240 },
  },
} as const;

export const readinessResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'service', 'environment', 'checks'],
  properties: {
    status: { type: 'string', enum: ['ready', 'degraded', 'blocked'] },
    service: { type: 'string', const: 'pine-connect-api' },
    environment: pineEnvironmentJsonSchema,
    checks: {
      type: 'array',
      minItems: 1,
      items: readinessCheckResponseSchema,
    },
  },
} as const;

export const oauthScopeSchema = {
  type: 'string',
  description: 'Space-delimited MCP OAuth scopes.',
} as const;

export const clientRegistrationRequestJsonSchema = {
  type: 'object',
  additionalProperties: true,
  required: ['redirect_uris'],
  properties: {
    client_name: { type: 'string', minLength: 1, maxLength: 200 },
    redirect_uris: {
      type: 'array',
      minItems: 1,
      items: { type: 'string', format: 'uri' },
    },
    scope: oauthScopeSchema,
  },
} as const;

export const clientRegistrationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'client_id',
    'client_name',
    'redirect_uris',
    'grant_types',
    'response_types',
    'token_endpoint_auth_method',
    'scope',
    'client_id_issued_at',
  ],
  properties: {
    client_id: { type: 'string' },
    client_name: { type: 'string' },
    redirect_uris: { type: 'array', items: { type: 'string' } },
    grant_types: { type: 'array', items: { type: 'string' } },
    response_types: { type: 'array', items: { type: 'string' } },
    token_endpoint_auth_method: { type: 'string', const: 'none' },
    scope: oauthScopeSchema,
    client_id_issued_at: { type: 'integer' },
  },
} as const;

export const authorizationQueryJsonSchema = {
  type: 'object',
  additionalProperties: true,
  required: [
    'response_type',
    'client_id',
    'redirect_uri',
    'code_challenge',
    'code_challenge_method',
    'resource',
  ],
  properties: {
    response_type: { type: 'string', const: 'code' },
    client_id: { type: 'string' },
    redirect_uri: { type: 'string', format: 'uri' },
    code_challenge: { type: 'string' },
    code_challenge_method: { type: 'string', const: 'S256' },
    resource: { type: 'string', format: 'uri' },
    scope: oauthScopeSchema,
    state: { type: 'string' },
  },
} as const;

export const tokenRequestJsonSchema = {
  type: 'object',
  additionalProperties: true,
  required: ['grant_type', 'code', 'client_id', 'redirect_uri', 'code_verifier', 'resource'],
  properties: {
    grant_type: { type: 'string', const: 'authorization_code' },
    code: { type: 'string', description: 'Authorization code. Do not log or share.' },
    client_id: { type: 'string' },
    redirect_uri: { type: 'string', format: 'uri' },
    code_verifier: { type: 'string', description: 'PKCE verifier. Do not log or share.' },
    resource: { type: 'string', format: 'uri' },
  },
} as const;

export const tokenResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['access_token', 'token_type', 'expires_in', 'scope'],
  properties: {
    access_token: {
      type: 'string',
      description: 'Bearer token. Never copy into logs or docs.',
    },
    token_type: { type: 'string', const: 'Bearer' },
    expires_in: { type: 'integer' },
    scope: oauthScopeSchema,
  },
} as const;

export const connectorParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerSlug', 'mcpServerSlug'],
  properties: {
    providerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 80 },
  },
} as const;

export const toolParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerSlug', 'mcpServerSlug', 'toolId'],
  properties: {
    providerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    toolId: { type: 'string', format: 'uuid' },
  },
} as const;

export const highRiskConfirmationParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['sessionId'],
  properties: {
    sessionId: {
      type: 'string',
      minLength: 1,
      maxLength: 240,
      pattern: highRiskConfirmationIdentifierPatternSource,
    },
  },
} as const;

export const highRiskConfirmationSessionJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'sessionId',
    'providerSlug',
    'mcpServerSlug',
    'toolWireName',
    'riskLevel',
    'intentDigest',
    'createdAt',
    'expiresAt',
    'status',
  ],
  properties: {
    sessionId: {
      type: 'string',
      minLength: 1,
      maxLength: 240,
      pattern: highRiskConfirmationIdentifierPatternSource,
    },
    providerSlug: {
      type: 'string',
      minLength: 1,
      maxLength: 240,
      pattern: highRiskConfirmationIdentifierPatternSource,
    },
    mcpServerSlug: {
      type: 'string',
      minLength: 1,
      maxLength: 240,
      pattern: highRiskConfirmationIdentifierPatternSource,
    },
    toolWireName: { type: 'string', minLength: 3, maxLength: 240 },
    riskLevel: runtimeSafetyRiskClassJsonSchema,
    intentDigest: { type: 'string', pattern: '^sha256:[a-f0-9]{64}$' },
    createdAt: optionalDateTimeJsonSchema,
    expiresAt: optionalDateTimeJsonSchema,
    status: highRiskConfirmationStatusJsonSchema,
  },
} as const;

export const highRiskConfirmationSessionResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['session'],
  properties: {
    session: highRiskConfirmationSessionJsonSchema,
  },
} as const;

export const highRiskConfirmationApproveResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['session', 'confirmationToken'],
  properties: {
    session: highRiskConfirmationSessionJsonSchema,
    confirmationToken: {
      type: 'string',
      minLength: 1,
      description: 'One-time confirmation token returned only after authenticated user approval.',
    },
  },
} as const;

export const highRiskConfirmationConflictResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['error', 'message', 'reason'],
  properties: {
    error: { type: 'string', const: 'confirmation_not_pending' },
    message: { type: 'string' },
    reason: { type: 'string' },
    session: highRiskConfirmationSessionJsonSchema,
  },
} as const;

export const setPermissionBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['permission'],
  properties: {
    permission: { type: 'string', enum: ['allow', 'deny'] },
  },
} as const;

export const mcpJsonRpcRequestSchema = {
  type: 'object',
  additionalProperties: true,
  required: ['jsonrpc', 'id', 'method'],
  properties: {
    jsonrpc: { type: 'string', const: '2.0' },
    id: { oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'null' }] },
    method: { type: 'string' },
    params: { type: 'object', additionalProperties: true },
  },
} as const;

const jsonRpcIdSchema = {
  oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'null' }],
} as const;

export const mcpJsonRpcResponseSchema = {
  type: 'object',
  additionalProperties: true,
  required: ['jsonrpc', 'id'],
  properties: {
    jsonrpc: { type: 'string', const: '2.0' },
    id: jsonRpcIdSchema,
    result: {},
    error: {
      type: 'object',
      additionalProperties: true,
      required: ['code', 'message'],
      properties: {
        code: { type: 'integer' },
        message: { type: 'string' },
      },
    },
  },
} as const;

export const mcpJsonRpcErrorResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['jsonrpc', 'id', 'error'],
  properties: {
    jsonrpc: { type: 'string', const: '2.0' },
    id: jsonRpcIdSchema,
    error: {
      type: 'object',
      additionalProperties: false,
      required: ['code', 'message'],
      properties: {
        code: { type: 'integer' },
        message: { type: 'string' },
      },
    },
  },
} as const;
