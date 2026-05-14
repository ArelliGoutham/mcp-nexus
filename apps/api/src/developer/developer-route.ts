import type { PineConfig } from '@pine-connect/config';
import type { FastifyInstance } from 'fastify';
import {
  CurrentUserResolutionError,
  resolveCurrentUser,
} from '../auth/current-user.js';
import {
  DeveloperSessionService,
  type DeveloperMembershipRepository,
} from './developer-session-service.js';
import {
  developerSessionResponseJsonSchema,
  errorResponseSchema,
} from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

type DeveloperRouteServices = Pick<ApiServiceBundle, 'authService' | 'auditWriter'> & {
  readonly developerMembershipRepository: DeveloperMembershipRepository;
};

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
}
