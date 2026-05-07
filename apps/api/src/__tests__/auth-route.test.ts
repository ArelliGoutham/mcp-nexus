import type { PineConfig } from '@pine-connect/config';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';
import { buildApiApp } from '../app.js';

const localDevConfig = {
  environment: 'local',
  nodeEnvironment: 'test',
  api: {
    host: '127.0.0.1',
    port: 4000,
  },
  urls: {
    appBaseUrl: 'http://localhost:3000',
    apiPublicUrl: 'http://127.0.0.1:4000',
    mcpPublicUrl: 'http://localhost:4000/mcp',
  },
  database: {
    url: 'postgres://pine:pinedev@localhost:5432/pine_connect',
  },
  redis: {
    url: 'redis://localhost:6379',
  },
  keycloak: {
    issuerUrl: 'http://localhost:8080/realms/pine-connect',
    clientId: 'pine-connect-web',
    clientSecret: 'local-secret',
  },
  auth: {
    mode: 'dev',
    stateTtlSeconds: 600,
  },
  session: {
    cookieName: 'pine_connect_session',
    secret: 'local-development-session-secret-change-me-0001',
    ttlSeconds: 3600,
    cookieSecure: false,
  },
  logging: {
    level: 'silent',
    enabled: false,
  },
  deepLinks: {
    ttlSeconds: 600,
  },
  mcpOAuth: {
    authCodeTtlSeconds: 300,
    accessTokenTtlSeconds: 3600,
  },
} as const satisfies PineConfig;

type SafeUser = {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly roles: readonly string[];
};

type TestAuthService = {
  readonly continueAsLocalUser: ReturnType<typeof vi.fn>;
  readonly resolveSession: ReturnType<typeof vi.fn>;
  readonly logout: ReturnType<typeof vi.fn>;
};

type TestKeycloakAuthAdapter = {
  readonly buildAuthorizationUrl: Mock<
    (input: {
      readonly mode: 'login' | 'register';
      readonly state: string;
      readonly redirectUri: string;
    }) => Promise<string>
  >;
  readonly handleCallback: Mock<
    (input: {
      readonly code: string;
      readonly state: string;
      readonly expectedState: string;
      readonly redirectUri: string;
    }) => Promise<unknown>
  >;
};

type BuildApiAppWithAuthOverrides = (
  config: PineConfig,
  overrides: {
    readonly serviceFactory: () => {
      readonly authService: TestAuthService;
      readonly registryRepository: ReturnType<typeof createRegistryRepository>;
      readonly deepLinkService: ReturnType<typeof createDeepLinkService>;
      readonly auditWriter: ReturnType<typeof createAuditWriter>;
      readonly mcpOAuthService: ReturnType<typeof createMcpOAuthService>;
    };
    readonly keycloakAuthAdapter?: {
      readonly buildAuthorizationUrl: (input: {
        readonly mode: 'login' | 'register';
        readonly state: string;
        readonly redirectUri: string;
      }) => Promise<string>;
      readonly handleCallback: (input: {
        readonly code: string;
        readonly state: string;
        readonly expectedState: string;
        readonly redirectUri: string;
      }) => Promise<unknown>;
    };
  },
) => ReturnType<typeof buildApiApp>;

const safeUser: SafeUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'local-user@pineconnect.local',
  displayName: 'Local Test User',
  roles: ['end_user'],
};

function createAuthService(): TestAuthService {
  return {
    continueAsLocalUser: vi.fn(() => Promise.resolve({
      user: {
        ...safeUser,
        authProvider: 'dev',
        authSubject: 'local-test-user',
        status: 'active',
      },
      session: {
        id: '22222222-2222-4222-8222-222222222222',
        userId: safeUser.id,
        sessionBinding: 'sha256:stored-only',
        roles: ['end_user'],
        createdAt: new Date('2026-05-06T00:00:00.000Z'),
        expiresAt: new Date('2026-05-06T01:00:00.000Z'),
        revokedAt: null,
      },
      aiClientConnection: null,
      sessionCookieValue: 'signed-session-cookie-value',
    })),
    resolveSession: vi.fn(({ sessionCookieValue }: { readonly sessionCookieValue?: string | null }) => {
      if (sessionCookieValue !== 'signed-session-cookie-value') {
        throw new Error('Invalid Pine Connect session');
      }

      return Promise.resolve({
        id: '22222222-2222-4222-8222-222222222222',
        userId: safeUser.id,
        sessionBinding: 'sha256:stored-only',
        roles: ['end_user'],
        createdAt: new Date('2026-05-06T00:00:00.000Z'),
        expiresAt: new Date('2026-05-06T01:00:00.000Z'),
        revokedAt: null,
        user: {
          ...safeUser,
          authProvider: 'dev',
          authSubject: 'local-test-user',
          status: 'active',
        },
      });
    }),
    logout: vi.fn(() => Promise.resolve(undefined)),
  };
}

function createKeycloakAuthAdapter(): TestKeycloakAuthAdapter {
  return {
    buildAuthorizationUrl: vi.fn(
      (input: { readonly mode: 'login' | 'register'; readonly state: string; readonly redirectUri: string }) => {
        const url = new URL('http://localhost:8080/realms/pine-connect/protocol/openid-connect/auth');
        url.searchParams.set('mode', input.mode);
        url.searchParams.set('state', input.state);
        url.searchParams.set('redirect_uri', input.redirectUri);
        return Promise.resolve(url.toString());
      },
    ),
    handleCallback: vi.fn(() => Promise.resolve({
      authProvider: 'keycloak',
      authSubject: 'keycloak-user',
      email: 'keycloak-user@example.com',
      displayName: 'Keycloak User',
      roles: ['end_user'],
      status: 'active',
    })),
  };
}

function createRegistryRepository() {
  return {
    upsertCategory: vi.fn(),
    upsertProvider: vi.fn(),
    upsertMcpServer: vi.fn(),
    upsertMcpEndpoint: vi.fn(),
    upsertMcpTool: vi.fn(),
    listProviderServers: vi.fn(),
    getMcpServerWithTools: vi.fn(),
    listMcpServerCatalog: vi.fn(),
  };
}

function createDeepLinkService() {
  return {
    create: vi.fn(),
    consume: vi.fn(),
  };
}

function createAuditWriter() {
  return {
    write: vi.fn(() => Promise.resolve()),
  };
}

function createMcpOAuthService() {
  return {
    registerClient: vi.fn(),
    createAuthorizationCode: vi.fn(),
    exchangeAuthorizationCode: vi.fn(),
    verifyAccessToken: vi.fn(),
  };
}

async function buildApp(
  config: PineConfig = localDevConfig,
  authService = createAuthService(),
  keycloakAuthAdapter = createKeycloakAuthAdapter(),
) {
  return (buildApiApp as BuildApiAppWithAuthOverrides)(config, {
    serviceFactory: () => ({
      authService,
      registryRepository: createRegistryRepository(),
      deepLinkService: createDeepLinkService(),
      auditWriter: createAuditWriter(),
      mcpOAuthService: createMcpOAuthService(),
    }),
    keycloakAuthAdapter,
  });
}

describe('auth routes', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('continues as local test user when AUTH_MODE=dev and PINE_ENV=local', async () => {
    const app = await buildApp(localDevConfig);
    const response = await app.inject({
      method: 'POST',
      url: '/auth/dev/continue',
      headers: { 'x-request-id': 'req-local-auth' },
      payload: {
        clientName: 'ChatGPT',
        clientType: 'chatgpt',
        redirectUri: 'https://chat.openai.com/aip/plugin',
        requestedScopes: ['mcp:tools'],
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.cookies.some((cookie) => cookie.name === 'pine_connect_session')).toBe(true);
    expect(response.json()).toMatchObject({ user: { email: 'local-user@pineconnect.local' } });
    expect(response.body).not.toContain('signed-session-cookie-value');

    await app.close();
  });

  it('returns a safe error without setting a cookie when local dev-auth fails operationally', async () => {
    const authService = createAuthService();
    authService.continueAsLocalUser.mockRejectedValueOnce(
      new Error('database unavailable postgres://pine:pinedev@localhost'),
    );
    const app = await buildApp(localDevConfig, authService);
    const response = await app.inject({
      method: 'POST',
      url: '/auth/dev/continue',
      payload: {
        clientName: 'ChatGPT',
        clientType: 'chatgpt',
        redirectUri: 'https://chat.openai.com/aip/plugin',
        requestedScopes: ['mcp:tools'],
      },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'local_dev_auth_failed',
      message: 'Local dev-auth could not be completed. Please try again.',
    });
    expect(response.cookies.some((cookie) => cookie.name === 'pine_connect_session')).toBe(false);
    expect(response.body).not.toContain('database unavailable');
    expect(response.body).not.toContain('postgres://pine:pinedev@localhost');
    expect(response.body).not.toContain('pinedev');

    await app.close();
  });

  it('rejects local dev-auth outside local', async () => {
    const app = await buildApp({ ...localDevConfig, environment: 'dev' });
    const response = await app.inject({ method: 'POST', url: '/auth/dev/continue' });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'local_dev_auth_not_available',
      message: 'Local dev-auth is available only in the local environment.',
    });

    await app.close();
  });

  it('returns unauthenticated session state without a cookie', async () => {
    const app = await buildApp();
    const response = await app.inject({ method: 'GET', url: '/auth/session' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ authenticated: false });

    await app.close();
  });

  it('returns authenticated safe user details with a valid session cookie', async () => {
    const app = await buildApp();
    const response = await app.inject({
      method: 'GET',
      url: '/auth/session',
      cookies: {
        pine_connect_session: 'signed-session-cookie-value',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      authenticated: true,
      user: safeUser,
    });
    expect(response.body).not.toContain('signed-session-cookie-value');

    await app.close();
  });

  it('returns a safe error when session lookup fails operationally with a cookie present', async () => {
    const authService = createAuthService();
    authService.resolveSession.mockRejectedValueOnce(
      new Error('database unavailable postgres://pine:pinedev@localhost'),
    );
    const app = await buildApp(localDevConfig, authService);
    const response = await app.inject({
      method: 'GET',
      url: '/auth/session',
      cookies: {
        pine_connect_session: 'signed-session-cookie-value',
      },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'session_lookup_failed',
      message: 'Session could not be checked. Please try again.',
    });
    expect(response.body).not.toContain('signed-session-cookie-value');
    expect(response.body).not.toContain('database unavailable');
    expect(response.body).not.toContain('postgres://');
    expect(response.body).not.toContain('pinedev');

    await app.close();
  });

  it('clears the session cookie and revokes the current session on logout', async () => {
    const authService = createAuthService();
    const app = await buildApp(localDevConfig, authService);
    const response = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      cookies: {
        pine_connect_session: 'signed-session-cookie-value',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ authenticated: false });
    expect(authService.logout).toHaveBeenCalledWith(
      expect.objectContaining({ sessionCookieValue: 'signed-session-cookie-value' }),
    );
    expect(response.cookies).toContainEqual(
      expect.objectContaining({
        name: 'pine_connect_session',
        value: '',
      }),
    );

    await app.close();
  });

  it('clears the session cookie on logout when the session cookie is invalid', async () => {
    const authService = createAuthService();
    const app = await buildApp(localDevConfig, authService);
    const response = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      cookies: {
        pine_connect_session: 'raw-invalid-cookie',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ authenticated: false });
    expect(authService.logout).not.toHaveBeenCalled();
    expect(response.cookies).toContainEqual(
      expect.objectContaining({
        name: 'pine_connect_session',
        value: '',
      }),
    );
    expect(response.body).not.toContain('raw-invalid-cookie');

    await app.close();
  });

  it('does not clear the session cookie when logout preflight session resolution fails operationally', async () => {
    const authService = createAuthService();
    authService.resolveSession.mockRejectedValueOnce(
      new Error('database unavailable for signed-session-cookie-value'),
    );
    const app = await buildApp(localDevConfig, authService);
    const response = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      cookies: {
        pine_connect_session: 'signed-session-cookie-value',
      },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'logout_failed',
      message: 'Logout could not be completed. Please try again.',
    });
    expect(authService.logout).not.toHaveBeenCalled();
    expect(response.cookies).not.toContainEqual(
      expect.objectContaining({
        name: 'pine_connect_session',
        value: '',
      }),
    );
    expect(response.body).not.toContain('signed-session-cookie-value');
    expect(response.body).not.toContain('database unavailable');

    await app.close();
  });

  it('does not clear the session cookie when logout revocation fails for a valid session', async () => {
    const authService = createAuthService();
    authService.logout.mockRejectedValueOnce(
      new Error('database failed for signed-session-cookie-value raw-refresh-token'),
    );
    const app = await buildApp(localDevConfig, authService);
    const response = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      cookies: {
        pine_connect_session: 'signed-session-cookie-value',
      },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'logout_failed',
      message: 'Logout could not be completed. Please try again.',
    });
    expect(authService.logout).toHaveBeenCalledWith(
      expect.objectContaining({ sessionCookieValue: 'signed-session-cookie-value' }),
    );
    expect(response.cookies).not.toContainEqual(
      expect.objectContaining({
        name: 'pine_connect_session',
        value: '',
      }),
    );
    expect(response.body).not.toContain('signed-session-cookie-value');
    expect(response.body).not.toContain('raw-refresh-token');

    await app.close();
  });

  it('redirects pine-connect authorization requests with safe query parameters', async () => {
    const app = await buildApp();
    const response = await app.inject({
      method: 'GET',
      url: '/auth/pine-connect/authorize?client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools&client_secret=raw-secret&code=raw-code',
    });

    expect(response.statusCode).toBe(302);
    const location = response.headers.location;
    expect(location).toBe(
      'http://localhost:3000/auth/pine-connect?client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools',
    );
    expect(location).not.toContain('raw-secret');
    expect(location).not.toContain('raw-code');

    await app.close();
  });

  it('returns a safe error when Keycloak start cannot build an authorization URL', async () => {
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    keycloakAuthAdapter.buildAuthorizationUrl.mockRejectedValueOnce(new Error('local-secret failed'));
    const app = await buildApp(localDevConfig, createAuthService(), keycloakAuthAdapter);
    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/start?mode=login',
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'keycloak_start_failed',
      message: 'Keycloak sign-in could not be started. Please try again.',
    });
    expect(response.body).not.toContain('local-secret');

    await app.close();
  });

  it('rejects unsafe pine-connect redirect URI values with a safe error', async () => {
    const app = await buildApp();
    const response = await app.inject({
      method: 'GET',
      url: '/auth/pine-connect/authorize?redirect_uri=javascript%3Aalert%281%29&client_secret=raw-secret',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('javascript:alert');
    expect(response.body).not.toContain('raw-secret');

    await app.close();
  });

  it('sets a cookie and redirects for form-encoded local dev continuation', async () => {
    const app = await buildApp();
    const response = await app.inject({
      method: 'POST',
      url: '/auth/dev/continue',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
      },
      payload:
        'clientName=ChatGPT&clientType=chatgpt&redirectUri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&requestedScopes=mcp%3Atools',
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe('http://localhost:3000/connectors');
    expect(response.cookies.some((cookie) => cookie.name === 'pine_connect_session')).toBe(true);
    expect(response.body).not.toContain('signed-session-cookie-value');

    await app.close();
  });

  it('does not include secret values, session values, token values, or authorization codes in auth responses', async () => {
    const app = await buildApp();
    const devResponse = await app.inject({
      method: 'POST',
      url: '/auth/dev/continue',
      payload: {
        clientName: 'ChatGPT',
        clientType: 'chatgpt',
        redirectUri: 'https://chat.openai.com/aip/plugin',
        requestedScopes: ['mcp:tools'],
        accessToken: 'raw-access-token',
        refreshToken: 'raw-refresh-token',
        code: 'raw-code',
      },
    });
    const authorizeResponse = await app.inject({
      method: 'GET',
      url: '/auth/pine-connect/authorize?client_name=ChatGPT&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&client_secret=raw-keycloak-secret&code=raw-code',
    });
    const responseSurface = [devResponse.body, authorizeResponse.body, authorizeResponse.headers.location].join(
      '\n',
    );

    expect(responseSurface).not.toContain('signed-session-cookie-value');
    expect(responseSurface).not.toContain('raw-access-token');
    expect(responseSurface).not.toContain('raw-refresh-token');
    expect(responseSurface).not.toContain('raw-code');
    expect(responseSurface).not.toContain(localDevConfig.database.url);
    expect(responseSurface).not.toContain(localDevConfig.keycloak.clientSecret);

    await app.close();
  });
});
