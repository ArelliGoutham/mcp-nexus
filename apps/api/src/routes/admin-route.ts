import {
  auditEventReadFilterSchema,
  isSensitiveMetadataStringValue,
  maskAuditActorId,
} from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import {
  MarketplaceListingPublishEligibilityError,
  MarketplaceListingTransitionError,
  type ListMarketplaceListingsForAdminInput,
  type MarketplaceListingPublishEligibility,
  type StoredMarketplaceListing,
  type StoredMarketplaceVerificationBadge,
} from '@pine-connect/db';
import { killSwitchScopeSchema, rateLimitScopeKindSchema, riskClassSchema } from '@pine-connect/security';
import {
  discoveredMcpToolInputSchema,
  endpointEnvironments,
  mcpEndpointInputSchema,
  mcpEndpointUpdateInputSchema,
  mcpServerInputSchema,
  mcpServerUpdateInputSchema,
  mcpToolUpdateInputSchema,
  organizationMarketplacePolicyMcpServerRefSchema,
  organizationMarketplacePolicySlugSchema,
  organizationMarketplaceRiskClassSchema,
  organizationMarketplacePolicyTemplateKeys,
  providerInputSchema,
  providerUpdateInputSchema,
  slugSchema,
  statusUpdateInputSchema,
  type AdminMcpEndpointStatusMutation,
  type AdminMcpToolSummary,
  type AdminMcpToolStatusMutation,
  type AdminMcpEndpointSummary,
  type AdminMcpServerSummary,
  type AdminMcpServerStatusMutation,
  type AdminProviderDetails,
  type AdminProviderSummary,
  type AdminProviderStatusMutation,
  type AdminRegistrySummary,
  type EndpointEnvironment,
  type McpEndpointRecord,
  type McpServerRecord,
  type ProviderRecord,
} from '@pine-connect/registry';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { resolveAdminAccess, type AdminAccess } from '../admin/admin-rbac.js';
import {
  AdminCommercialForbiddenError,
  AdminCommercialInvalidInputError,
  AdminCommercialService,
  AdminCommercialUnavailableError,
  adminCommercialProfileListQuerySchema,
  adminCommercialProfileQuerySchema,
  adminCommercialProfileUpsertBodySchema,
  adminCommercialProviderParamsSchema,
  adminCommercialReportGenerateBodySchema,
  adminCommercialReportParamsSchema,
} from '../admin/admin-commercial-service.js';
import {
  AdminMarketplaceBadgeConflictError,
  AdminMarketplaceBadgeForbiddenError,
  AdminMarketplaceBadgeInvalidInputError,
  AdminMarketplaceBadgeNotFoundError,
  AdminMarketplaceBadgeNotGrantableError,
  AdminMarketplaceBadgeService,
} from '../admin/admin-marketplace-badge-service.js';
import {
  AdminMarketplaceListingForbiddenError,
  AdminMarketplaceListingService,
  AdminMarketplaceListingUnsafeSummaryError,
  writeMarketplaceListingAccessDeniedAuditEvent,
} from '../admin/admin-marketplace-listing-service.js';
import {
  AdminProviderMembershipService,
  adminProviderMembershipCreateSchema,
  adminProviderMembershipUpdateSchema,
} from '../admin/admin-provider-membership-service.js';
import {
  AdminReviewWorkflowService,
  buildSafeReviewComment,
} from '../admin/admin-review-workflow-service.js';
import {
  AdminProviderSubmissionReviewService,
  adminProviderSubmissionReviewSchema,
  type AdminProviderSubmissionReviewResult,
} from '../admin/admin-provider-submission-review-service.js';
import {
  AdminMcpServerSubmissionReviewService,
  adminMcpServerSubmissionReviewSchema,
  type AdminMcpServerSubmissionReviewResult,
} from '../admin/admin-mcp-server-submission-review-service.js';
import {
  AdminMcpToolPreviewImportService,
  type AdminMcpToolPreviewImportResult,
} from '../admin/admin-mcp-tool-preview-import-service.js';
import { AdminRegistryMutationService } from '../admin/admin-registry-mutation-service.js';
import {
  AdminRuntimeSafetyAccessDeniedError,
  AdminRuntimeSafetyService,
  type AdminActivateKillSwitchInput,
  type AdminRuntimeSafetyControlFilters,
  type AdminUpsertRateLimitPolicyInput,
} from '../admin/admin-runtime-safety-service.js';
import { AdminStatusService } from '../admin/admin-status-service.js';
import { AdminToolDiscoveryService } from '../admin/admin-tool-discovery-service.js';
import {
  CurrentUserResolutionError,
  resolveCurrentUser,
  type CurrentUserDetails,
} from '../auth/current-user.js';
import {
  hasUnsafeMarketplaceAssetRef,
  toSafeMarketplaceListingAssetRef,
  toSafeMarketplaceListingUrl,
} from '../marketplace/marketplace-listing-sanitizer.js';
import {
  adminMarketplaceBadgeListResponseJsonSchema,
  adminMarketplaceBadgeMutationResponseJsonSchema,
  adminCommercialProfileListQueryJsonSchema,
  adminCommercialProfileListResponseJsonSchema,
  adminCommercialProfileQueryJsonSchema,
  adminCommercialProfileResponseJsonSchema,
  adminCommercialProfileUpsertBodyJsonSchema,
  adminCommercialProviderParamsJsonSchema,
  adminCommercialReportParamsJsonSchema,
  adminCommercialUsageReportGenerateBodyJsonSchema,
  adminCommercialUsageReportResponseJsonSchema,
  adminProviderMembershipListResponseJsonSchema,
  adminProviderMembershipMutationResponseJsonSchema,
  adminRuntimeSafetyControlsResponseJsonSchema,
  adminRuntimeSafetyKillSwitchCreateBodyJsonSchema,
  adminRuntimeSafetyKillSwitchMutationResponseJsonSchema,
  adminRuntimeSafetyRateLimitPolicyMutationResponseJsonSchema,
  adminRuntimeSafetyRateLimitPolicyUpsertBodyJsonSchema,
  organizationMarketplacePolicyForbiddenResponseJsonSchema,
  organizationMarketplacePolicyMutationResponseJsonSchema,
  organizationMarketplacePolicyResponseJsonSchema,
  organizationMarketplacePolicyTemplateApplyBodyJsonSchema,
  organizationMarketplacePolicyTemplatesResponseJsonSchema,
  organizationMarketplacePolicyUpdateBodyJsonSchema,
  adminMcpToolPreviewImportResponseJsonSchema,
  errorResponseSchema,
  genericObjectResponseSchema,
  marketplaceBadgeConflictResponseJsonSchema,
  marketplaceBadgeForbiddenResponseJsonSchema,
  marketplaceBadgeNotGrantableResponseJsonSchema,
  marketplaceListingForbiddenResponseJsonSchema,
  marketplaceListingInvalidTransitionResponseJsonSchema,
  marketplaceListingPublishConflictResponseJsonSchema,
  marketplaceListingUnavailableResponseJsonSchema,
  mcpToolPreviewRunsResponseJsonSchema,
  submissionReviewChecklistJsonSchema,
  submissionReviewChecklistPatchBodyJsonSchema,
  submissionReviewCommentBodyJsonSchema,
  submissionReviewDecisionBodyJsonSchema,
  submissionReviewDetailResponseJsonSchema,
  submissionReviewEventJsonSchema,
  submissionReviewQueueResponseJsonSchema,
} from '../openapi/http-schemas.js';
import {
  OrganizationMarketplacePolicyService,
  OrganizationMarketplacePolicyServiceError,
  type OrganizationMarketplacePolicyMutationResult,
  type OrganizationMarketplacePolicyResult,
  type OrganizationMarketplacePolicyUpdateInput,
} from '../organizations/organization-marketplace-policy-service.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

type AdminRouteServices = Pick<
  ApiServiceBundle,
  | 'authService'
  | 'registryRepository'
  | 'auditWriter'
  | 'providerMcpClient'
  | 'runtimeSafetyRepository'
  | 'developerMembershipRepository'
  | 'providerSubmissionRepository'
  | 'mcpServerSubmissionRepository'
  | 'mcpEndpointValidationRepository'
  | 'mcpToolPreviewRepository'
  | 'submissionReviewRepository'
  | 'marketplaceListingRepository'
  | 'commercialReadinessRepository'
  | 'providerAnalyticsRepository'
  | 'organizationPolicyRepository'
> & {
  readonly auditEventReader: NonNullable<ApiServiceBundle['auditEventReader']>;
};

type AdminResolution =
  | {
      readonly authenticated: true;
      readonly user: CurrentUserDetails;
      readonly adminAccess: AdminAccess;
    }
  | {
      readonly authenticated: false;
      readonly actorUserId: string | null;
      readonly statusCode: 401 | 403 | 503;
      readonly body: {
        readonly error: string;
        readonly message: string;
      };
    };
type AuthenticatedAdminResolution = Extract<AdminResolution, { readonly authenticated: true }>;

const providerParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerSlug'],
  properties: {
    providerSlug: { type: 'string', minLength: 1, maxLength: 80 },
  },
} as const;

const mcpServerParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerSlug', 'mcpServerSlug'],
  properties: {
    providerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 80 },
  },
} as const;

const mcpEndpointParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerSlug', 'mcpServerSlug', 'environment'],
  properties: {
    providerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    environment: { type: 'string', enum: ['local', 'dev', 'uat', 'prod'] },
  },
} as const;

const toolParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['toolId'],
  properties: {
    toolId: { type: 'string', format: 'uuid' },
  },
} as const;

const providerMembershipParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['membershipId'],
  properties: {
    membershipId: { type: 'string', format: 'uuid' },
  },
} as const;

const organizationMarketplacePolicyParamsSchema = z
  .object({
    organizationId: z.string().uuid(),
  })
  .strict();

const organizationMarketplacePolicyParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['organizationId'],
  properties: {
    organizationId: { type: 'string', format: 'uuid' },
  },
} as const;

const organizationMarketplacePolicySlugListSchema = z
  .array(organizationMarketplacePolicySlugSchema)
  .max(100)
  .optional();
const organizationMarketplacePolicyMcpServerRefListSchema = z
  .array(organizationMarketplacePolicyMcpServerRefSchema)
  .max(100)
  .optional();
const organizationMarketplacePolicyRiskClassListSchema = z
  .array(organizationMarketplaceRiskClassSchema)
  .max(4)
  .optional();

const organizationMarketplacePolicyUpdateBodySchema = z
  .object({
    defaultListingAvailability: z.enum(['allow', 'block']),
    allowedCategorySlugs: organizationMarketplacePolicySlugListSchema,
    blockedCategorySlugs: organizationMarketplacePolicySlugListSchema,
    allowedProviderSlugs: organizationMarketplacePolicySlugListSchema,
    blockedProviderSlugs: organizationMarketplacePolicySlugListSchema,
    allowedMcpServerRefs: organizationMarketplacePolicyMcpServerRefListSchema,
    blockedMcpServerRefs: organizationMarketplacePolicyMcpServerRefListSchema,
    allowedRiskClasses: organizationMarketplacePolicyRiskClassListSchema,
    blockedRiskClasses: organizationMarketplacePolicyRiskClassListSchema,
    safeSummary: z.string().trim().min(1).max(500).optional(),
  })
  .strict();

const organizationMarketplacePolicyApplyTemplateBodySchema = z
  .object({
    templateKey: z.enum(organizationMarketplacePolicyTemplateKeys),
  })
  .strict();

const submissionReviewParamsSchema = z
  .object({
    resourceType: z.enum(['provider_submission', 'mcp_server_submission']),
    resourceId: z.string().uuid(),
  })
  .strict();

const submissionReviewParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['resourceType', 'resourceId'],
  properties: {
    resourceType: {
      type: 'string',
      enum: ['provider_submission', 'mcp_server_submission'],
    },
    resourceId: { type: 'string', format: 'uuid' },
  },
} as const;

const submissionReviewCommentBodySchema = z
  .object({
    visibility: z.enum(['internal', 'developer_visible']),
    message: z.string().trim().min(1).max(2000),
  })
  .strict();

const submissionReviewChecklistPatchBodySchema = z
  .object({
    securityReviewStatus: z.enum(['not_required', 'required', 'passed', 'blocked']).optional(),
    validationReviewStatus: z
      .enum(['not_required', 'required', 'passed', 'blocked', 'overridden'])
      .optional(),
    toolPreviewReviewStatus: z.enum(['not_required', 'required', 'passed', 'blocked']).optional(),
    riskReviewStatus: z.enum(['not_required', 'required', 'passed', 'blocked']).optional(),
    productionGateStatus: z.enum(['not_required', 'required', 'passed', 'blocked']).optional(),
    safeSummary: z.string().trim().min(1).max(2000).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

const submissionReviewDecisionBodySchema = z
  .object({
    decision: z.enum(['approve', 'reject', 'request_changes']),
    message: z.string().trim().min(1).max(2000).nullable().optional(),
  })
  .strict();

const providerSubmissionParamsSchema = z
  .object({
    submissionId: z.string().uuid(),
  })
  .strict();

const providerSubmissionParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['submissionId'],
  properties: {
    submissionId: { type: 'string', format: 'uuid' },
  },
} as const;

const providerSubmissionReviewBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['decision'],
  properties: {
    decision: { type: 'string', enum: ['approve', 'reject', 'request_changes'] },
    reviewComment: { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'null' }] },
  },
} as const;

const mcpServerSubmissionParamsSchema = z
  .object({
    submissionId: z.string().uuid(),
  })
  .strict();

const mcpToolPreviewRunParamsSchema = z
  .object({
    previewRunId: z.string().uuid(),
  })
  .strict();

const mcpToolPreviewRunParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['previewRunId'],
  properties: {
    previewRunId: { type: 'string', format: 'uuid' },
  },
} as const;

const mcpServerSubmissionReviewBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['decision'],
  properties: {
    decision: { type: 'string', enum: ['approve', 'reject', 'request_changes'] },
    reviewComment: { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'null' }] },
    validationOverrideReason: {
      anyOf: [{ type: 'string', minLength: 1, maxLength: 2000 }, { type: 'null' }],
    },
  },
} as const;

const marketplaceListingStatusSchema = z.enum([
  'draft',
  'submitted',
  'changes_requested',
  'approved',
  'published',
  'unpublished',
  'rejected',
]);

const marketplaceListingReviewDecisionSchema = z.enum([
  'approve',
  'request_changes',
  'reject',
]);

const marketplaceListingParamsSchema = z
  .object({
    listingId: z.string().uuid(),
  })
  .strict();

const marketplaceBadgeParamsSchema = z
  .object({
    listingId: z.string().uuid(),
    badgeId: z.string().uuid(),
  })
  .strict();

const marketplaceListingListQuerySchema = z
  .object({
    status: marketplaceListingStatusSchema.optional(),
    providerSlug: slugSchema.optional(),
    mcpServerSlug: slugSchema.optional(),
    environment: z.enum(endpointEnvironments).optional(),
  })
  .strict();

type MarketplaceListingListQuery = z.infer<typeof marketplaceListingListQuerySchema>;

function toMarketplaceListingListFilters(
  query: MarketplaceListingListQuery,
): ListMarketplaceListingsForAdminInput {
  return {
    ...(query.status !== undefined ? { status: query.status } : {}),
    ...(query.providerSlug !== undefined ? { providerSlug: query.providerSlug } : {}),
    ...(query.mcpServerSlug !== undefined ? { mcpServerSlug: query.mcpServerSlug } : {}),
    ...(query.environment !== undefined ? { environment: query.environment } : {}),
  };
}

const marketplaceListingReviewBodySchema = z
  .object({
    decision: marketplaceListingReviewDecisionSchema,
    summary: z.string().trim().min(1).max(2000),
  })
  .strict();

const marketplaceListingSummaryBodySchema = z
  .object({
    summary: z.string().trim().min(1).max(2000),
  })
  .strict();

const marketplaceBadgeGrantBodySchema = z
  .object({
    badgeKey: z.enum([
      'identity_verified',
      'oauth_verified',
      'security_reviewed',
      'production_ready',
      'data_handling_reviewed',
    ]),
    environment: z.enum(endpointEnvironments),
    evidenceSummary: z.string().trim().min(1).max(500),
  })
  .strict();

const marketplaceBadgeRevokeBodySchema = z
  .object({
    reason: z.string().trim().min(1).max(500),
  })
  .strict();

const marketplaceListingParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['listingId'],
  properties: {
    listingId: { type: 'string', format: 'uuid' },
  },
} as const;

const marketplaceBadgeParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['listingId', 'badgeId'],
  properties: {
    listingId: { type: 'string', format: 'uuid' },
    badgeId: { type: 'string', format: 'uuid' },
  },
} as const;

const marketplaceListingListQueryJsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    status: {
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
    },
    providerSlug: { type: 'string', minLength: 2, maxLength: 80 },
    mcpServerSlug: { type: 'string', minLength: 2, maxLength: 80 },
    environment: { type: 'string', enum: endpointEnvironments },
  },
} as const;

const marketplaceListingReviewBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['decision', 'summary'],
  properties: {
    decision: { type: 'string', enum: ['approve', 'request_changes', 'reject'] },
    summary: { type: 'string', minLength: 1, maxLength: 2000 },
  },
} as const;

const marketplaceListingSummaryBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['summary'],
  properties: {
    summary: { type: 'string', minLength: 1, maxLength: 2000 },
  },
} as const;

const marketplaceBadgeGrantBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['badgeKey', 'environment', 'evidenceSummary'],
  properties: {
    badgeKey: {
      type: 'string',
      enum: [
        'identity_verified',
        'oauth_verified',
        'security_reviewed',
        'production_ready',
        'data_handling_reviewed',
      ],
    },
    environment: { type: 'string', enum: endpointEnvironments },
    evidenceSummary: { type: 'string', minLength: 1, maxLength: 500 },
  },
} as const;

const marketplaceBadgeRevokeBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['reason'],
  properties: {
    reason: { type: 'string', minLength: 1, maxLength: 500 },
  },
} as const;

const providerMembershipCreateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'providerId',
    'userId',
    'userSubject',
    'userEmail',
    'displayName',
    'membershipRole',
    'status',
  ],
  properties: {
    providerId: { type: 'string', format: 'uuid' },
    userId: { type: 'string', format: 'uuid' },
    userSubject: { type: 'string', minLength: 1, maxLength: 240 },
    userEmail: { type: 'string', format: 'email', maxLength: 320 },
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
    membershipRole: { type: 'string', enum: ['developer', 'owner'] },
    status: { type: 'string', enum: ['active', 'inactive'] },
  },
} as const;

const providerMembershipUpdateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: {
    membershipRole: { type: 'string', enum: ['developer', 'owner'] },
    status: { type: 'string', enum: ['active', 'inactive'] },
  },
} as const;

const providerCreateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['slug', 'displayName', 'status'],
  properties: {
    slug: { type: 'string', minLength: 2, maxLength: 80 },
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
    description: { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'null' }] },
    status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
  },
} as const;

const providerUpdateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['displayName', 'status'],
  properties: {
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
    description: { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'null' }] },
    status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
  },
} as const;

const statusUpdateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['status'],
  properties: {
    status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
  },
} as const;

const auditEventReadQueryJsonSchema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    eventType: { type: 'string', description: 'Audit event type filter.' },
    actorUserId: { type: 'string', description: 'Raw actor UUID filter; never returned raw.' },
    targetType: { type: 'string', minLength: 1 },
    targetId: { type: 'string', minLength: 1, description: 'Raw target identifier filter; never returned raw.' },
    requestId: { type: 'string', minLength: 1, maxLength: 128 },
    environment: { type: 'string', description: 'One of local, dev, uat, or prod.' },
    decision: { type: 'string', description: 'One of allow, deny, or error.' },
    createdAfter: { type: 'string', description: 'ISO date-time lower bound.' },
    createdBefore: { type: 'string', description: 'ISO date-time upper bound.' },
    limit: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
  },
} as const;

const runtimeSafetyIdentifierSchema = z
  .string()
  .trim()
  .min(1)
  .max(240)
  .regex(/^[A-Za-z0-9_-]+$/u);
const runtimeSafetyToolWireNameSchema = z
  .string()
  .trim()
  .min(3)
  .max(240)
  .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*__[a-z0-9]+(?:_[a-z0-9]+)*$/u);

const runtimeSafetyReadQuerySchema = z
  .object({
    providerSlug: runtimeSafetyIdentifierSchema.optional(),
    mcpServerSlug: runtimeSafetyIdentifierSchema.optional(),
    endpointId: runtimeSafetyIdentifierSchema.optional(),
    toolWireName: runtimeSafetyToolWireNameSchema.optional(),
    active: z.preprocess(parseBooleanQueryValue, z.boolean()).optional(),
    riskClass: riskClassSchema.optional(),
  })
  .strict();

const runtimeSafetyReadQueryJsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    providerSlug: { type: 'string', minLength: 1, maxLength: 240 },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 240 },
    endpointId: { type: 'string', minLength: 1, maxLength: 240 },
    toolWireName: { type: 'string', minLength: 3, maxLength: 240 },
    active: { anyOf: [{ type: 'boolean' }, { type: 'string', enum: ['true', 'false'] }] },
    riskClass: { type: 'string', enum: ['low', 'medium', 'high', 'restricted', 'unknown'] },
  },
} as const;

const runtimeSafetyKillSwitchCreateSchema = z
  .object({
    scope: killSwitchScopeSchema,
    providerSlug: runtimeSafetyIdentifierSchema,
    mcpServerSlug: runtimeSafetyIdentifierSchema.optional(),
    endpointId: runtimeSafetyIdentifierSchema.optional(),
    toolWireName: runtimeSafetyToolWireNameSchema.optional(),
    reason: z.string().trim().min(1).max(1000),
    riskClass: riskClassSchema.optional(),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.scope === 'provider') {
      rejectUnexpectedRuntimeSafetyFields(input, context, [
        'mcpServerSlug',
        'endpointId',
        'toolWireName',
      ]);
      return;
    }
    if (input.scope === 'mcp_server') {
      requireRuntimeSafetyField(input, context, 'mcpServerSlug');
      rejectUnexpectedRuntimeSafetyFields(input, context, ['endpointId', 'toolWireName']);
      return;
    }
    if (input.scope === 'endpoint') {
      requireRuntimeSafetyField(input, context, 'mcpServerSlug');
      requireRuntimeSafetyField(input, context, 'endpointId');
      rejectUnexpectedRuntimeSafetyFields(input, context, ['toolWireName']);
      return;
    }

    requireRuntimeSafetyField(input, context, 'mcpServerSlug');
    requireRuntimeSafetyField(input, context, 'toolWireName');
    rejectUnexpectedRuntimeSafetyFields(input, context, ['endpointId']);
  });

const runtimeSafetyKillSwitchParamsSchema = z
  .object({
    id: runtimeSafetyIdentifierSchema,
  })
  .strict();

const runtimeSafetyKillSwitchParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id'],
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 240 },
  },
} as const;

const runtimeSafetyRateLimitPolicyUpsertSchema = z
  .object({
    policyId: runtimeSafetyIdentifierSchema.optional(),
    riskClass: riskClassSchema,
    scopeKind: rateLimitScopeKindSchema,
    providerSlug: runtimeSafetyIdentifierSchema.optional(),
    mcpServerSlug: runtimeSafetyIdentifierSchema.optional(),
    endpointId: runtimeSafetyIdentifierSchema.optional(),
    toolWireName: runtimeSafetyToolWireNameSchema.optional(),
    limit: z.number().int().positive(),
    windowSeconds: z.number().int().positive(),
    active: z.boolean(),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.scopeKind === 'user') {
      rejectUnexpectedRuntimeSafetyFields(input, context, [
        'providerSlug',
        'mcpServerSlug',
        'endpointId',
        'toolWireName',
      ]);
      return;
    }
    if (input.scopeKind === 'user_provider') {
      requireRuntimeSafetyField(input, context, 'providerSlug');
      rejectUnexpectedRuntimeSafetyFields(input, context, [
        'mcpServerSlug',
        'endpointId',
        'toolWireName',
      ]);
      return;
    }
    if (input.scopeKind === 'user_provider_mcp') {
      requireRuntimeSafetyField(input, context, 'providerSlug');
      requireRuntimeSafetyField(input, context, 'mcpServerSlug');
      rejectUnexpectedRuntimeSafetyFields(input, context, ['endpointId', 'toolWireName']);
      return;
    }
    if (input.scopeKind === 'user_provider_mcp_endpoint') {
      requireRuntimeSafetyField(input, context, 'providerSlug');
      requireRuntimeSafetyField(input, context, 'mcpServerSlug');
      requireRuntimeSafetyField(input, context, 'endpointId');
      rejectUnexpectedRuntimeSafetyFields(input, context, ['toolWireName']);
      return;
    }

    requireRuntimeSafetyField(input, context, 'providerSlug');
    requireRuntimeSafetyField(input, context, 'mcpServerSlug');
    requireRuntimeSafetyField(input, context, 'toolWireName');
    rejectUnexpectedRuntimeSafetyFields(input, context, ['endpointId']);
  });

type RuntimeSafetyReadQuery = z.infer<typeof runtimeSafetyReadQuerySchema>;
type RuntimeSafetyKillSwitchCreate = z.infer<typeof runtimeSafetyKillSwitchCreateSchema>;
type RuntimeSafetyRateLimitPolicyUpsert = z.infer<
  typeof runtimeSafetyRateLimitPolicyUpsertSchema
>;

const adminSessionResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['authenticated', 'user', 'adminAccess'],
  properties: {
    authenticated: { type: 'boolean', const: true },
    user: {
      type: 'object',
      additionalProperties: true,
      required: ['roles'],
      properties: {
        id: { type: 'string' },
        email: { type: 'string' },
        displayName: { type: 'string' },
        roles: { type: 'array', items: { type: 'string' } },
      },
    },
    adminAccess: {
      type: 'object',
      additionalProperties: false,
      required: [
        'isAdmin',
        'canReadRegistry',
        'canMutateRegistry',
        'canViewSecurity',
        'canReadRuntimeSafety',
        'canActivateRuntimeSafetyKillSwitch',
        'canDeactivateRuntimeSafetyKillSwitch',
        'canUpdateRuntimeSafetyPolicy',
        'canReadOrganizationMarketplacePolicy',
        'canMutateOrganizationMarketplacePolicy',
        'canReadCommercial',
        'canMutateCommercial',
        'canGenerateCommercialReports',
        'role',
      ],
      properties: {
        isAdmin: { type: 'boolean' },
        canReadRegistry: { type: 'boolean' },
        canMutateRegistry: { type: 'boolean' },
        canViewSecurity: { type: 'boolean' },
        canReadRuntimeSafety: { type: 'boolean' },
        canActivateRuntimeSafetyKillSwitch: { type: 'boolean' },
        canDeactivateRuntimeSafetyKillSwitch: { type: 'boolean' },
        canUpdateRuntimeSafetyPolicy: { type: 'boolean' },
        canReadOrganizationMarketplacePolicy: { type: 'boolean' },
        canMutateOrganizationMarketplacePolicy: { type: 'boolean' },
        canReadCommercial: { type: 'boolean' },
        canMutateCommercial: { type: 'boolean' },
        canGenerateCommercialReports: { type: 'boolean' },
        role: { anyOf: [{ type: 'string' }, { type: 'null' }] },
      },
    },
  },
} as const;

const maskedAuditEventsResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['events', 'limit'],
  properties: {
    events: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'id',
          'eventType',
          'actorUserId',
          'targetType',
          'targetId',
          'requestId',
          'environment',
          'decision',
          'reason',
          'metadata',
          'createdAt',
        ],
        properties: {
          id: { type: 'string', pattern: '^event_[a-f0-9]{12}$' },
          eventType: { type: 'string' },
          actorUserId: { anyOf: [{ type: 'string', pattern: '^user_[a-f0-9]{12}$' }, { type: 'null' }] },
          targetType: { type: 'string' },
          targetId: { anyOf: [{ type: 'string', pattern: '^target_[a-f0-9]{12}$' }, { type: 'null' }] },
          requestId: { type: 'string' },
          environment: { type: 'string', enum: ['local', 'dev', 'uat', 'prod'] },
          decision: { type: 'string', enum: ['allow', 'deny', 'error'] },
          reason: { type: 'string' },
          metadata: { type: 'object', additionalProperties: true },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
    },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
  },
} as const;

const operationsSummaryResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['environment', 'generatedAt', 'totals', 'providers'],
  properties: {
    environment: { type: 'string', enum: ['local', 'dev', 'uat', 'prod'] },
    generatedAt: { type: 'string', format: 'date-time' },
    totals: {
      type: 'object',
      additionalProperties: false,
      required: [
        'providerCount',
        'mcpServerCount',
        'endpointCount',
        'toolCount',
        'healthyProviderCount',
        'degradedProviderCount',
        'unavailableProviderCount',
      ],
      properties: {
        providerCount: { type: 'integer', minimum: 0 },
        mcpServerCount: { type: 'integer', minimum: 0 },
        endpointCount: { type: 'integer', minimum: 0 },
        toolCount: { type: 'integer', minimum: 0 },
        healthyProviderCount: { type: 'integer', minimum: 0 },
        degradedProviderCount: { type: 'integer', minimum: 0 },
        unavailableProviderCount: { type: 'integer', minimum: 0 },
      },
    },
    providers: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'providerId',
          'providerSlug',
          'displayName',
          'environment',
          'status',
          'enabled',
          'mcpServerCount',
          'endpointCount',
          'toolCount',
          'recentDenyCount',
          'recentErrorCount',
          'lastSignal',
        ],
        properties: {
          providerId: { type: 'string', pattern: '^provider_[a-f0-9]{12}$' },
          providerSlug: { type: 'string' },
          displayName: { type: 'string' },
          environment: { type: 'string', enum: ['local', 'dev', 'uat', 'prod'] },
          status: { type: 'string', enum: ['healthy', 'degraded', 'unavailable'] },
          enabled: { type: 'boolean' },
          mcpServerCount: { type: 'integer', minimum: 0 },
          endpointCount: { type: 'integer', minimum: 0 },
          toolCount: { type: 'integer', minimum: 0 },
          recentDenyCount: { type: 'integer', minimum: 0 },
          recentErrorCount: { type: 'integer', minimum: 0 },
          lastSignal: {
            anyOf: [
              {
                type: 'object',
                additionalProperties: false,
                required: ['eventType', 'decision', 'reason', 'createdAt'],
                properties: {
                  eventType: { type: 'string' },
                  decision: { type: 'string', enum: ['deny', 'error'] },
                  reason: { type: 'string' },
                  createdAt: { type: 'string', format: 'date-time' },
                },
              },
              { type: 'null' },
            ],
          },
        },
      },
    },
  },
} as const;

const dateTimeJsonSchema = {
  type: 'string',
  format: 'date-time',
} as const;

const marketplaceListingJsonSchema = {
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
    providerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    providerDisplayName: { type: 'string', minLength: 1, maxLength: 240 },
    mcpServerId: { type: 'string', format: 'uuid' },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    mcpServerDisplayName: { type: 'string', minLength: 1, maxLength: 240 },
    status: marketplaceListingListQueryJsonSchema.properties.status,
    title: { type: 'string', minLength: 1, maxLength: 240 },
    slug: { type: 'string', minLength: 1, maxLength: 128 },
    shortDescription: { type: 'string', minLength: 1, maxLength: 500 },
    longDescription: { type: 'string', minLength: 1 },
    categorySlugs: { type: 'array', items: { type: 'string' } },
    tags: { type: 'array', items: { type: 'string' } },
    targetEnvironments: { type: 'array', items: { type: 'string', enum: endpointEnvironments } },
    documentationUrl: { anyOf: [{ type: 'string', format: 'uri' }, { type: 'null' }] },
    supportUrl: { anyOf: [{ type: 'string', format: 'uri' }, { type: 'null' }] },
    termsUrl: { anyOf: [{ type: 'string', format: 'uri' }, { type: 'null' }] },
    privacyUrl: { anyOf: [{ type: 'string', format: 'uri' }, { type: 'null' }] },
    logoAssetRef: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
    screenshotAssetRefs: { type: 'array', items: { type: 'string' } },
    securityReviewRequired: { type: 'boolean' },
    createdByUserId: { type: 'string', format: 'uuid' },
    updatedByUserId: { anyOf: [{ type: 'string', format: 'uuid' }, { type: 'null' }] },
    submittedByUserId: { anyOf: [{ type: 'string', format: 'uuid' }, { type: 'null' }] },
    reviewedByUserId: { anyOf: [{ type: 'string', format: 'uuid' }, { type: 'null' }] },
    publishedByUserId: { anyOf: [{ type: 'string', format: 'uuid' }, { type: 'null' }] },
    unpublishedByUserId: { anyOf: [{ type: 'string', format: 'uuid' }, { type: 'null' }] },
    reviewSummary: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
    changeRequestSummary: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
    createdAt: dateTimeJsonSchema,
    updatedAt: dateTimeJsonSchema,
    submittedAt: { anyOf: [dateTimeJsonSchema, { type: 'null' }] },
    reviewedAt: { anyOf: [dateTimeJsonSchema, { type: 'null' }] },
    publishedAt: { anyOf: [dateTimeJsonSchema, { type: 'null' }] },
    unpublishedAt: { anyOf: [dateTimeJsonSchema, { type: 'null' }] },
  },
} as const;

const marketplaceListingPublishEligibilityJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['listingId', 'eligible', 'reasons', 'requiresSecurityAdmin', 'activeEndpointEnvironments'],
  properties: {
    listingId: { type: 'string', format: 'uuid' },
    eligible: { type: 'boolean' },
    reasons: {
      type: 'array',
      items: {
        type: 'string',
        enum: [
          'listing_not_approved',
          'provider_inactive',
          'mcp_server_inactive',
          'no_active_endpoint_for_target_environment',
          'security_admin_required',
        ],
      },
    },
    requiresSecurityAdmin: { type: 'boolean' },
    activeEndpointEnvironments: {
      type: 'array',
      items: { type: 'string', enum: endpointEnvironments },
    },
  },
} as const;

const marketplaceListingListResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['listings'],
  properties: {
    listings: { type: 'array', items: marketplaceListingJsonSchema },
  },
} as const;

const marketplaceListingDetailResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['listing', 'publishEligibility'],
  properties: {
    listing: marketplaceListingJsonSchema,
    publishEligibility: {
      anyOf: [marketplaceListingPublishEligibilityJsonSchema, { type: 'null' }],
    },
  },
} as const;

const marketplaceListingMutationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['listing'],
  properties: {
    listing: marketplaceListingJsonSchema,
  },
} as const;

const providerStatusMutationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['provider'],
  properties: {
    provider: {
      type: 'object',
      additionalProperties: false,
      required: [
        'id',
        'providerSlug',
        'providerDisplayName',
        'description',
        'status',
        'previousStatus',
        'newStatus',
      ],
      properties: {
        id: { type: 'string', format: 'uuid' },
        providerSlug: { type: 'string' },
        providerDisplayName: { type: 'string' },
        description: { anyOf: [{ type: 'string' }, { type: 'null' }] },
        status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
        previousStatus: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
        newStatus: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
      },
    },
  },
} as const;

const mcpServerStatusMutationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['mcpServer'],
  properties: {
    mcpServer: {
      type: 'object',
      additionalProperties: false,
      required: [
        'id',
        'providerSlug',
        'mcpServerSlug',
        'mcpServerDisplayName',
        'description',
        'categorySlug',
        'authBoundary',
        'status',
        'previousStatus',
        'newStatus',
      ],
      properties: {
        id: { type: 'string', format: 'uuid' },
        providerSlug: { type: 'string' },
        mcpServerSlug: { type: 'string' },
        mcpServerDisplayName: { type: 'string' },
        description: { anyOf: [{ type: 'string' }, { type: 'null' }] },
        categorySlug: { anyOf: [{ type: 'string' }, { type: 'null' }] },
        authBoundary: { type: 'string', enum: ['provider', 'mcp_server'] },
        status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
        previousStatus: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
        newStatus: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
      },
    },
  },
} as const;

const mcpEndpointStatusMutationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['endpoint'],
  properties: {
    endpoint: {
      type: 'object',
      additionalProperties: false,
      required: [
        'id',
        'providerSlug',
        'mcpServerSlug',
        'environment',
        'endpointHost',
        'endpointPath',
        'transport',
        'authType',
        'hasAuthConfigRef',
        'status',
        'previousStatus',
        'newStatus',
      ],
      properties: {
        id: { type: 'string', format: 'uuid' },
        providerSlug: { type: 'string' },
        mcpServerSlug: { type: 'string' },
        environment: { type: 'string', enum: ['local', 'dev', 'uat', 'prod'] },
        endpointHost: { type: 'string' },
        endpointPath: { type: 'string' },
        transport: { type: 'string', enum: ['streamable_http', 'sse'] },
        authType: { type: 'string', enum: ['none', 'oauth2'] },
        hasAuthConfigRef: { type: 'boolean' },
        status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
        previousStatus: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
        newStatus: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
      },
    },
  },
} as const;

const mcpToolStatusMutationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['tool'],
  properties: {
    tool: {
      type: 'object',
      additionalProperties: false,
      required: [
        'id',
        'providerSlug',
        'mcpServerSlug',
        'wireName',
        'displayName',
        'riskLevel',
        'defaultPermission',
        'defaultVisibility',
        'status',
        'previousStatus',
        'newStatus',
      ],
      properties: {
        id: { type: 'string', format: 'uuid' },
        providerSlug: { type: 'string' },
        mcpServerSlug: { type: 'string' },
        wireName: { type: 'string' },
        displayName: { type: 'string' },
        riskLevel: { type: 'string', enum: ['low', 'medium', 'high', 'restricted'] },
        defaultPermission: {
          type: 'string',
          enum: ['allow_after_connection', 'ask_user', 'deny'],
        },
        defaultVisibility: { type: 'string', enum: ['visible', 'hidden'] },
        status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
        previousStatus: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
        newStatus: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
      },
    },
  },
} as const;

const mcpServerCreateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['slug', 'displayName', 'authBoundary', 'status'],
  properties: {
    slug: { type: 'string', minLength: 2, maxLength: 80 },
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
    description: { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'null' }] },
    categorySlug: { anyOf: [{ type: 'string', minLength: 2, maxLength: 80 }, { type: 'null' }] },
    authBoundary: { type: 'string', enum: ['provider', 'mcp_server'] },
    status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
  },
} as const;

const mcpServerUpdateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['displayName', 'authBoundary', 'status'],
  properties: {
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
    description: { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'null' }] },
    categorySlug: { anyOf: [{ type: 'string', minLength: 2, maxLength: 80 }, { type: 'null' }] },
    authBoundary: { type: 'string', enum: ['provider', 'mcp_server'] },
    status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
  },
} as const;

const mcpEndpointCreateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['environment', 'endpointUrl', 'transport', 'authType', 'status'],
  properties: {
    environment: { type: 'string', enum: ['local', 'dev', 'uat', 'prod'] },
    endpointUrl: { type: 'string', minLength: 1, maxLength: 2048 },
    transport: { type: 'string', enum: ['streamable_http', 'sse'] },
    authType: { type: 'string', enum: ['none', 'oauth2'] },
    authConfigRef: { anyOf: [{ type: 'string', minLength: 1, maxLength: 240 }, { type: 'null' }] },
    status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
  },
} as const;

const mcpEndpointUpdateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['endpointUrl', 'transport', 'authType', 'status'],
  properties: {
    endpointUrl: { type: 'string', minLength: 1, maxLength: 2048 },
    transport: { type: 'string', enum: ['streamable_http', 'sse'] },
    authType: { type: 'string', enum: ['none', 'oauth2'] },
    authConfigRef: { anyOf: [{ type: 'string', minLength: 1, maxLength: 240 }, { type: 'null' }] },
    status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
  },
} as const;

const toolDiscoverBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['environment'],
  properties: {
    environment: { type: 'string', enum: ['local', 'dev', 'uat', 'prod'] },
  },
} as const;

const mcpToolUpdateBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'displayName',
    'description',
    'riskLevel',
    'defaultPermission',
    'defaultVisibility',
    'status',
  ],
  properties: {
    displayName: { type: 'string', minLength: 1, maxLength: 240 },
    description: { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'null' }] },
    riskLevel: { type: 'string', enum: ['low', 'medium', 'high', 'restricted'] },
    defaultPermission: { type: 'string', enum: ['allow_after_connection', 'ask_user', 'deny'] },
    defaultVisibility: { type: 'string', enum: ['visible', 'hidden'] },
    status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
  },
} as const;

/**
 * Registers authenticated admin management routes.
 */
export function registerAdminRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: AdminRouteServices,
): Promise<void> {
  const mutationService = new AdminRegistryMutationService({
    registryRepository: services.registryRepository,
    auditWriter: services.auditWriter,
    environment: config.environment,
  });
  const statusService = new AdminStatusService({
    registryRepository: services.registryRepository,
    auditWriter: services.auditWriter,
    environment: config.environment,
  });
  const toolDiscoveryService = new AdminToolDiscoveryService({
    registryRepository: services.registryRepository,
    providerClient: services.providerMcpClient,
    auditWriter: services.auditWriter,
    environment: config.environment,
    now: () => new Date(),
  });
  const runtimeSafetyService = new AdminRuntimeSafetyService({
    repository: services.runtimeSafetyRepository,
    auditWriter: services.auditWriter,
    environment: config.environment,
  });
  const providerMembershipService = new AdminProviderMembershipService({
    config,
    repository: services.developerMembershipRepository,
    auditWriter: services.auditWriter,
  });
  const providerSubmissionReviewService = new AdminProviderSubmissionReviewService({
    config,
    submissionRepository: services.providerSubmissionRepository,
    registryRepository: services.registryRepository,
    auditWriter: services.auditWriter,
  });
  const mcpServerSubmissionReviewService = new AdminMcpServerSubmissionReviewService({
    config,
    submissionRepository: services.mcpServerSubmissionRepository,
    validationRepository: services.mcpEndpointValidationRepository,
    registryRepository: services.registryRepository,
    auditWriter: services.auditWriter,
  });
  const reviewWorkflowService = new AdminReviewWorkflowService({
    config,
    reviewRepository: services.submissionReviewRepository,
    auditWriter: services.auditWriter,
    providerSubmissionReviewService,
    mcpServerSubmissionReviewService,
  });
  const mcpToolPreviewImportService = new AdminMcpToolPreviewImportService({
    config,
    previewRepository: services.mcpToolPreviewRepository,
    registryRepository: services.registryRepository,
    auditWriter: services.auditWriter,
    now: () => new Date(),
  });
  const marketplaceListingService = new AdminMarketplaceListingService({
    repository: services.marketplaceListingRepository,
    auditWriter: services.auditWriter,
    environment: config.environment,
  });
  const marketplaceBadgeService = new AdminMarketplaceBadgeService({
    repository: services.marketplaceListingRepository,
    auditWriter: services.auditWriter,
    environment: config.environment,
  });
  const commercialService = new AdminCommercialService({
    config,
    commercialRepository: services.commercialReadinessRepository,
    providerAnalyticsRepository: services.providerAnalyticsRepository,
    auditWriter: services.auditWriter,
    now: () => new Date(),
  });
  const organizationPolicyService = new OrganizationMarketplacePolicyService({
    config,
    authService: services.authService,
    repository: services.organizationPolicyRepository,
    auditWriter: services.auditWriter,
  });

  app.get(
    '/admin/session',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: adminSessionResponseJsonSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Read current admin session and capabilities',
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdminSession(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      return reply.send({
        authenticated: true,
        user: currentAdmin.user,
        adminAccess: currentAdmin.adminAccess,
      });
    },
  );

  app.get(
    '/admin/commercial/profiles',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: adminCommercialProfileListResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List safe commercial provider profiles',
        security: [{ PineConnectSession: [] }],
        querystring: adminCommercialProfileListQueryJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdminSession(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      if (hasValidationError(request)) {
        return reply.code(400).send(invalidCommercialRequestBody());
      }

      const query = adminCommercialProfileListQuerySchema.safeParse(request.query);
      if (!query.success) {
        return reply.code(400).send(invalidCommercialRequestBody());
      }

      try {
        const profiles = await commercialService.listProfiles({
          actor: currentAdmin.user,
          requestId: request.id,
          query: query.data,
        });
        request.log.info(
          {
            requestId: request.id,
            adminRole: currentAdmin.adminAccess.role,
            environment: query.data.environment,
            profileCount: profiles.length,
            safeStatus: 'commercial_profiles_listed',
          },
          'Admin commercial profiles listed.',
        );
        return reply.send({ profiles });
      } catch (error) {
        logCommercialError(request, error, 'commercial_profiles_list_failed');
        return sendCommercialError(reply, error);
      }
    },
  );

  app.get(
    '/admin/commercial/providers/:providerId/profile',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: adminCommercialProfileResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Read a safe provider commercial profile',
        security: [{ PineConnectSession: [] }],
        params: adminCommercialProviderParamsJsonSchema,
        querystring: adminCommercialProfileQueryJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdminSession(request, config, services);
      if (!currentAdmin.authenticated) {
        if (currentAdmin.statusCode !== 403) {
          return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
        }

        const params = adminCommercialProviderParamsSchema.safeParse(request.params);
        const query = adminCommercialProfileQuerySchema.safeParse(request.query);
        if (!params.success || !query.success) {
          return reply
            .code(403)
            .send(commercialForbiddenBody('commercial_access_denied'));
        }

        return sendCommercialAdminResolutionFailure(
          request,
          reply,
          commercialService,
          currentAdmin,
          {
            providerId: params.data.providerId,
            environment: query.data.environment,
          },
        );
      }

      if (hasValidationError(request)) {
        return reply.code(400).send(invalidCommercialRequestBody());
      }

      const params = adminCommercialProviderParamsSchema.safeParse(request.params);
      const query = adminCommercialProfileQuerySchema.safeParse(request.query);
      if (!params.success || !query.success) {
        return reply.code(400).send(invalidCommercialRequestBody());
      }

      try {
        const profile = await commercialService.getProfile({
          actor: currentAdmin.user,
          requestId: request.id,
          providerId: params.data.providerId,
          environment: query.data.environment,
        });
        if (profile === null) {
          return reply.code(404).send(commercialProfileNotFoundBody());
        }

        request.log.info(
          {
            requestId: request.id,
            adminRole: currentAdmin.adminAccess.role,
            providerId: params.data.providerId,
            environment: query.data.environment,
            safeStatus: 'commercial_profile_read',
          },
          'Admin commercial profile read.',
        );
        return reply.send({ profile });
      } catch (error) {
        logCommercialError(request, error, 'commercial_profile_read_failed');
        return sendCommercialError(reply, error);
      }
    },
  );

  app.put(
    '/admin/commercial/providers/:providerId/profile',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: adminCommercialProfileResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Upsert safe provider commercial metadata',
        security: [{ PineConnectSession: [] }],
        params: adminCommercialProviderParamsJsonSchema,
        body: adminCommercialProfileUpsertBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdminSession(request, config, services);
      if (!currentAdmin.authenticated) {
        if (currentAdmin.statusCode !== 403) {
          return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
        }

        const params = adminCommercialProviderParamsSchema.safeParse(request.params);
        const body = adminCommercialProfileUpsertBodySchema.safeParse(request.body);
        if (!params.success || !body.success) {
          return reply
            .code(403)
            .send(commercialForbiddenBody('commercial_access_denied'));
        }

        return sendCommercialAdminResolutionFailure(
          request,
          reply,
          commercialService,
          currentAdmin,
          {
            providerId: params.data.providerId,
            environment: body.data.environment,
          },
        );
      }

      if (hasValidationError(request)) {
        return reply.code(400).send(invalidCommercialRequestBody());
      }

      const params = adminCommercialProviderParamsSchema.safeParse(request.params);
      const body = adminCommercialProfileUpsertBodySchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidCommercialRequestBody());
      }

      try {
        const profile = await commercialService.upsertProfile({
          actor: currentAdmin.user,
          requestId: request.id,
          providerId: params.data.providerId,
          body: body.data,
        });
        request.log.info(
          {
            requestId: request.id,
            adminRole: currentAdmin.adminAccess.role,
            providerId: params.data.providerId,
            environment: body.data.environment,
            safeStatus: 'commercial_profile_upserted',
          },
          'Admin commercial profile upserted.',
        );
        return reply.send({ profile });
      } catch (error) {
        logCommercialError(request, error, 'commercial_profile_upsert_failed');
        return sendCommercialError(reply, error);
      }
    },
  );

  app.post(
    '/admin/commercial/providers/:providerId/usage-reports',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          201: adminCommercialUsageReportResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Generate a safe aggregate provider commercial usage report',
        security: [{ PineConnectSession: [] }],
        params: adminCommercialProviderParamsJsonSchema,
        body: adminCommercialUsageReportGenerateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdminSession(request, config, services);
      if (!currentAdmin.authenticated) {
        if (currentAdmin.statusCode !== 403) {
          return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
        }

        const params = adminCommercialProviderParamsSchema.safeParse(request.params);
        const body = adminCommercialReportGenerateBodySchema.safeParse(request.body);
        if (!params.success || !body.success) {
          return reply
            .code(403)
            .send(commercialForbiddenBody('commercial_access_denied'));
        }

        return sendCommercialAdminResolutionFailure(
          request,
          reply,
          commercialService,
          currentAdmin,
          {
            providerId: params.data.providerId,
            environment: body.data.environment,
          },
        );
      }

      if (hasValidationError(request)) {
        return reply.code(400).send(invalidCommercialRequestBody());
      }

      const params = adminCommercialProviderParamsSchema.safeParse(request.params);
      const body = adminCommercialReportGenerateBodySchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidCommercialRequestBody());
      }

      try {
        const report = await commercialService.generateUsageReport({
          actor: currentAdmin.user,
          requestId: request.id,
          providerId: params.data.providerId,
          body: body.data,
        });
        request.log.info(
          {
            requestId: request.id,
            adminRole: currentAdmin.adminAccess.role,
            providerId: params.data.providerId,
            environment: body.data.environment,
            reportId: report.id,
            safeStatus: 'commercial_usage_report_generated',
          },
          'Admin commercial usage report generated.',
        );
        return reply.code(201).send({ report });
      } catch (error) {
        logCommercialError(request, error, 'commercial_usage_report_generate_failed');
        return sendCommercialError(reply, error);
      }
    },
  );

  app.get(
    '/admin/commercial/usage-reports/:reportId',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: adminCommercialUsageReportResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Read a safe aggregate provider commercial usage report',
        security: [{ PineConnectSession: [] }],
        params: adminCommercialReportParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdminSession(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      if (hasValidationError(request)) {
        return reply.code(400).send(invalidCommercialRequestBody());
      }

      const params = adminCommercialReportParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidCommercialRequestBody());
      }

      try {
        const report = await commercialService.getUsageReport({
          actor: currentAdmin.user,
          requestId: request.id,
          reportId: params.data.reportId,
        });
        if (report === null) {
          return reply.code(404).send(commercialReportNotFoundBody());
        }

        request.log.info(
          {
            requestId: request.id,
            adminRole: currentAdmin.adminAccess.role,
            reportId: params.data.reportId,
            providerId: report.providerId,
            environment: report.environment,
            safeStatus: 'commercial_usage_report_read',
          },
          'Admin commercial usage report read.',
        );
        return reply.send({ report });
      } catch (error) {
        logCommercialError(request, error, 'commercial_usage_report_read_failed');
        return sendCommercialError(reply, error);
      }
    },
  );

  app.get(
    '/admin/organizations/marketplace-policy/templates',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: organizationMarketplacePolicyTemplatesResponseJsonSchema,
          401: errorResponseSchema,
          403: organizationMarketplacePolicyForbiddenResponseJsonSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List code-owned organization marketplace policy templates',
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      try {
        const templates = await organizationPolicyService.listTemplates({
          requestId: request.id,
          sessionCookieValue: request.cookies[config.session.cookieName],
        });
        request.log.info(
          {
            requestId: request.id,
            safeStatus: 'organization_marketplace_policy_templates_listed',
            templateCount: templates.length,
          },
          'Organization marketplace policy templates listed.',
        );
        return reply.send({ templates });
      } catch (error) {
        return sendOrganizationMarketplacePolicyError(request, reply, error);
      }
    },
  );

  app.get(
    '/admin/organizations/:organizationId/marketplace-policy',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: organizationMarketplacePolicyResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: organizationMarketplacePolicyForbiddenResponseJsonSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Read an organization marketplace policy',
        security: [{ PineConnectSession: [] }],
        params: organizationMarketplacePolicyParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const params = organizationMarketplacePolicyParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidOrganizationMarketplacePolicyInputBody());
      }

      try {
        const result = await organizationPolicyService.getPolicy({
          context: {
            requestId: request.id,
            sessionCookieValue: request.cookies[config.session.cookieName],
          },
          organizationId: params.data.organizationId,
        });
        request.log.info(
          {
            requestId: request.id,
            organizationId: params.data.organizationId,
            safeStatus: 'organization_marketplace_policy_read',
          },
          'Organization marketplace policy read.',
        );
        return reply.send(toOrganizationMarketplacePolicyResponse(result));
      } catch (error) {
        return sendOrganizationMarketplacePolicyError(request, reply, error);
      }
    },
  );

  app.put(
    '/admin/organizations/:organizationId/marketplace-policy',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: organizationMarketplacePolicyMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: organizationMarketplacePolicyForbiddenResponseJsonSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Update an organization marketplace policy',
        security: [{ PineConnectSession: [] }],
        params: organizationMarketplacePolicyParamsJsonSchema,
        body: organizationMarketplacePolicyUpdateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidOrganizationMarketplacePolicyInputBody());
      }

      const params = organizationMarketplacePolicyParamsSchema.safeParse(request.params);
      const body = organizationMarketplacePolicyUpdateBodySchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidOrganizationMarketplacePolicyInputBody());
      }

      try {
        const result = await organizationPolicyService.updatePolicy({
          context: {
            requestId: request.id,
            sessionCookieValue: request.cookies[config.session.cookieName],
          },
          organizationId: params.data.organizationId,
          policy: toOrganizationMarketplacePolicyUpdateInput(body.data),
        });
        request.log.info(
          {
            requestId: request.id,
            organizationId: params.data.organizationId,
            safeStatus: 'organization_marketplace_policy_updated',
          },
          'Organization marketplace policy updated.',
        );
        return reply.send(toOrganizationMarketplacePolicyMutationResponse(result));
      } catch (error) {
        return sendOrganizationMarketplacePolicyError(request, reply, error);
      }
    },
  );

  app.post(
    '/admin/organizations/:organizationId/marketplace-policy/apply-template',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: organizationMarketplacePolicyMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: organizationMarketplacePolicyForbiddenResponseJsonSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Apply a code-owned organization marketplace policy template',
        security: [{ PineConnectSession: [] }],
        params: organizationMarketplacePolicyParamsJsonSchema,
        body: organizationMarketplacePolicyTemplateApplyBodyJsonSchema,
      },
    },
    async (request, reply) => {
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidOrganizationMarketplacePolicyInputBody());
      }

      const params = organizationMarketplacePolicyParamsSchema.safeParse(request.params);
      const body = organizationMarketplacePolicyApplyTemplateBodySchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidOrganizationMarketplacePolicyInputBody());
      }

      try {
        const result = await organizationPolicyService.applyTemplate({
          context: {
            requestId: request.id,
            sessionCookieValue: request.cookies[config.session.cookieName],
          },
          organizationId: params.data.organizationId,
          templateKey: body.data.templateKey,
        });
        request.log.info(
          {
            requestId: request.id,
            organizationId: params.data.organizationId,
            templateKey: body.data.templateKey,
            safeStatus: 'organization_marketplace_policy_template_applied',
          },
          'Organization marketplace policy template applied.',
        );
        return reply.send(toOrganizationMarketplacePolicyMutationResponse(result));
      } catch (error) {
        return sendOrganizationMarketplacePolicyError(request, reply, error);
      }
    },
  );

  app.get(
    '/admin/marketplace-listings',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: marketplaceListingListResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: marketplaceListingForbiddenResponseJsonSchema,
          503: marketplaceListingUnavailableResponseJsonSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List marketplace listings for Pine admin review',
        security: [{ PineConnectSession: [] }],
        querystring: marketplaceListingListQueryJsonSchema,
      },
    },
    async (request, reply) => {
      const startedAtMs = Date.now();
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return sendMarketplaceAdminResolutionFailure(
          request,
          reply,
          config,
          services,
          currentAdmin,
        );
      }

      const query = marketplaceListingListQuerySchema.safeParse(request.query);
      if (!query.success) {
        return reply.code(400).send(invalidMarketplaceListingInputBody());
      }

      const filters = toMarketplaceListingListFilters(query.data);
      try {
        const listings = await marketplaceListingService.list(filters);
        request.log.info(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            safeStatus: 'marketplace_listing_listed',
            listingCount: listings.length,
            status: filters.status,
            providerSlug: filters.providerSlug,
            mcpServerSlug: filters.mcpServerSlug,
            environment: filters.environment,
            durationMs: Date.now() - startedAtMs,
          },
          'Admin marketplace listings listed.',
        );

        return reply.send({ listings: listings.map(toAdminMarketplaceListingResponse) });
      } catch (error) {
        logMarketplaceListingReadError(request, currentAdmin, {
          action: 'list',
          error,
          durationMs: Date.now() - startedAtMs,
        });
        return reply.code(503).send(marketplaceListingUnavailableBody());
      }
    },
  );

  app.get(
    '/admin/marketplace-listings/:listingId',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: marketplaceListingDetailResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: marketplaceListingForbiddenResponseJsonSchema,
          404: errorResponseSchema,
          503: marketplaceListingUnavailableResponseJsonSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Read safe marketplace listing detail and publish eligibility',
        security: [{ PineConnectSession: [] }],
        params: marketplaceListingParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const startedAtMs = Date.now();
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return sendMarketplaceAdminResolutionFailure(
          request,
          reply,
          config,
          services,
          currentAdmin,
        );
      }

      const params = marketplaceListingParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidMarketplaceListingInputBody());
      }

      try {
        const detail = await marketplaceListingService.getDetail({
          actor: { user: currentAdmin.user, requestId: request.id },
          listingId: params.data.listingId,
        });
        if (detail === null) {
          request.log.info(
            {
              requestId: request.id,
              actorUserId: currentAdmin.user.id,
              listingId: params.data.listingId,
              safeStatus: 'marketplace_listing_not_found',
              durationMs: Date.now() - startedAtMs,
            },
            'Admin marketplace listing detail not found.',
          );
          return reply.code(404).send(marketplaceListingNotFoundBody());
        }

        request.log.info(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            listingId: detail.listing.id,
            providerSlug: detail.listing.providerSlug,
            mcpServerSlug: detail.listing.mcpServerSlug,
            safeStatus: 'marketplace_listing_detail_read',
            publishEligible: detail.publishEligibility?.eligible ?? null,
            publishEligibilityReasons: detail.publishEligibility?.reasons ?? [],
            durationMs: Date.now() - startedAtMs,
          },
          'Admin marketplace listing detail read.',
        );

        return reply.send({
          listing: toAdminMarketplaceListingResponse(detail.listing),
          publishEligibility: detail.publishEligibility
            ? toAdminMarketplaceListingPublishEligibilityResponse(detail.publishEligibility)
            : null,
        });
      } catch (error) {
        logMarketplaceListingReadError(request, currentAdmin, {
          listingId: params.data.listingId,
          action: 'detail',
          error,
          durationMs: Date.now() - startedAtMs,
        });
        return reply.code(503).send(marketplaceListingUnavailableBody());
      }
    },
  );

  app.get(
    '/admin/marketplace/listings/:listingId/badges',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: adminMarketplaceBadgeListResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: marketplaceBadgeForbiddenResponseJsonSchema,
          404: errorResponseSchema,
          503: marketplaceListingUnavailableResponseJsonSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List marketplace verification badge history for Pine admin review',
        security: [{ PineConnectSession: [] }],
        params: marketplaceListingParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const startedAtMs = Date.now();
      const params = marketplaceListingParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidMarketplaceBadgeInputBody());
      }

      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return sendMarketplaceBadgeAdminResolutionFailure(
          request,
          reply,
          marketplaceBadgeService,
          currentAdmin,
          params.data.listingId,
        );
      }

      try {
        const result = await marketplaceBadgeService.list({
          actor: { user: currentAdmin.user, requestId: request.id },
          listingId: params.data.listingId,
        });
        if (result === null) {
          return reply.code(404).send(marketplaceBadgeListingNotFoundBody());
        }

        request.log.info(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            listingId: params.data.listingId,
            badgeCount: result.badges.length,
            safeStatus: 'marketplace_badges_listed',
            durationMs: Date.now() - startedAtMs,
          },
          'Admin marketplace badges listed.',
        );

        return reply.send({
          badges: result.badges.map(toAdminMarketplaceBadgeResponse),
          catalog: result.catalog.map(toAdminMarketplaceBadgeCatalogResponse),
        });
      } catch (error) {
        logMarketplaceBadgeError(request, currentAdmin, {
          listingId: params.data.listingId,
          action: 'list',
          error,
          durationMs: Date.now() - startedAtMs,
        });
        return sendMarketplaceBadgeError(reply, error);
      }
    },
  );

  app.post(
    '/admin/marketplace/listings/:listingId/badges',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: adminMarketplaceBadgeMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: marketplaceBadgeForbiddenResponseJsonSchema,
          404: errorResponseSchema,
          409: {
            anyOf: [
              marketplaceBadgeNotGrantableResponseJsonSchema,
              marketplaceBadgeConflictResponseJsonSchema,
            ],
          },
          503: marketplaceListingUnavailableResponseJsonSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Grant a Pine-reviewed marketplace verification badge',
        security: [{ PineConnectSession: [] }],
        params: marketplaceListingParamsJsonSchema,
        body: marketplaceBadgeGrantBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const startedAtMs = Date.now();
      const params = marketplaceListingParamsSchema.safeParse(request.params);
      const body = marketplaceBadgeGrantBodySchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidMarketplaceBadgeInputBody());
      }

      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return sendMarketplaceBadgeAdminResolutionFailure(
          request,
          reply,
          marketplaceBadgeService,
          currentAdmin,
          params.data.listingId,
        );
      }

      try {
        const badge = await marketplaceBadgeService.grant({
          actor: { user: currentAdmin.user, requestId: request.id },
          listingId: params.data.listingId,
          badgeKey: body.data.badgeKey,
          environment: body.data.environment,
          evidenceSummary: body.data.evidenceSummary,
        });
        if (badge === null) {
          return reply.code(404).send(marketplaceBadgeListingNotFoundBody());
        }

        request.log.info(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            listingId: params.data.listingId,
            badgeKey: badge.badgeKey,
            environment: badge.environment,
            safeStatus: 'marketplace_badge_granted',
            durationMs: Date.now() - startedAtMs,
          },
          'Admin marketplace badge granted.',
        );

        return reply.send({ badge: toAdminMarketplaceBadgeResponse(badge) });
      } catch (error) {
        logMarketplaceBadgeError(request, currentAdmin, {
          listingId: params.data.listingId,
          badgeKey: body.data.badgeKey,
          environment: body.data.environment,
          action: 'grant',
          error,
          durationMs: Date.now() - startedAtMs,
        });
        return sendMarketplaceBadgeError(reply, error);
      }
    },
  );

  app.post(
    '/admin/marketplace/listings/:listingId/badges/:badgeId/revoke',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: adminMarketplaceBadgeMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: marketplaceBadgeForbiddenResponseJsonSchema,
          404: errorResponseSchema,
          503: marketplaceListingUnavailableResponseJsonSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Revoke an active marketplace verification badge',
        security: [{ PineConnectSession: [] }],
        params: marketplaceBadgeParamsJsonSchema,
        body: marketplaceBadgeRevokeBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const startedAtMs = Date.now();
      const params = marketplaceBadgeParamsSchema.safeParse(request.params);
      const body = marketplaceBadgeRevokeBodySchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidMarketplaceBadgeInputBody());
      }

      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return sendMarketplaceBadgeAdminResolutionFailure(
          request,
          reply,
          marketplaceBadgeService,
          currentAdmin,
          params.data.listingId,
        );
      }

      try {
        const badge = await marketplaceBadgeService.revoke({
          actor: { user: currentAdmin.user, requestId: request.id },
          listingId: params.data.listingId,
          badgeId: params.data.badgeId,
          reason: body.data.reason,
        });
        if (badge === null) {
          return reply.code(404).send(marketplaceBadgeListingNotFoundBody());
        }

        request.log.info(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            listingId: params.data.listingId,
            badgeId: params.data.badgeId,
            badgeKey: badge.badgeKey,
            environment: badge.environment,
            safeStatus: 'marketplace_badge_revoked',
            durationMs: Date.now() - startedAtMs,
          },
          'Admin marketplace badge revoked.',
        );

        return reply.send({ badge: toAdminMarketplaceBadgeResponse(badge) });
      } catch (error) {
        logMarketplaceBadgeError(request, currentAdmin, {
          listingId: params.data.listingId,
          badgeId: params.data.badgeId,
          action: 'revoke',
          error,
          durationMs: Date.now() - startedAtMs,
        });
        return sendMarketplaceBadgeError(reply, error);
      }
    },
  );

  app.post(
    '/admin/marketplace-listings/:listingId/review',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: marketplaceListingMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: marketplaceListingForbiddenResponseJsonSchema,
          404: errorResponseSchema,
          409: marketplaceListingInvalidTransitionResponseJsonSchema,
          503: marketplaceListingUnavailableResponseJsonSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Apply a Pine admin marketplace listing review decision',
        security: [{ PineConnectSession: [] }],
        params: marketplaceListingParamsJsonSchema,
        body: marketplaceListingReviewBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const startedAtMs = Date.now();
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return sendMarketplaceAdminResolutionFailure(
          request,
          reply,
          config,
          services,
          currentAdmin,
        );
      }

      const params = marketplaceListingParamsSchema.safeParse(request.params);
      const body = marketplaceListingReviewBodySchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidMarketplaceListingInputBody());
      }

      try {
        const listing = await marketplaceListingService.review({
          actor: { user: currentAdmin.user, requestId: request.id },
          listingId: params.data.listingId,
          decision: body.data.decision,
          summary: body.data.summary,
        });
        if (listing === null) {
          return reply.code(404).send(marketplaceListingNotFoundBody());
        }

        request.log.info(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            listingId: listing.id,
            providerSlug: listing.providerSlug,
            mcpServerSlug: listing.mcpServerSlug,
            safeStatus: 'marketplace_listing_reviewed',
            decision: body.data.decision,
            toStatus: listing.status,
            durationMs: Date.now() - startedAtMs,
          },
          'Admin marketplace listing reviewed.',
        );

        return reply.send({ listing: toAdminMarketplaceListingResponse(listing) });
      } catch (error) {
        logMarketplaceListingMutationError(request, currentAdmin, {
          listingId: params.data.listingId,
          action: 'review',
          error,
          durationMs: Date.now() - startedAtMs,
        });
        return sendMarketplaceListingError(reply, error);
      }
    },
  );

  app.post(
    '/admin/marketplace-listings/:listingId/publish',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: marketplaceListingMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: marketplaceListingForbiddenResponseJsonSchema,
          404: errorResponseSchema,
          409: marketplaceListingPublishConflictResponseJsonSchema,
          503: marketplaceListingUnavailableResponseJsonSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Publish an eligible approved marketplace listing',
        security: [{ PineConnectSession: [] }],
        params: marketplaceListingParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const startedAtMs = Date.now();
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return sendMarketplaceAdminResolutionFailure(
          request,
          reply,
          config,
          services,
          currentAdmin,
        );
      }

      const params = marketplaceListingParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidMarketplaceListingInputBody());
      }

      try {
        const listing = await marketplaceListingService.publish({
          actor: { user: currentAdmin.user, requestId: request.id },
          listingId: params.data.listingId,
        });
        if (listing === null) {
          return reply.code(404).send(marketplaceListingNotFoundBody());
        }

        request.log.info(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            listingId: listing.id,
            providerSlug: listing.providerSlug,
            mcpServerSlug: listing.mcpServerSlug,
            safeStatus: 'marketplace_listing_published',
            targetEnvironments: listing.targetEnvironments,
            securityReviewRequired: listing.securityReviewRequired,
            durationMs: Date.now() - startedAtMs,
          },
          'Admin marketplace listing published.',
        );

        return reply.send({ listing: toAdminMarketplaceListingResponse(listing) });
      } catch (error) {
        logMarketplaceListingMutationError(request, currentAdmin, {
          listingId: params.data.listingId,
          action: 'publish',
          error,
          durationMs: Date.now() - startedAtMs,
        });
        return sendMarketplaceListingError(reply, error);
      }
    },
  );

  app.post(
    '/admin/marketplace-listings/:listingId/unpublish',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: marketplaceListingMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: marketplaceListingForbiddenResponseJsonSchema,
          404: errorResponseSchema,
          409: marketplaceListingInvalidTransitionResponseJsonSchema,
          503: marketplaceListingUnavailableResponseJsonSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Unpublish a published marketplace listing',
        security: [{ PineConnectSession: [] }],
        params: marketplaceListingParamsJsonSchema,
        body: marketplaceListingSummaryBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const startedAtMs = Date.now();
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return sendMarketplaceAdminResolutionFailure(
          request,
          reply,
          config,
          services,
          currentAdmin,
        );
      }

      const params = marketplaceListingParamsSchema.safeParse(request.params);
      const body = marketplaceListingSummaryBodySchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidMarketplaceListingInputBody());
      }

      try {
        const listing = await marketplaceListingService.unpublish({
          actor: { user: currentAdmin.user, requestId: request.id },
          listingId: params.data.listingId,
          summary: body.data.summary,
        });
        if (listing === null) {
          return reply.code(404).send(marketplaceListingNotFoundBody());
        }

        request.log.info(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            listingId: listing.id,
            providerSlug: listing.providerSlug,
            mcpServerSlug: listing.mcpServerSlug,
            safeStatus: 'marketplace_listing_unpublished',
            durationMs: Date.now() - startedAtMs,
          },
          'Admin marketplace listing unpublished.',
        );

        return reply.send({ listing: toAdminMarketplaceListingResponse(listing) });
      } catch (error) {
        logMarketplaceListingMutationError(request, currentAdmin, {
          listingId: params.data.listingId,
          action: 'unpublish',
          error,
          durationMs: Date.now() - startedAtMs,
        });
        return sendMarketplaceListingError(reply, error);
      }
    },
  );

  app.get(
    '/admin/registry/summary',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Read admin registry aggregate counts',
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      return reply.send({
        summary: toAdminRegistrySummary(
          await services.registryRepository.getAdminRegistrySummary(config.environment),
        ),
      });
    },
  );

  app.get(
    '/admin/reviews',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: submissionReviewQueueResponseJsonSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List unified provider and MCP submission review queue',
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      const startTime = Date.now();
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      try {
        const result = await reviewWorkflowService.listQueue();
        request.log.info(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            queueCount: result.reviews.length,
            safeStatus: result.status,
            durationMs: Date.now() - startTime,
          },
          'Admin submission review queue listed.',
        );
        return reply.send({ reviews: result.reviews });
      } catch {
        request.log.error(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            reason: 'submission_review_queue_read_failed',
            durationMs: Date.now() - startTime,
          },
          'Admin submission review queue unavailable.',
        );
        return reply.code(503).send({
          error: 'submission_review_queue_unavailable',
          message: 'Pine Connect could not load submission reviews. Try again shortly.',
        });
      }
    },
  );

  app.get(
    '/admin/reviews/:resourceType/:resourceId',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: submissionReviewDetailResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Read safe unified submission review detail',
        security: [{ PineConnectSession: [] }],
        params: submissionReviewParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const startTime = Date.now();
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      const params = submissionReviewParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        const result = await reviewWorkflowService.getDetail(params.data);
        if (result.status === 'not_found') {
          request.log.info(
            {
              requestId: request.id,
              actorUserId: currentAdmin.user.id,
              resourceType: params.data.resourceType,
              resourceId: params.data.resourceId,
              safeStatus: result.status,
              safeReasonCode: 'submission_review_not_found',
              durationMs: Date.now() - startTime,
            },
            'Admin submission review detail not found.',
          );
          return reply.code(404).send({
            error: 'submission_review_not_found',
            message: 'Pine Connect could not find that submission review.',
          });
        }

        request.log.info(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            resourceType: result.review.item.resourceType,
            resourceId: result.review.item.resourceId,
            providerId: result.review.item.providerId,
            safeStatus: result.status,
            safeReasonCode: 'submission_review_detail_returned',
            durationMs: Date.now() - startTime,
          },
          'Admin submission review detail read.',
        );
        return reply.send({ review: result.review });
      } catch {
        request.log.error(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            resourceType: params.data.resourceType,
            resourceId: params.data.resourceId,
            reason: 'submission_review_detail_read_failed',
            durationMs: Date.now() - startTime,
          },
          'Admin submission review detail unavailable.',
        );
        return reply.code(503).send({
          error: 'submission_review_detail_unavailable',
          message: 'Pine Connect could not load that submission review. Try again shortly.',
        });
      }
    },
  );

  app.post(
    '/admin/reviews/:resourceType/:resourceId/comments',
    {
      config: {
        swaggerTransform: openApiResponses({
          201: {
            type: 'object',
            additionalProperties: false,
            required: ['event'],
            properties: { event: submissionReviewEventJsonSchema },
          },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Add a safe admin review comment',
        security: [{ PineConnectSession: [] }],
        params: submissionReviewParamsJsonSchema,
        body: submissionReviewCommentBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const startTime = Date.now();
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }

      const params = submissionReviewParamsSchema.safeParse(request.params);
      const body = submissionReviewCommentBodySchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        const result = await reviewWorkflowService.addComment({
          requestId: request.id,
          actor: currentAdmin.user,
          resourceType: params.data.resourceType,
          resourceId: params.data.resourceId,
          body: body.data,
        });
        if (result.status === 'not_found') {
          return reply.code(404).send(submissionReviewNotFoundBody());
        }
        if (result.status === 'denied') {
          request.log.warn(
            {
              requestId: request.id,
              actorUserId: currentAdmin.user.id,
              resourceType: params.data.resourceType,
              resourceId: params.data.resourceId,
              safeStatus: result.status,
              safeReasonCode: result.reason,
              durationMs: Date.now() - startTime,
            },
            'Admin submission review comment rejected.',
          );
          return reply.code(400).send({
            error: 'unsafe_review_comment',
            message: 'Pine Connect rejected that review comment because it may contain unsafe material.',
            reason: result.reason,
          });
        }

        request.log.info(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            resourceType: result.event.resourceType,
            resourceId: result.event.resourceId,
            providerId: result.event.providerId,
            safeStatus: result.status,
            safeReasonCode: result.event.safeReasonCode,
            durationMs: Date.now() - startTime,
          },
          'Admin submission review comment added.',
        );
        return reply.code(201).send({ event: result.event });
      } catch {
        request.log.error(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            resourceType: params.data.resourceType,
            resourceId: params.data.resourceId,
            reason: 'submission_review_comment_failed',
            durationMs: Date.now() - startTime,
          },
          'Admin submission review comment failed.',
        );
        return reply.code(503).send({
          error: 'submission_review_comment_unavailable',
          message: 'Pine Connect could not add that review comment. Try again shortly.',
        });
      }
    },
  );

  app.patch(
    '/admin/reviews/:resourceType/:resourceId/checklist',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: {
            type: 'object',
            additionalProperties: false,
            required: ['checklist'],
            properties: { checklist: submissionReviewChecklistJsonSchema },
          },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Update submission review checklist gates',
        security: [{ PineConnectSession: [] }],
        params: submissionReviewParamsJsonSchema,
        body: submissionReviewChecklistPatchBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const startTime = Date.now();
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }

      const params = submissionReviewParamsSchema.safeParse(request.params);
      const body = submissionReviewChecklistPatchBodySchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        const result = await reviewWorkflowService.updateChecklist({
          requestId: request.id,
          actor: currentAdmin.user,
          adminAccess: currentAdmin.adminAccess,
          resourceType: params.data.resourceType,
          resourceId: params.data.resourceId,
          body: body.data,
        });
        if (result.status === 'not_found') {
          return reply.code(404).send(submissionReviewNotFoundBody());
        }
        if (result.status === 'denied') {
          return reply.code(result.reason.startsWith('security_admin') ? 403 : 400).send({
            error: result.reason.startsWith('security_admin')
              ? 'insufficient_admin_role'
              : 'unsafe_review_checklist',
            message: 'Pine Connect could not apply that review checklist update.',
            reason: result.reason,
          });
        }

        request.log.info(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            resourceType: result.checklist.resourceType,
            resourceId: result.checklist.resourceId,
            providerId: result.checklist.providerId,
            safeStatus: result.status,
            safeReasonCode: 'review_checklist_updated',
            durationMs: Date.now() - startTime,
          },
          'Admin submission review checklist updated.',
        );
        return reply.send({ checklist: result.checklist });
      } catch {
        request.log.error(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            resourceType: params.data.resourceType,
            resourceId: params.data.resourceId,
            reason: 'submission_review_checklist_failed',
            durationMs: Date.now() - startTime,
          },
          'Admin submission review checklist failed.',
        );
        return reply.code(503).send({
          error: 'submission_review_checklist_unavailable',
          message: 'Pine Connect could not update that review checklist. Try again shortly.',
        });
      }
    },
  );

  app.post(
    '/admin/reviews/:resourceType/:resourceId/decision',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Apply a submission review decision',
        security: [{ PineConnectSession: [] }],
        params: submissionReviewParamsJsonSchema,
        body: submissionReviewDecisionBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const startTime = Date.now();
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }

      const params = submissionReviewParamsSchema.safeParse(request.params);
      const body = submissionReviewDecisionBodySchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        const result = await reviewWorkflowService.applyDecision({
          requestId: request.id,
          actor: currentAdmin.user,
          adminAccess: currentAdmin.adminAccess,
          resourceType: params.data.resourceType,
          resourceId: params.data.resourceId,
          body: body.data,
        });
        if (result.status === 'not_found') {
          return reply.code(404).send(submissionReviewNotFoundBody());
        }
        if (result.status === 'denied') {
          request.log.warn(
            {
              requestId: request.id,
              actorUserId: currentAdmin.user.id,
              resourceType: params.data.resourceType,
              resourceId: params.data.resourceId,
              safeStatus: result.status,
              safeReasonCode: result.reason,
              durationMs: Date.now() - startTime,
            },
            'Admin submission review decision denied.',
          );
          return reply.code(403).send({
            error: 'submission_review_decision_denied',
            message: 'Pine Connect denied that submission review decision.',
            reason: result.reason,
          });
        }

        request.log.info(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            resourceType: result.event.resourceType,
            resourceId: result.event.resourceId,
            providerId: result.event.providerId,
            safeStatus: result.status,
            safeReasonCode: result.event.safeReasonCode,
            durationMs: Date.now() - startTime,
          },
          'Admin submission review decision applied.',
        );
        return reply.send({ submission: result.submission, event: result.event });
      } catch {
        request.log.error(
          {
            requestId: request.id,
            actorUserId: currentAdmin.user.id,
            resourceType: params.data.resourceType,
            resourceId: params.data.resourceId,
            reason: 'submission_review_decision_failed',
            durationMs: Date.now() - startTime,
          },
          'Admin submission review decision failed.',
        );
        return reply.code(503).send({
          error: 'submission_review_decision_unavailable',
          message: 'Pine Connect could not apply that review decision. Try again shortly.',
        });
      }
    },
  );

  app.get(
    '/admin/provider-memberships',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: adminProviderMembershipListResponseJsonSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List provider developer memberships for admin management',
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      try {
        return reply.send({ memberships: await providerMembershipService.listMemberships() });
      } catch {
        request.log.error(
          {
            requestId: request.id,
            reason: 'provider_membership_read_failed',
          },
          'Admin provider developer membership read failed.',
        );
        return reply.code(503).send(providerMembershipReadUnavailableBody());
      }
    },
  );

  app.get(
    '/admin/provider-submissions',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List provider submissions for admin review',
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      try {
        return sendProviderSubmissionReviewResult(
          reply,
          await providerSubmissionReviewService.listSubmissions(),
        );
      } catch {
        request.log.error(
          {
            requestId: request.id,
            reason: 'provider_submission_repository_unavailable',
          },
          'Admin provider submission review queue unavailable.',
        );
        return reply.code(503).send({
          error: 'provider_submission_review_unavailable',
          message: 'Pine Connect could not load provider submissions. Try again shortly.',
        });
      }
    },
  );

  app.post(
    '/admin/provider-submissions/:submissionId/review',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: mcpToolPreviewRunsResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Review a submitted provider profile draft',
        security: [{ PineConnectSession: [] }],
        params: providerSubmissionParamsJsonSchema,
        body: providerSubmissionReviewBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }

      const params = providerSubmissionParamsSchema.safeParse(request.params);
      const body = adminProviderSubmissionReviewSchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        return sendProviderSubmissionReviewResult(
          reply,
          await providerSubmissionReviewService.review({
            requestId: request.id,
            actor: currentAdmin.user,
            submissionId: params.data.submissionId,
            body: body.data,
          }),
        );
      } catch {
        request.log.error(
          {
            requestId: request.id,
            reason: 'provider_submission_review_failed',
          },
          'Admin provider submission review failed.',
        );
        return reply.code(503).send({
          error: 'provider_submission_review_unavailable',
          message: 'Pine Connect could not review that provider submission. Try again shortly.',
        });
      }
    },
  );

  app.get(
    '/admin/mcp-server-submissions',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List MCP server submissions for admin review',
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      try {
        return sendMcpServerSubmissionReviewResult(
          reply,
          await mcpServerSubmissionReviewService.listSubmissions(),
        );
      } catch {
        request.log.error(
          {
            requestId: request.id,
            reason: 'mcp_server_submission_repository_unavailable',
          },
          'Admin MCP server submission review queue unavailable.',
        );
        return reply.code(503).send({
          error: 'mcp_server_submission_review_unavailable',
          message: 'Pine Connect could not load MCP server submissions. Try again shortly.',
        });
      }
    },
  );

  app.get(
    '/admin/mcp-server-submissions/:submissionId/validation-runs',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List safe MCP endpoint validation evidence for admin review',
        security: [{ PineConnectSession: [] }],
        params: providerSubmissionParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      const params = mcpServerSubmissionParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        return sendMcpServerSubmissionReviewResult(
          reply,
          await mcpServerSubmissionReviewService.listValidationRuns(params.data.submissionId),
        );
      } catch {
        request.log.error(
          {
            requestId: request.id,
            reason: 'mcp_endpoint_validation_evidence_read_failed',
          },
          'Admin MCP endpoint validation evidence read failed.',
        );
        return reply.code(503).send({
          error: 'mcp_endpoint_validation_evidence_unavailable',
          message: 'Pine Connect could not load MCP endpoint validation evidence. Try again shortly.',
        });
      }
    },
  );

  app.get(
    '/admin/mcp-server-submissions/:submissionId/tool-previews',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: mcpToolPreviewRunsResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List safe MCP tool preview evidence for admin review',
        security: [{ PineConnectSession: [] }],
        params: providerSubmissionParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      const params = mcpServerSubmissionParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        return sendAdminMcpToolPreviewImportResult(
          reply,
          await mcpToolPreviewImportService.listForSubmission(params.data.submissionId),
        );
      } catch {
        request.log.error(
          {
            requestId: request.id,
            reason: 'mcp_tool_preview_evidence_read_failed',
          },
          'Admin MCP tool preview evidence read failed.',
        );
        return reply.code(503).send({
          error: 'mcp_tool_preview_evidence_unavailable',
          message: 'Pine Connect could not load MCP tool preview evidence. Try again shortly.',
        });
      }
    },
  );

  app.post(
    '/admin/tool-preview-runs/:previewRunId/import',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: adminMcpToolPreviewImportResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Import safe MCP tool preview evidence into admin tool review',
        security: [{ PineConnectSession: [] }],
        params: mcpToolPreviewRunParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }

      const params = mcpToolPreviewRunParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        return sendAdminMcpToolPreviewImportResult(
          reply,
          await mcpToolPreviewImportService.importPreviewRun({
            requestId: request.id,
            actor: currentAdmin.user,
            adminAccess: currentAdmin.adminAccess,
            previewRunId: params.data.previewRunId,
          }),
        );
      } catch {
        request.log.error(
          {
            requestId: request.id,
            previewRunId: params.data.previewRunId,
            reason: 'mcp_tool_preview_import_failed',
          },
          'Admin MCP tool preview import failed.',
        );
        return reply.code(503).send({
          error: 'mcp_tool_preview_import_unavailable',
          message: 'Pine Connect could not import that MCP tool preview. Try again shortly.',
        });
      }
    },
  );

  app.post(
    '/admin/mcp-server-submissions/:submissionId/review',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Review a submitted MCP server and endpoint draft',
        security: [{ PineConnectSession: [] }],
        params: providerSubmissionParamsJsonSchema,
        body: mcpServerSubmissionReviewBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }

      const params = mcpServerSubmissionParamsSchema.safeParse(request.params);
      const body = adminMcpServerSubmissionReviewSchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        return sendMcpServerSubmissionReviewResult(
          reply,
          await mcpServerSubmissionReviewService.review({
            requestId: request.id,
            actor: currentAdmin.user,
            adminAccess: currentAdmin.adminAccess,
            submissionId: params.data.submissionId,
            body: body.data,
          }),
        );
      } catch {
        request.log.error(
          {
            requestId: request.id,
            reason: 'mcp_server_submission_review_failed',
          },
          'Admin MCP server submission review failed.',
        );
        return reply.code(503).send({
          error: 'mcp_server_submission_review_unavailable',
          message: 'Pine Connect could not review that MCP server submission. Try again shortly.',
        });
      }
    },
  );

  app.post(
    '/admin/provider-memberships',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          201: adminProviderMembershipMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Create a provider developer membership',
        security: [{ PineConnectSession: [] }],
        body: providerMembershipCreateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyProviderMembershipMutation(request, currentAdmin));
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidProviderMembershipInputBody());
      }

      const input = adminProviderMembershipCreateSchema.safeParse(request.body);
      if (!input.success) {
        return reply.code(400).send(invalidProviderMembershipInputBody());
      }

      try {
        const membership = await providerMembershipService.createMembership({
          actor: currentAdmin.user,
          requestId: request.id,
          input: input.data,
        });
        return reply.code(201).send({ membership });
      } catch {
        request.log.error(
          {
            requestId: request.id,
            reason: 'provider_membership_mutation_failed',
          },
          'Admin provider developer membership create failed.',
        );
        return reply.code(503).send(providerMembershipMutationUnavailableBody());
      }
    },
  );

  app.patch(
    '/admin/provider-memberships/:membershipId',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: adminProviderMembershipMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Update a provider developer membership',
        security: [{ PineConnectSession: [] }],
        params: providerMembershipParamsJsonSchema,
        body: providerMembershipUpdateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyProviderMembershipMutation(request, currentAdmin));
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidProviderMembershipInputBody());
      }

      const params = request.params as { readonly membershipId: string };
      const membershipId = z.string().uuid().safeParse(params.membershipId);
      const input = adminProviderMembershipUpdateSchema.safeParse(request.body);
      if (!membershipId.success || !input.success) {
        return reply.code(400).send(invalidProviderMembershipInputBody());
      }

      try {
        const membership = await providerMembershipService.updateMembership({
          actor: currentAdmin.user,
          requestId: request.id,
          membershipId: membershipId.data,
          input: input.data,
        });
        if (membership === null) {
          return reply.code(404).send(providerMembershipNotFoundBody());
        }

        return reply.send({ membership });
      } catch {
        request.log.error(
          {
            requestId: request.id,
            reason: 'provider_membership_mutation_failed',
          },
          'Admin provider developer membership update failed.',
        );
        return reply.code(503).send(providerMembershipMutationUnavailableBody());
      }
    },
  );

  app.get(
    '/admin/audit-events',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: maskedAuditEventsResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List masked audit events for admin security views',
        security: [{ PineConnectSession: [] }],
        querystring: auditEventReadQueryJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canViewSecurity) {
        request.log.warn(
          {
            requestId: request.id,
            reason: 'admin_audit_events_read_denied',
          },
          'Admin audit event read denied.',
        );
        return reply.code(403).send(securityReadForbiddenBody());
      }

      const filters = auditEventReadFilterSchema.safeParse(request.query);
      if (!filters.success) {
        request.log.warn(
          {
            requestId: request.id,
            reason: 'invalid_audit_event_filter',
          },
          'Admin audit event filter validation failed.',
        );
        return reply.code(400).send(invalidAuditEventFilterBody());
      }

      try {
        const { events, limit } = await services.auditEventReader.listAuditEvents(filters.data);
        return reply.send({ events, limit });
      } catch {
        request.log.error(
          {
            requestId: request.id,
            reason: 'admin_audit_events_read_failed',
          },
          'Admin audit event read failed.',
        );
        return reply.code(503).send(auditEventReaderUnavailableBody());
      }
    },
  );

  app.get(
    '/admin/operations/summary',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: operationsSummaryResponseJsonSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Read safe operations health summary for admin views',
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      try {
        return reply.send(await services.auditEventReader.getOperationsSummary(config.environment));
      } catch {
        request.log.error(
          {
            requestId: request.id,
            reason: 'admin_operations_summary_read_failed',
          },
          'Admin operations summary read failed.',
        );
        return reply.code(503).send(operationsSummaryUnavailableBody());
      }
    },
  );

  app.get(
    '/admin/runtime-safety',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: adminRuntimeSafetyControlsResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Read safe runtime safety controls for admin views',
        security: [{ PineConnectSession: [] }],
        querystring: runtimeSafetyReadQueryJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      const filters = runtimeSafetyReadQuerySchema.safeParse(request.query);
      if (!filters.success) {
        request.log.warn(
          {
            requestId: request.id,
            reason: 'invalid_runtime_safety_input',
          },
          'Admin runtime safety read validation failed.',
        );
        return reply.code(400).send(invalidRuntimeSafetyInputBody());
      }

      try {
        return reply.send(
          await runtimeSafetyService.listRuntimeSafetyControls(
            { user: currentAdmin.user, requestId: request.id },
            toRuntimeSafetyFilters(filters.data),
          ),
        );
      } catch (error) {
        return sendRuntimeSafetyError(request, reply, error);
      }
    },
  );

  app.post(
    '/admin/runtime-safety/kill-switches',
    {
      config: {
        swaggerTransform: openApiResponses({
          201: adminRuntimeSafetyKillSwitchMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Activate an emergency runtime kill switch',
        security: [{ PineConnectSession: [] }],
        body: adminRuntimeSafetyKillSwitchCreateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidRuntimeSafetyInputBody());
      }

      const input = runtimeSafetyKillSwitchCreateSchema.safeParse(request.body);
      if (!input.success) {
        request.log.warn(
          {
            requestId: request.id,
            reason: 'invalid_runtime_safety_input',
          },
          'Admin runtime safety kill-switch validation failed.',
        );
        return reply.code(400).send(invalidRuntimeSafetyInputBody());
      }

      try {
        const killSwitch = await runtimeSafetyService.activateKillSwitch(
          { user: currentAdmin.user, requestId: request.id },
          toActivateKillSwitchInput(input.data),
        );
        return reply.code(201).send({ killSwitch });
      } catch (error) {
        return sendRuntimeSafetyError(request, reply, error);
      }
    },
  );

  app.post(
    '/admin/runtime-safety/kill-switches/:id/deactivate',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: adminRuntimeSafetyKillSwitchMutationResponseJsonSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Deactivate an emergency runtime kill switch',
        security: [{ PineConnectSession: [] }],
        params: runtimeSafetyKillSwitchParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      const params = runtimeSafetyKillSwitchParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(404).send(runtimeSafetyControlNotFoundBody());
      }

      try {
        const killSwitch = await runtimeSafetyService.deactivateKillSwitch(
          { user: currentAdmin.user, requestId: request.id },
          params.data.id,
        );
        if (killSwitch === null) {
          return reply.code(404).send(runtimeSafetyControlNotFoundBody());
        }

        return reply.send({ killSwitch });
      } catch (error) {
        return sendRuntimeSafetyError(request, reply, error);
      }
    },
  );

  app.post(
    '/admin/runtime-safety/rate-limit-policies',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: adminRuntimeSafetyRateLimitPolicyMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Upsert a runtime rate-limit policy',
        security: [{ PineConnectSession: [] }],
        body: adminRuntimeSafetyRateLimitPolicyUpsertBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidRuntimeSafetyInputBody());
      }

      const input = runtimeSafetyRateLimitPolicyUpsertSchema.safeParse(request.body);
      if (!input.success) {
        request.log.warn(
          {
            requestId: request.id,
            reason: 'invalid_runtime_safety_input',
          },
          'Admin runtime safety rate-limit policy validation failed.',
        );
        return reply.code(400).send(invalidRuntimeSafetyInputBody());
      }

      try {
        const rateLimitPolicy = await runtimeSafetyService.upsertRateLimitPolicy(
          { user: currentAdmin.user, requestId: request.id },
          toUpsertRateLimitPolicyInput(input.data),
        );
        if (rateLimitPolicy === null) {
          return reply.code(404).send(runtimeSafetyControlNotFoundBody());
        }

        return reply.send({ rateLimitPolicy });
      } catch (error) {
        return sendRuntimeSafetyError(request, reply, error);
      }
    },
  );

  app.get(
    '/admin/providers',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List provider companies for admin registry views',
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      return reply.send({
        providers: (await services.registryRepository.listAdminProviders(config.environment)).map(
          toAdminProviderSummary,
        ),
      });
    },
  );

  app.post(
    '/admin/providers',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          201: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          409: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Create a provider company in the admin registry',
        security: [{ PineConnectSession: [] }],
        body: providerCreateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const input = providerInputSchema.safeParse(request.body);
      if (!input.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        const provider = await mutationService.createProvider({
          actorUserId: currentAdmin.user.id,
          requestId: request.id,
          input: input.data,
        });
        return reply.code(201).send({ provider: toAdminProviderMutationResponse(provider) });
      } catch (error) {
        return sendRegistryMutationError(reply, error);
      }
    },
  );

  app.get(
    '/admin/providers/:providerSlug',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Read one provider company for admin registry views',
        security: [{ PineConnectSession: [] }],
        params: providerParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      const params = request.params as { readonly providerSlug: string };
      const provider = await services.registryRepository.getAdminProvider(
        params.providerSlug,
        config.environment,
      );
      if (provider === null) {
        return reply.code(404).send({
          error: 'provider_not_found',
          message: 'Pine Connect could not find that provider.',
        });
      }

      return reply.send({ provider: toAdminProviderDetails(provider) });
    },
  );

  app.patch(
    '/admin/providers/:providerSlug',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Update a provider company in the admin registry',
        security: [{ PineConnectSession: [] }],
        params: providerParamsJsonSchema,
        body: providerUpdateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const params = request.params as { readonly providerSlug: string };
      const providerSlug = slugSchema.safeParse(params.providerSlug);
      const input = providerUpdateInputSchema.safeParse(request.body);
      if (!providerSlug.success || !input.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        const provider = await mutationService.updateProvider({
          actorUserId: currentAdmin.user.id,
          requestId: request.id,
          providerSlug: providerSlug.data,
          input: input.data,
        });
        if (provider === null) {
          return reply.code(404).send(providerNotFoundBody());
        }

        return reply.send({ provider: toAdminProviderMutationResponse(provider) });
      } catch (error) {
        return sendRegistryMutationError(reply, error);
      }
    },
  );

  app.patch(
    '/admin/providers/:providerSlug/status',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: providerStatusMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Update provider company status',
        security: [{ PineConnectSession: [] }],
        params: providerParamsJsonSchema,
        body: statusUpdateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const params = request.params as { readonly providerSlug: string };
      const providerSlug = slugSchema.safeParse(params.providerSlug);
      const input = statusUpdateInputSchema.safeParse(request.body);
      if (!providerSlug.success || !input.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const provider = await statusService.updateProviderStatus({
        actorUserId: currentAdmin.user.id,
        requestId: request.id,
        providerSlug: providerSlug.data,
        status: input.data.status,
      });
      if (provider === null) {
        return reply.code(404).send(providerNotFoundBody());
      }

      return reply.send({ provider: toAdminProviderStatusMutationResponse(provider) });
    },
  );

  app.get(
    '/admin/providers/:providerSlug/mcp-servers',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List MCP servers under one provider for admin registry views',
        security: [{ PineConnectSession: [] }],
        params: providerParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      const params = request.params as { readonly providerSlug: string };
      return reply.send({
        mcpServers: (
          await services.registryRepository.listAdminMcpServers(
            params.providerSlug,
            config.environment,
          )
        ).map(toAdminMcpServerSummary),
      });
    },
  );

  app.post(
    '/admin/providers/:providerSlug/mcp-servers',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          201: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Create an MCP server under a provider in the admin registry',
        security: [{ PineConnectSession: [] }],
        params: providerParamsJsonSchema,
        body: mcpServerCreateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const params = request.params as { readonly providerSlug: string };
      const providerSlug = slugSchema.safeParse(params.providerSlug);
      if (!providerSlug.success || !isPlainRecord(request.body)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }
      const input = mcpServerInputSchema.safeParse({
        ...request.body,
        providerSlug: providerSlug.data,
      });
      if (!input.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        const mcpServer = await mutationService.createMcpServer({
          actorUserId: currentAdmin.user.id,
          requestId: request.id,
          input: input.data,
        });
        return reply.code(201).send({
          mcpServer: toAdminMcpServerMutationResponse(
            providerSlug.data,
            mcpServer,
            input.data.categorySlug,
          ),
        });
      } catch (error) {
        return sendRegistryMutationError(reply, error);
      }
    },
  );

  app.patch(
    '/admin/providers/:providerSlug/mcp-servers/:mcpServerSlug',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Update an MCP server in the admin registry',
        security: [{ PineConnectSession: [] }],
        params: mcpServerParamsJsonSchema,
        body: mcpServerUpdateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const params = request.params as {
        readonly providerSlug: string;
        readonly mcpServerSlug: string;
      };
      const providerSlug = slugSchema.safeParse(params.providerSlug);
      const mcpServerSlug = slugSchema.safeParse(params.mcpServerSlug);
      const input = mcpServerUpdateInputSchema.safeParse(request.body);
      if (!providerSlug.success || !mcpServerSlug.success || !input.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        const mcpServer = await mutationService.updateMcpServer({
          actorUserId: currentAdmin.user.id,
          requestId: request.id,
          providerSlug: providerSlug.data,
          mcpServerSlug: mcpServerSlug.data,
          input: input.data,
        });
        if (mcpServer === null) {
          return reply.code(404).send(mcpServerNotFoundBody());
        }

        return reply.send({
          mcpServer: toAdminMcpServerMutationResponse(
            providerSlug.data,
            mcpServer,
            input.data.categorySlug,
          ),
        });
      } catch (error) {
        return sendRegistryMutationError(reply, error);
      }
    },
  );

  app.patch(
    '/admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/status',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: mcpServerStatusMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Update MCP server status',
        security: [{ PineConnectSession: [] }],
        params: mcpServerParamsJsonSchema,
        body: statusUpdateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const params = request.params as {
        readonly providerSlug: string;
        readonly mcpServerSlug: string;
      };
      const providerSlug = slugSchema.safeParse(params.providerSlug);
      const mcpServerSlug = slugSchema.safeParse(params.mcpServerSlug);
      const input = statusUpdateInputSchema.safeParse(request.body);
      if (!providerSlug.success || !mcpServerSlug.success || !input.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const mcpServer = await statusService.updateMcpServerStatus({
        actorUserId: currentAdmin.user.id,
        requestId: request.id,
        providerSlug: providerSlug.data,
        mcpServerSlug: mcpServerSlug.data,
        status: input.data.status,
      });
      if (mcpServer === null) {
        return reply.code(404).send(mcpServerNotFoundBody());
      }

      return reply.send({ mcpServer: toAdminMcpServerStatusMutationResponse(mcpServer) });
    },
  );

  app.get(
    '/admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List safe MCP endpoint summaries for one provider MCP server',
        security: [{ PineConnectSession: [] }],
        params: mcpServerParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      const params = request.params as {
        readonly providerSlug: string;
        readonly mcpServerSlug: string;
      };
      const providerSlug = slugSchema.safeParse(params.providerSlug);
      const mcpServerSlug = slugSchema.safeParse(params.mcpServerSlug);
      if (!providerSlug.success || !mcpServerSlug.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      return reply.send({
        endpoints: (
          await services.registryRepository.listAdminMcpEndpoints(
            providerSlug.data,
            mcpServerSlug.data,
          )
        ).map(toAdminMcpEndpointSummary),
      });
    },
  );

  app.post(
    '/admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          201: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Create an MCP endpoint under a provider MCP server',
        security: [{ PineConnectSession: [] }],
        params: mcpServerParamsJsonSchema,
        body: mcpEndpointCreateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const params = request.params as {
        readonly providerSlug: string;
        readonly mcpServerSlug: string;
      };
      const providerSlug = slugSchema.safeParse(params.providerSlug);
      const mcpServerSlug = slugSchema.safeParse(params.mcpServerSlug);
      if (!providerSlug.success || !mcpServerSlug.success || !isPlainRecord(request.body)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }
      const input = mcpEndpointInputSchema.safeParse({
        ...request.body,
        providerSlug: providerSlug.data,
        mcpServerSlug: mcpServerSlug.data,
      });
      if (!input.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        const endpoint = await mutationService.createMcpEndpoint({
          actorUserId: currentAdmin.user.id,
          requestId: request.id,
          input: input.data,
        });
        return reply.code(201).send({
          endpoint: toAdminMcpEndpointMutationResponse(
            providerSlug.data,
            mcpServerSlug.data,
            endpoint,
          ),
        });
      } catch (error) {
        return sendRegistryMutationError(reply, error);
      }
    },
  );

  app.patch(
    '/admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints/:environment',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Update an MCP endpoint under a provider MCP server',
        security: [{ PineConnectSession: [] }],
        params: mcpEndpointParamsJsonSchema,
        body: mcpEndpointUpdateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const params = request.params as {
        readonly providerSlug: string;
        readonly mcpServerSlug: string;
        readonly environment: EndpointEnvironment;
      };
      const providerSlug = slugSchema.safeParse(params.providerSlug);
      const mcpServerSlug = slugSchema.safeParse(params.mcpServerSlug);
      const input = mcpEndpointUpdateInputSchema.safeParse(request.body);
      if (
        !providerSlug.success ||
        !mcpServerSlug.success ||
        !input.success ||
        (params.environment === 'prod' && input.data.authType === 'none')
      ) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        const endpoint = await mutationService.updateMcpEndpoint({
          actorUserId: currentAdmin.user.id,
          requestId: request.id,
          providerSlug: providerSlug.data,
          mcpServerSlug: mcpServerSlug.data,
          environment: params.environment,
          input: input.data,
        });
        if (endpoint === null) {
          return reply.code(404).send(mcpEndpointNotFoundBody());
        }

        return reply.send({
          endpoint: toAdminMcpEndpointMutationResponse(
            providerSlug.data,
            mcpServerSlug.data,
            endpoint,
          ),
        });
      } catch (error) {
        return sendRegistryMutationError(reply, error);
      }
    },
  );

  app.patch(
    '/admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints/:environment/status',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: mcpEndpointStatusMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Update MCP endpoint status',
        security: [{ PineConnectSession: [] }],
        params: mcpEndpointParamsJsonSchema,
        body: statusUpdateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const params = request.params as {
        readonly providerSlug: string;
        readonly mcpServerSlug: string;
        readonly environment: EndpointEnvironment;
      };
      const providerSlug = slugSchema.safeParse(params.providerSlug);
      const mcpServerSlug = slugSchema.safeParse(params.mcpServerSlug);
      const input = statusUpdateInputSchema.safeParse(request.body);
      if (!providerSlug.success || !mcpServerSlug.success || !input.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      try {
        const endpoint = await statusService.updateMcpEndpointStatus({
          actorUserId: currentAdmin.user.id,
          requestId: request.id,
          providerSlug: providerSlug.data,
          mcpServerSlug: mcpServerSlug.data,
          environment: params.environment,
          status: input.data.status,
        });
        if (endpoint === null) {
          return reply.code(404).send(mcpEndpointNotFoundBody());
        }

        return reply.send({ endpoint: toAdminMcpEndpointStatusMutationResponse(endpoint) });
      } catch (error) {
        return sendRegistryMutationError(reply, error);
      }
    },
  );

  app.get(
    '/admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/tools',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'List safe MCP tool summaries for one provider MCP server',
        security: [{ PineConnectSession: [] }],
        params: mcpServerParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }

      const params = request.params as {
        readonly providerSlug: string;
        readonly mcpServerSlug: string;
      };
      const providerSlug = slugSchema.safeParse(params.providerSlug);
      const mcpServerSlug = slugSchema.safeParse(params.mcpServerSlug);
      if (!providerSlug.success || !mcpServerSlug.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const server = await services.registryRepository.getMcpServerWithTools(
        providerSlug.data,
        mcpServerSlug.data,
      );
      if (server === null) {
        return reply.code(404).send(mcpServerNotFoundBody());
      }

      return reply.send({
        tools: (
          await services.registryRepository.listAdminMcpTools(providerSlug.data, mcpServerSlug.data)
        ).map(toAdminMcpToolSummary),
      });
    },
  );

  app.post(
    '/admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/tools/discover',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          424: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Discover MCP tools from one configured endpoint',
        security: [{ PineConnectSession: [] }],
        params: mcpServerParamsJsonSchema,
        body: toolDiscoverBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }
      if (hasValidationError(request) || !isPlainRecord(request.body)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const params = request.params as {
        readonly providerSlug: string;
        readonly mcpServerSlug: string;
      };
      const providerSlug = slugSchema.safeParse(params.providerSlug);
      const mcpServerSlug = slugSchema.safeParse(params.mcpServerSlug);
      const endpointEnvironment = parseEndpointEnvironment(request.body.environment);
      if (!providerSlug.success || !mcpServerSlug.success || endpointEnvironment === null) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const result = await toolDiscoveryService.discoverTools({
        actorUserId: currentAdmin.user.id,
        requestId: request.id,
        providerSlug: providerSlug.data,
        mcpServerSlug: mcpServerSlug.data,
        endpointEnvironment,
      });
      if (!result.ok) {
        return sendDiscoveryError(reply, result.error);
      }

      return reply.send({ tools: result.tools.map(toAdminMcpToolSummary) });
    },
  );

  app.patch(
    '/admin/tools/:toolId',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Update reviewed MCP tool metadata',
        security: [{ PineConnectSession: [] }],
        params: toolParamsJsonSchema,
        body: mcpToolUpdateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const params = request.params as { readonly toolId: string };
      const input = mcpToolUpdateInputSchema.safeParse(request.body);
      if (!input.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const tool = await toolDiscoveryService.updateToolMetadata({
        actorUserId: currentAdmin.user.id,
        requestId: request.id,
        toolId: params.toolId,
        input: input.data,
      });
      if (tool === null) {
        return reply.code(404).send(toolNotFoundBody());
      }

      return reply.send({ tool: toAdminMcpToolSummary(tool) });
    },
  );

  app.patch(
    '/admin/tools/:toolId/status',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: mcpToolStatusMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Admin'],
        summary: 'Update MCP tool status',
        security: [{ PineConnectSession: [] }],
        params: toolParamsJsonSchema,
        body: statusUpdateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentAdmin = await requireAdmin(request, config, services);
      if (!currentAdmin.authenticated) {
        return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
      }
      if (!currentAdmin.adminAccess.canMutateRegistry) {
        return reply.code(403).send(denyRegistryMutation(request, currentAdmin));
      }
      if (hasValidationError(request)) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const params = request.params as { readonly toolId: string };
      const input = statusUpdateInputSchema.safeParse(request.body);
      if (!input.success) {
        return reply.code(400).send(invalidRegistryInputBody());
      }

      const tool = await statusService.updateMcpToolStatus({
        actorUserId: currentAdmin.user.id,
        requestId: request.id,
        toolId: params.toolId,
        status: input.data.status,
      });
      if (tool === null) {
        return reply.code(404).send(toolNotFoundBody());
      }

      return reply.send({ tool: toAdminMcpToolStatusMutationResponse(tool) });
    },
  );

  return Promise.resolve();
}

async function sendMarketplaceAdminResolutionFailure(
  request: FastifyRequest,
  reply: FastifyReply,
  config: PineConfig,
  services: Pick<AdminRouteServices, 'auditWriter'>,
  currentAdmin: Extract<AdminResolution, { readonly authenticated: false }>,
) {
  if (currentAdmin.statusCode === 403) {
    await writeMarketplaceListingAccessDeniedAuditEvent({
      writer: services.auditWriter,
      actorUserId: currentAdmin.actorUserId,
      requestId: request.id,
      environment: config.environment,
      reasonCode: currentAdmin.body.error,
    });

    return reply
      .code(403)
      .send(marketplaceListingForbiddenBody(currentAdmin.body.error));
  }

  return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
}

async function sendMarketplaceBadgeAdminResolutionFailure(
  request: FastifyRequest,
  reply: FastifyReply,
  service: AdminMarketplaceBadgeService,
  currentAdmin: Extract<AdminResolution, { readonly authenticated: false }>,
  listingId: string,
) {
  if (currentAdmin.statusCode === 403) {
    await service.writeAccessDenied({
      actorUserId: currentAdmin.actorUserId,
      requestId: request.id,
      listingId,
      reasonCode: currentAdmin.body.error,
    });

    return reply
      .code(403)
      .send(marketplaceBadgeForbiddenBody(currentAdmin.body.error));
  }

  return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
}

async function sendCommercialAdminResolutionFailure(
  request: FastifyRequest,
  reply: FastifyReply,
  service: AdminCommercialService,
  currentAdmin: Extract<AdminResolution, { readonly authenticated: false }>,
  context: {
    readonly providerId: string;
    readonly environment: 'local' | 'dev' | 'uat' | 'prod';
  },
) {
  if (currentAdmin.statusCode === 403) {
    try {
      await service.writeProfileAccessDenied({
        actorUserId: currentAdmin.actorUserId,
        requestId: request.id,
        providerId: context.providerId,
        environment: context.environment,
      });
    } catch {
      // Denial must remain safe even if audit storage is temporarily unavailable.
    }

    return reply
      .code(403)
      .send(commercialForbiddenBody('commercial_access_denied'));
  }

  return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
}

function toAdminMarketplaceListingResponse(listing: StoredMarketplaceListing) {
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
    categorySlugs: listing.categorySlugs,
    tags: listing.tags,
    targetEnvironments: listing.targetEnvironments,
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

function toAdminMarketplaceBadgeResponse(badge: StoredMarketplaceVerificationBadge) {
  return {
    id: badge.id,
    listingId: badge.listingId,
    badgeKey: badge.badgeKey,
    label: badge.label,
    environment: badge.environment,
    evidenceSummary: badge.evidenceSummary,
    status: badge.status,
    grantedByUserId: badge.grantedByUserId,
    revokedByUserId: badge.revokedByUserId,
    grantedAt: badge.grantedAt.toISOString(),
    revokedAt: badge.revokedAt?.toISOString() ?? null,
    updatedAt: badge.updatedAt.toISOString(),
  };
}

function toAdminMarketplaceBadgeCatalogResponse(input: {
  readonly key: string;
  readonly label: string;
  readonly description: string;
  readonly sensitivity: string;
  readonly eligibleListingStatuses: readonly string[];
  readonly allowedEnvironments: readonly string[];
}) {
  return {
    key: input.key,
    label: input.label,
    description: input.description,
    sensitivity: input.sensitivity,
    eligibleListingStatuses: input.eligibleListingStatuses,
    allowedEnvironments: input.allowedEnvironments,
  };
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

function toAdminMarketplaceListingPublishEligibilityResponse(
  eligibility: MarketplaceListingPublishEligibility,
) {
  return {
    listingId: eligibility.listingId,
    eligible: eligibility.eligible,
    reasons: eligibility.reasons,
    requiresSecurityAdmin: eligibility.requiresSecurityAdmin,
    activeEndpointEnvironments: eligibility.activeEndpointEnvironments,
  };
}

function invalidMarketplaceListingInputBody() {
  return {
    error: 'invalid_marketplace_listing_input',
    message: 'Pine Connect could not validate that marketplace listing request.',
  };
}

function invalidMarketplaceBadgeInputBody() {
  return {
    error: 'marketplace_badge_invalid_input',
    message: 'Pine Connect could not validate that marketplace badge request.',
  };
}

function marketplaceListingNotFoundBody() {
  return {
    error: 'marketplace_listing_not_found',
    message: 'Pine Connect could not find that marketplace listing.',
  };
}

function marketplaceBadgeListingNotFoundBody() {
  return {
    error: 'marketplace_listing_not_found',
    message: 'Pine Connect could not find that marketplace listing.',
  };
}

function marketplaceBadgeNotFoundBody() {
  return {
    error: 'marketplace_badge_not_found',
    message: 'Pine Connect could not find that marketplace verification badge.',
  };
}

function marketplaceListingForbiddenBody(reason: string) {
  return {
    error: 'marketplace_listing_forbidden',
    message: 'Your Pine Connect account cannot perform that marketplace listing action.',
    reason,
  };
}

function marketplaceBadgeForbiddenBody(reason: string) {
  return {
    error: 'marketplace_badge_forbidden',
    message: 'Your Pine Connect account cannot perform that marketplace badge action.',
    reason,
  };
}

function marketplaceListingUnavailableBody() {
  return {
    error: 'marketplace_listing_unavailable',
    message: 'Pine Connect could not complete that marketplace listing action right now.',
  };
}

function marketplaceBadgeUnavailableBody() {
  return {
    error: 'marketplace_listing_unavailable',
    message: 'Pine Connect could not complete that marketplace listing action right now.',
  };
}

function invalidCommercialRequestBody() {
  return {
    error: 'invalid_commercial_request',
    message: 'Pine Connect could not validate that commercial request.',
  };
}

function commercialForbiddenBody(reason: string) {
  return {
    error: 'commercial_forbidden',
    message: 'Your Pine Connect account cannot perform that commercial action.',
    reason,
  };
}

function commercialUnavailableBody() {
  return {
    error: 'commercial_unavailable',
    message: 'Pine Connect could not complete that commercial request right now.',
  };
}

function commercialProfileNotFoundBody() {
  return {
    error: 'commercial_profile_not_found',
    message: 'Pine Connect could not find that commercial profile.',
  };
}

function commercialReportNotFoundBody() {
  return {
    error: 'commercial_usage_report_not_found',
    message: 'Pine Connect could not find that commercial usage report.',
  };
}

function sendCommercialError(reply: FastifyReply, error: unknown) {
  if (error instanceof AdminCommercialInvalidInputError) {
    return reply.code(400).send(invalidCommercialRequestBody());
  }
  if (error instanceof AdminCommercialForbiddenError) {
    return reply.code(403).send(commercialForbiddenBody(error.reasonCode));
  }
  if (error instanceof AdminCommercialUnavailableError) {
    return reply.code(503).send(commercialUnavailableBody());
  }

  return reply.code(503).send(commercialUnavailableBody());
}

function sendMarketplaceListingError(reply: FastifyReply, error: unknown) {
  if (error instanceof AdminMarketplaceListingUnsafeSummaryError) {
    return reply.code(400).send(invalidMarketplaceListingInputBody());
  }

  if (error instanceof AdminMarketplaceListingForbiddenError) {
    return reply.code(403).send(marketplaceListingForbiddenBody(error.reasonCode));
  }

  if (error instanceof MarketplaceListingTransitionError) {
    return reply.code(409).send({
      error: 'marketplace_listing_invalid_transition',
      message: 'Marketplace listing cannot transition from its current status.',
      code: error.code,
      action: error.action,
      fromStatus: error.fromStatus,
    });
  }

  if (error instanceof MarketplaceListingPublishEligibilityError) {
    return reply.code(409).send({
      error: 'marketplace_listing_publish_not_eligible',
      message: 'Marketplace listing is not eligible to publish.',
      code: error.code,
      reasons: error.reasons,
    });
  }

  return reply.code(503).send(marketplaceListingUnavailableBody());
}

function sendMarketplaceBadgeError(reply: FastifyReply, error: unknown) {
  if (error instanceof AdminMarketplaceBadgeInvalidInputError) {
    return reply.code(400).send(invalidMarketplaceBadgeInputBody());
  }
  if (error instanceof AdminMarketplaceBadgeForbiddenError) {
    return reply.code(403).send(marketplaceBadgeForbiddenBody(error.reasonCode));
  }
  if (error instanceof AdminMarketplaceBadgeNotGrantableError) {
    return reply.code(409).send({
      error: 'marketplace_badge_not_grantable',
      message: 'Marketplace verification badge cannot be granted for this listing.',
      reasons: error.reasons,
    });
  }
  if (error instanceof AdminMarketplaceBadgeConflictError) {
    return reply.code(409).send({
      error: 'marketplace_badge_conflict',
      message: 'A marketplace verification badge is already active for that scope.',
      reason: error.reasonCode,
    });
  }
  if (error instanceof AdminMarketplaceBadgeNotFoundError) {
    return reply.code(404).send(marketplaceBadgeNotFoundBody());
  }

  return reply.code(503).send(marketplaceBadgeUnavailableBody());
}

function toOrganizationMarketplacePolicyResponse(
  result: OrganizationMarketplacePolicyResult,
) {
  return {
    organization: {
      id: result.organization.id,
      slug: result.organization.slug,
      displayName: result.organization.displayName,
      status: result.organization.status,
    },
    environment: result.environment,
    policy: result.policy
      ? {
          id: result.policy.id,
          organizationId: result.policy.organizationId,
          environment: result.policy.environment,
          status: result.policy.status,
          templateKey: result.policy.templateKey,
          defaultListingAvailability: result.policy.defaultListingAvailability,
          allowedCategorySlugs: result.policy.allowedCategorySlugs,
          blockedCategorySlugs: result.policy.blockedCategorySlugs,
          allowedProviderSlugs: result.policy.allowedProviderSlugs,
          blockedProviderSlugs: result.policy.blockedProviderSlugs,
          allowedMcpServerRefs: result.policy.allowedMcpServerRefs,
          blockedMcpServerRefs: result.policy.blockedMcpServerRefs,
          allowedRiskClasses: result.policy.allowedRiskClasses,
          blockedRiskClasses: result.policy.blockedRiskClasses,
          safeSummary: result.policy.safeSummary,
          createdAt: result.policy.createdAt,
          updatedAt: result.policy.updatedAt,
        }
      : null,
  };
}

function toOrganizationMarketplacePolicyMutationResponse(
  result: OrganizationMarketplacePolicyMutationResult,
) {
  return {
    ...toOrganizationMarketplacePolicyResponse(result),
    updateSummary: result.updateSummary,
  };
}

function toOrganizationMarketplacePolicyUpdateInput(
  input: z.infer<typeof organizationMarketplacePolicyUpdateBodySchema>,
): OrganizationMarketplacePolicyUpdateInput {
  return {
    defaultListingAvailability: input.defaultListingAvailability,
    ...(input.allowedCategorySlugs !== undefined
      ? { allowedCategorySlugs: input.allowedCategorySlugs }
      : {}),
    ...(input.blockedCategorySlugs !== undefined
      ? { blockedCategorySlugs: input.blockedCategorySlugs }
      : {}),
    ...(input.allowedProviderSlugs !== undefined
      ? { allowedProviderSlugs: input.allowedProviderSlugs }
      : {}),
    ...(input.blockedProviderSlugs !== undefined
      ? { blockedProviderSlugs: input.blockedProviderSlugs }
      : {}),
    ...(input.allowedMcpServerRefs !== undefined
      ? { allowedMcpServerRefs: input.allowedMcpServerRefs }
      : {}),
    ...(input.blockedMcpServerRefs !== undefined
      ? { blockedMcpServerRefs: input.blockedMcpServerRefs }
      : {}),
    ...(input.allowedRiskClasses !== undefined
      ? { allowedRiskClasses: input.allowedRiskClasses }
      : {}),
    ...(input.blockedRiskClasses !== undefined
      ? { blockedRiskClasses: input.blockedRiskClasses }
      : {}),
    ...(input.safeSummary !== undefined ? { safeSummary: input.safeSummary } : {}),
  };
}

function sendOrganizationMarketplacePolicyError(
  request: FastifyRequest,
  reply: FastifyReply,
  error: unknown,
) {
  if (error instanceof OrganizationMarketplacePolicyServiceError) {
    request.log.warn(
      {
        requestId: request.id,
        reason: error.reason ?? error.error,
      },
      'Organization marketplace policy request rejected.',
    );
    return reply.code(error.statusCode).send({
      error: error.error,
      message: error.message,
      ...(error.reason ? { reason: error.reason } : {}),
    });
  }

  request.log.error(
    {
      requestId: request.id,
      reason: 'organization_marketplace_policy_failed',
    },
    'Organization marketplace policy request failed.',
  );
  return reply.code(503).send(organizationMarketplacePolicyUnavailableBody());
}

function logCommercialError(
  request: FastifyRequest,
  error: unknown,
  reason: string,
): void {
  const level =
    error instanceof AdminCommercialForbiddenError ||
    error instanceof AdminCommercialInvalidInputError
      ? 'warn'
      : 'error';
  request.log[level](
    {
      requestId: request.id,
      reason,
    },
    'Admin commercial request failed.',
  );
}

function logMarketplaceListingReadError(
  request: FastifyRequest,
  currentAdmin: AuthenticatedAdminResolution,
  input: {
    readonly listingId?: string;
    readonly action: 'list' | 'detail';
    readonly error: unknown;
    readonly durationMs: number;
  },
): void {
  request.log.warn(
    {
      requestId: request.id,
      actorUserId: currentAdmin.user.id,
      ...(input.listingId !== undefined ? { listingId: input.listingId } : {}),
      action: input.action,
      safeReasonCode:
        input.action === 'list'
          ? 'marketplace_listing_list_failed'
          : 'marketplace_listing_detail_failed',
      durationMs: input.durationMs,
    },
    'Admin marketplace listing read failed.',
  );
}

function logMarketplaceBadgeError(
  request: FastifyRequest,
  currentAdmin: AuthenticatedAdminResolution,
  input: {
    readonly listingId: string;
    readonly badgeId?: string;
    readonly badgeKey?: string;
    readonly environment?: string;
    readonly action: 'list' | 'grant' | 'revoke';
    readonly error: unknown;
    readonly durationMs: number;
  },
): void {
  request.log.warn(
    {
      requestId: request.id,
      actorUserId: currentAdmin.user.id,
      listingId: input.listingId,
      ...(input.badgeId !== undefined ? { badgeId: input.badgeId } : {}),
      ...(input.badgeKey !== undefined ? { badgeKey: input.badgeKey } : {}),
      ...(input.environment !== undefined ? { environment: input.environment } : {}),
      action: input.action,
      safeReasonCode: marketplaceBadgeErrorReason(input.error),
      durationMs: input.durationMs,
    },
    'Admin marketplace badge request rejected.',
  );
}

function logMarketplaceListingMutationError(
  request: FastifyRequest,
  currentAdmin: AuthenticatedAdminResolution,
  input: {
    readonly listingId: string;
    readonly action: 'review' | 'publish' | 'unpublish';
    readonly error: unknown;
    readonly durationMs: number;
  },
): void {
  request.log.warn(
    {
      requestId: request.id,
      actorUserId: currentAdmin.user.id,
      listingId: input.listingId,
      action: input.action,
      safeReasonCode: marketplaceListingErrorReason(input.error),
      durationMs: input.durationMs,
    },
    'Admin marketplace listing mutation rejected.',
  );
}

function marketplaceBadgeErrorReason(error: unknown): string {
  if (error instanceof AdminMarketplaceBadgeForbiddenError) {
    return error.reasonCode;
  }
  if (error instanceof AdminMarketplaceBadgeInvalidInputError) {
    return error.reasonCode;
  }
  if (error instanceof AdminMarketplaceBadgeNotGrantableError) {
    return error.reasons[0] ?? error.code;
  }
  if (error instanceof AdminMarketplaceBadgeConflictError) {
    return error.reasonCode;
  }
  if (error instanceof AdminMarketplaceBadgeNotFoundError) {
    return error.code;
  }

  return 'marketplace_badge_request_failed';
}

function marketplaceListingErrorReason(error: unknown): string {
  if (error instanceof AdminMarketplaceListingForbiddenError) {
    return error.reasonCode;
  }
  if (error instanceof MarketplaceListingPublishEligibilityError) {
    return error.reasons[0] ?? error.code;
  }
  if (error instanceof MarketplaceListingTransitionError) {
    return error.code;
  }
  if (error instanceof AdminMarketplaceListingUnsafeSummaryError) {
    return error.reasonCode;
  }
  return 'marketplace_listing_mutation_failed';
}

function toAdminRegistrySummary(summary: AdminRegistrySummary): AdminRegistrySummary {
  return {
    environment: summary.environment,
    providerCount: summary.providerCount,
    mcpServerCount: summary.mcpServerCount,
    endpointCount: summary.endpointCount,
    toolCount: summary.toolCount,
    disabledObjectCount: summary.disabledObjectCount,
  };
}

function toAdminProviderSummary(provider: AdminProviderSummary): AdminProviderSummary {
  return {
    providerSlug: provider.providerSlug,
    providerDisplayName: provider.providerDisplayName,
    description: provider.description,
    status: provider.status,
    mcpServerCount: provider.mcpServerCount,
    activeMcpServerCount: provider.activeMcpServerCount,
    toolCount: provider.toolCount,
    endpointEnvironmentCount: provider.endpointEnvironmentCount,
  };
}

function toAdminProviderDetails(provider: AdminProviderDetails): AdminProviderDetails {
  return {
    id: provider.id,
    ...toAdminProviderSummary(provider),
  };
}

function toAdminMcpServerSummary(server: AdminMcpServerSummary): AdminMcpServerSummary {
  return {
    providerSlug: server.providerSlug,
    mcpServerSlug: server.mcpServerSlug,
    mcpServerDisplayName: server.mcpServerDisplayName,
    description: server.description,
    categorySlug: server.categorySlug,
    authBoundary: server.authBoundary,
    status: server.status,
    endpointCount: server.endpointCount,
    activeEndpointCount: server.activeEndpointCount,
    toolCount: server.toolCount,
    highRiskToolCount: server.highRiskToolCount,
    restrictedToolCount: server.restrictedToolCount,
  };
}

function toAdminMcpEndpointSummary(endpoint: AdminMcpEndpointSummary): AdminMcpEndpointSummary {
  return {
    id: endpoint.id,
    providerSlug: endpoint.providerSlug,
    mcpServerSlug: endpoint.mcpServerSlug,
    environment: endpoint.environment,
    endpointHost: endpoint.endpointHost,
    endpointPath: endpoint.endpointPath,
    transport: endpoint.transport,
    authType: endpoint.authType,
    hasAuthConfigRef: endpoint.hasAuthConfigRef,
    status: endpoint.status,
  };
}

function toAdminMcpToolSummary(tool: AdminMcpToolSummary): AdminMcpToolSummary {
  const sanitized = discoveredMcpToolInputSchema.parse({
    name: tool.name,
    wireName: tool.wireName,
    displayName: tool.displayName,
    description: tool.description,
    inputSchema: tool.inputSchema,
    outputSchema: tool.outputSchema,
    requiredScopes: tool.requiredScopes,
  });

  return {
    id: tool.id,
    providerSlug: tool.providerSlug,
    mcpServerSlug: tool.mcpServerSlug,
    name: sanitized.name,
    wireName: sanitized.wireName,
    displayName: sanitized.displayName,
    description: sanitized.description,
    inputSchema: sanitized.inputSchema,
    outputSchema: sanitized.outputSchema,
    requiredScopes: sanitized.requiredScopes,
    riskLevel: tool.riskLevel,
    defaultPermission: tool.defaultPermission,
    defaultVisibility: tool.defaultVisibility,
    status: tool.status,
    discoveredAt: tool.discoveredAt,
  };
}

function toAdminProviderMutationResponse(provider: ProviderRecord) {
  return {
    id: provider.id,
    providerSlug: provider.slug,
    providerDisplayName: provider.displayName,
    description: provider.description,
    status: provider.status,
  };
}

function toAdminProviderStatusMutationResponse(provider: AdminProviderStatusMutation) {
  return {
    id: provider.id,
    providerSlug: provider.providerSlug,
    providerDisplayName: provider.providerDisplayName,
    description: provider.description,
    status: provider.status,
    previousStatus: provider.previousStatus,
    newStatus: provider.newStatus,
  };
}

function toAdminMcpServerMutationResponse(
  providerSlug: string,
  server: McpServerRecord,
  categorySlug: string | null,
) {
  return {
    id: server.id,
    providerSlug,
    mcpServerSlug: server.slug,
    mcpServerDisplayName: server.displayName,
    description: server.description,
    categorySlug,
    authBoundary: server.authBoundary,
    status: server.status,
  };
}

function toAdminMcpServerStatusMutationResponse(server: AdminMcpServerStatusMutation) {
  return {
    id: server.id,
    providerSlug: server.providerSlug,
    mcpServerSlug: server.mcpServerSlug,
    mcpServerDisplayName: server.mcpServerDisplayName,
    description: server.description,
    categorySlug: server.categorySlug,
    authBoundary: server.authBoundary,
    status: server.status,
    previousStatus: server.previousStatus,
    newStatus: server.newStatus,
  };
}

function toAdminMcpEndpointMutationResponse(
  providerSlug: string,
  mcpServerSlug: string,
  endpoint: McpEndpointRecord,
) {
  const parsedEndpointUrl = new URL(endpoint.endpointUrl);
  return {
    id: endpoint.id,
    providerSlug,
    mcpServerSlug,
    environment: endpoint.environment,
    endpointHost: parsedEndpointUrl.host,
    endpointPath: parsedEndpointUrl.pathname,
    transport: endpoint.transport,
    authType: endpoint.authType,
    hasAuthConfigRef: endpoint.authConfigRef !== null,
    status: endpoint.status,
  };
}

function toAdminMcpEndpointStatusMutationResponse(endpoint: AdminMcpEndpointStatusMutation) {
  return {
    id: endpoint.id,
    providerSlug: endpoint.providerSlug,
    mcpServerSlug: endpoint.mcpServerSlug,
    environment: endpoint.environment,
    endpointHost: endpoint.endpointHost,
    endpointPath: endpoint.endpointPath,
    transport: endpoint.transport,
    authType: endpoint.authType,
    hasAuthConfigRef: endpoint.hasAuthConfigRef,
    status: endpoint.status,
    previousStatus: endpoint.previousStatus,
    newStatus: endpoint.newStatus,
  };
}

function toAdminMcpToolStatusMutationResponse(tool: AdminMcpToolStatusMutation) {
  return {
    id: tool.id,
    providerSlug: tool.providerSlug,
    mcpServerSlug: tool.mcpServerSlug,
    wireName: tool.wireName,
    displayName: tool.displayName,
    riskLevel: tool.riskLevel,
    defaultPermission: tool.defaultPermission,
    defaultVisibility: tool.defaultVisibility,
    status: tool.status,
    previousStatus: tool.previousStatus,
    newStatus: tool.newStatus,
  };
}

function registryMutationForbiddenBody() {
  return {
    error: 'insufficient_admin_role',
    message: 'Your Pine Connect account cannot mutate admin registry objects.',
  };
}

function providerMembershipMutationForbiddenBody() {
  return {
    error: 'insufficient_admin_role',
    message: 'Your Pine Connect account cannot mutate provider developer memberships.',
  };
}

function denyProviderMembershipMutation(
  request: FastifyRequest,
  currentAdmin: AuthenticatedAdminResolution,
) {
  request.log.warn(
    {
      actorUserId: currentAdmin.user.id,
      roles: currentAdmin.user.roles,
      role: currentAdmin.adminAccess.role,
      reason: 'provider_membership_mutation_denied',
      requestId: request.id,
    },
    'Admin provider developer membership mutation denied.',
  );

  return providerMembershipMutationForbiddenBody();
}

function denyRegistryMutation(request: FastifyRequest, currentAdmin: AuthenticatedAdminResolution) {
  request.log.warn(
    {
      actorUserId: currentAdmin.user.id,
      roles: currentAdmin.user.roles,
      role: currentAdmin.adminAccess.role,
      reason: 'admin_registry_mutation_denied',
      requestId: request.id,
    },
    'Admin registry mutation denied.',
  );

  return registryMutationForbiddenBody();
}

function invalidRegistryInputBody() {
  return {
    error: 'invalid_registry_mutation_input',
    message: 'Pine Connect could not validate that registry mutation request.',
  };
}

function submissionReviewNotFoundBody() {
  return {
    error: 'submission_review_not_found',
    message: 'Pine Connect could not find that submission review.',
  };
}

function invalidProviderMembershipInputBody() {
  return {
    error: 'invalid_provider_membership_input',
    message: 'Pine Connect could not validate that developer membership request.',
  };
}

function providerMembershipNotFoundBody() {
  return {
    error: 'provider_membership_not_found',
    message: 'Pine Connect could not find that developer membership.',
  };
}

function providerMembershipReadUnavailableBody() {
  return {
    error: 'provider_memberships_unavailable',
    message: 'Pine Connect could not read developer memberships. Try again shortly.',
  };
}

function providerMembershipMutationUnavailableBody() {
  return {
    error: 'provider_membership_mutation_unavailable',
    message: 'Pine Connect could not apply that developer membership change. Try again shortly.',
  };
}

function runtimeSafetyForbiddenBody() {
  return {
    error: 'insufficient_admin_role',
    message: 'Your Pine Connect account cannot access runtime safety controls.',
  };
}

function invalidRuntimeSafetyInputBody() {
  return {
    error: 'invalid_runtime_safety_input',
    message: 'Pine Connect could not validate that runtime safety request.',
  };
}

function invalidOrganizationMarketplacePolicyInputBody() {
  return {
    error: 'invalid_organization_marketplace_policy_input',
    message: 'Pine Connect could not validate that organization policy request.',
  };
}

function organizationMarketplacePolicyUnavailableBody() {
  return {
    error: 'organization_marketplace_policy_unavailable',
    message: 'Pine Connect could not complete that organization policy request right now.',
  };
}

function runtimeSafetyControlNotFoundBody() {
  return {
    error: 'runtime_safety_control_not_found',
    message: 'Pine Connect could not find that runtime safety control.',
  };
}

function runtimeSafetyUnavailableBody() {
  return {
    error: 'runtime_safety_unavailable',
    message: 'Pine Connect could not apply runtime safety controls. Try again shortly.',
  };
}

function securityReadForbiddenBody() {
  return {
    error: 'insufficient_admin_role',
    message: 'Your Pine Connect account cannot view admin security events.',
  };
}

function invalidAuditEventFilterBody() {
  return {
    error: 'invalid_audit_event_filter',
    message: 'Pine Connect could not validate that audit event request.',
  };
}

function auditEventReaderUnavailableBody() {
  return {
    error: 'audit_events_unavailable',
    message: 'Pine Connect could not read audit events. Try again shortly.',
  };
}

function operationsSummaryUnavailableBody() {
  return {
    error: 'operations_summary_unavailable',
    message: 'Pine Connect could not read operations summary. Try again shortly.',
  };
}

function providerNotFoundBody() {
  return {
    error: 'provider_not_found',
    message: 'Pine Connect could not find that provider.',
  };
}

function mcpServerNotFoundBody() {
  return {
    error: 'mcp_server_not_found',
    message: 'Pine Connect could not find that MCP server.',
  };
}

function mcpEndpointNotFoundBody() {
  return {
    error: 'mcp_endpoint_not_found',
    message: 'Pine Connect could not find that MCP endpoint.',
  };
}

function toolNotFoundBody() {
  return {
    error: 'mcp_tool_not_found',
    message: 'Pine Connect could not find that MCP tool.',
  };
}

function providerCategoryNotFoundBody() {
  return {
    error: 'provider_category_not_found',
    message: 'Pine Connect could not find that provider category.',
  };
}

function duplicateRegistryObjectBody() {
  return {
    error: 'registry_object_already_exists',
    message: 'Pine Connect already has a registry object with that slug.',
  };
}

function registryMutationConflictBody() {
  return {
    error: 'registry_mutation_conflict',
    message:
      'Pine Connect could not apply that registry mutation because it conflicts with existing registry records.',
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseBooleanQueryValue(value: unknown): unknown {
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }

  return value;
}

function toRuntimeSafetyFilters(
  input: RuntimeSafetyReadQuery,
): AdminRuntimeSafetyControlFilters {
  return {
    ...(input.providerSlug === undefined ? {} : { providerSlug: input.providerSlug }),
    ...(input.mcpServerSlug === undefined ? {} : { mcpServerSlug: input.mcpServerSlug }),
    ...(input.endpointId === undefined ? {} : { endpointId: input.endpointId }),
    ...(input.toolWireName === undefined ? {} : { toolWireName: input.toolWireName }),
    ...(input.active === undefined ? {} : { active: input.active }),
    ...(input.riskClass === undefined ? {} : { riskClass: input.riskClass }),
  };
}

function toActivateKillSwitchInput(
  input: RuntimeSafetyKillSwitchCreate,
): AdminActivateKillSwitchInput {
  return {
    scope: input.scope,
    providerSlug: input.providerSlug,
    reason: input.reason,
    ...(input.mcpServerSlug === undefined ? {} : { mcpServerSlug: input.mcpServerSlug }),
    ...(input.endpointId === undefined ? {} : { endpointId: input.endpointId }),
    ...(input.toolWireName === undefined ? {} : { toolWireName: input.toolWireName }),
    ...(input.riskClass === undefined ? {} : { riskClass: input.riskClass }),
  };
}

function toUpsertRateLimitPolicyInput(
  input: RuntimeSafetyRateLimitPolicyUpsert,
): AdminUpsertRateLimitPolicyInput {
  return {
    riskClass: input.riskClass,
    scopeKind: input.scopeKind,
    limit: input.limit,
    windowSeconds: input.windowSeconds,
    active: input.active,
    ...(input.policyId === undefined ? {} : { policyId: input.policyId }),
    ...(input.providerSlug === undefined ? {} : { providerSlug: input.providerSlug }),
    ...(input.mcpServerSlug === undefined ? {} : { mcpServerSlug: input.mcpServerSlug }),
    ...(input.endpointId === undefined ? {} : { endpointId: input.endpointId }),
    ...(input.toolWireName === undefined ? {} : { toolWireName: input.toolWireName }),
  };
}

function requireRuntimeSafetyField(
  input: Record<string, unknown>,
  context: z.RefinementCtx,
  field: string,
): void {
  if (input[field] !== undefined) {
    return;
  }

  context.addIssue({
    code: 'custom',
    path: [field],
    message: 'Required',
  });
}

function rejectUnexpectedRuntimeSafetyFields(
  input: Record<string, unknown>,
  context: z.RefinementCtx,
  fields: readonly string[],
): void {
  for (const field of fields) {
    if (input[field] === undefined) {
      continue;
    }

    context.addIssue({
      code: 'custom',
      path: [field],
      message: 'Unexpected field for runtime safety scope',
    });
  }
}

function parseEndpointEnvironment(value: unknown): EndpointEnvironment | null {
  if (value === 'local' || value === 'dev' || value === 'uat' || value === 'prod') {
    return value;
  }

  return null;
}

function isErrorWithMessage(error: unknown): error is Error {
  return error instanceof Error;
}

function hasValidationError(request: FastifyRequest): boolean {
  return (
    (request as FastifyRequest & { readonly validationError?: unknown }).validationError !==
    undefined
  );
}

function isDuplicateRegistryObjectError(error: unknown): error is Error {
  return (
    isErrorWithMessage(error) &&
    (/^Provider already exists:/u.test(error.message) ||
      /^MCP server already exists:/u.test(error.message) ||
      /^MCP endpoint already exists:/u.test(error.message))
  );
}

function isRegistryMutationConflictError(error: unknown): error is Error {
  return (
    isErrorWithMessage(error) &&
    (/^MCP server auth boundary conflicts with existing endpoint auth config refs:/u.test(
      error.message,
    ) ||
      /^Endpoint auth config ref does not match auth boundary:/u.test(error.message) ||
      /^MCP endpoint auth config ref conflicts with MCP server auth boundary:/u.test(error.message))
  );
}

function isProductionEndpointGuardrailError(error: unknown): error is Error {
  return (
    isErrorWithMessage(error) &&
    error.message === 'No-auth MCP endpoints are not allowed in prod.'
  );
}

function sendRegistryMutationError(reply: FastifyReply, error: unknown) {
  if (isProductionEndpointGuardrailError(error)) {
    return reply.code(400).send(invalidRegistryInputBody());
  }
  if (isDuplicateRegistryObjectError(error)) {
    return reply.code(409).send(duplicateRegistryObjectBody());
  }
  if (isRegistryMutationConflictError(error)) {
    return reply.code(409).send(registryMutationConflictBody());
  }

  if (isErrorWithMessage(error)) {
    if (/^Provider not found:/u.test(error.message)) {
      return reply.code(404).send(providerNotFoundBody());
    }
    if (/^MCP server not found:/u.test(error.message)) {
      return reply.code(404).send(mcpServerNotFoundBody());
    }
    if (/^Provider category not found:/u.test(error.message)) {
      return reply.code(404).send(providerCategoryNotFoundBody());
    }
  }

  throw error;
}

function sendRuntimeSafetyError(
  request: FastifyRequest,
  reply: FastifyReply,
  error: unknown,
) {
  if (error instanceof AdminRuntimeSafetyAccessDeniedError) {
    request.log.warn(
      {
        requestId: request.id,
        reason: 'admin_runtime_safety_denied',
      },
      'Admin runtime safety access denied.',
    );
    return reply.code(403).send(runtimeSafetyForbiddenBody());
  }

  request.log.error(
    {
      requestId: request.id,
      reason: 'admin_runtime_safety_failed',
    },
    'Admin runtime safety operation failed.',
  );
  return reply.code(503).send(runtimeSafetyUnavailableBody());
}

function sendDiscoveryError(
  reply: FastifyReply,
  error: {
    readonly code: string;
    readonly message: string;
    readonly retryable: boolean;
  },
) {
  if (error.code === 'mcp_server_not_found') {
    return reply.code(404).send(mcpServerNotFoundBody());
  }

  if (error.code === 'mcp_endpoint_not_found') {
    return reply.code(404).send(mcpEndpointNotFoundBody());
  }

  return reply.code(424).send({
    error: error.code,
    message: error.message,
    retryable: error.retryable,
  });
}

function sendProviderSubmissionReviewResult(
  reply: FastifyReply,
  result: AdminProviderSubmissionReviewResult,
): FastifyReply {
  if (result.status === 'listed') {
    return reply.send({ submissions: result.submissions });
  }

  if (result.status === 'allowed') {
    return reply.send({ submission: result.submission });
  }

  return reply.code(404).send({
    error: 'provider_submission_not_found',
    message: 'Pine Connect could not find a submitted provider submission to review.',
  });
}

function sendMcpServerSubmissionReviewResult(
  reply: FastifyReply,
  result: AdminMcpServerSubmissionReviewResult,
): FastifyReply {
  if (result.status === 'listed') {
    return reply.send({ submissions: result.submissions });
  }

  if (result.status === 'validation_runs_listed') {
    return reply.send({ validationRuns: result.validationRuns });
  }

  if (result.status === 'allowed') {
    return reply.send({ submission: result.submission });
  }

  if (result.status === 'denied') {
    return reply.code(403).send({
      error: 'mcp_server_submission_review_denied',
      message: 'Your Pine Connect admin account cannot review that MCP server submission.',
      reason: result.reason,
    });
  }

  return reply.code(404).send({
    error: 'mcp_server_submission_not_found',
    message: 'Pine Connect could not find a submitted MCP server submission to review.',
  });
}

function sendAdminMcpToolPreviewImportResult(
  reply: FastifyReply,
  result: AdminMcpToolPreviewImportResult,
): FastifyReply {
  if (result.status === 'listed') {
    return reply.send({ previewRuns: result.previewRuns });
  }

  if (result.status === 'imported') {
    return reply.send({
      previewRun: result.previewRun,
      tools: result.tools,
    });
  }

  if (result.status === 'denied') {
    return reply.code(403).send({
      error: 'mcp_tool_preview_import_denied',
      message: 'Your Pine Connect admin account cannot import that MCP tool preview.',
      reason: result.reason,
    });
  }

  if (result.status === 'unavailable') {
    return reply.code(503).send({
      error: 'mcp_tool_preview_import_unavailable',
      message: 'Pine Connect could not import that MCP tool preview. Try again shortly.',
    });
  }

  return reply.code(404).send({
    error: 'mcp_tool_preview_run_not_found',
    message: 'Pine Connect could not find that MCP tool preview run.',
  });
}

async function requireAdminSession(
  request: FastifyRequest,
  config: PineConfig,
  services: Pick<ApiServiceBundle, 'authService'>,
): Promise<AdminResolution> {
  try {
    const currentUser = await resolveCurrentUser({
      config,
      authService: services.authService,
      requestId: request.id,
      sessionCookieValue: request.cookies[config.session.cookieName],
    });

    if (!currentUser.authenticated) {
      return {
        authenticated: false,
        actorUserId: null,
        statusCode: 401,
        body: {
          error: 'authentication_required',
          message: 'Sign in to Pine Connect to access admin management.',
        },
      };
    }

    const adminAccess = resolveAdminAccess(currentUser.user);
    if (!adminAccess.isAdmin) {
      request.log.warn(
        {
          actorUserRef: maskAuditActorId(currentUser.user.id),
          roles: currentUser.user.roles,
          reason: 'insufficient_admin_role',
        },
        'Admin session access denied.',
      );
      return {
        authenticated: false,
        actorUserId: currentUser.user.id,
        statusCode: 403,
        body: {
          error: 'insufficient_admin_role',
          message: 'Your Pine Connect account cannot access admin management.',
        },
      };
    }

    return {
      authenticated: true,
      user: currentUser.user,
      adminAccess,
    };
  } catch (error) {
    if (error instanceof CurrentUserResolutionError) {
      request.log.error({ reason: 'admin_session_resolution_failed' }, 'Admin session failed.');
      return {
        authenticated: false,
        actorUserId: null,
        statusCode: 503,
        body: {
          error: 'authentication_unavailable',
          message: 'Pine Connect could not verify your admin session. Try again shortly.',
        },
      };
    }

    throw error;
  }
}

async function requireAdmin(
  request: FastifyRequest,
  config: PineConfig,
  services: Pick<ApiServiceBundle, 'authService'>,
): Promise<AdminResolution> {
  try {
    const currentUser = await resolveCurrentUser({
      config,
      authService: services.authService,
      requestId: request.id,
      sessionCookieValue: request.cookies[config.session.cookieName],
    });

    if (!currentUser.authenticated) {
      return {
        authenticated: false,
        actorUserId: null,
        statusCode: 401,
        body: {
          error: 'authentication_required',
          message: 'Sign in to Pine Connect to access admin management.',
        },
      };
    }

    const adminAccess = resolveAdminAccess(currentUser.user);
    if (!adminAccess.isAdmin || !adminAccess.canReadRegistry) {
      request.log.warn(
        {
          actorUserRef: maskAuditActorId(currentUser.user.id),
          roles: currentUser.user.roles,
          reason: adminAccess.isAdmin ? 'admin_registry_read_denied' : 'insufficient_admin_role',
        },
        'Admin route access denied.',
      );
      return {
        authenticated: false,
        actorUserId: currentUser.user.id,
        statusCode: 403,
        body: {
          error: 'insufficient_admin_role',
          message: 'Your Pine Connect account cannot access admin management.',
        },
      };
    }

    return {
      authenticated: true,
      user: currentUser.user,
      adminAccess,
    };
  } catch (error) {
    if (error instanceof CurrentUserResolutionError) {
      request.log.error({ reason: 'admin_session_resolution_failed' }, 'Admin session failed.');
      return {
        authenticated: false,
        actorUserId: null,
        statusCode: 503,
        body: {
          error: 'authentication_unavailable',
          message: 'Pine Connect could not verify your admin session. Try again shortly.',
        },
      };
    }

    throw error;
  }
}
