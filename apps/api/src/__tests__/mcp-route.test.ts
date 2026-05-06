import type { PineConfig } from '@pine-connect/config';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

interface ToolsListResponse {
  readonly result: {
    readonly tools: readonly { readonly name: string }[];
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

const config = {
  environment: 'local',
  nodeEnvironment: 'test',
  api: { host: '127.0.0.1', port: 4000 },
  urls: {
    appBaseUrl: 'http://localhost:3000',
    apiPublicUrl: 'http://127.0.0.1:4000',
    mcpPublicUrl: 'http://localhost:4000/mcp',
  },
  database: { url: 'postgres://pine:pinedev@localhost:5432/pine_connect' },
  redis: { url: 'redis://localhost:6379' },
  keycloak: {
    issuerUrl: 'http://localhost:8080/realms/pine-connect',
    clientId: 'pine-connect-web',
    clientSecret: 'local-secret',
  },
  auth: { mode: 'dev', stateTtlSeconds: 600 },
  session: {
    cookieName: 'pine_connect_session',
    secret: 'local-development-session-secret-change-me-0001',
    ttlSeconds: 3600,
    cookieSecure: false,
  },
  logging: { level: 'silent', enabled: false },
  deepLinks: { ttlSeconds: 600 },
} as const satisfies PineConfig;

function createServices(
  overrides: {
    readonly resolveSession?: ApiServiceBundle['authService']['resolveSession'];
    readonly listMcpServerCatalog?: ApiServiceBundle['registryRepository']['listMcpServerCatalog'];
  } = {},
): ApiServiceBundle {
  return {
    authService: {
      continueAsLocalUser: vi.fn(),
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
      listProviderServers: vi.fn(),
      getMcpServerWithTools: vi.fn(),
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
    },
    deepLinkService: {
      create: vi.fn(),
      consume: vi.fn(),
    },
    auditWriter: {
      write: vi.fn(() => Promise.resolve()),
    },
  };
}

describe('/mcp route', () => {
  it('rejects unauthenticated MCP requests', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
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

    await app.close();
  });

  it('authenticates MCP requests with the Pine Connect session cookie', async () => {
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

    expect(response.statusCode).toBe(200);
    const body = response.json<ToolsListResponse>();
    expect(body.result.tools.map((tool) => tool.name)).toContain('list_connectors');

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
