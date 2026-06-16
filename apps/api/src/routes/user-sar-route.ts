import type { PineConfig } from '@pine-connect/config';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { resolveCurrentUser, type CurrentUserDetails } from '../auth/current-user.js';
import { writeUserSarAuditEvent } from '../user-sar/user-sar-audit.js';
import { UserSarAssembler } from '../user-sar/user-sar-assembler.js';
import { UserSarService } from '../user-sar/user-sar-service.js';
import { errorResponseSchema, genericObjectResponseSchema } from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

type UserSarRouteServices = Pick<
  ApiServiceBundle,
  | 'authService'
  | 'auditWriter'
  | 'auditEventReader'
  | 'userRepository'
  | 'connectionRepository'
  | 'permissionRepository'
>;

type EndUserResolution =
  | { readonly authenticated: true; readonly user: CurrentUserDetails }
  | {
      readonly authenticated: false;
      readonly statusCode: 401 | 403 | 503;
      readonly body: {
        readonly error: string;
        readonly message: string;
      };
    };

const assembler = new UserSarAssembler();

/**
 * Registers the GDPR Article 15 Subject Access Request endpoint for authenticated end users.
 */
export function registerUserSarRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: UserSarRouteServices,
): void {
  app.get(
    '/user/data',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['User'],
        summary: 'GDPR Article 15 — Subject Access Request',
        description:
          'Returns a complete export of all personal data Pine Connect holds about the authenticated user.',
        security: [{ PineConnectSession: [] }],
      },
    },
    async (request, reply) => {
      const currentUser = await requireEndUser(request, config, services);
      if (!currentUser.authenticated) {
        return reply.code(currentUser.statusCode).send(currentUser.body);
      }

      const sarService = new UserSarService({
        userRepo: services.userRepository,
        connectionRepo: services.connectionRepository,
        auditReader: services.auditEventReader ?? createUnsupportedAuditReader(),
        permissionRepo: services.permissionRepository,
        consentRepo: services.userRepository,
      });

      const result = await sarService.assembleUserData({
        userId: currentUser.user.id,
        requestId: request.id,
        environment: config.environment,
      });

      if (!result.ok) {
        return reply.code(404).send({ error: result.error });
      }

      const sarResponse = assembler.toGdprResponse({
        profile: result.profile,
        connections: result.connections,
        toolPermissions: result.toolPermissions,
        auditEvents: result.auditEvents,
        consents: result.consents,
        generatedAt: new Date(),
      });

      await writeUserSarAuditEvent({
        writer: services.auditWriter,
        requestId: request.id,
        environment: config.environment,
        actorUserId: currentUser.user.id,
      });

      return reply.send(sarResponse);
    },
  );
}

async function requireEndUser(
  request: FastifyRequest,
  config: PineConfig,
  services: Pick<UserSarRouteServices, 'authService'>,
): Promise<EndUserResolution> {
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
        statusCode: 401,
        body: {
          error: 'authentication_required',
          message: 'Sign in to Pine Connect to access your data.',
        },
      };
    }

    if (!currentUser.user.roles.includes('end_user')) {
      return {
        authenticated: false,
        statusCode: 403,
        body: {
          error: 'forbidden',
          message: 'This endpoint is for end users only.',
        },
      };
    }

    return { authenticated: true, user: currentUser.user };
  } catch {
    return {
      authenticated: false,
      statusCode: 503,
      body: {
        error: 'service_unavailable',
        message: 'Authentication service is temporarily unavailable.',
      },
    };
  }
}

function createUnsupportedAuditReader(): UserSarRouteServices['auditEventReader'] & object {
  return {
    listAuditEvents: () => Promise.reject(new Error('Audit reader not available')),
    getOperationsSummary: () => Promise.reject(new Error('Audit reader not available')),
    listUserAuditEventsForSar: () =>
      Promise.resolve({ events: [], total: 0 }),
  };
}
