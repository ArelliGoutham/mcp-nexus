import type { PineConfig } from '@pine-connect/config';
import { ConnectionServiceError, type UserConnection } from '@pine-connect/connections';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  CurrentUserResolutionError,
  resolveCurrentUser,
  type CurrentUserDetails,
} from '../auth/current-user.js';
import {
  resolveRegistryConnectorDetails,
  type ResolvedRegistryConnector,
} from '../mcp/registry-connector-resolution.js';
import {
  connectorParamsJsonSchema,
  errorResponseSchema,
  genericObjectResponseSchema,
} from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';
import type { ProviderRevokeStatus } from '../provider-oauth/provider-token-revoke-service.js';

const connectorParamsSchema = z.object({
  providerSlug: z.string().trim().min(1).max(80),
  mcpServerSlug: z.string().trim().min(1).max(80),
});

type ConnectorConnectionRouteServices = Pick<
  ApiServiceBundle,
  | 'authService'
  | 'registryRepository'
  | 'connectionService'
  | 'vaultTokenService'
  | 'providerTokenRevokeService'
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
 * Registers authenticated connector connection status, local completion, and disconnect routes.
 */
export function registerConnectorConnectionRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: ConnectorConnectionRouteServices,
): Promise<void> {
  app.get(
    '/connectors/:providerSlug/:mcpServerSlug/connection',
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
        summary: 'Read connector connection status',
        security: [{ PineConnectSession: [] }],
        params: connectorParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentUser = await requireEndUser(request, config, services);
      if (!currentUser.authenticated) {
        return reply.code(currentUser.statusCode).send(currentUser.body);
      }

      const context = await resolveConnectorRequestContext(
        request,
        currentUser.user,
        config,
        services,
      );
      if (!context.ok) {
        return reply.code(context.statusCode).send(context.body);
      }

      try {
        const status = await services.connectionService.getConnectionStatus({
          requestId: request.id,
          environment: config.environment,
          actorUserId: currentUser.user.id,
          userId: currentUser.user.id,
          providerId: context.connector.provider.id,
          mcpServerId: context.connector.server.id,
          authBoundary: context.connector.server.authBoundary,
        });

        return reply.send(toConnectionResponse(status.connection));
      } catch (error) {
        return sendConnectionServiceError(error, reply);
      }
    },
  );

  app.post(
    '/connectors/:providerSlug/:mcpServerSlug/connection/local-complete',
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
        summary: 'Complete a local development connector connection',
        security: [{ PineConnectSession: [] }],
        params: connectorParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentUser = await requireEndUser(request, config, services);
      if (!currentUser.authenticated) {
        return reply.code(currentUser.statusCode).send(currentUser.body);
      }

      if (config.environment !== 'local') {
        return reply.code(403).send({
          error: 'local_completion_unavailable',
          message: 'Local connector completion is available only in local environments.',
        });
      }

      const context = await resolveConnectorRequestContext(
        request,
        currentUser.user,
        config,
        services,
      );
      if (!context.ok) {
        return reply.code(context.statusCode).send(context.body);
      }

      if (context.connector.activeEndpoint.authType !== 'none') {
        return reply.code(403).send({
          error: 'local_completion_unavailable',
          message: 'Local connector completion is available only for no-auth local MCP endpoints.',
        });
      }

      const scopes = collectRequiredScopes(context.connector.tools);
      try {
        const result = await services.connectionService.completeLocalConnection({
          requestId: request.id,
          environment: config.environment,
          actorUserId: currentUser.user.id,
          userId: currentUser.user.id,
          providerId: context.connector.provider.id,
          providerSlug: context.params.providerSlug,
          mcpServerId: context.connector.server.id,
          mcpServerSlug: context.params.mcpServerSlug,
          authBoundary: context.connector.server.authBoundary,
          externalAccountRef: currentUser.user.email,
          scopes,
        });

        await services.vaultTokenService.storeToken({
          requestId: request.id,
          environment: config.environment,
          actorUserId: currentUser.user.id,
          userConnectionId: result.connection.id,
          tokenType: 'access_token',
          rawToken: `${context.params.providerSlug}.${context.params.mcpServerSlug}.local.${request.id}`,
          scopes,
          expiresAt: null,
        });

        return reply.send(toConnectionResponse(result.connection));
      } catch (error) {
        return sendConnectionServiceError(error, reply);
      }
    },
  );

  app.post(
    '/connectors/:providerSlug/:mcpServerSlug/disconnect',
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
        summary: 'Disconnect a connector',
        security: [{ PineConnectSession: [] }],
        params: connectorParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentUser = await requireEndUser(request, config, services);
      if (!currentUser.authenticated) {
        return reply.code(currentUser.statusCode).send(currentUser.body);
      }

      const context = await resolveConnectorRequestContext(
        request,
        currentUser.user,
        config,
        services,
      );
      if (!context.ok) {
        return reply.code(context.statusCode).send(context.body);
      }

      try {
        const status = await services.connectionService.getConnectionStatus({
          requestId: request.id,
          environment: config.environment,
          actorUserId: currentUser.user.id,
          userId: currentUser.user.id,
          providerId: context.connector.provider.id,
          mcpServerId: context.connector.server.id,
          authBoundary: context.connector.server.authBoundary,
        });

        if (!status.connection) {
          return reply.send({ connected: false });
        }

        const providerRevokeStatus = await revokeProviderTokenForDisconnect({
          request,
          config,
          services,
          currentUser: currentUser.user,
          context,
          connection: status.connection,
        });

        await services.vaultTokenService.revokeTokensForConnection({
          requestId: request.id,
          environment: config.environment,
          actorUserId: currentUser.user.id,
          userConnectionId: status.connection.id,
        });

        const result = await services.connectionService.disconnect({
          requestId: request.id,
          environment: config.environment,
          actorUserId: currentUser.user.id,
          userConnectionId: status.connection.id,
          providerSlug: context.params.providerSlug,
          mcpServerSlug: context.params.mcpServerSlug,
        });

        return reply.send({
          connected: false,
          status: result.connection.status,
          providerRevokeStatus,
        });
      } catch (error) {
        return sendConnectionServiceError(error, reply);
      }
    },
  );

  return Promise.resolve();
}

async function revokeProviderTokenForDisconnect(input: {
  readonly request: FastifyRequest;
  readonly config: PineConfig;
  readonly services: ConnectorConnectionRouteServices;
  readonly currentUser: CurrentUserDetails;
  readonly context: {
    readonly params: z.infer<typeof connectorParamsSchema>;
    readonly connector: ResolvedRegistryConnector;
  };
  readonly connection: UserConnection;
}): Promise<ProviderRevokeStatus> {
  const result = await input.services.providerTokenRevokeService
    .revokeForDisconnect({
      requestId: input.request.id,
      environment: input.config.environment,
      actorUserId: input.currentUser.id,
      userConnection: input.connection,
      providerSlug: input.context.params.providerSlug,
      mcpServerSlug: input.context.params.mcpServerSlug,
      authBoundary: input.connection.authBoundary,
      authConfigRef: input.context.connector.activeEndpoint.authConfigRef,
    })
    .catch(() => ({ status: 'failed' as const }));

  return result.status;
}

async function resolveConnectorRequestContext(
  request: FastifyRequest,
  _user: CurrentUserDetails,
  config: PineConfig,
  services: Pick<ApiServiceBundle, 'registryRepository'>,
): Promise<
  | {
      readonly ok: true;
      readonly params: z.infer<typeof connectorParamsSchema>;
      readonly connector: ResolvedRegistryConnector;
    }
  | {
      readonly ok: false;
      readonly statusCode: 400 | 404;
      readonly body: { readonly error: string; readonly message: string };
    }
> {
  const parsed = connectorParamsSchema.safeParse(request.params);
  if (!parsed.success) {
    return {
      ok: false,
      statusCode: 400,
      body: {
        error: 'invalid_connector_request',
        message: 'Pine Connect could not validate that connector request.',
      },
    };
  }

  const connector = await resolveRegistryConnectorDetails(services.registryRepository, {
    providerSlug: parsed.data.providerSlug,
    mcpServerSlug: parsed.data.mcpServerSlug,
    environment: config.environment,
  });
  if (connector === null) {
    return {
      ok: false,
      statusCode: 404,
      body: {
        error: 'connector_not_found',
        message: 'Pine Connect could not find that connector.',
      },
    };
  }

  return { ok: true, params: parsed.data, connector };
}

async function requireEndUser(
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

function collectRequiredScopes(tools: ResolvedRegistryConnector['tools']): readonly string[] {
  return [...new Set(tools.flatMap((tool) => tool.requiredScopes))].sort();
}

function toConnectionResponse(connection: UserConnection | null):
  | { readonly connected: false; readonly status?: UserConnection['status'] }
  | {
      readonly connected: true;
      readonly status: UserConnection['status'];
      readonly authBoundary: UserConnection['authBoundary'];
      readonly scopes: readonly string[];
      readonly connectedAt: string;
    } {
  if (!connection || connection.status !== 'active') {
    return connection ? { connected: false, status: connection.status } : { connected: false };
  }

  return {
    connected: true,
    status: connection.status,
    authBoundary: connection.authBoundary,
    scopes: [...connection.scopes],
    connectedAt: connection.connectedAt.toISOString(),
  };
}

function sendConnectionServiceError(error: unknown, reply: FastifyReply) {
  if (error instanceof ConnectionServiceError) {
    return reply.code(503).send({
      error: 'connection_service_unavailable',
      message: 'Pine Connect could not update connector connection state. Try again shortly.',
    });
  }

  return reply.code(503).send({
    error: 'connection_service_unavailable',
    message: 'Pine Connect could not update connector connection state. Try again shortly.',
  });
}
