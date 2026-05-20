import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import type { PineConfig } from '@pine-connect/config';
import { McpGatewayService } from '@pine-connect/mcp-gateway';
import type { FastifyInstance } from 'fastify';
import { ApiManagementLinkProvider } from '../deep-links/management-link-provider.js';
import { resolveMcpCurrentUser } from '../mcp/mcp-auth.js';
import { createPineMcpServer } from '../mcp/mcp-server-factory.js';
import { createMcpToolSecurityMetadata } from '../mcp/mcp-tool-security.js';
import { RegistryConnectorCatalog } from '../mcp/registry-connector-catalog.js';
import { createMcpAuthenticateChallenge } from '../oauth/mcp-authenticate-challenge.js';
import {
  mcpJsonRpcErrorResponseSchema,
  mcpJsonRpcRequestSchema,
  mcpJsonRpcResponseSchema,
} from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

interface JsonRpcRequestShape {
  readonly id?: string | number | null;
}

/**
 * Registers the authenticated stateless MCP Streamable HTTP route.
 *
 * @param app - Fastify application receiving MCP requests.
 * @param config - Runtime configuration used for auth and request context.
 * @param services - API services required by the MCP gateway route.
 */
export function registerMcpRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: Pick<
    ApiServiceBundle,
    'auditWriter' | 'authService' | 'deepLinkService' | 'registryRepository'
    | 'mcpOAuthService' | 'runtimeRouterService'
  >,
): Promise<void> {
  app.post('/mcp', {
    attachValidation: true,
    config: {
      swaggerTransform: openApiResponses({
        200: mcpJsonRpcResponseSchema,
        401: mcpJsonRpcErrorResponseSchema,
        500: mcpJsonRpcErrorResponseSchema,
        503: mcpJsonRpcErrorResponseSchema,
      }),
    },
    schema: {
      tags: ['MCP'],
      summary: 'Handle MCP JSON-RPC over HTTP',
      description:
        'Accepts MCP JSON-RPC requests. Tool contracts are exposed through MCP tools/list metadata.',
      security: [{ PineConnectMcpBearer: [] }],
      body: mcpJsonRpcRequestSchema,
    },
  }, async (request, reply) => {
    request.log.info({ requestId: request.id }, 'mcp_request_start');

    if (!isAllowedMcpOrigin(request.headers.origin, config)) {
      request.log.info({ requestId: request.id }, 'mcp_origin_denied');
      return reply
        .code(403)
        .send(jsonRpcError(request.body, -32004, 'Pine Connect MCP origin is not allowed.'));
    }

    let currentUser: Awaited<ReturnType<typeof resolveMcpCurrentUser>>;
    try {
      currentUser = await resolveMcpCurrentUser({
        config,
        authService: services.authService,
        mcpOAuthService: services.mcpOAuthService,
        requestId: request.id,
        authorizationHeader: request.headers.authorization,
        sessionCookieValue: request.cookies[config.session.cookieName],
      });
    } catch (error) {
      request.log.error({ err: error, requestId: request.id }, 'mcp_auth_lookup_failed');
      return reply
        .code(503)
        .send(
          jsonRpcError(
            request.body,
            -32002,
            'Pine Connect MCP authentication could not be checked.',
          ),
        );
    }

    if (!currentUser.authenticated) {
      request.log.info({ requestId: request.id }, 'mcp_auth_denied');
      await writeMcpAuthDeniedAuditEvent({
        services,
        config,
        requestId: request.id,
        hasAuthorizationHeader: typeof request.headers.authorization === 'string',
      });
      return reply
        .header('WWW-Authenticate', createMcpAuthenticateChallenge(config))
        .code(401)
        .send(jsonRpcError(request.body, -32001, 'Pine Connect MCP authentication is required.'));
    }

    const requiredScope = requiredMcpScopeForRequest(request.body);
    if (!currentUser.mcpScopes.includes(requiredScope)) {
      request.log.info({ requestId: request.id, requiredScope }, 'mcp_scope_denied');
      return reply
        .header(
          'WWW-Authenticate',
          createMcpAuthenticateChallenge(config, {
            scope: requiredScope,
            error: 'insufficient_scope',
          }),
        )
        .code(403)
        .send(
          jsonRpcError(
            request.body,
            -32003,
            'Pine Connect MCP token does not include the required scope.',
          ),
        );
    }

    const gateway = new McpGatewayService({
      catalog: new RegistryConnectorCatalog(services.registryRepository),
      managementLinks: new ApiManagementLinkProvider(config, {
        auditWriter: services.auditWriter,
        deepLinkService: services.deepLinkService,
      }),
      externalTools: services.runtimeRouterService,
    });
    const server = await createPineMcpServer({
      gateway,
      context: {
        requestId: request.id,
        environment: config.environment,
        appBaseUrl: config.urls.appBaseUrl,
        user: {
          id: currentUser.user.id,
          roles: currentUser.user.roles,
        },
      },
      toolSecurityMetadata: createMcpToolSecurityMetadata(config),
    });
    const transport = new StreamableHTTPServerTransport(createStatelessTransportOptions());

    reply.hijack();
    try {
      // The SDK transport instance is structurally compatible here, but its package types model
      // optional fields differently under exactOptionalPropertyTypes than the shared Transport type.
      await server.connect(transport as unknown as Transport);
      ensureNodeServerSocketCompatibility(request.raw);
      await transport.handleRequest(request.raw, reply.raw, request.body);
      request.log.info({ requestId: request.id }, 'mcp_request_end');
    } catch (error) {
      request.log.error({ err: error, requestId: request.id }, 'mcp_request_failed');
      if (!reply.raw.headersSent) {
        reply.raw.writeHead(500, { 'content-type': 'application/json' });
        reply.raw.end(JSON.stringify(jsonRpcError(request.body, -32603, 'Internal server error')));
      }
    } finally {
      await transport.close();
      await server.close();
    }
  });

  app.get('/mcp', {
    config: {
      swaggerTransform: openApiResponses({
        405: mcpJsonRpcErrorResponseSchema,
      }),
    },
    schema: {
      tags: ['MCP'],
      summary: 'Reject MCP GET requests',
      security: [{ PineConnectMcpBearer: [] }],
    },
  }, async (request, reply) => {
    request.log.info({ requestId: request.id }, 'mcp_method_not_allowed');
    return reply
      .header('WWW-Authenticate', createMcpAuthenticateChallenge(config))
      .code(405)
      .send(jsonRpcError(request.body, -32000, 'Method not allowed.'));
  });
  app.delete('/mcp', {
    config: {
      swaggerTransform: openApiResponses({
        405: mcpJsonRpcErrorResponseSchema,
      }),
    },
    schema: {
      tags: ['MCP'],
      summary: 'Reject MCP DELETE requests',
      security: [{ PineConnectMcpBearer: [] }],
    },
  }, async (request, reply) => {
    request.log.info({ requestId: request.id }, 'mcp_method_not_allowed');
    return reply
      .header('WWW-Authenticate', createMcpAuthenticateChallenge(config))
      .code(405)
      .send(jsonRpcError(request.body, -32000, 'Method not allowed.'));
  });

  return Promise.resolve();
}

async function writeMcpAuthDeniedAuditEvent(input: {
  readonly services: Pick<ApiServiceBundle, 'auditWriter'>;
  readonly config: PineConfig;
  readonly requestId: string;
  readonly hasAuthorizationHeader: boolean;
}): Promise<void> {
  await input.services.auditWriter.write({
    eventType: 'mcp.auth_denied',
    actorUserId: null,
    targetType: 'mcp_resource',
    targetId: 'mcp',
    requestId: input.requestId,
    environment: input.config.environment,
    decision: 'deny',
    reason: input.hasAuthorizationHeader ? 'invalid_mcp_bearer' : 'missing_mcp_bearer',
    metadata: {
      source: input.hasAuthorizationHeader ? 'header' : 'none',
    },
  });
}

function jsonRpcError(body: unknown, code: number, message: string) {
  return {
    jsonrpc: '2.0',
    id: readJsonRpcId(body),
    error: { code, message },
  };
}

function readJsonRpcId(body: unknown): JsonRpcRequestShape['id'] {
  if (body !== null && typeof body === 'object' && 'id' in body) {
    const id = (body as JsonRpcRequestShape).id;
    if (typeof id === 'string' || typeof id === 'number' || id === null) {
      return id;
    }
  }

  return null;
}

function requiredMcpScopeForRequest(body: unknown): 'mcp:tools.read' | 'mcp:tools.call' {
  if (
    body !== null &&
    typeof body === 'object' &&
    'method' in body &&
    (body as { readonly method?: unknown }).method === 'tools/call'
  ) {
    return 'mcp:tools.call';
  }

  return 'mcp:tools.read';
}

function isAllowedMcpOrigin(origin: string | undefined, config: PineConfig): boolean {
  if (!origin) {
    return true;
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  const allowedOrigins = new Set([
    new URL(config.urls.appBaseUrl).origin,
    new URL(config.urls.apiPublicUrl).origin,
  ]);
  if (allowedOrigins.has(parsedOrigin.origin)) {
    return true;
  }

  return config.environment === 'local' && isLoopbackOrigin(parsedOrigin);
}

function isLoopbackOrigin(url: URL): boolean {
  return (
    (url.protocol === 'http:' || url.protocol === 'https:') &&
    (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]')
  );
}

interface NodeServerSocketCompatibilityRequest {
  readonly socket?: {
    readonly destroyed?: boolean;
    readonly destroy?: () => void;
    destroySoon?: () => void;
  } | null;
}

/**
 * Ensures SDK/Hono request draining can close Fastify injected sockets in tests.
 *
 * `@hono/node-server` calls `IncomingMessage.socket.destroySoon()` when its
 * drain timeout fires. Real Node sockets expose that method, but Fastify's
 * injected request socket may only expose `destroy()`, which can otherwise
 * surface as an asynchronous unhandled exception after the MCP response passed.
 */
export function ensureNodeServerSocketCompatibility(
  request: NodeServerSocketCompatibilityRequest,
): void {
  const socket = request.socket;
  if (!socket || typeof socket.destroySoon === 'function') {
    return;
  }

  socket.destroySoon = () => {
    if (socket.destroyed !== true && typeof socket.destroy === 'function') {
      socket.destroy?.();
    }
  };
}

function createStatelessTransportOptions(): ConstructorParameters<
  typeof StreamableHTTPServerTransport
>[0] {
  // The SDK constructor options type has the same exactOptionalPropertyTypes mismatch as Transport;
  // these concrete stateless options are the runtime-supported shape the SDK expects.
  return {
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  } as unknown as ConstructorParameters<typeof StreamableHTTPServerTransport>[0];
}
