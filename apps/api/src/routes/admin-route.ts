import type { PineConfig } from '@pine-connect/config';
import type {
  AdminMcpServerSummary,
  AdminProviderDetails,
  AdminProviderSummary,
  AdminRegistrySummary,
} from '@pine-connect/registry';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { resolveAdminAccess, type AdminAccess } from '../admin/admin-rbac.js';
import {
  CurrentUserResolutionError,
  resolveCurrentUser,
  type CurrentUserDetails,
} from '../auth/current-user.js';
import { errorResponseSchema, genericObjectResponseSchema } from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

type AdminRouteServices = Pick<ApiServiceBundle, 'authService' | 'registryRepository'>;

type AdminResolution =
  | {
      readonly authenticated: true;
      readonly user: CurrentUserDetails;
      readonly adminAccess: AdminAccess;
    }
  | {
      readonly authenticated: false;
      readonly statusCode: 401 | 403 | 503;
      readonly body: {
        readonly error: string;
        readonly message: string;
      };
    };

const providerParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerSlug'],
  properties: {
    providerSlug: { type: 'string', minLength: 1, maxLength: 80 },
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
  app.get('/admin/session', {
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
      summary: 'Read current admin session and capabilities',
      security: [{ PineConnectSession: [] }],
    },
  }, async (request, reply) => {
    const currentAdmin = await requireAdmin(request, config, services);
    if (!currentAdmin.authenticated) {
      return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
    }

    return reply.send({
      authenticated: true,
      user: currentAdmin.user,
      adminAccess: currentAdmin.adminAccess,
    });
  });

  app.get('/admin/registry/summary', {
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
  }, async (request, reply) => {
    const currentAdmin = await requireAdmin(request, config, services);
    if (!currentAdmin.authenticated) {
      return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
    }

    return reply.send({
      summary: toAdminRegistrySummary(
        await services.registryRepository.getAdminRegistrySummary(config.environment),
      ),
    });
  });

  app.get('/admin/providers', {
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
  }, async (request, reply) => {
    const currentAdmin = await requireAdmin(request, config, services);
    if (!currentAdmin.authenticated) {
      return reply.code(currentAdmin.statusCode).send(currentAdmin.body);
    }

    return reply.send({
      providers: (
        await services.registryRepository.listAdminProviders(config.environment)
      ).map(toAdminProviderSummary),
    });
  });

  app.get('/admin/providers/:providerSlug', {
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
      summary: 'Read one provider company for admin registry views',
      security: [{ PineConnectSession: [] }],
      params: providerParamsJsonSchema,
    },
  }, async (request, reply) => {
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
  });

  app.get('/admin/providers/:providerSlug/mcp-servers', {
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
  }, async (request, reply) => {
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
  });

  return Promise.resolve();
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
          actorUserId: currentUser.user.id,
          roles: currentUser.user.roles,
          reason: adminAccess.isAdmin ? 'admin_registry_read_denied' : 'insufficient_admin_role',
        },
        'Admin route access denied.',
      );
      return {
        authenticated: false,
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
