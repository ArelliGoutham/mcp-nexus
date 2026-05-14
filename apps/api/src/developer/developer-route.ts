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
  developerSessionResponseJsonSchema,
  errorResponseSchema,
  genericObjectResponseSchema,
} from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

type DeveloperRouteServices = Pick<ApiServiceBundle, 'authService' | 'auditWriter'> & {
  readonly developerMembershipRepository: DeveloperMembershipRepository;
  readonly providerSubmissionRepository: ApiServiceBundle['providerSubmissionRepository'];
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

function invalidProviderSubmissionInput(): {
  readonly error: string;
  readonly message: string;
} {
  return {
    error: 'invalid_provider_submission_input',
    message: 'Provider submission input is invalid.',
  };
}
