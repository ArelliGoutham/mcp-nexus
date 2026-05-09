import type { PineConfig } from '@pine-connect/config';
import { PermissionServiceError } from '@pine-connect/permissions';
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
  setPermissionBodyJsonSchema,
  toolParamsJsonSchema,
} from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

const connectorParamsSchema = z.object({
  providerSlug: z.string().trim().min(1).max(80),
  mcpServerSlug: z.string().trim().min(1).max(80),
});
const toolParamsSchema = connectorParamsSchema.extend({
  toolId: z.string().uuid(),
});
const setPermissionBodySchema = z.object({
  permission: z.enum(['allow', 'deny']),
});

type ConnectorPermissionRouteServices = Pick<
  ApiServiceBundle,
  'authService' | 'registryRepository' | 'permissionService'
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
 * Registers authenticated connector tool permission read, grant, deny, and revoke routes.
 */
export function registerConnectorPermissionRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: ConnectorPermissionRouteServices,
): Promise<void> {
  app.get('/connectors/:providerSlug/:mcpServerSlug/permissions', {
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
      summary: 'List connector tool permissions',
      security: [{ PineConnectSession: [] }],
      params: connectorParamsJsonSchema,
    },
  }, async (request, reply) => {
    const currentUser = await requireEndUser(request, config, services);
    if (!currentUser.authenticated) {
      return reply.code(currentUser.statusCode).send(currentUser.body);
    }

    const context = await resolveConnectorRequestContext(request, config, services);
    if (!context.ok) {
      return reply.code(context.statusCode).send(context.body);
    }

    try {
      const tools = await services.permissionService.listToolPermissions({
        requestId: request.id,
        environment: config.environment,
        actorUserId: currentUser.user.id,
        userId: currentUser.user.id,
        providerId: context.connector.provider.id,
        providerSlug: context.params.providerSlug,
        mcpServerId: context.connector.server.id,
        mcpServerSlug: context.params.mcpServerSlug,
        authBoundary: context.connector.server.authBoundary,
        tools: context.connector.tools.map((tool) => ({
          mcpToolId: tool.id,
          name: tool.name,
          wireName: tool.wireName,
          displayName: tool.displayName,
          riskLevel: tool.riskLevel,
          defaultPermission: tool.defaultPermission,
          requiredScopes: tool.requiredScopes,
        })),
      });

      return reply.send({
        providerSlug: context.params.providerSlug,
        mcpServerSlug: context.params.mcpServerSlug,
        tools,
      });
    } catch (error) {
      return sendPermissionServiceError(error, reply);
    }
  });

  app.put(
    '/connectors/:providerSlug/:mcpServerSlug/permissions/:toolId',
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
        summary: 'Set a connector tool permission',
        security: [{ PineConnectSession: [] }],
        params: toolParamsJsonSchema,
        body: setPermissionBodyJsonSchema,
      },
    },
    async (request, reply) => {
      const currentUser = await requireEndUser(request, config, services);
      if (!currentUser.authenticated) {
        return reply.code(currentUser.statusCode).send(currentUser.body);
      }

      const parsedBody = setPermissionBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        return reply.code(400).send({
          error: 'invalid_permission_request',
          message: 'Pine Connect could not validate that permission request.',
        });
      }

      const context = await resolveToolRequestContext(request, config, services);
      if (!context.ok) {
        return reply.code(context.statusCode).send(context.body);
      }

      try {
        const result = await services.permissionService.setToolPermission({
          requestId: request.id,
          environment: config.environment,
          actorUserId: currentUser.user.id,
          userId: currentUser.user.id,
          providerId: context.connector.provider.id,
          providerSlug: context.params.providerSlug,
          mcpServerId: context.connector.server.id,
          mcpServerSlug: context.params.mcpServerSlug,
          authBoundary: context.connector.server.authBoundary,
          mcpToolId: context.tool.id,
          defaultPermission: context.tool.defaultPermission,
          requiredScopes: context.tool.requiredScopes,
          permission: parsedBody.data.permission,
        });

        return reply.send(result);
      } catch (error) {
        return sendPermissionServiceError(error, reply);
      }
    },
  );

  app.delete(
    '/connectors/:providerSlug/:mcpServerSlug/permissions/:toolId',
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
        summary: 'Revoke an explicit connector tool permission',
        security: [{ PineConnectSession: [] }],
        params: toolParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentUser = await requireEndUser(request, config, services);
      if (!currentUser.authenticated) {
        return reply.code(currentUser.statusCode).send(currentUser.body);
      }

      const context = await resolveToolRequestContext(request, config, services);
      if (!context.ok) {
        return reply.code(context.statusCode).send(context.body);
      }

      try {
        const result = await services.permissionService.revokeToolPermission({
          requestId: request.id,
          environment: config.environment,
          actorUserId: currentUser.user.id,
          userId: currentUser.user.id,
          providerId: context.connector.provider.id,
          providerSlug: context.params.providerSlug,
          mcpServerId: context.connector.server.id,
          mcpServerSlug: context.params.mcpServerSlug,
          authBoundary: context.connector.server.authBoundary,
          mcpToolId: context.tool.id,
          defaultPermission: context.tool.defaultPermission,
          requiredScopes: context.tool.requiredScopes,
        });

        return reply.send(result);
      } catch (error) {
        return sendPermissionServiceError(error, reply);
      }
    },
  );

  return Promise.resolve();
}

async function resolveConnectorRequestContext(
  request: FastifyRequest,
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

async function resolveToolRequestContext(
  request: FastifyRequest,
  config: PineConfig,
  services: Pick<ApiServiceBundle, 'registryRepository'>,
): Promise<
  | {
      readonly ok: true;
      readonly params: z.infer<typeof toolParamsSchema>;
      readonly connector: ResolvedRegistryConnector;
      readonly tool: ResolvedRegistryConnector['tools'][number];
    }
  | {
      readonly ok: false;
      readonly statusCode: 400 | 404;
      readonly body: { readonly error: string; readonly message: string };
    }
> {
  const parsed = toolParamsSchema.safeParse(request.params);
  if (!parsed.success) {
    return {
      ok: false,
      statusCode: 400,
      body: {
        error: 'invalid_permission_request',
        message: 'Pine Connect could not validate that permission request.',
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

  const tool = connector.tools.find(
    (candidate) =>
      candidate.id === parsed.data.toolId && candidate.mcpServerId === connector.server.id,
  );
  if (!tool) {
    return {
      ok: false,
      statusCode: 404,
      body: {
        error: 'tool_not_found',
        message: 'Pine Connect could not find that tool for this connector.',
      },
    };
  }

  return { ok: true, params: parsed.data, connector, tool };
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

function sendPermissionServiceError(error: unknown, reply: FastifyReply) {
  if (error instanceof PermissionServiceError) {
    return reply.code(503).send({
      error: 'permission_service_unavailable',
      message: 'Pine Connect could not update connector permissions. Try again shortly.',
    });
  }

  return reply.code(503).send({
    error: 'permission_service_unavailable',
    message: 'Pine Connect could not update connector permissions. Try again shortly.',
  });
}
