import type { PineRole } from '@pine-connect/auth';
import { createHash } from 'node:crypto';
import { describe, expect, it, type Mock, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();

interface TestAuthService {
  readonly continueAsLocalUser: Mock<ApiServiceBundle['authService']['continueAsLocalUser']>;
  readonly continueWithIdentity: Mock<ApiServiceBundle['authService']['continueWithIdentity']>;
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
  ApiLegacyServiceBundle,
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
  const continueWithIdentity: TestAuthService['continueWithIdentity'] = vi.fn(() =>
    Promise.resolve(createLocalAuthResult()),
  );
  const resolveSession: TestAuthService['resolveSession'] = vi.fn(() => {
    throw new Error('Invalid Pine Connect session');
  });
  const logout: TestAuthService['logout'] = vi.fn(() => Promise.resolve(undefined));
  const authService = {
    continueAsLocalUser,
    continueWithIdentity,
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
      createAdminProvider: vi.fn(),
      updateAdminProvider: vi.fn(),
      updateAdminProviderStatus: vi.fn(),
      createAdminMcpServer: vi.fn(),
      updateAdminMcpServer: vi.fn(),
      updateAdminMcpServerStatus: vi.fn(),
      listProviderServers: vi.fn(),
      getMcpServerWithTools: vi.fn(),
      listMcpServerCatalog: vi.fn(),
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

  it('serves public HTTPS OAuth metadata without local URL leakage', async () => {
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

    const protectedResource = await app.inject({
      method: 'GET',
      url: '/.well-known/oauth-protected-resource',
    });
    const authorizationServer = await app.inject({
      method: 'GET',
      url: '/.well-known/oauth-authorization-server',
    });

    expect(protectedResource.statusCode).toBe(200);
    expect(protectedResource.json()).toEqual({
      resource: 'https://api.mcp-nexus.example.com/mcp',
      authorization_servers: ['https://api.mcp-nexus.example.com'],
      bearer_methods_supported: ['header'],
      scopes_supported: ['mcp:tools.read', 'mcp:tools.call'],
    });
    expect(authorizationServer.statusCode).toBe(200);
    expect(authorizationServer.json()).toEqual({
      issuer: 'https://api.mcp-nexus.example.com',
      authorization_endpoint: 'https://api.mcp-nexus.example.com/oauth/authorize',
      token_endpoint: 'https://api.mcp-nexus.example.com/oauth/token',
      registration_endpoint: 'https://api.mcp-nexus.example.com/oauth/register',
      jwks_uri: 'https://api.mcp-nexus.example.com/oauth/jwks',
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code'],
      token_endpoint_auth_methods_supported: ['none'],
      code_challenge_methods_supported: ['S256'],
      scopes_supported: ['mcp:tools.read', 'mcp:tools.call'],
    });
    expect(JSON.stringify([protectedResource.json(), authorizationServer.json()])).not.toMatch(
      /localhost|127\.0\.0\.1|0\.0\.0\.0|host\.docker\.internal|\.local|\.test|http:\/\//iu,
    );

    await app.close();
  });

  it('keeps protected resource, authorization server issuer, and MCP resource consistent', async () => {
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

    const protectedResource = await app.inject({
      method: 'GET',
      url: '/.well-known/oauth-protected-resource',
    });
    const authorizationServer = await app.inject({
      method: 'GET',
      url: '/.well-known/oauth-authorization-server',
    });
    const protectedResourceBody = protectedResource.json<{
      readonly authorization_servers: readonly string[];
      readonly resource: string;
    }>();
    const authorizationServerBody = authorizationServer.json<{
      readonly issuer: string;
      readonly authorization_endpoint: string;
      readonly token_endpoint: string;
    }>();

    expect(protectedResourceBody.resource).toBe(publicConfig.urls.mcpPublicUrl);
    expect(protectedResourceBody.authorization_servers).toEqual([authorizationServerBody.issuer]);
    expect(new URL(authorizationServerBody.authorization_endpoint).origin).toBe(
      authorizationServerBody.issuer,
    );
    expect(new URL(authorizationServerBody.token_endpoint).origin).toBe(
      authorizationServerBody.issuer,
    );

    await app.close();
  });

  it('serves protected resource metadata aliases matching the canonical metadata', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const canonical = await app.inject({
      method: 'GET',
      url: '/.well-known/oauth-protected-resource',
    });
    const canonicalMetadata: unknown = canonical.json();

    for (const url of [
      '/.well-known/oauth-protected-resource',
      '/.well-known/oauth-protected-resource/mcp',
      '/mcp/.well-known/oauth-protected-resource',
    ]) {
      const response = await app.inject({ method: 'GET', url });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(canonicalMetadata);
    }

    await app.close();
  });

  it('serves authorization server metadata aliases matching the canonical metadata', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const canonical = await app.inject({
      method: 'GET',
      url: '/.well-known/oauth-authorization-server',
    });
    const canonicalMetadata: unknown = canonical.json();

    for (const url of [
      '/.well-known/oauth-authorization-server',
      '/.well-known/oauth-authorization-server/mcp',
      '/mcp/.well-known/oauth-authorization-server',
    ]) {
      const response = await app.inject({ method: 'GET', url });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(canonicalMetadata);
    }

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
        grant_types: ['authorization_code', 'refresh_token'],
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
    const authorizationAuditEvent = services.auditWriter.write.mock.calls.find(
      ([event]) => event.eventType === 'oauth.authorization_code_issued',
    )?.[0];

    expect(authorizationAuditEvent).toBeDefined();
    expect(authorizationAuditEvent?.metadata).toEqual({
      resource: 'mcp',
      scopes: ['mcp:tools.read'],
    });
    expect(JSON.stringify(services.auditWriter.write.mock.calls)).not.toContain(
      config.urls.mcpPublicUrl,
    );

    await app.close();
  });

  it('redirects unauthenticated Keycloak-mode authorize requests into Pine Connect auth safely', async () => {
    const keycloakConfig = createApiTestConfig({ auth: { mode: 'keycloak' } });
    const services = createServices();
    const app = await buildApiApp(keycloakConfig, {
      serviceFactory: () => services,
    });
    const authorizeUrl = createAuthorizeUrl(keycloakConfig, {
      clientSecret: 'raw-client-secret',
      unsafeAccessToken: 'raw-access-token',
    });

    const response = await app.inject({
      method: 'GET',
      url: `${authorizeUrl.pathname}${authorizeUrl.search}`,
    });

    expect(response.statusCode).toBe(302);
    const locationHeader = String(response.headers.location);
    const location = new URL(locationHeader);
    expect(location.origin).toBe(keycloakConfig.urls.apiPublicUrl);
    expect(location.pathname).toBe('/auth/pine-connect/authorize');
    expect(location.searchParams.get('client_name')).toBe('pc_client_test');
    expect(location.searchParams.get('client_type')).toBe('unknown');
    expect(location.searchParams.get('redirect_uri')).toBe(
      'https://chat.openai.com/aip/pine-connect/callback',
    );
    expect(location.searchParams.get('scope')).toBe('mcp:tools.read');

    const returnTo = location.searchParams.get('return_to');
    expect(returnTo).toContain('/oauth/authorize?');
    const returnToUrl = new URL(String(returnTo), keycloakConfig.urls.apiPublicUrl);
    expect(returnToUrl.pathname).toBe('/oauth/authorize');
    expect(returnToUrl.searchParams.get('response_type')).toBe('code');
    expect(returnToUrl.searchParams.get('client_id')).toBe('pc_client_test');
    expect(returnToUrl.searchParams.get('redirect_uri')).toBe(
      'https://chat.openai.com/aip/pine-connect/callback',
    );
    expect(returnToUrl.searchParams.get('code_challenge')).toBe('a'.repeat(43));
    expect(returnToUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(returnToUrl.searchParams.get('resource')).toBe(keycloakConfig.urls.mcpPublicUrl);
    expect(returnToUrl.searchParams.get('scope')).toBe('mcp:tools.read');
    expect(returnToUrl.searchParams.get('state')).toBe('client-state-value');
    expect([...returnToUrl.searchParams.keys()].sort()).toEqual([
      'client_id',
      'code_challenge',
      'code_challenge_method',
      'redirect_uri',
      'resource',
      'response_type',
      'scope',
      'state',
    ]);
    expect(locationHeader).not.toMatch(
      /client_secret|raw-client-secret|access_token|raw-access-token|refresh_token|session_token|password/iu,
    );
    expect(JSON.stringify(services.auditWriter.write.mock.calls)).not.toMatch(
      /raw-client-secret|raw-access-token|client_secret|access_token|refresh_token|session_token|password/iu,
    );
    expect(services.auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'oauth.authorization_denied',
        decision: 'deny',
        reason: 'authentication_required',
        targetId: 'pc_client_test',
      }),
    );

    await app.close();
  });

  it('rejects URL-like authorization scopes before building a login redirect', async () => {
    const keycloakConfig = createApiTestConfig({ auth: { mode: 'keycloak' } });
    const services = createServices();
    const app = await buildApiApp(keycloakConfig, {
      serviceFactory: () => services,
    });
    const authorizeUrl = createAuthorizeUrl(keycloakConfig);
    authorizeUrl.searchParams.set(
      'scope',
      'https://evil.example/callback?access_token=raw-scope-token',
    );

    const response = await app.inject({
      method: 'GET',
      url: `${authorizeUrl.pathname}${authorizeUrl.search}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_request',
      message: 'MCP OAuth authorization request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-scope-token');
    expect(JSON.stringify(services.auditWriter.write.mock.calls)).not.toContain(
      'raw-scope-token',
    );
    expect(services.auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'oauth.authorization_denied',
        decision: 'deny',
        reason: 'invalid_authorization_request',
        targetId: null,
      }),
    );

    await app.close();
  });

  it('rejects unsafe authorization redirect_uri and resource values before building a login redirect', async () => {
    const keycloakConfig = createApiTestConfig({ auth: { mode: 'keycloak' } });

    for (const [field, unsafeValue] of [
      ['redirect_uri', 'https://chat.openai.com/aip/pine-connect/callback?access_token=raw-token'],
      ['resource', 'https://demo.pineconnect.example/mcp?access_token=raw-token'],
    ] as const) {
      const services = createServices();
      const app = await buildApiApp(keycloakConfig, {
        serviceFactory: () => services,
      });
      const authorizeUrl = createAuthorizeUrl(keycloakConfig);
      authorizeUrl.searchParams.set(field, unsafeValue);

      const response = await app.inject({
        method: 'GET',
        url: `${authorizeUrl.pathname}${authorizeUrl.search}`,
      });

      expect(response.statusCode).toBe(400);
      expect(response.headers.location).toBeUndefined();
      expect(response.json()).toEqual({
        error: 'invalid_request',
        message: 'MCP OAuth authorization request contains invalid parameters.',
      });
      expect(response.body).not.toContain('raw-token');
      expect(JSON.stringify(services.auditWriter.write.mock.calls)).not.toContain('raw-token');
      expect(services.auditWriter.write).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'oauth.authorization_denied',
          decision: 'deny',
          reason: 'invalid_authorization_request',
          targetId: null,
        }),
      );

      await app.close();
    }
  });

  it('keeps local dev-auth auto authorization unchanged for unauthenticated authorize requests', async () => {
    const services = createServices();
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });
    const authorizeUrl = createAuthorizeUrl(config);

    const response = await app.inject({
      method: 'GET',
      url: `${authorizeUrl.pathname}${authorizeUrl.search}`,
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(
      'https://chat.openai.com/aip/pine-connect/callback?code=opaque-code&state=state-value',
    );
    expect(services.authService.continueAsLocalUser).toHaveBeenCalledOnce();
    expect(response.headers.location).not.toContain('/auth/pine-connect/authorize');

    await app.close();
  });

  it('returns 503 instead of a login redirect when current-user resolution fails operationally', async () => {
    const keycloakConfig = createApiTestConfig({ auth: { mode: 'keycloak' } });
    const services = createServices();
    services.authService.resolveSession.mockRejectedValueOnce(new Error('database unavailable'));
    const app = await buildApiApp(keycloakConfig, {
      serviceFactory: () => services,
    });
    const authorizeUrl = createAuthorizeUrl(keycloakConfig);

    const response = await app.inject({
      method: 'GET',
      url: `${authorizeUrl.pathname}${authorizeUrl.search}`,
      cookies: {
        [keycloakConfig.session.cookieName]: 'signed-session-cookie-value',
      },
    });

    expect(response.statusCode).toBe(503);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toMatchObject({
      error: 'temporarily_unavailable',
    });
    expect(services.auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'oauth.authorization_denied',
        decision: 'deny',
        reason: 'authentication_unavailable',
        targetId: 'pc_client_test',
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
    const tokenAuditEvent = services.auditWriter.write.mock.calls.find(
      ([event]) => event.eventType === 'oauth.token_issued',
    )?.[0];

    expect(tokenAuditEvent).toMatchObject({
      eventType: 'oauth.token_issued',
      decision: 'allow',
      targetId: 'pc_client_test',
    });
    expect(tokenAuditEvent?.metadata).toEqual({
      resource: 'mcp',
      scopes: ['mcp:tools.read'],
      expiresInSeconds: 3600,
    });
    expect(JSON.stringify(services.auditWriter.write.mock.calls)).not.toContain(
      config.urls.mcpPublicUrl,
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

function createAuthorizeUrl(
  targetConfig: typeof config,
  unsafeExtras: {
    readonly clientSecret?: string;
    readonly unsafeAccessToken?: string;
  } = {},
): URL {
  const authorizeUrl = new URL('/oauth/authorize', targetConfig.urls.apiPublicUrl);
  authorizeUrl.searchParams.set('response_type', 'code');
  authorizeUrl.searchParams.set('client_id', 'pc_client_test');
  authorizeUrl.searchParams.set(
    'redirect_uri',
    'https://chat.openai.com/aip/pine-connect/callback',
  );
  authorizeUrl.searchParams.set('code_challenge', 'a'.repeat(43));
  authorizeUrl.searchParams.set('code_challenge_method', 'S256');
  authorizeUrl.searchParams.set('resource', targetConfig.urls.mcpPublicUrl);
  authorizeUrl.searchParams.set('scope', 'mcp:tools.read');
  authorizeUrl.searchParams.set('state', 'client-state-value');

  if (unsafeExtras.clientSecret) {
    authorizeUrl.searchParams.set('client_secret', unsafeExtras.clientSecret);
  }
  if (unsafeExtras.unsafeAccessToken) {
    authorizeUrl.searchParams.set('access_token', unsafeExtras.unsafeAccessToken);
  }

  return authorizeUrl;
}
