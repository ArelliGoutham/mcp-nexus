import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import { ensureNodeServerSocketCompatibility } from '../routes/mcp-route.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

interface ToolsListResponse {
  readonly result: {
    readonly tools: readonly {
      readonly name: string;
      readonly _meta?: {
        readonly securitySchemes?: readonly unknown[];
      };
    }[];
  };
}

interface ListConnectorsCallResponse {
  readonly result: {
    readonly isError?: boolean;
    readonly content?: readonly { readonly type: string; readonly text?: string }[];
    readonly structuredContent: {
      readonly connectors: readonly unknown[];
    };
  };
}

interface ToolErrorCallResponse {
  readonly result: {
    readonly isError: true;
    readonly content: readonly { readonly type: string; readonly text: string }[];
    readonly structuredContent?: unknown;
  };
}

interface ToolLinkCallResponse {
  readonly result: {
    readonly structuredContent: Record<string, unknown>;
  };
}

interface ExternalProviderCall {
  readonly nativeToolName: string;
  readonly arguments: unknown;
}

const config = createApiTestConfig();
const signedMcpAccessToken = 'signed-mcp-access-token';

function expectedMcpChallenge(scope = 'mcp:tools.read mcp:tools.call'): string {
  return `Bearer resource_metadata="http://127.0.0.1:4000/.well-known/oauth-protected-resource", scope="${scope}"`;
}

function expectedPublicMcpChallenge(scope = 'mcp:tools.read mcp:tools.call'): string {
  return `Bearer resource_metadata="https://api.mcp-nexus.example.com/.well-known/oauth-protected-resource", scope="${scope}"`;
}

function mcpBearerHeaders(token = signedMcpAccessToken): Record<string, string> {
  return {
    authorization: `Bearer ${token}`,
    accept: 'application/json, text/event-stream',
  };
}

function createServices(
  overrides: {
    readonly resolveSession?: ApiServiceBundle['authService']['resolveSession'];
    readonly listMcpServerCatalog?: ApiServiceBundle['registryRepository']['listMcpServerCatalog'];
    readonly getMcpServerWithTools?: ApiServiceBundle['registryRepository']['getMcpServerWithTools'];
    readonly deepLinkService?: ApiServiceBundle['deepLinkService'];
    readonly auditWriter?: ApiServiceBundle['auditWriter'];
    readonly mcpOAuthService?: ApiServiceBundle['mcpOAuthService'];
    readonly runtimeRouterService?: ApiServiceBundle['runtimeRouterService'];
  } = {},
): ApiLegacyServiceBundle & Partial<Pick<ApiServiceBundle, 'runtimeRouterService'>> {
  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      continueWithIdentity: vi.fn(),
      resolveSession:
        overrides.resolveSession ??
        vi.fn(({ sessionCookieValue }: { readonly sessionCookieValue?: string | null | undefined }) => {
          if (sessionCookieValue !== 'signed-session-cookie-value') {
            throw new Error('Invalid Pine Connect session');
          }

          const now = new Date(0);
          return Promise.resolve({
            id: '22222222-2222-4222-8222-222222222222',
            userId: '11111111-1111-4111-8111-111111111111',
            sessionBinding: 'test-session-binding',
            roles: ['end_user' as const],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: '11111111-1111-4111-8111-111111111111',
              authProvider: 'dev' as const,
              authSubject: 'local-user@pineconnect.local',
              email: 'local-user@pineconnect.local',
              displayName: 'Local Test User',
              roles: ['end_user' as const],
              status: 'active' as const,
            },
          });
        }),
      logout: vi.fn(),
    },
    registryRepository: {
      upsertCategory: vi.fn(),
      upsertProvider: vi.fn(),
      upsertMcpServer: vi.fn(),
      upsertMcpEndpoint: vi.fn(),
      upsertMcpTool: vi.fn(),
      createAdminProvider: vi.fn(),
      updateAdminProvider: vi.fn(),
      updateAdminProviderStatus: vi.fn(),
      createAdminMcpServer: vi.fn(),
      updateAdminMcpServer: vi.fn(),
      updateAdminMcpServerStatus: vi.fn(),
      listProviderServers: vi.fn(),
      getMcpServerWithTools:
        overrides.getMcpServerWithTools ??
        vi.fn(() =>
          Promise.resolve({
            provider: {
              id: '33333333-3333-4333-8333-333333333333',
              slug: 'swiggy',
              displayName: 'Swiggy',
              description: null,
              status: 'active' as const,
            },
            server: {
              id: '44444444-4444-4444-8444-444444444444',
              providerId: '33333333-3333-4333-8333-333333333333',
              categoryId: '55555555-5555-4555-8555-555555555555',
              slug: 'instamart',
              displayName: 'Instamart',
              description: null,
              status: 'active' as const,
              authBoundary: 'provider' as const,
            },
            categorySlug: 'quick_commerce',
            endpoints: [
              {
                id: '66666666-6666-4666-8666-666666666666',
                mcpServerId: '44444444-4444-4444-8444-444444444444',
                environment: 'local' as const,
                endpointUrl: 'https://example.test/mcp',
                status: 'active' as const,
                authType: 'oauth2' as const,
                authConfigRef: null,
                transport: 'streamable_http' as const,
              },
            ],
            tools: [],
          }),
        ),
      listMcpServerCatalog:
        overrides.listMcpServerCatalog ??
        vi.fn(() =>
          Promise.resolve([
            {
              providerSlug: 'swiggy',
              providerDisplayName: 'Swiggy',
              mcpServerSlug: 'instamart',
              mcpServerDisplayName: 'Swiggy Instamart',
              description: null,
              categorySlug: 'quick_commerce',
              authBoundary: 'provider' as const,
              authType: 'oauth2' as const,
              transport: 'streamable_http' as const,
              toolCount: 1,
            },
          ]),
        ),
      getAdminRegistrySummary: vi.fn(),
      listAdminProviders: vi.fn(),
      getAdminProvider: vi.fn(),
      listAdminMcpServers: vi.fn(),
      listAdminMcpEndpoints: vi.fn(),
      getAdminMcpEndpoint: vi.fn(),
      recordDiscoveredMcpTools: vi.fn(),
      listAdminMcpTools: vi.fn(),
      updateAdminMcpTool: vi.fn(),
      updateAdminMcpToolStatus: vi.fn(),
      createAdminMcpEndpoint: vi.fn(),
      updateAdminMcpEndpoint: vi.fn(),
      updateAdminMcpEndpointStatus: vi.fn(),
    },
    deepLinkService: {
      create: vi.fn(),
      consume: vi.fn(),
      ...overrides.deepLinkService,
    },
    auditWriter: overrides.auditWriter ?? {
      write: vi.fn(() => Promise.resolve()),
    },
    mcpOAuthService: overrides.mcpOAuthService ?? createMcpOAuthService(),
    ...(overrides.runtimeRouterService === undefined
      ? {}
      : { runtimeRouterService: overrides.runtimeRouterService }),
  };
}

function createMcpOAuthService(): ApiServiceBundle['mcpOAuthService'] {
  return {
    registerClient: vi.fn(),
    createAuthorizationCode: vi.fn(),
    exchangeAuthorizationCode: vi.fn(),
    verifyAccessToken: vi.fn(() => Promise.reject(new Error('Invalid MCP access token'))),
  };
}

function createVerifiedMcpOAuthService(
  scope: readonly string[] = ['mcp:tools.read', 'mcp:tools.call'],
): ApiServiceBundle['mcpOAuthService'] {
  return {
    ...createMcpOAuthService(),
    verifyAccessToken: vi.fn(({ token }: { readonly token: string }) => {
      if (token !== signedMcpAccessToken) {
        return Promise.reject(new Error('Invalid MCP access token'));
      }

      return Promise.resolve({
        userId: '99999999-9999-4999-8999-999999999999',
        clientId: 'pc_client_test',
        roles: ['end_user' as const],
        scope,
        expiresAt: new Date('2026-05-07T01:00:00.000Z'),
      });
    }),
  };
}

function createRuntimeRouterService(input: {
  readonly auditWriter: ApiServiceBundle['auditWriter'];
  readonly providerCalls: ExternalProviderCall[];
  readonly denied?: boolean;
}): ApiServiceBundle['runtimeRouterService'] {
  const callExternalTool: ApiServiceBundle['runtimeRouterService']['callExternalTool'] = async ({
    arguments: toolArguments,
    context,
  }) => {
    if (input.denied === true) {
      await input.auditWriter.write({
        eventType: 'mcp.tool_call_decision',
        actorUserId: context.user.id,
        targetType: 'mcp_tool',
        targetId: null,
        requestId: context.requestId,
        environment: context.environment,
        decision: 'deny',
        reason: 'permission_not_granted',
        metadata: {
          toolWireName: 'local_test_echo__echo',
        },
      });

      return {
        isError: true,
        content: [
          { type: 'text' as const, text: 'Pine Connect external tool call is not allowed.' },
        ],
        structuredContent: {
          error: {
            code: 'permission_not_granted',
            reason: 'permission_not_granted',
          },
        },
      };
    }

    input.providerCalls.push({
      nativeToolName: 'echo',
      arguments: toolArguments,
    });

    return {
      content: [{ type: 'text' as const, text: 'Echo completed.' }],
      structuredContent: {
        ok: true,
        received: toolArguments,
      },
    };
  };

  return {
    listExternalTools: vi.fn(() =>
      Promise.resolve([
        {
          name: 'local_test_echo__echo',
          title: 'Echo',
          description: 'Echo a local test payload.',
          inputSchema: {
            type: 'object',
            additionalProperties: true,
            properties: {},
          },
        },
      ]),
    ),
    callExternalTool: vi.fn(callExternalTool),
  };
}

describe('/mcp route', () => {
  it('adds a destroySoon fallback for injected request sockets before Hono drains them', () => {
    const destroy = vi.fn();
    const request: {
      readonly socket: {
        readonly destroyed: boolean;
        readonly destroy: () => void;
        destroySoon?: () => void;
      };
    } = {
      socket: {
        destroyed: false,
        destroy,
      },
    };

    ensureNodeServerSocketCompatibility(request);
    request.socket.destroySoon?.();

    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('adds a no-op destroySoon fallback for injected request sockets without destroy', () => {
    const request: {
      readonly socket: {
        readonly destroyed: boolean;
        destroySoon?: () => void;
      };
    } = {
      socket: {
        destroyed: false,
      },
    };

    ensureNodeServerSocketCompatibility(request);

    expect(request.socket.destroySoon).toEqual(expect.any(Function));
    expect(() => request.socket.destroySoon?.()).not.toThrow();
  });

  it('rejects unauthenticated MCP requests', async () => {
    const auditWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ auditWriter }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      payload: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      jsonrpc: '2.0',
      id: 1,
      error: {
        code: -32001,
        message: 'Pine Connect MCP authentication is required.',
      },
    });
    expect(response.body).not.toContain('signed-session-cookie-value');
    expect(response.headers['www-authenticate']).toBe(expectedMcpChallenge());
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'mcp.auth_denied',
        targetType: 'mcp_resource',
        targetId: 'mcp',
        metadata: { source: 'none' },
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(config.urls.mcpPublicUrl);

    await app.close();
  });

  it('uses configured public protected-resource metadata URL in MCP bearer challenges', async () => {
    const publicConfig = createApiTestConfig({
      urls: {
        apiPublicUrl: 'https://api.mcp-nexus.example.com',
        appBaseUrl: 'https://app.mcp-nexus.example.com',
        mcpPublicUrl: 'https://api.mcp-nexus.example.com/mcp',
      },
    });
    const app = await buildApiApp(publicConfig, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      payload: { jsonrpc: '2.0', id: 'public-challenge', method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(401);
    expect(response.headers['www-authenticate']).toBe(expectedPublicMcpChallenge());

    const metadata = await app.inject({
      method: 'GET',
      url: '/.well-known/oauth-protected-resource',
    });
    const metadataBody = metadata.json<{
      readonly authorization_servers: readonly string[];
    }>();
    const challenge = String(response.headers['www-authenticate']);
    const resourceMetadataUrl = challenge.match(/resource_metadata="([^"]+)"/u)?.[1];

    expect(resourceMetadataUrl).toBe(
      'https://api.mcp-nexus.example.com/.well-known/oauth-protected-resource',
    );
    expect(resourceMetadataUrl === undefined ? undefined : new URL(resourceMetadataUrl).origin).toBe(
      metadataBody.authorization_servers[0],
    );

    await app.close();
  });

  it('returns a bearer challenge for unauthenticated MCP GET probes', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/mcp',
    });

    expect(response.statusCode).toBe(405);
    expect(response.headers['www-authenticate']).toBe(expectedMcpChallenge());
    expect(response.json()).toEqual({
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32000,
        message: 'Method not allowed.',
      },
    });

    await app.close();
  });

  it('returns a bearer challenge for unauthenticated MCP DELETE probes', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'DELETE',
      url: '/mcp',
    });

    expect(response.statusCode).toBe(405);
    expect(response.headers['www-authenticate']).toBe(expectedMcpChallenge());
    expect(response.json()).toEqual({
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32000,
        message: 'Method not allowed.',
      },
    });

    await app.close();
  });

  it('rejects invalid bearer and cookie MCP auth without echoing credentials', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const invalidBearer = 'invalid-bearer-session-secret';
    const bearerResponse = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: `Bearer ${invalidBearer}`,
        accept: 'application/json, text/event-stream',
      },
      payload: { jsonrpc: '2.0', id: 'bad-bearer', method: 'tools/list', params: {} },
    });

    expect(bearerResponse.statusCode).toBe(401);
    expect(bearerResponse.json()).toEqual({
      jsonrpc: '2.0',
      id: 'bad-bearer',
      error: {
        code: -32001,
        message: 'Pine Connect MCP authentication is required.',
      },
    });
    expect(bearerResponse.body).not.toContain(invalidBearer);
    expect(bearerResponse.headers['www-authenticate']).toBe(expectedMcpChallenge());

    const invalidCookie = 'invalid-cookie-session-secret';
    const cookieResponse = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        cookie: `${config.session.cookieName}=${invalidCookie}`,
        accept: 'application/json, text/event-stream',
      },
      payload: { jsonrpc: '2.0', id: 'bad-cookie', method: 'tools/list', params: {} },
    });

    expect(cookieResponse.statusCode).toBe(401);
    expect(cookieResponse.json()).toEqual({
      jsonrpc: '2.0',
      id: 'bad-cookie',
      error: {
        code: -32001,
        message: 'Pine Connect MCP authentication is required.',
      },
    });
    expect(cookieResponse.body).not.toContain(invalidCookie);
    expect(cookieResponse.headers['www-authenticate']).toBe(expectedMcpChallenge());

    await app.close();
  });

  it('authenticates MCP read requests with Pine Connect MCP OAuth bearer tokens', async () => {
    const mcpOAuthService = createVerifiedMcpOAuthService(['mcp:tools.read']);
    const resolveSession = vi.fn(() => {
      throw new Error('Invalid Pine Connect session');
    });
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          resolveSession,
          mcpOAuthService,
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: mcpBearerHeaders(),
      payload: { jsonrpc: '2.0', id: 'oauth-token', method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(200);
    expect(mcpOAuthService.verifyAccessToken).toHaveBeenCalledWith({
      token: signedMcpAccessToken,
      audience: 'http://localhost:4000/mcp',
    });
    expect(resolveSession).not.toHaveBeenCalled();

    await app.close();
  });

  it('rejects MCP read requests when the bearer token has only call scope', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          mcpOAuthService: createVerifiedMcpOAuthService(['mcp:tools.call']),
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: mcpBearerHeaders(),
      payload: { jsonrpc: '2.0', id: 'read-scope-required', method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      jsonrpc: '2.0',
      id: 'read-scope-required',
      error: {
        code: -32003,
        message: 'Pine Connect MCP token does not include the required scope.',
      },
    });
    expect(response.headers['www-authenticate']).toBe(
      `${expectedMcpChallenge('mcp:tools.read')}, error="insufficient_scope"`,
    );

    await app.close();
  });

  it('rejects MCP tool calls when the bearer token has only read scope', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          mcpOAuthService: createVerifiedMcpOAuthService(['mcp:tools.read']),
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: mcpBearerHeaders(),
      payload: {
        jsonrpc: '2.0',
        id: 'call-scope-required',
        method: 'tools/call',
        params: {
          name: 'list_connectors',
          arguments: {},
        },
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      jsonrpc: '2.0',
      id: 'call-scope-required',
      error: {
        code: -32003,
        message: 'Pine Connect MCP token does not include the required scope.',
      },
    });
    expect(response.headers['www-authenticate']).toBe(
      `${expectedMcpChallenge('mcp:tools.call')}, error="insufficient_scope"`,
    );

    await app.close();
  });

  it('rejects MCP requests from untrusted browser origins before handling JSON-RPC', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          mcpOAuthService: createVerifiedMcpOAuthService(),
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        ...mcpBearerHeaders(),
        origin: 'https://evil.example',
      },
      payload: { jsonrpc: '2.0', id: 'bad-origin', method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      jsonrpc: '2.0',
      id: 'bad-origin',
      error: {
        code: -32004,
        message: 'Pine Connect MCP origin is not allowed.',
      },
    });

    await app.close();
  });

  it('accepts MCP requests from the configured web origin', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          mcpOAuthService: createVerifiedMcpOAuthService(['mcp:tools.read']),
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        ...mcpBearerHeaders(),
        origin: config.urls.appBaseUrl,
      },
      payload: { jsonrpc: '2.0', id: 'trusted-origin', method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(200);

    await app.close();
  });

  it('returns a safe auth lookup error when session resolution fails operationally', async () => {
    const rawFailureMessage = 'postgres://pine:pinedev@db auth-header-secret';
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          resolveSession: vi.fn(() => {
            throw new Error(rawFailureMessage);
          }),
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: 'Bearer signed-session-cookie-value',
        accept: 'application/json, text/event-stream',
      },
      payload: { jsonrpc: '2.0', id: 'auth-operational-failure', method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      jsonrpc: '2.0',
      id: 'auth-operational-failure',
      error: {
        code: -32002,
        message: 'Pine Connect MCP authentication could not be checked.',
      },
    });
    expect(response.body).not.toContain('postgres://pine:pinedev@db');
    expect(response.body).not.toContain('auth-header-secret');

    await app.close();
  });

  it('returns management tools for authenticated MCP tools/list', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: 'Bearer signed-session-cookie-value',
        accept: 'application/json, text/event-stream',
      },
      payload: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<ToolsListResponse>();
    expect(body.result.tools.map((tool) => tool.name)).toEqual([
      'list_connectors',
      'get_connector_details',
      'get_connected_connectors',
      'start_connector_connection',
      'manage_connector_permissions',
    ]);
    for (const tool of body.result.tools) {
      expect(tool._meta?.securitySchemes).toEqual([
        {
          type: 'oauth2',
          authorizationUrl: 'http://127.0.0.1:4000/oauth/authorize',
          tokenUrl: 'http://127.0.0.1:4000/oauth/token',
          resource: 'http://localhost:4000/mcp',
          scopes: ['mcp:tools.read', 'mcp:tools.call'],
        },
      ]);
    }

    await app.close();
  });

  it('includes runtime external tools for authenticated MCP tools/list', async () => {
    const auditWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          runtimeRouterService: createRuntimeRouterService({
            auditWriter,
            providerCalls: [],
          }),
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: 'Bearer signed-session-cookie-value',
        accept: 'application/json, text/event-stream',
      },
      payload: { jsonrpc: '2.0', id: 'external-list', method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<ToolsListResponse>();
    expect(body.result.tools.map((tool) => tool.name)).toContain('local_test_echo__echo');

    await app.close();
  });

  it('rejects MCP requests that only provide the Pine Connect browser session cookie', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        cookie: `${config.session.cookieName}=signed-session-cookie-value`,
        accept: 'application/json, text/event-stream',
      },
      payload: { jsonrpc: '2.0', id: 'cookie-auth', method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      jsonrpc: '2.0',
      id: 'cookie-auth',
      error: {
        code: -32001,
        message: 'Pine Connect MCP authentication is required.',
      },
    });

    await app.close();
  });

  it('calls list_connectors through MCP tools/call', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: 'Bearer signed-session-cookie-value',
        accept: 'application/json, text/event-stream',
      },
      payload: {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'list_connectors',
          arguments: {},
        },
      },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<ListConnectorsCallResponse>();
    expect(body.result.structuredContent.connectors).toEqual([
      expect.objectContaining({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      }),
    ]);

    await app.close();
  });

  it('returns a safe denied result for external MCP tools/call without provider delegation', async () => {
    const auditWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const providerCalls: ExternalProviderCall[] = [];
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          runtimeRouterService: createRuntimeRouterService({
            auditWriter,
            providerCalls,
            denied: true,
          }),
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: 'Bearer signed-session-cookie-value',
        accept: 'application/json, text/event-stream',
      },
      payload: {
        jsonrpc: '2.0',
        id: 'external-denied',
        method: 'tools/call',
        params: {
          name: 'local_test_echo__echo',
          arguments: { message: 'hello', accessToken: 'secret-provider-token' },
        },
      },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<ToolErrorCallResponse>();
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]?.text).toContain('not allowed');
    expect(response.body).not.toContain('secret-provider-token');
    expect(providerCalls).toHaveLength(0);
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'mcp.tool_call_decision',
        decision: 'deny',
        reason: 'permission_not_granted',
      }),
    );

    await app.close();
  });

  it('delegates allowed external MCP tools/call and returns structured content', async () => {
    const auditWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const providerCalls: ExternalProviderCall[] = [];
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          runtimeRouterService: createRuntimeRouterService({
            auditWriter,
            providerCalls,
          }),
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: 'Bearer signed-session-cookie-value',
        accept: 'application/json, text/event-stream',
      },
      payload: {
        jsonrpc: '2.0',
        id: 'external-allowed',
        method: 'tools/call',
        params: {
          name: 'local_test_echo__echo',
          arguments: { message: 'hello', nested: { ok: true } },
        },
      },
    });

    expect(response.statusCode).toBe(200);
    expect(providerCalls[0]).toMatchObject({
      nativeToolName: 'echo',
      arguments: { message: 'hello', nested: { ok: true } },
    });
    expect(response.json<ToolLinkCallResponse>().result.structuredContent).toMatchObject({
      ok: true,
      received: { message: 'hello', nested: { ok: true } },
    });

    await app.close();
  });

  it('returns a real connection deep link from start_connector_connection', async () => {
    const auditWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          deepLinkService: {
            create: vi.fn(() =>
              Promise.resolve({
                status: 'created' as const,
                token: 'opaque-deep-link-token',
                expiresAt: new Date('2026-05-07T00:10:00.000Z'),
              }),
            ),
            consume: vi.fn(),
          },
          auditWriter,
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: 'Bearer signed-session-cookie-value',
        accept: 'application/json, text/event-stream',
      },
      payload: {
        jsonrpc: '2.0',
        id: 'connect-link',
        method: 'tools/call',
        params: {
          name: 'start_connector_connection',
          arguments: { providerSlug: 'swiggy', mcpServerSlug: 'instamart' },
        },
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<ToolLinkCallResponse>().result.structuredContent).toMatchObject({
      connectionFlowAvailable: true,
      connectionUrl:
        'http://localhost:3000/connectors/swiggy/instamart/connect?session=opaque-deep-link-token',
      expiresAt: '2026-05-07T00:10:00.000Z',
    });
    expect(response.body).not.toContain('signed-session-cookie-value');
    expect(response.body.match(/opaque-deep-link-token/gu)).toHaveLength(1);
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('opaque-deep-link-token');

    await app.close();
  });

  it('returns a real permissions deep link from manage_connector_permissions', async () => {
    const auditWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          deepLinkService: {
            create: vi.fn(() =>
              Promise.resolve({
                status: 'created' as const,
                token: 'opaque-deep-link-token',
                expiresAt: new Date('2026-05-07T00:10:00.000Z'),
              }),
            ),
            consume: vi.fn(),
          },
          auditWriter,
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: 'Bearer signed-session-cookie-value',
        accept: 'application/json, text/event-stream',
      },
      payload: {
        jsonrpc: '2.0',
        id: 'permissions-link',
        method: 'tools/call',
        params: {
          name: 'manage_connector_permissions',
          arguments: { providerSlug: 'swiggy', mcpServerSlug: 'instamart' },
        },
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<ToolLinkCallResponse>().result.structuredContent).toMatchObject({
      permissionManagementAvailable: true,
      permissionsUrl:
        'http://localhost:3000/connectors/swiggy/instamart/permissions?session=opaque-deep-link-token',
      expiresAt: '2026-05-07T00:10:00.000Z',
    });
    expect(response.body).not.toContain('signed-session-cookie-value');
    expect(response.body.match(/opaque-deep-link-token/gu)).toHaveLength(1);
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('opaque-deep-link-token');

    await app.close();
  });

  it('returns a generic safe MCP tool error when the gateway fails', async () => {
    const rawFailureMessage = 'postgres://pine:pinedev@db provider-token-secret';
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          listMcpServerCatalog: vi.fn(() => {
            throw new Error(rawFailureMessage);
          }),
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: 'Bearer signed-session-cookie-value',
        accept: 'application/json, text/event-stream',
      },
      payload: {
        jsonrpc: '2.0',
        id: 'tool-failure',
        method: 'tools/call',
        params: {
          name: 'list_connectors',
          arguments: {},
        },
      },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<ToolErrorCallResponse>();
    expect(body.result).toEqual({
      isError: true,
      content: [
        {
          type: 'text',
          text: 'Pine Connect could not complete the requested tool call.',
        },
      ],
    });
    expect(response.body).not.toContain('postgres://pine:pinedev@db');
    expect(response.body).not.toContain('provider-token-secret');
    expect(response.body).not.toContain(rawFailureMessage);

    await app.close();
  });

  it('returns method-not-allowed JSON-RPC errors for GET requests', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/mcp',
      payload: { jsonrpc: '2.0', id: 'get-request', method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(405);
    expect(response.json()).toEqual({
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32000,
        message: 'Method not allowed.',
      },
    });

    await app.close();
  });

  it('returns method-not-allowed JSON-RPC errors with the request id', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'DELETE',
      url: '/mcp',
      payload: { jsonrpc: '2.0', id: 'delete-request', method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(405);
    expect(response.json()).toEqual({
      jsonrpc: '2.0',
      id: 'delete-request',
      error: {
        code: -32000,
        message: 'Method not allowed.',
      },
    });

    await app.close();
  });
});
