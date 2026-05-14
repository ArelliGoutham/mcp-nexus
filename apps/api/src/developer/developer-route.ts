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
  developerSessionResponseJsonSchema,
  errorResponseSchema,
  genericObjectResponseSchema,
} from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

type DeveloperRouteServices = Pick<ApiServiceBundle, 'authService' | 'auditWriter'> & {
  readonly developerMembershipRepository: DeveloperMembershipRepository;
  readonly providerSubmissionRepository: ApiServiceBundle['providerSubmissionRepository'];
  readonly mcpServerSubmissionRepository: ApiServiceBundle['mcpServerSubmissionRepository'];
  readonly mcpEndpointValidationRepository: ApiServiceBundle['mcpEndpointValidationRepository'];
  readonly mcpEndpointValidationQueue: ApiServiceBundle['mcpEndpointValidationQueue'];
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
          200: genericObjectResponseSchema,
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
          201: genericObjectResponseSchema,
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
          200: genericObjectResponseSchema,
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
