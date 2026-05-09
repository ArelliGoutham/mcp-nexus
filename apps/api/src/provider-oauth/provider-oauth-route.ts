import type { PineConfig } from '@pine-connect/config';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { CurrentUserResolutionError, resolveCurrentUser } from '../auth/current-user.js';
import {
  connectorParamsJsonSchema,
  errorResponseSchema,
  genericObjectResponseSchema,
} from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiAuthService } from '../runtime/api-service-factory.js';
import type { ProviderOAuthService } from './provider-oauth-service.js';

const connectorParamsSchema = z.object({
  providerSlug: z.string().trim().min(1).max(80),
  mcpServerSlug: z.string().trim().min(1).max(80),
});

const callbackQuerySchema = z.object({
  code: z.string().trim().min(1).optional(),
  state: z.string().trim().min(1).optional(),
  error: z.string().trim().min(1).optional(),
});

/**
 * Provider OAuth route dependencies.
 */
export interface ProviderOAuthRouteServices {
  readonly authService: Pick<ApiAuthService, 'resolveSession'>;
  readonly providerOAuthService: Pick<ProviderOAuthService, 'start' | 'completeCallback'>;
}

/**
 * Registers external provider OAuth start and callback routes.
 */
export function registerProviderOAuthRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: ProviderOAuthRouteServices,
): Promise<void> {
  app.post(
    '/connectors/:providerSlug/:mcpServerSlug/connection/oauth/start',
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
        tags: ['Connectors'],
        summary: 'Start external provider OAuth for a connector',
        security: [{ PineConnectSession: [] }],
        params: connectorParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentUser = await requireEndUser(request, config, services);
      if (!currentUser.authenticated) {
        return reply.code(currentUser.statusCode).send(currentUser.body);
      }

      const params = connectorParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send({
          error: 'invalid_connector_request',
          message: 'Pine Connect could not validate that connector request.',
        });
      }

      const result = await services.providerOAuthService.start({
        requestId: request.id,
        actorUserId: currentUser.user.id,
        userId: currentUser.user.id,
        providerSlug: params.data.providerSlug,
        mcpServerSlug: params.data.mcpServerSlug,
      });

      if (result.status !== 'started') {
        return reply.code(400).send({
          error: 'provider_oauth_unavailable',
          message: 'Provider OAuth is not available for that connector.',
        });
      }

      return reply.send({
        authorizationUrl: result.authorizationUrl,
        expiresAt: result.expiresAt.toISOString(),
      });
    },
  );

  app.get(
    '/provider-oauth/callback',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          302: genericObjectResponseSchema,
          400: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Provider OAuth'],
        summary: 'Handle external provider OAuth callback',
      },
    },
    async (request, reply) => {
      const query = callbackQuerySchema.safeParse(request.query);
      if (!query.success || query.data.error) {
        return redirectToConnectionError(reply, config);
      }

      const result = await services.providerOAuthService.completeCallback({
        requestId: request.id,
        code: query.data.code ?? null,
        state: query.data.state ?? null,
      });

      if (result.status !== 'completed') {
        if (result.providerSlug && result.mcpServerSlug) {
          return redirectToConnectorError(reply, config, result.providerSlug, result.mcpServerSlug);
        }

        return redirectToConnectionError(reply, config);
      }

      return reply.redirect(
        new URL(
          `/connectors/${encodeURIComponent(result.providerSlug)}/${encodeURIComponent(
            result.mcpServerSlug,
          )}?connection=active`,
          config.urls.appBaseUrl,
        ).toString(),
      );
    },
  );

  return Promise.resolve();
}

type EndUserResolution =
  | {
      readonly authenticated: true;
      readonly user: {
        readonly id: string;
        readonly roles: readonly string[];
      };
    }
  | {
      readonly authenticated: false;
      readonly statusCode: 401 | 403 | 503;
      readonly body: {
        readonly error: string;
        readonly message: string;
      };
    };

async function requireEndUser(
  request: FastifyRequest,
  config: PineConfig,
  services: Pick<ProviderOAuthRouteServices, 'authService'>,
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
          message: 'Sign in to Pine Connect to manage connectors.',
        },
      };
    }

    if (!currentUser.user.roles.includes('end_user')) {
      return {
        authenticated: false,
        statusCode: 403,
        body: {
          error: 'insufficient_role',
          message: 'Your Pine Connect account cannot access the user connector portal.',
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

function redirectToConnectionError(reply: FastifyReply, config: PineConfig): FastifyReply {
  return reply.redirect(
    new URL(
      '/connectors?connection_error=provider_oauth_unavailable',
      config.urls.appBaseUrl,
    ).toString(),
  );
}

function redirectToConnectorError(
  reply: FastifyReply,
  config: PineConfig,
  providerSlug: string,
  mcpServerSlug: string,
): FastifyReply {
  return reply.redirect(
    new URL(
      `/connectors/${encodeURIComponent(providerSlug)}/${encodeURIComponent(
        mcpServerSlug,
      )}?connection_error=provider_oauth_unavailable`,
      config.urls.appBaseUrl,
    ).toString(),
  );
}
