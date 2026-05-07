import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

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
  mcpOAuth: {
    authCodeTtlSeconds: 300,
    accessTokenTtlSeconds: 3600,
  },
} as const satisfies PineConfig;

function createAuditWriter(): AuditEventWriter & {
  readonly write: ReturnType<typeof vi.fn>;
} {
  return {
    write: vi.fn((event) => {
      auditEventSchema.parse(event);
      return Promise.resolve();
    }),
  };
}

function createServices(
  overrides: {
    readonly roles?: PineRole[];
    readonly resolveSession?: ApiServiceBundle['authService']['resolveSession'];
    readonly getMcpServerWithTools?: ApiServiceBundle['registryRepository']['getMcpServerWithTools'];
    readonly auditWriter?: ApiServiceBundle['auditWriter'];
  } = {},
): ApiServiceBundle {
  const roles = overrides.roles ?? (['end_user'] satisfies PineRole[]);

  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      resolveSession:
        overrides.resolveSession ??
        vi.fn(({ sessionCookieValue }: { readonly sessionCookieValue?: string | null }) => {
          if (sessionCookieValue !== 'signed-session-cookie-value') {
            throw new Error('Invalid Pine Connect session');
          }

          const now = new Date('2026-05-07T00:00:00.000Z');
          return Promise.resolve({
            id: '22222222-2222-4222-8222-222222222222',
            userId: '11111111-1111-4111-8111-111111111111',
            sessionBinding: 'test-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: '11111111-1111-4111-8111-111111111111',
              authProvider: 'dev' as const,
              authSubject: 'local-user@pineconnect.local',
              email: 'local-user@pineconnect.local',
              displayName: 'Local Test User',
              roles: [...roles],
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
      listMcpServerCatalog: vi.fn(() =>
        Promise.resolve([
          {
            providerSlug: 'swiggy',
            providerDisplayName: 'Swiggy',
            mcpServerSlug: 'instamart',
            mcpServerDisplayName: 'Swiggy Instamart',
            description: 'Quick commerce groceries.',
            categorySlug: 'quick_commerce',
            authBoundary: 'mcp_server' as const,
            authType: 'oauth2' as const,
            transport: 'streamable_http' as const,
            toolCount: 1,
          },
        ]),
      ),
      getMcpServerWithTools:
        overrides.getMcpServerWithTools ??
        vi.fn(() =>
          Promise.resolve({
            provider: {
              id: 'provider-id',
              slug: 'swiggy',
              displayName: 'Swiggy',
              description: null,
              status: 'active',
            },
            server: {
              id: 'server-id',
              providerId: 'provider-id',
              categoryId: 'category-id',
              slug: 'instamart',
              displayName: 'Swiggy Instamart',
              description: 'Quick commerce groceries.',
              authBoundary: 'mcp_server',
              status: 'active',
            },
            categorySlug: 'quick_commerce',
            endpoints: [
              {
                id: 'endpoint-id',
                mcpServerId: 'server-id',
                environment: 'local',
                endpointUrl: 'https://mcp.swiggy.example/instamart',
                transport: 'streamable_http',
                authType: 'oauth2',
                authConfigRef: 'provider-auth-config:secret-ref',
                status: 'active',
              },
            ],
            tools: [
              {
                id: 'tool-id',
                mcpServerId: 'server-id',
                name: 'search_products',
                wireName: 'swiggy_instamart__search_products',
                displayName: 'Search products',
                description: 'Search Swiggy Instamart products.',
                inputSchema: {},
                outputSchema: {},
                requiredScopes: ['products.read'],
                riskLevel: 'low',
                defaultPermission: 'ask_user',
                defaultVisibility: 'visible',
                status: 'active',
              },
            ],
          }),
        ),
    },
    deepLinkService: {
      create: vi.fn(),
      consume: vi.fn(),
    },
    auditWriter: overrides.auditWriter ?? createAuditWriter(),
    mcpOAuthService: createMcpOAuthService(),
  } as ApiServiceBundle;
}

function createMcpOAuthService(): ApiServiceBundle['mcpOAuthService'] {
  return {
    registerClient: vi.fn(),
    createAuthorizationCode: vi.fn(),
    exchangeAuthorizationCode: vi.fn(),
    verifyAccessToken: vi.fn(),
  };
}

describe('connector routes', () => {
  it('rejects unauthenticated catalog access', async () => {
    const app = await buildApiApp(config, { serviceFactory: () => createServices() });

    const response = await app.inject({ method: 'GET', url: '/connectors/catalog' });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      error: 'authentication_required',
      message: 'Sign in to Pine Connect to manage connectors.',
    });
    await app.close();
  });

  it('rejects users without the end_user role', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ roles: ['pine_readonly_admin'] }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/connectors/catalog',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'insufficient_role',
      message: 'Your Pine Connect account cannot access the user connector portal.',
    });
    await app.close();
  });

  it('returns safe grouped catalog data for authenticated end users', async () => {
    const auditWriter = createAuditWriter();
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ auditWriter }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/connectors/catalog',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      categories: [
        {
          categorySlug: 'quick_commerce',
          providers: [
            {
              providerSlug: 'swiggy',
              providerDisplayName: 'Swiggy',
              connectors: [
                {
                  providerSlug: 'swiggy',
                  providerDisplayName: 'Swiggy',
                  mcpServerSlug: 'instamart',
                  mcpServerDisplayName: 'Swiggy Instamart',
                  description: 'Quick commerce groceries.',
                  categorySlug: 'quick_commerce',
                  authBoundary: 'mcp_server',
                  authType: 'oauth2',
                  transport: 'streamable_http',
                  toolCount: 1,
                },
              ],
            },
          ],
        },
      ],
    });
    expect(response.body).not.toMatch(/authConfigRef|token|secret|cookie/iu);
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'connectorcatalog.access',
        actorUserId: '11111111-1111-4111-8111-111111111111',
        decision: 'allow',
      }),
    );
    await app.close();
  });

  it('returns safe connector details with visible tools', async () => {
    const app = await buildApiApp(config, { serviceFactory: () => createServices() });

    const response = await app.inject({
      method: 'GET',
      url: '/connectors/swiggy/instamart',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      connector: {
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        authBoundary: 'mcp_server',
      },
      tools: [
        {
          name: 'search_products',
          displayName: 'Search products',
          riskLevel: 'low',
          defaultPermission: 'ask_user',
        },
      ],
    });
    expect(response.body).not.toMatch(
      /authConfigRef|provider-auth-config|mcp-auth-config|token|secret/iu,
    );
    await app.close();
  });

  it('audits denied connector detail lookups without exposing internals', async () => {
    const auditWriter = createAuditWriter();
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          getMcpServerWithTools: vi.fn(() => Promise.resolve(null)),
        }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/connectors/swiggy/missing',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'connector_not_found',
      message: 'Pine Connect could not find that connector.',
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'connectorcatalog.access',
        actorUserId: '11111111-1111-4111-8111-111111111111',
        decision: 'deny',
        reason: 'connector_not_found',
      }),
    );
    expect(response.body).not.toMatch(/authConfigRef|token|secret|cookie/iu);
    await app.close();
  });
});
