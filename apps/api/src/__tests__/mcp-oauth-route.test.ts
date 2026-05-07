import type { PineRole } from '@pine-connect/auth';
import type { PineConfig } from '@pine-connect/config';
import { createHash } from 'node:crypto';
import { describe, expect, it, type Mock, vi } from 'vitest';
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

interface TestAuthService {
  readonly continueAsLocalUser: Mock<ApiServiceBundle['authService']['continueAsLocalUser']>;
  readonly resolveSession: Mock<ApiServiceBundle['authService']['resolveSession']>;
  readonly logout: Mock<ApiServiceBundle['authService']['logout']>;
}

interface TestAuditWriter {
  readonly write: Mock<ApiServiceBundle['auditWriter']['write']>;
}

interface TestMcpOAuthService {
  readonly registerClient: Mock<ApiServiceBundle['mcpOAuthService']['registerClient']>;
  readonly createAuthorizationCode: Mock<ApiServiceBundle['mcpOAuthService']['createAuthorizationCode']>;
  readonly exchangeAuthorizationCode: Mock<ApiServiceBundle['mcpOAuthService']['exchangeAuthorizationCode']>;
  readonly verifyAccessToken: Mock<ApiServiceBundle['mcpOAuthService']['verifyAccessToken']>;
}

type TestServiceBundle = Omit<
  ApiServiceBundle,
  'auditWriter' | 'authService' | 'mcpOAuthService'
> & {
  readonly authService: TestAuthService;
  readonly auditWriter: TestAuditWriter;
  readonly mcpOAuthService: TestMcpOAuthService;
};

function createServices(
  overrides: Partial<TestMcpOAuthService> = {},
): TestServiceBundle {
  const continueAsLocalUser: TestAuthService['continueAsLocalUser'] = vi.fn(() =>
    Promise.resolve(createLocalAuthResult()),
  );
  const resolveSession: TestAuthService['resolveSession'] = vi.fn(() => {
    throw new Error('Invalid Pine Connect session');
  });
  const logout: TestAuthService['logout'] = vi.fn(() => Promise.resolve(undefined));
  const authService = {
    continueAsLocalUser,
    resolveSession,
    logout,
  };
  const registerClient: TestMcpOAuthService['registerClient'] =
    overrides.registerClient ??
    vi.fn((_input) =>
      Promise.resolve({
        clientId: 'pc_client_test',
        clientName: 'ChatGPT Developer Mode',
        redirectUris: ['https://chat.openai.com/aip/pine-connect/callback'],
        scope: ['mcp:tools.read', 'mcp:tools.call'],
        createdAt: new Date('2026-05-07T00:00:00.000Z'),
      }),
    );
  const createAuthorizationCode: TestMcpOAuthService['createAuthorizationCode'] =
    overrides.createAuthorizationCode ??
    vi.fn((_input) =>
      Promise.resolve({
        redirectTo:
          'https://chat.openai.com/aip/pine-connect/callback?code=opaque-code&state=state-value',
      }),
    );
  const exchangeAuthorizationCode: TestMcpOAuthService['exchangeAuthorizationCode'] =
    overrides.exchangeAuthorizationCode ??
    vi.fn((_input) =>
      Promise.resolve({
        accessToken: 'signed-mcp-access-token',
        tokenType: 'Bearer',
        expiresIn: 3600,
        scope: 'mcp:tools.read',
      }),
    );
  const verifyAccessToken: TestMcpOAuthService['verifyAccessToken'] =
    overrides.verifyAccessToken ?? vi.fn(() => Promise.reject(new Error('not implemented')));

  return {
    authService,
    registryRepository: {
      upsertCategory: vi.fn(),
      upsertProvider: vi.fn(),
      upsertMcpServer: vi.fn(),
      upsertMcpEndpoint: vi.fn(),
      upsertMcpTool: vi.fn(),
      listProviderServers: vi.fn(),
      getMcpServerWithTools: vi.fn(),
      listMcpServerCatalog: vi.fn(),
    },
    deepLinkService: {
      create: vi.fn(),
      consume: vi.fn(),
    },
    auditWriter: {
      write: vi.fn(() => Promise.resolve()),
    },
    mcpOAuthService: {
      registerClient,
      createAuthorizationCode,
      exchangeAuthorizationCode,
      verifyAccessToken,
    },
  };
}

describe('MCP OAuth routes', () => {
  it('serves protected-resource, authorization-server, and JWKS metadata', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const protectedResource = await app.inject({
      method: 'GET',
      url: '/.well-known/oauth-protected-resource',
    });
    const authorizationServer = await app.inject({
      method: 'GET',
      url: '/.well-known/oauth-authorization-server',
    });
    const jwks = await app.inject({ method: 'GET', url: '/oauth/jwks' });

    expect(protectedResource.statusCode).toBe(200);
    expect(protectedResource.json()).toMatchObject({
      resource: 'http://localhost:4000/mcp',
      authorization_servers: ['http://127.0.0.1:4000'],
      bearer_methods_supported: ['header'],
    });
    expect(authorizationServer.statusCode).toBe(200);
    expect(authorizationServer.json()).toMatchObject({
      issuer: 'http://127.0.0.1:4000',
      authorization_endpoint: 'http://127.0.0.1:4000/oauth/authorize',
      token_endpoint: 'http://127.0.0.1:4000/oauth/token',
      registration_endpoint: 'http://127.0.0.1:4000/oauth/register',
      jwks_uri: 'http://127.0.0.1:4000/oauth/jwks',
      code_challenge_methods_supported: ['S256'],
    });
    expect(jwks.json()).toEqual({ keys: [] });

    await app.close();
  });

  it('registers a public MCP OAuth client without returning secrets', async () => {
    const services = createServices();
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/oauth/register',
      payload: {
        client_name: 'ChatGPT Developer Mode',
        redirect_uris: ['https://chat.openai.com/aip/pine-connect/callback'],
        grant_types: ['authorization_code'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        scope: 'mcp:tools.read mcp:tools.call',
      },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      client_id: 'pc_client_test',
      client_name: 'ChatGPT Developer Mode',
      redirect_uris: ['https://chat.openai.com/aip/pine-connect/callback'],
      token_endpoint_auth_method: 'none',
      scope: 'mcp:tools.read mcp:tools.call',
    });
    expect(response.body).not.toMatch(/client_secret|password|access_token|refresh_token/iu);
    expect(services.auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'oauth.client_registered',
        decision: 'allow',
        targetId: 'pc_client_test',
      }),
    );

    await app.close();
  });

  it('authorizes a local-dev user and redirects to the registered client callback', async () => {
    const services = createServices();
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });
    const authorizeUrl = new URL('/oauth/authorize', config.urls.apiPublicUrl);
    authorizeUrl.searchParams.set('response_type', 'code');
    authorizeUrl.searchParams.set('client_id', 'pc_client_test');
    authorizeUrl.searchParams.set(
      'redirect_uri',
      'https://chat.openai.com/aip/pine-connect/callback',
    );
    authorizeUrl.searchParams.set('code_challenge', 'a'.repeat(43));
    authorizeUrl.searchParams.set('code_challenge_method', 'S256');
    authorizeUrl.searchParams.set('resource', config.urls.mcpPublicUrl);
    authorizeUrl.searchParams.set('scope', 'mcp:tools.read');
    authorizeUrl.searchParams.set('state', 'state-value');

    const response = await app.inject({
      method: 'GET',
      url: `${authorizeUrl.pathname}${authorizeUrl.search}`,
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(
      'https://chat.openai.com/aip/pine-connect/callback?code=opaque-code&state=state-value',
    );
    const localAuthCall = services.authService.continueAsLocalUser.mock.calls[0]?.[0];
    expect(localAuthCall).toMatchObject({ environment: 'local' });
    expect(localAuthCall?.aiClient).toEqual({
      clientName: 'pc_client_test',
      clientType: 'unknown',
      externalClientId: null,
      redirectUri: 'https://chat.openai.com/aip/pine-connect/callback',
      requestedScopes: ['mcp:tools.read'],
    });
    expect(services.mcpOAuthService.createAuthorizationCode).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: '11111111-1111-4111-8111-111111111111',
        roles: ['end_user'],
      }),
    );

    await app.close();
  });

  it('exchanges an authorization code for a bearer access token', async () => {
    const services = createServices();
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });
    const verifier = 'v'.repeat(64);

    const response = await app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams({
        grant_type: 'authorization_code',
        code: 'opaque-code',
        client_id: 'pc_client_test',
        redirect_uri: 'https://chat.openai.com/aip/pine-connect/callback',
        code_verifier: verifier,
        code_challenge: createPkceChallenge(verifier),
        resource: config.urls.mcpPublicUrl,
      }).toString(),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      access_token: 'signed-mcp-access-token',
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'mcp:tools.read',
    });
    expect(response.body).not.toContain(verifier);
    expect(services.auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'oauth.token_issued',
        decision: 'allow',
        targetId: 'pc_client_test',
      }),
    );

    await app.close();
  });
});

function createLocalAuthResult(): Awaited<
  ReturnType<ApiServiceBundle['authService']['continueAsLocalUser']>
> {
  const roles: PineRole[] = ['end_user'];
  return {
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'local-user@pineconnect.local',
      displayName: 'Local Test User',
      roles,
      authProvider: 'dev' as const,
      authSubject: 'local-test-user',
      status: 'active' as const,
    },
    session: {
      id: '22222222-2222-4222-8222-222222222222',
      userId: '11111111-1111-4111-8111-111111111111',
      sessionBinding: 'sha256:stored-only',
      roles,
      createdAt: new Date('2026-05-07T00:00:00.000Z'),
      expiresAt: new Date('2026-05-07T01:00:00.000Z'),
      revokedAt: null,
    },
    aiClientConnection: null,
    sessionCookieValue: 'signed-session-cookie-value',
  };
}

function createPkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}
