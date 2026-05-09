import type { PineConfig } from '@pine-connect/config';
import { consumeDeepLinkInputSchema } from '@pine-connect/deep-links';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  CurrentUserResolutionError,
  resolveCurrentUser,
  type CurrentUserDetails,
} from '../auth/current-user.js';
import { writeDeepLinkAuditEvent } from '../deep-links/deep-link-audit.js';
import { errorResponseSchema, genericObjectResponseSchema } from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

const consumeBodySchema = consumeDeepLinkInputSchema
  .omit({ userId: true, environment: true, token: true })
  .extend({ session: consumeDeepLinkInputSchema.shape.token });

type ConnectorDeepLinkRouteServices = Pick<
  ApiServiceBundle,
  'authService' | 'deepLinkService' | 'auditWriter'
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

/**
 * Registers authenticated connector deep-link consumption routes.
 */
export function registerConnectorDeepLinkRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: ConnectorDeepLinkRouteServices,
): Promise<void> {
  app.post('/connector-deep-links/consume', {
    config: {
      swaggerTransform: openApiResponses({
        200: genericObjectResponseSchema,
        400: errorResponseSchema,
        401: errorResponseSchema,
        403: errorResponseSchema,
        410: genericObjectResponseSchema,
        503: errorResponseSchema,
      }),
    },
    schema: {
      tags: ['Connectors'],
      summary: 'Consume a connector management deep link',
      security: [{ PineConnectSession: [] }],
    },
  }, async (request, reply) => {
    const currentUser = await requireAuthenticatedUser(request, config, services);
    if (!currentUser.authenticated) {
      return reply.code(currentUser.statusCode).send(currentUser.body);
    }

    const parsed = consumeBodySchema.safeParse(request.body);
    if (!parsed.success) {
      await writeInvalidDeepLinkRequestAuditEvent({
        services,
        requestId: request.id,
        environment: config.environment,
        actorUserId: currentUser.user.id,
      });
      return reply.code(400).send({
        error: 'invalid_deep_link_request',
        message: 'Pine Connect could not validate this connector link.',
      });
    }

    if (!currentUser.user.roles.includes('end_user')) {
      await writeDeepLinkAuditEvent({
        writer: services.auditWriter,
        requestId: request.id,
        environment: config.environment,
        actorUserId: currentUser.user.id,
        action: parsed.data.action,
        providerSlug: parsed.data.providerSlug,
        mcpServerSlug: parsed.data.mcpServerSlug,
        decision: 'deny',
        reason: 'insufficient_role',
      });
      return reply.code(403).send({
        error: 'insufficient_role',
        message: 'Your Pine Connect account cannot access the user connector portal.',
      });
    }

    const result = await services.deepLinkService.consume({
      token: parsed.data.session,
      userId: currentUser.user.id,
      action: parsed.data.action,
      environment: config.environment,
      providerSlug: parsed.data.providerSlug,
      mcpServerSlug: parsed.data.mcpServerSlug,
    });

    if (result.status !== 'consumed') {
      await writeDeepLinkAuditEvent({
        writer: services.auditWriter,
        requestId: request.id,
        environment: config.environment,
        actorUserId: currentUser.user.id,
        action: parsed.data.action,
        providerSlug: parsed.data.providerSlug,
        mcpServerSlug: parsed.data.mcpServerSlug,
        decision: 'deny',
        reason: result.status,
      });
      return reply.code(410).send({
        valid: false,
        error: 'deep_link_unavailable',
        message:
          'This Pine Connect link is no longer available. Start the action again from your AI client or dashboard.',
      });
    }

    await writeDeepLinkAuditEvent({
      writer: services.auditWriter,
      requestId: request.id,
      environment: config.environment,
      actorUserId: currentUser.user.id,
      action: parsed.data.action,
      providerSlug: parsed.data.providerSlug,
      mcpServerSlug: parsed.data.mcpServerSlug,
      decision: 'allow',
      reason: 'deep_link_consumed',
    });

    if (parsed.data.action === 'connect_connector') {
      return reply.send({
        valid: true,
        action: parsed.data.action,
        providerSlug: parsed.data.providerSlug,
        mcpServerSlug: parsed.data.mcpServerSlug,
        connectionPersistenceAvailable: true,
        message: 'Connector authorization can be completed in this local demo.',
      });
    }

    return reply.send({
      valid: true,
      action: parsed.data.action,
      providerSlug: parsed.data.providerSlug,
      mcpServerSlug: parsed.data.mcpServerSlug,
      permissionPersistenceAvailable: true,
      message: 'Tool permissions can be managed in this local demo.',
    });
  });

  return Promise.resolve();
}

async function requireAuthenticatedUser(
  request: FastifyRequest,
  config: PineConfig,
  services: Pick<ApiServiceBundle, 'authService'>,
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
          message: 'Sign in to Pine Connect to continue.',
        },
      };
    }

    return currentUser;
  } catch (error) {
    if (error instanceof CurrentUserResolutionError) {
      return {
        authenticated: false,
        statusCode: 503,
        body: {
          error: 'authentication_unavailable',
          message: 'Pine Connect could not verify your session. Try again shortly.',
        },
      };
    }

    throw error;
  }
}

async function writeInvalidDeepLinkRequestAuditEvent(input: {
  readonly services: Pick<ApiServiceBundle, 'auditWriter'>;
  readonly requestId: string;
  readonly environment: PineConfig['environment'];
  readonly actorUserId: string;
}): Promise<void> {
  await input.services.auditWriter.write({
    eventType: 'deeplink.consume',
    actorUserId: input.actorUserId,
    targetType: 'connector_deep_link',
    targetId: null,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'deny',
    reason: 'invalid_deep_link_request',
    metadata: {},
  });
}
