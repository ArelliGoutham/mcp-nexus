import type { PineConfig } from '@pine-connect/config';
import type { ConnectorCatalogItem } from '@pine-connect/mcp-gateway';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  CurrentUserResolutionError,
  resolveCurrentUser,
  type CurrentUserDetails,
} from '../auth/current-user.js';
import { writeConnectorCatalogAuditEvent } from '../deep-links/deep-link-audit.js';
import { RegistryConnectorCatalog } from '../mcp/registry-connector-catalog.js';
import {
  connectorParamsJsonSchema,
  errorResponseSchema,
  genericObjectResponseSchema,
} from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

type ConnectorRouteServices = Pick<
  ApiServiceBundle,
  'authService' | 'registryRepository' | 'auditWriter'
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

interface GroupedConnectorProvider {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly connectors: readonly ConnectorCatalogItem[];
}

/**
 * Registers authenticated end-user connector catalog and detail routes.
 */
export function registerConnectorRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: ConnectorRouteServices,
): Promise<void> {
  const catalog = new RegistryConnectorCatalog(services.registryRepository);

  app.get('/connectors/catalog', {
    config: {
      swaggerTransform: openApiResponses({
        200: genericObjectResponseSchema,
        401: errorResponseSchema,
        403: errorResponseSchema,
        503: errorResponseSchema,
      }),
    },
    schema: {
      tags: ['Connectors'],
      summary: 'List connector catalog for the authenticated end user',
      security: [{ PineConnectSession: [] }],
    },
  }, async (request, reply) => {
    const currentUser = await requireEndUser(request, config, services);
    if (!currentUser.authenticated) {
      return reply.code(currentUser.statusCode).send(currentUser.body);
    }

    const connectors = await catalog.listConnectors({
      environment: config.environment,
      requestId: request.id,
      user: currentUser.user,
    });

    await writeConnectorCatalogAuditEvent({
      writer: services.auditWriter,
      requestId: request.id,
      environment: config.environment,
      actorUserId: currentUser.user.id,
      decision: 'allow',
      reason: 'catalog_accessed',
    });

    return reply.send({ categories: groupConnectorCatalog(connectors) });
  });

  app.get('/connectors/:providerSlug/:mcpServerSlug', {
    attachValidation: true,
    config: {
      swaggerTransform: openApiResponses({
        200: genericObjectResponseSchema,
        401: errorResponseSchema,
        403: errorResponseSchema,
        404: errorResponseSchema,
        503: errorResponseSchema,
      }),
    },
    schema: {
      tags: ['Connectors'],
      summary: 'Read connector details and tools',
      security: [{ PineConnectSession: [] }],
      params: connectorParamsJsonSchema,
    },
  }, async (request, reply) => {
    const currentUser = await requireEndUser(request, config, services);
    if (!currentUser.authenticated) {
      return reply.code(currentUser.statusCode).send(currentUser.body);
    }

    const params = request.params as {
      readonly providerSlug: string;
      readonly mcpServerSlug: string;
    };
    const connector = await catalog.getConnectorDetails({
      environment: config.environment,
      requestId: request.id,
      user: currentUser.user,
      providerSlug: params.providerSlug,
      mcpServerSlug: params.mcpServerSlug,
    });

    if (connector === null) {
      await writeConnectorCatalogAuditEvent({
        writer: services.auditWriter,
        requestId: request.id,
        environment: config.environment,
        actorUserId: currentUser.user.id,
        decision: 'deny',
        reason: 'connector_not_found',
        providerSlug: params.providerSlug,
        mcpServerSlug: params.mcpServerSlug,
      });
      return reply.code(404).send({
        error: 'connector_not_found',
        message: 'Pine Connect could not find that connector.',
      });
    }

    await writeConnectorCatalogAuditEvent({
      writer: services.auditWriter,
      requestId: request.id,
      environment: config.environment,
      actorUserId: currentUser.user.id,
      decision: 'allow',
      reason: 'connector_details_accessed',
      providerSlug: params.providerSlug,
      mcpServerSlug: params.mcpServerSlug,
    });

    return reply.send({
      connector: {
        providerSlug: connector.providerSlug,
        providerDisplayName: connector.providerDisplayName,
        mcpServerSlug: connector.mcpServerSlug,
        mcpServerDisplayName: connector.mcpServerDisplayName,
        description: connector.description,
        categorySlug: connector.categorySlug,
        authBoundary: connector.authBoundary,
        authType: connector.authType,
        transport: connector.transport,
      },
      tools: connector.tools,
    });
  });

  return Promise.resolve();
}

function groupConnectorCatalog(connectors: readonly ConnectorCatalogItem[]) {
  const categories = new Map<string, Map<string, GroupedConnectorProvider>>();

  for (const connector of connectors) {
    const categorySlug = connector.categorySlug ?? 'uncategorized';
    const category = categories.get(categorySlug) ?? new Map<string, GroupedConnectorProvider>();
    const provider = category.get(connector.providerSlug) ?? {
      providerSlug: connector.providerSlug,
      providerDisplayName: connector.providerDisplayName,
      connectors: [],
    };

    category.set(connector.providerSlug, {
      ...provider,
      connectors: [...provider.connectors, connector],
    });
    categories.set(categorySlug, category);
  }

  return [...categories.entries()].map(([categorySlug, providers]) => ({
    categorySlug,
    providers: [...providers.values()],
  }));
}

async function requireEndUser(
  request: FastifyRequest,
  config: PineConfig,
  services: Pick<ApiServiceBundle, 'authService' | 'auditWriter'>,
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
      await writeConnectorCatalogAuditEvent({
        writer: services.auditWriter,
        requestId: request.id,
        environment: config.environment,
        actorUserId: currentUser.user.id,
        decision: 'deny',
        reason: 'insufficient_role',
      });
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
