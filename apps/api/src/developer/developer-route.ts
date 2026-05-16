import type { PineConfig } from '@pine-connect/config';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  CurrentUserResolutionError,
  resolveCurrentUser,
  type CurrentUserDetails,
} from '../auth/current-user.js';
import {
  DeveloperSessionService,
  type DeveloperMembershipRepository,
} from './developer-session-service.js';
import {
  DeveloperProviderSubmissionService,
  developerProviderSubmissionCreateSchema,
  developerProviderSubmissionUpdateSchema,
  type DeveloperProviderSubmissionResult,
} from './provider-submission-service.js';
import {
  DeveloperMcpServerSubmissionService,
  developerMcpServerSubmissionCreateSchema,
  developerMcpServerSubmissionUpdateSchema,
  type DeveloperMcpServerSubmissionResult,
} from './mcp-server-submission-service.js';
import {
  DeveloperMcpEndpointValidationService,
  type DeveloperMcpEndpointValidationResult,
} from './mcp-endpoint-validation-service.js';
import {
  DeveloperMcpToolPreviewService,
  type DeveloperMcpToolPreviewSuggestionInput,
  type DeveloperMcpToolPreviewResult,
} from './mcp-tool-preview-service.js';
import {
  DeveloperMarketplaceListingService,
  developerMarketplaceListingCreateSchema,
  developerMarketplaceListingListQuerySchema,
  developerMarketplaceListingUpdateSchema,
  marketplaceListingStatuses,
  type DeveloperMarketplaceBadgeResult,
  type DeveloperMarketplaceListingResult,
} from './marketplace-listing-service.js';
import {
  DeveloperReviewFeedbackService,
  type DeveloperReviewFeedbackResult,
} from './review-feedback-service.js';
import {
  DeveloperProviderAnalyticsService,
  developerProviderAnalyticsParamsSchema,
  developerProviderAnalyticsQuerySchema,
  type DeveloperProviderAnalyticsResult,
} from './provider-analytics-service.js';
import {
  developerMarketplaceListingMutationResponseJsonSchema,
  developerMarketplaceListingConflictResponseJsonSchema,
  developerMarketplaceListingForbiddenResponseJsonSchema,
  developerMarketplaceListingUnavailableResponseJsonSchema,
  developerMarketplaceBadgeListResponseJsonSchema,
  developerMarketplaceListingsResponseJsonSchema,
  developerSessionResponseJsonSchema,
  errorResponseSchema,
  genericObjectResponseSchema,
  mcpToolPreviewRunMutationResponseJsonSchema,
  mcpToolPreviewRunsResponseJsonSchema,
  mcpToolPreviewSuggestionMutationResponseJsonSchema,
  providerAnalyticsReportForbiddenResponseJsonSchema,
  providerAnalyticsReportResponseJsonSchema,
  providerAnalyticsSummaryResponseJsonSchema,
} from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

type DeveloperRouteServices = Pick<ApiServiceBundle, 'authService' | 'auditWriter'> & {
  readonly developerMembershipRepository: DeveloperMembershipRepository;
  readonly providerSubmissionRepository: ApiServiceBundle['providerSubmissionRepository'];
  readonly mcpServerSubmissionRepository: ApiServiceBundle['mcpServerSubmissionRepository'];
  readonly mcpEndpointValidationRepository: ApiServiceBundle['mcpEndpointValidationRepository'];
  readonly mcpEndpointValidationQueue: ApiServiceBundle['mcpEndpointValidationQueue'];
  readonly mcpToolPreviewRepository: ApiServiceBundle['mcpToolPreviewRepository'];
  readonly submissionReviewRepository: ApiServiceBundle['submissionReviewRepository'];
  readonly providerMcpClient: ApiServiceBundle['providerMcpClient'];
  readonly marketplaceListingRepository: ApiServiceBundle['marketplaceListingRepository'];
  readonly providerAnalyticsRepository: ApiServiceBundle['providerAnalyticsRepository'];
};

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

const providerSubmissionBaseBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerDisplayName', 'supportEmail'],
  properties: {
    providerDisplayName: { type: 'string', minLength: 1, maxLength: 240 },
    description: { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'null' }] },
    supportEmail: { type: 'string', format: 'email', maxLength: 320 },
    supportUrl: { anyOf: [{ type: 'string', format: 'uri', maxLength: 2048 }, { type: 'null' }] },
    businessWebsiteUrl: {
      anyOf: [{ type: 'string', format: 'uri', maxLength: 2048 }, { type: 'null' }],
    },
    documentationUrl: {
      anyOf: [{ type: 'string', format: 'uri', maxLength: 2048 }, { type: 'null' }],
    },
    categorySlug: { anyOf: [{ type: 'string', minLength: 1, maxLength: 80 }, { type: 'null' }] },
    businessMetadata: { type: 'object', additionalProperties: true },
  },
} as const;

const providerSubmissionCreateBodyJsonSchema = {
  ...providerSubmissionBaseBodyJsonSchema,
  required: ['providerId', ...providerSubmissionBaseBodyJsonSchema.required],
  properties: {
    providerId: { type: 'string', format: 'uuid' },
    ...providerSubmissionBaseBodyJsonSchema.properties,
  },
} as const;

const mcpServerSubmissionParamsSchema = z
  .object({
    submissionId: z.string().uuid(),
  })
  .strict();

const mcpServerSubmissionEndpointParamsSchema = z
  .object({
    submissionId: z.string().uuid(),
    endpointSubmissionId: z.string().uuid(),
  })
  .strict();

const mcpToolPreviewItemParamsSchema = z
  .object({
    previewItemId: z.string().uuid(),
  })
  .strict();

const developerReviewFeedbackParamsSchema = z
  .object({
    resourceType: z.enum(['provider_submission', 'mcp_server_submission']),
    resourceId: z.string().uuid(),
  })
  .strict();

const marketplaceListingParamsSchema = z
  .object({
    listingId: z.string().uuid(),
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

const providerAnalyticsParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerId'],
  properties: {
    providerId: { type: 'string', format: 'uuid' },
  },
} as const;

const providerAnalyticsQueryJsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    environment: { type: 'string', enum: ['local', 'dev', 'uat', 'prod'] },
    from: { type: 'string', format: 'date-time' },
    to: { type: 'string', format: 'date-time' },
    bucket: { type: 'string', enum: ['hour', 'day'] },
  },
} as const;

const marketplaceListingSafeSlugJsonSchema = {
  type: 'string',
  minLength: 1,
  maxLength: 128,
  pattern: '^[a-z0-9]+([_-][a-z0-9]+)*$',
} as const;

const marketplaceListingQueryJsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    providerSlug: marketplaceListingSafeSlugJsonSchema,
    mcpServerSlug: marketplaceListingSafeSlugJsonSchema,
    status: { type: 'string', enum: marketplaceListingStatuses },
  },
} as const;

const developerReviewFeedbackParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['resourceType', 'resourceId'],
  properties: {
    resourceType: { type: 'string', enum: ['provider_submission', 'mcp_server_submission'] },
    resourceId: { type: 'string', format: 'uuid' },
  },
} as const;

const mcpServerSubmissionEndpointBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['environment', 'endpointUrl', 'transport', 'authType'],
  properties: {
    environment: { type: 'string', enum: ['local', 'dev', 'uat', 'prod'] },
    endpointUrl: { type: 'string', format: 'uri', maxLength: 2048 },
    transport: { type: 'string', enum: ['streamable_http', 'sse'] },
    authType: { type: 'string', enum: ['none', 'oauth2'] },
    authConfigRef: {
      anyOf: [{ type: 'string', maxLength: 240 }, { type: 'null' }],
    },
    authMetadata: { type: 'object', additionalProperties: true },
    authSecret: {
      anyOf: [{ type: 'string', minLength: 1, maxLength: 4096 }, { type: 'null' }],
    },
    status: { type: 'string', enum: ['draft', 'active', 'disabled', 'archived'] },
  },
} as const;

const marketplaceListingBaseBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'slug', 'shortDescription', 'longDescription', 'categorySlugs'],
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 240 },
    slug: marketplaceListingSafeSlugJsonSchema,
    shortDescription: { type: 'string', minLength: 1, maxLength: 500 },
    longDescription: { type: 'string', minLength: 1, maxLength: 4000 },
    categorySlugs: {
      type: 'array',
      minItems: 1,
      maxItems: 12,
      items: marketplaceListingSafeSlugJsonSchema,
    },
    tags: {
      type: 'array',
      maxItems: 24,
      items: marketplaceListingSafeSlugJsonSchema,
    },
    targetEnvironments: {
      type: 'array',
      minItems: 1,
      maxItems: 4,
      items: { type: 'string', enum: ['local', 'dev', 'uat', 'prod'] },
    },
    documentationUrl: {
      anyOf: [{ type: 'string', format: 'uri', maxLength: 2048 }, { type: 'null' }],
    },
    supportUrl: {
      anyOf: [{ type: 'string', format: 'uri', maxLength: 2048 }, { type: 'null' }],
    },
    termsUrl: {
      anyOf: [{ type: 'string', format: 'uri', maxLength: 2048 }, { type: 'null' }],
    },
    privacyUrl: {
      anyOf: [{ type: 'string', format: 'uri', maxLength: 2048 }, { type: 'null' }],
    },
    logoAssetRef: {
      anyOf: [{ type: 'string', minLength: 1, maxLength: 240 }, { type: 'null' }],
    },
    screenshotAssetRefs: {
      type: 'array',
      maxItems: 12,
      items: { type: 'string', minLength: 1, maxLength: 240 },
    },
    securityReviewRequired: { type: 'boolean' },
  },
} as const;

const marketplaceListingCreateBodyJsonSchema = {
  ...marketplaceListingBaseBodyJsonSchema,
  required: ['providerId', 'mcpServerId', ...marketplaceListingBaseBodyJsonSchema.required],
  properties: {
    providerId: { type: 'string', format: 'uuid' },
    mcpServerId: { type: 'string', format: 'uuid' },
    ...marketplaceListingBaseBodyJsonSchema.properties,
  },
} as const;

const marketplaceListingUpdateBodyJsonSchema = {
  ...marketplaceListingBaseBodyJsonSchema,
  required: [],
} as const;

const mcpServerSubmissionBaseBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['mcpServerSlug', 'mcpServerDisplayName', 'authBoundary', 'endpoints'],
  properties: {
    mcpServerSlug: { type: 'string', minLength: 2, maxLength: 80 },
    mcpServerDisplayName: { type: 'string', minLength: 1, maxLength: 240 },
    description: { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'null' }] },
    categorySlug: { anyOf: [{ type: 'string', minLength: 1, maxLength: 80 }, { type: 'null' }] },
    authBoundary: { type: 'string', enum: ['provider', 'mcp_server'] },
    endpoints: {
      type: 'array',
      minItems: 1,
      maxItems: 12,
      items: mcpServerSubmissionEndpointBodyJsonSchema,
    },
  },
} as const;

const mcpServerSubmissionCreateBodyJsonSchema = {
  ...mcpServerSubmissionBaseBodyJsonSchema,
  required: ['providerId', ...mcpServerSubmissionBaseBodyJsonSchema.required],
  properties: {
    providerId: { type: 'string', format: 'uuid' },
    ...mcpServerSubmissionBaseBodyJsonSchema.properties,
  },
} as const;

const mcpServerSubmissionEndpointParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['submissionId', 'endpointSubmissionId'],
  properties: {
    submissionId: { type: 'string', format: 'uuid' },
    endpointSubmissionId: { type: 'string', format: 'uuid' },
  },
} as const;

const mcpToolPreviewItemParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['previewItemId'],
  properties: {
    previewItemId: { type: 'string', format: 'uuid' },
  },
} as const;

function createMcpToolPreviewSuggestionBodySchema(config: PineConfig) {
  return z
    .object({
      suggestedDisplayName: z.string().trim().min(1).max(240).nullable().optional(),
      suggestedDescription: z
        .string()
        .trim()
        .min(1)
        .max(config.toolPreview.maxDescriptionChars)
        .nullable()
        .optional(),
      suggestedCategorySlug: z.string().trim().min(1).max(80).nullable().optional(),
      suggestedRiskLevel: z
        .enum(['low', 'medium', 'high', 'restricted', 'unknown'])
        .nullable()
        .optional(),
      suggestedDefaultPermission: z.enum(['deny', 'allow_after_connection']).nullable().optional(),
      developerNotes: z
        .string()
        .trim()
        .min(1)
        .max(config.toolPreview.maxDeveloperNotesChars)
        .nullable()
        .optional(),
    })
    .strict();
}

function toDeveloperMcpToolPreviewSuggestionInput(
  body: z.infer<ReturnType<typeof createMcpToolPreviewSuggestionBodySchema>>,
): DeveloperMcpToolPreviewSuggestionInput {
  return {
    ...(body.suggestedDisplayName !== undefined
      ? { suggestedDisplayName: body.suggestedDisplayName }
      : {}),
    ...(body.suggestedDescription !== undefined
      ? { suggestedDescription: body.suggestedDescription }
      : {}),
    ...(body.suggestedCategorySlug !== undefined
      ? { suggestedCategorySlug: body.suggestedCategorySlug }
      : {}),
    ...(body.suggestedRiskLevel !== undefined
      ? { suggestedRiskLevel: body.suggestedRiskLevel }
      : {}),
    ...(body.suggestedDefaultPermission !== undefined
      ? { suggestedDefaultPermission: body.suggestedDefaultPermission }
      : {}),
    ...(body.developerNotes !== undefined ? { developerNotes: body.developerNotes } : {}),
  };
}

function createMcpToolPreviewSuggestionBodyJsonSchema(config: PineConfig) {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      suggestedDisplayName: {
        anyOf: [{ type: 'string', minLength: 1, maxLength: 240 }, { type: 'null' }],
      },
      suggestedDescription: {
        anyOf: [
          {
            type: 'string',
            minLength: 1,
            maxLength: config.toolPreview.maxDescriptionChars,
          },
          { type: 'null' },
        ],
      },
      suggestedCategorySlug: {
        anyOf: [{ type: 'string', minLength: 1, maxLength: 80 }, { type: 'null' }],
      },
      suggestedRiskLevel: {
        anyOf: [
          { type: 'string', enum: ['low', 'medium', 'high', 'restricted', 'unknown'] },
          { type: 'null' },
        ],
      },
      suggestedDefaultPermission: {
        anyOf: [{ type: 'string', enum: ['deny', 'allow_after_connection'] }, { type: 'null' }],
      },
      developerNotes: {
        anyOf: [
          {
            type: 'string',
            minLength: 1,
            maxLength: config.toolPreview.maxDeveloperNotesChars,
          },
          { type: 'null' },
        ],
      },
    },
  } as const;
}

/**
 * Registers developer onboarding session APIs.
 */
export function registerDeveloperRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: DeveloperRouteServices,
): void {
  const developerSessionService = new DeveloperSessionService({
    config,
    membershipRepository: services.developerMembershipRepository,
    auditWriter: services.auditWriter,
  });
  const providerSubmissionService = new DeveloperProviderSubmissionService({
    config,
    membershipRepository: services.developerMembershipRepository,
    submissionRepository: services.providerSubmissionRepository,
    auditWriter: services.auditWriter,
  });
  const mcpServerSubmissionService = new DeveloperMcpServerSubmissionService({
    config,
    membershipRepository: services.developerMembershipRepository,
    submissionRepository: services.mcpServerSubmissionRepository,
    auditWriter: services.auditWriter,
  });
  const mcpEndpointValidationService = new DeveloperMcpEndpointValidationService({
    config,
    membershipRepository: services.developerMembershipRepository,
    submissionRepository: services.mcpServerSubmissionRepository,
    validationRepository: services.mcpEndpointValidationRepository,
    validationQueue: services.mcpEndpointValidationQueue,
    auditWriter: services.auditWriter,
  });
  const mcpToolPreviewService = new DeveloperMcpToolPreviewService({
    config,
    membershipRepository: services.developerMembershipRepository,
    submissionRepository: services.mcpServerSubmissionRepository,
    validationRepository: services.mcpEndpointValidationRepository,
    previewRepository: services.mcpToolPreviewRepository,
    providerClient: services.providerMcpClient,
    auditWriter: services.auditWriter,
  });
  const reviewFeedbackService = new DeveloperReviewFeedbackService({
    config,
    reviewRepository: services.submissionReviewRepository,
    auditWriter: services.auditWriter,
  });
  const marketplaceListingService = new DeveloperMarketplaceListingService({
    config,
    membershipRepository: services.developerMembershipRepository,
    marketplaceListingRepository: services.marketplaceListingRepository,
    auditWriter: services.auditWriter,
  });
  const providerAnalyticsService = new DeveloperProviderAnalyticsService({
    config,
    membershipRepository: services.developerMembershipRepository,
    providerAnalyticsRepository: services.providerAnalyticsRepository,
    auditWriter: services.auditWriter,
  });

  app.get(
    '/developer/session',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: developerSessionResponseJsonSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        summary: 'Read current developer session and provider memberships',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      let currentUser;
      try {
        currentUser = await resolveCurrentUser({
          config,
          authService: services.authService,
          requestId: request.id,
          sessionCookieValue: request.cookies[config.session.cookieName],
        });
      } catch (error) {
        if (error instanceof CurrentUserResolutionError) {
          return reply.code(503).send({
            error: 'session_lookup_failed',
            message: 'Pine Connect could not verify your session. Try again shortly.',
          });
        }

        throw error;
      }

      if (!currentUser.authenticated) {
        return reply.code(401).send({
          error: 'unauthenticated',
          message: 'Sign in to access Pine Connect developer onboarding.',
        });
      }

      const result = await developerSessionService.readCurrentSession({
        requestId: request.id,
        user: currentUser.user,
      });

      if (result.status === 'allowed') {
        return reply.send(result.body);
      }

      if (result.status === 'denied') {
        return reply.code(403).send({
          error: 'developer_access_denied',
          message: 'Your Pine Connect account cannot access developer onboarding.',
          reason: result.reason,
        });
      }

      request.log.warn(
        {
          requestId: request.id,
          reason: 'developer_membership_repository_unavailable',
        },
        'Developer session unavailable',
      );

      return reply.code(503).send({
        error: 'developer_session_unavailable',
        message: 'Pine Connect could not verify developer access. Try again shortly.',
      });
    },
  );

  app.get(
    '/developer/reviews',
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
        summary: 'List developer-visible review feedback for owned submissions',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const startedAtMs = Date.now();
      const result = await reviewFeedbackService.list({
        requestId: request.id,
        user,
      });

      logDeveloperReviewFeedbackResult(request, {
        result,
        actorUserId: user.id,
        scope: 'list',
        durationMs: Date.now() - startedAtMs,
      });

      return sendDeveloperReviewFeedbackResult(reply, result);
    },
  );

  app.get(
    '/developer/providers/:providerId/analytics',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: providerAnalyticsSummaryResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        operationId: 'read-developer-provider-analytics',
        summary: 'Read aggregate analytics for an owned provider',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: providerAnalyticsParamsJsonSchema,
        querystring: providerAnalyticsQueryJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = developerProviderAnalyticsParamsSchema.safeParse(request.params);
      const query = developerProviderAnalyticsQuerySchema.safeParse(request.query);
      if (!params.success || !query.success) {
        return reply.code(400).send(invalidProviderAnalyticsInput());
      }

      const startedAtMs = Date.now();
      const result = await providerAnalyticsService.readSummary({
        requestId: request.id,
        user,
        providerId: params.data.providerId,
        query: query.data,
      });
      logDeveloperProviderAnalyticsResult(request, {
        result,
        operation: 'summary',
        durationMs: Date.now() - startedAtMs,
      });

      return sendProviderAnalyticsResult(reply, result);
    },
  );

  app.get(
    '/developer/providers/:providerId/analytics/report',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: providerAnalyticsReportResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: providerAnalyticsReportForbiddenResponseJsonSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        operationId: 'export-developer-provider-analytics-report',
        summary: 'Export aggregate analytics report for an owned provider',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: providerAnalyticsParamsJsonSchema,
        querystring: providerAnalyticsQueryJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = developerProviderAnalyticsParamsSchema.safeParse(request.params);
      const query = developerProviderAnalyticsQuerySchema.safeParse(request.query);
      if (!params.success || !query.success) {
        return reply.code(400).send(invalidProviderAnalyticsInput());
      }

      const startedAtMs = Date.now();
      const result = await providerAnalyticsService.readReport({
        requestId: request.id,
        user,
        providerId: params.data.providerId,
        query: query.data,
      });
      logDeveloperProviderAnalyticsResult(request, {
        result,
        operation: 'report',
        durationMs: Date.now() - startedAtMs,
      });

      return sendProviderAnalyticsResult(reply, result);
    },
  );

  app.get(
    '/developer/reviews/:resourceType/:resourceId',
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
        summary: 'Read developer-visible review feedback for an owned submission',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: developerReviewFeedbackParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = developerReviewFeedbackParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidDeveloperReviewFeedbackInput());
      }

      const startedAtMs = Date.now();
      const result = await reviewFeedbackService.getDetail({
        requestId: request.id,
        user,
        resourceType: params.data.resourceType,
        resourceId: params.data.resourceId,
      });

      logDeveloperReviewFeedbackResult(request, {
        result,
        actorUserId: user.id,
        scope: 'detail',
        resourceType: params.data.resourceType,
        resourceId: params.data.resourceId,
        durationMs: Date.now() - startedAtMs,
      });

      return sendDeveloperReviewFeedbackResult(reply, result);
    },
  );

  app.get(
    '/developer/marketplace-listings',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: developerMarketplaceListingsResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: developerMarketplaceListingForbiddenResponseJsonSchema,
          503: developerMarketplaceListingUnavailableResponseJsonSchema,
        }),
      },
      schema: {
        summary: 'List developer-owned marketplace listings',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        querystring: marketplaceListingQueryJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const query = developerMarketplaceListingListQuerySchema.safeParse(request.query);
      if (!query.success) {
        return reply.code(400).send(invalidMarketplaceListingInput());
      }

      const startedAtMs = Date.now();
      const result = await marketplaceListingService.list({
        requestId: request.id,
        user,
        query: query.data,
      });
      logDeveloperMarketplaceListingResult(request, {
        result,
        actorUserId: user.id,
        operation: 'list',
        durationMs: Date.now() - startedAtMs,
      });

      return sendMarketplaceListingResult(reply, result);
    },
  );

  app.get(
    '/developer/marketplace-listings/:listingId/badges',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: developerMarketplaceBadgeListResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: developerMarketplaceListingForbiddenResponseJsonSchema,
          404: errorResponseSchema,
          503: developerMarketplaceListingUnavailableResponseJsonSchema,
        }),
      },
      schema: {
        summary: 'List developer-visible badge status for an owned marketplace listing',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: marketplaceListingParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = marketplaceListingParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidMarketplaceListingInput());
      }

      const startedAtMs = Date.now();
      const result = await marketplaceListingService.listBadges({
        requestId: request.id,
        user,
        listingId: params.data.listingId,
      });
      logDeveloperMarketplaceBadgeResult(request, {
        result,
        actorUserId: user.id,
        listingId: params.data.listingId,
        durationMs: Date.now() - startedAtMs,
      });

      return sendDeveloperMarketplaceBadgeResult(reply, result);
    },
  );

  app.post(
    '/developer/marketplace-listings',
    {
      config: {
        swaggerTransform: openApiResponses({
          201: developerMarketplaceListingMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: developerMarketplaceListingForbiddenResponseJsonSchema,
          409: developerMarketplaceListingConflictResponseJsonSchema,
          503: developerMarketplaceListingUnavailableResponseJsonSchema,
        }),
      },
      schema: {
        summary: 'Create a developer-owned marketplace listing draft',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        body: marketplaceListingCreateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const body = developerMarketplaceListingCreateSchema.safeParse(request.body);
      if (!body.success) {
        return reply.code(400).send(invalidMarketplaceListingInput());
      }

      const startedAtMs = Date.now();
      const result = await marketplaceListingService.createDraft({
        requestId: request.id,
        user,
        body: body.data,
      });
      logDeveloperMarketplaceListingResult(request, {
        result,
        actorUserId: user.id,
        operation: 'create',
        durationMs: Date.now() - startedAtMs,
      });

      return sendMarketplaceListingResult(reply, result, 201);
    },
  );

  app.patch(
    '/developer/marketplace-listings/:listingId',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: developerMarketplaceListingMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: developerMarketplaceListingForbiddenResponseJsonSchema,
          404: errorResponseSchema,
          409: developerMarketplaceListingConflictResponseJsonSchema,
          503: developerMarketplaceListingUnavailableResponseJsonSchema,
        }),
      },
      schema: {
        summary: 'Update a developer-owned marketplace listing draft',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: marketplaceListingParamsJsonSchema,
        body: marketplaceListingUpdateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = marketplaceListingParamsSchema.safeParse(request.params);
      const body = developerMarketplaceListingUpdateSchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidMarketplaceListingInput());
      }

      const startedAtMs = Date.now();
      const result = await marketplaceListingService.updateDraft({
        requestId: request.id,
        user,
        listingId: params.data.listingId,
        body: body.data,
      });
      logDeveloperMarketplaceListingResult(request, {
        result,
        actorUserId: user.id,
        operation: 'update',
        listingId: params.data.listingId,
        durationMs: Date.now() - startedAtMs,
      });

      return sendMarketplaceListingResult(reply, result);
    },
  );

  app.post(
    '/developer/marketplace-listings/:listingId/submit',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: developerMarketplaceListingMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: developerMarketplaceListingForbiddenResponseJsonSchema,
          404: errorResponseSchema,
          409: developerMarketplaceListingConflictResponseJsonSchema,
          503: developerMarketplaceListingUnavailableResponseJsonSchema,
        }),
      },
      schema: {
        summary: 'Submit a developer-owned marketplace listing for Pine review',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: marketplaceListingParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = marketplaceListingParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidMarketplaceListingInput());
      }

      const startedAtMs = Date.now();
      const result = await marketplaceListingService.submitDraft({
        requestId: request.id,
        user,
        listingId: params.data.listingId,
      });
      logDeveloperMarketplaceListingResult(request, {
        result,
        actorUserId: user.id,
        operation: 'submit',
        listingId: params.data.listingId,
        durationMs: Date.now() - startedAtMs,
      });

      return sendMarketplaceListingResult(reply, result);
    },
  );

  app.get(
    '/developer/provider-submissions',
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
        summary: 'List developer-owned provider submissions',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      return sendProviderSubmissionResult(
        reply,
        await providerSubmissionService.list({
          requestId: request.id,
          user,
        }),
      );
    },
  );

  app.post(
    '/developer/provider-submissions',
    {
      config: {
        swaggerTransform: openApiResponses({
          201: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        summary: 'Create a provider submission draft',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        body: providerSubmissionCreateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const body = developerProviderSubmissionCreateSchema.safeParse(request.body);
      if (!body.success) {
        return reply.code(400).send(invalidProviderSubmissionInput());
      }

      return sendProviderSubmissionResult(
        reply,
        await providerSubmissionService.createDraft({
          requestId: request.id,
          user,
          body: body.data,
        }),
        201,
      );
    },
  );

  app.patch(
    '/developer/provider-submissions/:submissionId',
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
        summary: 'Update a developer-owned provider submission draft',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: providerSubmissionParamsJsonSchema,
        body: providerSubmissionBaseBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = providerSubmissionParamsSchema.safeParse(request.params);
      const body = developerProviderSubmissionUpdateSchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidProviderSubmissionInput());
      }

      return sendProviderSubmissionResult(
        reply,
        await providerSubmissionService.updateDraft({
          requestId: request.id,
          user,
          submissionId: params.data.submissionId,
          body: body.data,
        }),
      );
    },
  );

  app.post(
    '/developer/provider-submissions/:submissionId/submit',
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
        summary: 'Submit a developer-owned provider submission for Pine review',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: providerSubmissionParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = providerSubmissionParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidProviderSubmissionInput());
      }

      return sendProviderSubmissionResult(
        reply,
        await providerSubmissionService.submitDraft({
          requestId: request.id,
          user,
          submissionId: params.data.submissionId,
        }),
      );
    },
  );

  app.get(
    '/developer/mcp-server-submissions',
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
        summary: 'List developer-owned MCP server submissions',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      return sendMcpServerSubmissionResult(
        reply,
        await mcpServerSubmissionService.list({
          requestId: request.id,
          user,
        }),
      );
    },
  );

  app.post(
    '/developer/mcp-server-submissions',
    {
      config: {
        swaggerTransform: openApiResponses({
          201: mcpToolPreviewRunMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        summary: 'Create an MCP server submission draft',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        body: mcpServerSubmissionCreateBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const body = developerMcpServerSubmissionCreateSchema.safeParse(request.body);
      if (!body.success) {
        return reply.code(400).send(invalidMcpServerSubmissionInput());
      }

      return sendMcpServerSubmissionResult(
        reply,
        await mcpServerSubmissionService.createDraft({
          requestId: request.id,
          user,
          body: body.data,
        }),
        201,
      );
    },
  );

  app.patch(
    '/developer/mcp-server-submissions/:submissionId',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: mcpToolPreviewSuggestionMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        summary: 'Update a developer-owned MCP server submission draft',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: providerSubmissionParamsJsonSchema,
        body: mcpServerSubmissionBaseBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = mcpServerSubmissionParamsSchema.safeParse(request.params);
      const body = developerMcpServerSubmissionUpdateSchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidMcpServerSubmissionInput());
      }

      return sendMcpServerSubmissionResult(
        reply,
        await mcpServerSubmissionService.updateDraft({
          requestId: request.id,
          user,
          submissionId: params.data.submissionId,
          body: body.data,
        }),
      );
    },
  );

  app.post(
    '/developer/mcp-server-submissions/:submissionId/submit',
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
        summary: 'Submit a developer-owned MCP server submission for Pine review',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: providerSubmissionParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = mcpServerSubmissionParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidMcpServerSubmissionInput());
      }

      return sendMcpServerSubmissionResult(
        reply,
        await mcpServerSubmissionService.submitDraft({
          requestId: request.id,
          user,
          submissionId: params.data.submissionId,
        }),
      );
    },
  );

  app.get(
    '/developer/mcp-server-submissions/:submissionId/validation-runs',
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
        summary: 'List safe MCP endpoint validation runs for a developer submission',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: providerSubmissionParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = mcpServerSubmissionParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidMcpEndpointValidationInput());
      }

      return sendMcpEndpointValidationResult(
        reply,
        await mcpEndpointValidationService.listForSubmission({
          requestId: request.id,
          user,
          submissionId: params.data.submissionId,
        }),
      );
    },
  );

  app.get(
    '/developer/mcp-server-submissions/:submissionId/tool-previews',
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
        summary: 'List safe MCP tool preview runs for a developer submission',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: providerSubmissionParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = mcpServerSubmissionParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidMcpToolPreviewInput());
      }

      return sendMcpToolPreviewResult(
        reply,
        await mcpToolPreviewService.listForSubmission({
          requestId: request.id,
          user,
          submissionId: params.data.submissionId,
        }),
      );
    },
  );

  app.post(
    '/developer/mcp-server-submissions/:submissionId/endpoints/:endpointSubmissionId/tool-previews',
    {
      config: {
        swaggerTransform: openApiResponses({
          201: mcpToolPreviewRunMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        summary: 'Request a safe MCP tools/list preview for a developer submission',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: mcpServerSubmissionEndpointParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = mcpServerSubmissionEndpointParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidMcpToolPreviewInput());
      }

      const startedAtMs = Date.now();
      const result = await mcpToolPreviewService.requestPreview({
        requestId: request.id,
        user,
        submissionId: params.data.submissionId,
        endpointSubmissionId: params.data.endpointSubmissionId,
      });

      if (result.status === 'completed') {
        request.log.info(
          {
            requestId: request.id,
            previewRunId: result.previewRun.id,
            submissionId: params.data.submissionId,
            endpointSubmissionId: params.data.endpointSubmissionId,
            status: result.status,
            toolCount: result.previewRun.toolCount,
            durationMs: Date.now() - startedAtMs,
          },
          'Developer MCP tool preview completed',
        );
      } else if (result.status === 'unavailable') {
        request.log.warn(
          {
            requestId: request.id,
            previewRunId: result.previewRunId,
            submissionId: params.data.submissionId,
            endpointSubmissionId: params.data.endpointSubmissionId,
            status: result.status,
            safeFailureCode: result.reason ?? 'unknown',
            durationMs: Date.now() - startedAtMs,
          },
          'Developer MCP tool preview unavailable',
        );
      }

      return sendMcpToolPreviewResult(reply, result);
    },
  );

  app.patch(
    '/developer/tool-preview-items/:previewItemId/suggestion',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: mcpToolPreviewSuggestionMutationResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        summary: 'Update advisory metadata for a developer-owned MCP tool preview item',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: mcpToolPreviewItemParamsJsonSchema,
        body: createMcpToolPreviewSuggestionBodyJsonSchema(config),
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = mcpToolPreviewItemParamsSchema.safeParse(request.params);
      const body = createMcpToolPreviewSuggestionBodySchema(config).safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send(invalidMcpToolPreviewSuggestionInput());
      }

      return sendMcpToolPreviewResult(
        reply,
        await mcpToolPreviewService.updateSuggestion({
          requestId: request.id,
          user,
          previewItemId: params.data.previewItemId,
          body: toDeveloperMcpToolPreviewSuggestionInput(body.data),
        }),
      );
    },
  );

  app.post(
    '/developer/mcp-server-submissions/:submissionId/endpoints/:endpointSubmissionId/validation-runs',
    {
      config: {
        swaggerTransform: openApiResponses({
          202: genericObjectResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        summary: 'Request safe MCP endpoint validation for a developer submission',
        tags: ['Developer'],
        security: [{ PineConnectSession: [] }],
        params: mcpServerSubmissionEndpointParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const user = await resolveDeveloperUser(request, reply, config, services);
      if (!user) {
        return;
      }

      const params = mcpServerSubmissionEndpointParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send(invalidMcpEndpointValidationInput());
      }

      return sendMcpEndpointValidationResult(
        reply,
        await mcpEndpointValidationService.requestValidation({
          requestId: request.id,
          user,
          submissionId: params.data.submissionId,
          endpointSubmissionId: params.data.endpointSubmissionId,
        }),
      );
    },
  );
}

async function resolveDeveloperUser(
  request: FastifyRequest,
  reply: FastifyReply,
  config: PineConfig,
  services: Pick<ApiServiceBundle, 'authService'>,
): Promise<CurrentUserDetails | null> {
  try {
    const currentUser = await resolveCurrentUser({
      config,
      authService: services.authService,
      requestId: request.id,
      sessionCookieValue: request.cookies[config.session.cookieName],
    });

    if (!currentUser.authenticated) {
      await reply.code(401).send({
        error: 'unauthenticated',
        message: 'Sign in to access Pine Connect developer onboarding.',
      });
      return null;
    }

    return currentUser.user;
  } catch (error) {
    if (error instanceof CurrentUserResolutionError) {
      await reply.code(503).send({
        error: 'session_lookup_failed',
        message: 'Pine Connect could not verify your session. Try again shortly.',
      });
      return null;
    }

    throw error;
  }
}

function sendMarketplaceListingResult(
  reply: FastifyReply,
  result: DeveloperMarketplaceListingResult,
  successStatusCode = 200,
): FastifyReply {
  if (result.status === 'listed') {
    return reply.send({ listings: result.listings });
  }

  if (result.status === 'allowed') {
    return reply.code(successStatusCode).send({ listing: result.listing });
  }

  if (result.status === 'denied') {
    return reply.code(403).send({
      error: 'developer_marketplace_listing_denied',
      message: 'Your Pine Connect account cannot manage that marketplace listing.',
      reason: result.reason,
    });
  }

  if (result.status === 'conflict') {
    return reply.code(409).send({
      error:
        result.reason === 'invalid_state_transition'
          ? 'marketplace_listing_invalid_state'
          : 'marketplace_listing_conflict',
      message:
        result.reason === 'invalid_state_transition'
          ? 'That marketplace listing cannot be changed from its current state.'
          : 'A marketplace listing already exists for that provider MCP server.',
      ...(result.listingStatus !== undefined ? { status: result.listingStatus } : {}),
    });
  }

  if (result.status === 'not_found') {
    return reply.code(404).send({
      error: 'marketplace_listing_not_found',
      message: 'Pine Connect could not find that marketplace listing.',
    });
  }

  return reply.code(503).send({
    error: 'marketplace_listing_unavailable',
    message: 'Pine Connect could not verify marketplace listing access. Try again shortly.',
  });
}

function sendDeveloperMarketplaceBadgeResult(
  reply: FastifyReply,
  result: DeveloperMarketplaceBadgeResult,
): FastifyReply {
  if (result.status === 'allowed') {
    return reply.send(result.response);
  }

  if (result.status === 'denied') {
    return reply.code(403).send({
      error: 'developer_marketplace_listing_denied',
      message: 'Your Pine Connect account cannot manage that marketplace listing.',
      reason: result.reason,
    });
  }

  if (result.status === 'not_found') {
    return reply.code(404).send({
      error: 'marketplace_listing_not_found',
      message: 'Pine Connect could not find that marketplace listing.',
    });
  }

  return reply.code(503).send({
    error: 'marketplace_listing_unavailable',
    message: 'Pine Connect could not verify marketplace listing access. Try again shortly.',
  });
}

function logDeveloperMarketplaceBadgeResult(
  request: FastifyRequest,
  input: {
    readonly result: DeveloperMarketplaceBadgeResult;
    readonly actorUserId: string;
    readonly listingId: string;
    readonly durationMs: number;
  },
): void {
  const base = {
    requestId: request.id,
    actorUserId: input.actorUserId,
    operation: 'list_badges',
    listingId: input.listingId,
    durationMs: input.durationMs,
  };

  if (input.result.status === 'allowed') {
    request.log.info(
      {
        ...base,
        status: input.result.status,
        badgeCount: input.result.response.badges.length,
      },
      'Developer marketplace listing badges listed',
    );
    return;
  }

  request.log.warn(
    {
      ...base,
      status: input.result.status,
      safeReasonCode:
        input.result.status === 'denied'
          ? input.result.reason
          : 'marketplace_listing_not_found_or_unavailable',
    },
    'Developer marketplace listing badge read denied',
  );
}

function logDeveloperMarketplaceListingResult(
  request: FastifyRequest,
  input: {
    readonly result: DeveloperMarketplaceListingResult;
    readonly actorUserId: string;
    readonly operation: 'list' | 'create' | 'update' | 'submit';
    readonly listingId?: string;
    readonly durationMs: number;
  },
): void {
  const base = {
    requestId: request.id,
    actorUserId: input.actorUserId,
    operation: input.operation,
    ...(input.listingId !== undefined ? { listingId: input.listingId } : {}),
    durationMs: input.durationMs,
  };

  if (input.result.status === 'listed') {
    request.log.info(
      {
        ...base,
        status: input.result.status,
        listingCount: input.result.listings.length,
      },
      'Developer marketplace listings listed',
    );
    return;
  }

  if (input.result.status === 'allowed') {
    request.log.info(
      {
        ...base,
        status: input.result.status,
        listingId: input.result.listing.id,
        providerId: input.result.listing.providerId,
        providerSlug: input.result.listing.providerSlug,
        mcpServerId: input.result.listing.mcpServerId,
        mcpServerSlug: input.result.listing.mcpServerSlug,
        listingStatus: input.result.listing.status,
        targetEnvironments: input.result.listing.targetEnvironments,
      },
      'Developer marketplace listing mutation allowed',
    );
    return;
  }

  request.log.warn(
    {
      ...base,
      status: input.result.status,
      safeReasonCode:
        input.result.status === 'denied' || input.result.status === 'conflict'
          ? input.result.reason
          : 'marketplace_listing_not_found_or_unavailable',
      ...(input.result.status === 'conflict' && input.result.listingStatus !== undefined
        ? { listingStatus: input.result.listingStatus }
        : {}),
    },
    'Developer marketplace listing operation denied',
  );
}

function sendProviderAnalyticsResult(
  reply: FastifyReply,
  result: DeveloperProviderAnalyticsResult,
): FastifyReply {
  if (result.status === 'allowed') {
    return reply.send(result.summary);
  }

  if (result.status === 'report') {
    return reply.send(result.report);
  }

  if (result.status === 'invalid_environment') {
    return reply.code(400).send({
      error: 'developer_provider_analytics_invalid_request',
      message: 'Provider analytics can only be requested for the current API environment.',
    });
  }

  if (result.status === 'export_disabled') {
    return reply.code(403).send({
      error: 'developer_provider_analytics_export_disabled',
      message: 'Provider analytics report export is disabled for this environment.',
      reason: result.reason,
    });
  }

  if (result.status === 'denied') {
    return reply.code(403).send({
      error: 'developer_provider_analytics_denied',
      message: 'Your Pine Connect account cannot access provider analytics for that provider.',
      reason: result.reason,
    });
  }

  return reply.code(503).send({
    error: 'developer_provider_analytics_unavailable',
    message: 'Pine Connect could not load provider analytics. Try again shortly.',
  });
}

function logDeveloperProviderAnalyticsResult(
  request: FastifyRequest,
  input: {
    readonly result: DeveloperProviderAnalyticsResult;
    readonly operation: 'summary' | 'report';
    readonly durationMs: number;
  },
): void {
  const base = {
    operation: input.operation,
    durationMs: input.durationMs,
  };

  if (input.result.status === 'allowed' || input.result.status === 'report') {
    const payload =
      input.result.status === 'allowed' ? input.result.summary : input.result.report;
    request.log.info(
      {
        ...base,
        status: input.result.status,
        providerId: payload.provider.id,
        providerSlug: payload.provider.slug,
        environment: payload.environment,
        bucket: payload.window.bucket,
        windowDays: Math.max(
          1,
          Math.ceil(
            (new Date(payload.window.to).getTime() - new Date(payload.window.from).getTime()) /
              (24 * 60 * 60 * 1000),
          ),
        ),
      },
      'Developer provider analytics read',
    );
    return;
  }

  request.log.warn(
    {
      ...base,
      status: input.result.status,
      safeReasonCode:
        input.result.status === 'denied' || input.result.status === 'export_disabled'
          ? input.result.reason
          : input.result.status,
    },
    'Developer provider analytics denied',
  );
}

function sendProviderSubmissionResult(
  reply: FastifyReply,
  result: DeveloperProviderSubmissionResult,
  successStatusCode = 200,
): FastifyReply {
  if (result.status === 'listed') {
    return reply.send({ submissions: result.submissions });
  }

  if (result.status === 'allowed') {
    return reply.code(successStatusCode).send({ submission: result.submission });
  }

  if (result.status === 'denied') {
    return reply.code(403).send({
      error: 'developer_provider_submission_denied',
      message: 'Your Pine Connect account cannot manage that provider submission.',
      reason: result.reason,
    });
  }

  if (result.status === 'not_found') {
    return reply.code(404).send({
      error: 'provider_submission_not_found',
      message: 'Pine Connect could not find that provider submission.',
    });
  }

  return reply.code(503).send({
    error: 'provider_submission_unavailable',
    message: 'Pine Connect could not verify provider submission access. Try again shortly.',
  });
}

function sendMcpServerSubmissionResult(
  reply: FastifyReply,
  result: DeveloperMcpServerSubmissionResult,
  successStatusCode = 200,
): FastifyReply {
  if (result.status === 'listed') {
    return reply.send({ submissions: result.submissions });
  }

  if (result.status === 'allowed') {
    return reply.code(successStatusCode).send({ submission: result.submission });
  }

  if (result.status === 'denied') {
    return reply.code(403).send({
      error: 'developer_mcp_server_submission_denied',
      message: 'Your Pine Connect account cannot manage that MCP server submission.',
      reason: result.reason,
    });
  }

  if (result.status === 'not_found') {
    return reply.code(404).send({
      error: 'mcp_server_submission_not_found',
      message: 'Pine Connect could not find that MCP server submission.',
    });
  }

  return reply.code(503).send({
    error: 'mcp_server_submission_unavailable',
    message: 'Pine Connect could not verify MCP server submission access. Try again shortly.',
  });
}

function sendMcpEndpointValidationResult(
  reply: FastifyReply,
  result: DeveloperMcpEndpointValidationResult,
): FastifyReply {
  if (result.status === 'listed') {
    return reply.send({ validationRuns: result.validationRuns });
  }

  if (result.status === 'queued') {
    return reply.code(202).send({
      validationRun: result.validationRun,
      queueJobId: result.queueJobId,
    });
  }

  if (result.status === 'denied') {
    return reply.code(403).send({
      error: 'developer_mcp_endpoint_validation_denied',
      message: 'Your Pine Connect account cannot validate that MCP endpoint submission.',
      reason: result.reason,
    });
  }

  if (result.status === 'not_found') {
    return reply.code(404).send({
      error: 'mcp_endpoint_validation_target_not_found',
      message: 'Pine Connect could not find that MCP endpoint submission.',
    });
  }

  return reply.code(503).send({
    error: 'mcp_endpoint_validation_unavailable',
    message: 'Pine Connect could not process endpoint validation. Try again shortly.',
  });
}

function sendMcpToolPreviewResult(
  reply: FastifyReply,
  result: DeveloperMcpToolPreviewResult,
): FastifyReply {
  if (result.status === 'listed') {
    return reply.send({ previewRuns: result.previewRuns });
  }

  if (result.status === 'completed') {
    return reply.code(201).send({ previewRun: result.previewRun });
  }

  if (result.status === 'suggestion_updated') {
    return reply.send({ suggestion: result.suggestion });
  }

  if (result.status === 'denied') {
    return reply.code(403).send({
      error: 'developer_mcp_tool_preview_denied',
      message: 'Your Pine Connect account cannot preview that MCP endpoint submission.',
      reason: result.reason,
    });
  }

  if (result.status === 'not_found') {
    return reply.code(404).send({
      error: 'mcp_tool_preview_target_not_found',
      message: 'Pine Connect could not find that MCP endpoint submission.',
    });
  }

  return reply.code(503).send({
    error: 'mcp_tool_preview_unavailable',
    message: 'Pine Connect could not preview MCP tools. Try again shortly.',
  });
}

function sendDeveloperReviewFeedbackResult(
  reply: FastifyReply,
  result: DeveloperReviewFeedbackResult,
): FastifyReply {
  if (result.status === 'listed') {
    return reply.send({ reviews: result.reviews });
  }

  if (result.status === 'found') {
    return reply.send({ review: result.review });
  }

  if (result.status === 'denied') {
    return reply.code(403).send({
      error: 'developer_review_feedback_denied',
      message: 'Your Pine Connect account cannot access developer review feedback.',
      reason: result.reason,
    });
  }

  return reply.code(404).send({
    error: 'developer_review_feedback_not_found',
    message: 'Pine Connect could not find developer review feedback for that resource.',
  });
}

function logDeveloperReviewFeedbackResult(
  request: FastifyRequest,
  input: {
    readonly result: DeveloperReviewFeedbackResult;
    readonly actorUserId: string;
    readonly scope: 'list' | 'detail';
    readonly resourceType?: string;
    readonly resourceId?: string;
    readonly durationMs: number;
  },
): void {
  const base = {
    requestId: request.id,
    actorUserId: input.actorUserId,
    scope: input.scope,
    ...(input.resourceType !== undefined ? { resourceType: input.resourceType } : {}),
    ...(input.resourceId !== undefined ? { resourceId: input.resourceId } : {}),
    durationMs: input.durationMs,
  };

  if (input.result.status === 'listed') {
    request.log.info(
      {
        ...base,
        status: input.result.status,
        reviewCount: input.result.reviews.length,
      },
      'Developer review feedback listed',
    );
    return;
  }

  if (input.result.status === 'found') {
    request.log.info(
      {
        ...base,
        status: input.result.status,
        providerId: input.result.review.item.providerId,
        providerSlug: input.result.review.item.providerSlug,
        eventCount: input.result.review.events.length,
      },
      'Developer review feedback detail read',
    );
    return;
  }

  request.log.warn(
    {
      ...base,
      status: input.result.status,
      safeReasonCode:
        input.result.status === 'denied'
          ? input.result.reason
          : 'review_feedback_not_found_or_not_owned',
    },
    'Developer review feedback access denied',
  );
}

function invalidProviderSubmissionInput(): {
  readonly error: string;
  readonly message: string;
} {
  return {
    error: 'invalid_provider_submission_input',
    message: 'Provider submission input is invalid.',
  };
}

function invalidMcpServerSubmissionInput(): {
  readonly error: string;
  readonly message: string;
} {
  return {
    error: 'invalid_mcp_server_submission_input',
    message: 'MCP server submission input is invalid.',
  };
}

function invalidMcpEndpointValidationInput(): {
  readonly error: string;
  readonly message: string;
} {
  return {
    error: 'invalid_mcp_endpoint_validation_input',
    message: 'MCP endpoint validation input is invalid.',
  };
}

function invalidMcpToolPreviewInput(): {
  readonly error: string;
  readonly message: string;
} {
  return {
    error: 'invalid_mcp_tool_preview_input',
    message: 'MCP tool preview input is invalid.',
  };
}

function invalidMcpToolPreviewSuggestionInput(): {
  readonly error: string;
  readonly message: string;
} {
  return {
    error: 'invalid_mcp_tool_preview_suggestion_input',
    message: 'MCP tool preview suggestion input is invalid.',
  };
}

function invalidDeveloperReviewFeedbackInput(): {
  readonly error: string;
  readonly message: string;
} {
  return {
    error: 'invalid_developer_review_feedback_input',
    message: 'Developer review feedback input is invalid.',
  };
}

function invalidMarketplaceListingInput(): {
  readonly error: string;
  readonly message: string;
} {
  return {
    error: 'invalid_marketplace_listing_input',
    message: 'Marketplace listing input is invalid.',
  };
}

function invalidProviderAnalyticsInput(): {
  readonly error: string;
  readonly message: string;
} {
  return {
    error: 'invalid_provider_analytics_input',
    message: 'Provider analytics input is invalid.',
  };
}
