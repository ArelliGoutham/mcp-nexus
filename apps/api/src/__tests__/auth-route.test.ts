import type { PineConfig } from '@pine-connect/config';
import type { AuditEventWriter } from '@pine-connect/audit';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';
import { Writable } from 'node:stream';
import { buildApiApp } from '../app.js';
import {
  hashKeycloakAuthState,
  type KeycloakAuthStateStore,
} from '../auth/keycloak-auth-state-store.js';
import { OpenIdClientKeycloakAuthAdapter } from '../auth/keycloak-auth-adapter.js';
import { createApiTestConfig } from './api-test-config.js';

const localDevConfig = createApiTestConfig();

type SafeUser = {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly roles: readonly string[];
};

type TestAuthService = {
  readonly continueAsLocalUser: ReturnType<typeof vi.fn>;
  readonly continueWithIdentity: ReturnType<typeof vi.fn>;
  readonly resolveSession: ReturnType<typeof vi.fn>;
  readonly logout: Mock<
    (input: {
      readonly requestId: string;
      readonly environment: PineConfig['environment'];
      readonly sessionCookieValue: string;
    }) => Promise<void>
  >;
};

type TestKeycloakAuthAdapter = {
  readonly buildAuthorizationUrl: Mock<
    (input: {
      readonly mode: 'login' | 'register';
      readonly state: string;
      readonly redirectUri: string;
      readonly promptLogin?: boolean;
    }) => Promise<string>
  >;
  readonly buildEndSessionUrl: Mock<
    (input: {
      readonly postLogoutRedirectUri: string;
    }) => Promise<string>
  >;
  readonly handleCallback: Mock<
    (input: {
      readonly code: string;
      readonly state: string;
      readonly expectedState: string;
      readonly redirectUri: string;
      readonly issuer?: string;
      readonly sessionState?: string;
    }) => Promise<unknown>
  >;
};

type BuildApiAppWithAuthOverrides = (
  config: PineConfig,
  overrides: {
    readonly loggerStream?: Writable;
    readonly serviceFactory: () => {
      readonly authService: TestAuthService;
      readonly registryRepository: ReturnType<typeof createRegistryRepository>;
      readonly deepLinkService: ReturnType<typeof createDeepLinkService>;
      readonly auditWriter: ReturnType<typeof createAuditWriter>;
      readonly mcpOAuthService: ReturnType<typeof createMcpOAuthService>;
      readonly keycloakAuthStateStore: ReturnType<typeof createKeycloakAuthStateStore>;
    };
    readonly keycloakAuthAdapter?: {
      readonly buildAuthorizationUrl: (input: {
        readonly mode: 'login' | 'register';
        readonly state: string;
        readonly redirectUri: string;
        readonly promptLogin?: boolean;
      }) => Promise<string>;
      readonly buildEndSessionUrl: (input: {
        readonly postLogoutRedirectUri: string;
      }) => Promise<string>;
      readonly handleCallback: (input: {
        readonly code: string;
        readonly state: string;
        readonly expectedState: string;
        readonly redirectUri: string;
        readonly issuer?: string;
        readonly sessionState?: string;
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
  const localAuthResult = {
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
  };

  return {
    continueAsLocalUser: vi.fn(() => Promise.resolve(localAuthResult)),
    continueWithIdentity: vi.fn(() => Promise.resolve(localAuthResult)),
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
    logout: vi.fn(
      (_input: {
        readonly requestId: string;
        readonly environment: PineConfig['environment'];
        readonly sessionCookieValue: string;
      }) => Promise.resolve(undefined),
    ),
  };
}

function createStoredKeycloakAuthState(state: string) {
  return {
    stateHash: hashKeycloakAuthState(state),
    mode: 'login' as const,
    environment: 'local' as const,
    redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
    returnTo: 'http://localhost:3000/connectors',
    aiClient: null,
    createdAt: new Date('2026-05-08T00:00:00.000Z'),
    expiresAt: new Date('2026-05-08T00:10:00.000Z'),
    consumedAt: new Date('2026-05-08T00:01:00.000Z'),
  };
}

function encodeRepeated(value: string, passes: number): string {
  let encoded = value;
  for (let pass = 0; pass < passes; pass += 1) {
    encoded = encodeURIComponent(encoded);
  }

  return encoded;
}

function createLogCaptureStream() {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer | string, _encoding, callback) {
      chunks.push(chunk.toString());
      callback();
    },
  });

  return {
    stream,
    output: () => chunks.join(''),
  };
}

function loggedScopeValues(logOutput: string): string[] {
  const values: string[] = [];

  for (const line of logOutput.split('\n')) {
    if (!line) {
      continue;
    }

    const record = JSON.parse(line) as { readonly req?: { readonly url?: unknown } };
    if (typeof record.req?.url !== 'string') {
      continue;
    }

    const scope = new URL(record.req.url, 'http://pine-connect.local').searchParams.get('scope');
    if (scope !== null) {
      values.push(scope);
    }
  }

  return values;
}

function createKeycloakAuthAdapter(): TestKeycloakAuthAdapter {
  return {
    buildAuthorizationUrl: vi.fn(
      (input: {
        readonly mode: 'login' | 'register';
        readonly state: string;
        readonly redirectUri: string;
        readonly promptLogin?: boolean;
      }) => {
        const url = new URL('http://localhost:8080/realms/pine-connect/protocol/openid-connect/auth');
        url.searchParams.set('mode', input.mode);
        url.searchParams.set('state', input.state);
        url.searchParams.set('redirect_uri', input.redirectUri);
        if (input.promptLogin) {
          url.searchParams.set('prompt', 'login');
        }
        return Promise.resolve(url.toString());
      },
    ),
    buildEndSessionUrl: vi.fn((input: { readonly postLogoutRedirectUri: string }) => {
      const url = new URL('http://localhost:8080/realms/pine-connect/protocol/openid-connect/logout');
      url.searchParams.set('client_id', localDevConfig.keycloak.clientId);
      url.searchParams.set('post_logout_redirect_uri', input.postLogoutRedirectUri);
      return Promise.resolve(url.toString());
    }),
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

function createKeycloakAuthStateStore() {
  return {
    save: vi.fn<KeycloakAuthStateStore['save']>(() => Promise.resolve()),
    consume: vi.fn<KeycloakAuthStateStore['consume']>(() =>
      Promise.resolve(null as Awaited<ReturnType<KeycloakAuthStateStore['consume']>>),
    ),
  };
}

function createRegistryRepository() {
  return {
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
    write: vi.fn<AuditEventWriter['write']>(() => Promise.resolve()),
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
  keycloakAuthStateStore = createKeycloakAuthStateStore(),
  auditWriter = createAuditWriter(),
) {
  return (buildApiApp as BuildApiAppWithAuthOverrides)(config, {
    serviceFactory: () => ({
      authService,
      registryRepository: createRegistryRepository(),
      deepLinkService: createDeepLinkService(),
      auditWriter,
      mcpOAuthService: createMcpOAuthService(),
      keycloakAuthStateStore,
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

  it('rejects local dev-auth unsafe requested scope values before continuing', async () => {
    const authService = createAuthService();
    const app = await buildApp(localDevConfig, authService);
    const unsafeScope = 'jwt=raw-jwt';
    const response = await app.inject({
      method: 'POST',
      url: '/auth/dev/continue',
      payload: {
        clientName: 'ChatGPT',
        clientType: 'chatgpt',
        requestedScopes: [unsafeScope],
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_dev_auth_request',
      message: 'Local dev-auth request contains invalid parameters.',
    });
    expect(authService.continueAsLocalUser).not.toHaveBeenCalled();
    expect(response.body).not.toContain('raw-jwt');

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

  it('clears the Pine Connect session and returns a Keycloak logout URL', async () => {
    const authService = createAuthService();
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    const app = await buildApp(localDevConfig, authService, keycloakAuthAdapter);
    const response = await app.inject({
      method: 'POST',
      url: '/auth/keycloak/logout',
      cookies: {
        pine_connect_session: 'signed-session-cookie-value',
      },
      payload: {
        returnTo: '/connectors',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      authenticated: false,
      keycloakLogoutUrl:
        'http://localhost:8080/realms/pine-connect/protocol/openid-connect/logout?client_id=pine-connect-web&post_logout_redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fconnectors',
    });
    const logoutCall = authService.logout.mock.calls[0]?.[0];
    expect(logoutCall).toMatchObject({
      environment: 'local',
      sessionCookieValue: 'signed-session-cookie-value',
    });
    expect(typeof logoutCall?.requestId).toBe('string');
    expect(keycloakAuthAdapter.buildEndSessionUrl).toHaveBeenCalledWith({
      postLogoutRedirectUri: 'http://localhost:3000/connectors',
    });
    expect(response.cookies).toContainEqual(
      expect.objectContaining({
        name: 'pine_connect_session',
        value: '',
      }),
    );
    expect(response.body).not.toContain('signed-session-cookie-value');

    await app.close();
  });

  it('defaults Keycloak logout returnTo to force fresh Pine Connect login', async () => {
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    const app = await buildApp(localDevConfig, createAuthService(), keycloakAuthAdapter);
    const response = await app.inject({
      method: 'POST',
      url: '/auth/keycloak/logout',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      authenticated: false,
      keycloakLogoutUrl:
        'http://localhost:8080/realms/pine-connect/protocol/openid-connect/logout?client_id=pine-connect-web&post_logout_redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fauth%2Fpine-connect%3Fforce_login%3Dtrue',
    });
    expect(keycloakAuthAdapter.buildEndSessionUrl).toHaveBeenCalledWith({
      postLogoutRedirectUri: 'http://localhost:3000/auth/pine-connect?force_login=true',
    });
    expect(response.cookies).toContainEqual(
      expect.objectContaining({
        name: 'pine_connect_session',
        value: '',
      }),
    );

    await app.close();
  });

  it('accepts an empty JSON body when defaulting Keycloak logout returnTo', async () => {
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    const app = await buildApp(localDevConfig, createAuthService(), keycloakAuthAdapter);
    const response = await app.inject({
      method: 'POST',
      url: '/auth/keycloak/logout',
      payload: {},
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      authenticated: false,
      keycloakLogoutUrl:
        'http://localhost:8080/realms/pine-connect/protocol/openid-connect/logout?client_id=pine-connect-web&post_logout_redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fauth%2Fpine-connect%3Fforce_login%3Dtrue',
    });
    expect(keycloakAuthAdapter.buildEndSessionUrl).toHaveBeenCalledWith({
      postLogoutRedirectUri: 'http://localhost:3000/auth/pine-connect?force_login=true',
    });

    await app.close();
  });

  it('clears stale Pine Connect cookies while still returning a Keycloak logout URL', async () => {
    const authService = createAuthService();
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    authService.logout.mockRejectedValueOnce(new Error('Invalid Pine Connect session'));
    const app = await buildApp(localDevConfig, authService, keycloakAuthAdapter);
    const response = await app.inject({
      method: 'POST',
      url: '/auth/keycloak/logout',
      cookies: {
        pine_connect_session: 'signed-session-cookie-value',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      authenticated: false,
      keycloakLogoutUrl:
        'http://localhost:8080/realms/pine-connect/protocol/openid-connect/logout?client_id=pine-connect-web&post_logout_redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fauth%2Fpine-connect%3Fforce_login%3Dtrue',
    });
    expect(response.cookies).toContainEqual(
      expect.objectContaining({
        name: 'pine_connect_session',
        value: '',
      }),
    );

    await app.close();
  });

  it('rejects unsafe Keycloak logout returnTo values without exposing them', async () => {
    const authService = createAuthService();
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    const app = await buildApp(localDevConfig, authService, keycloakAuthAdapter);
    const response = await app.inject({
      method: 'POST',
      url: '/auth/keycloak/logout',
      cookies: {
        pine_connect_session: 'signed-session-cookie-value',
      },
      payload: {
        returnTo: 'https://evil.example/connectors?code=raw-code',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_logout_request',
      message: 'Keycloak logout request contains invalid parameters.',
    });
    expect(authService.logout).not.toHaveBeenCalled();
    expect(keycloakAuthAdapter.buildEndSessionUrl).not.toHaveBeenCalled();
    expect(response.body).not.toContain('raw-code');
    expect(response.body).not.toContain('signed-session-cookie-value');

    await app.close();
  });

  it('returns safe Keycloak logout failure responses without exposing session material', async () => {
    const authService = createAuthService();
    authService.logout.mockRejectedValueOnce(
      new Error('database failed for signed-session-cookie-value raw-refresh-token'),
    );
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    const app = await buildApp(localDevConfig, authService, keycloakAuthAdapter);
    const response = await app.inject({
      method: 'POST',
      url: '/auth/keycloak/logout',
      cookies: {
        pine_connect_session: 'signed-session-cookie-value',
      },
      payload: {
        returnTo: '/connectors',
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
    expect(keycloakAuthAdapter.buildEndSessionUrl).not.toHaveBeenCalled();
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

  it('rejects pine-connect authorize direct scope values with URL syntax safely', async () => {
    const auditWriter = createAuditWriter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      createKeycloakAuthStateStore(),
      auditWriter,
    );
    const unsafeScope = 'https://evil.example/callback?access_token=raw-scope-token';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&scope=${encodeURIComponent(unsafeScope)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-scope-token');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-scope-token');

    await app.close();
  });

  it('forwards a safe return_to value to the web auth page', async () => {
    const app = await buildApp();
    const response = await app.inject({
      method: 'GET',
      url: '/auth/pine-connect/authorize?client_name=ChatGPT&return_to=%2Foauth%2Fauthorize%3Fresponse_type%3Dcode%26client_id%3Dpc_client_test',
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(
      'http://localhost:3000/auth/pine-connect?client_name=ChatGPT&return_to=%2Foauth%2Fauthorize%3Fresponse_type%3Dcode%26client_id%3Dpc_client_test',
    );

    await app.close();
  });

  it('forwards a safe OAuth authorize return_to value with client state to the web auth page', async () => {
    const app = await buildApp();
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools&state=client-state-value';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(
      `http://localhost:3000/auth/pine-connect?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    );

    await app.close();
  });

  it('rejects OAuth authorize return_to values with unsafe scope values safely', async () => {
    const auditWriter = createAuditWriter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      createKeycloakAuthStateStore(),
      auditWriter,
    );
    const unsafeScope = 'https://evil.example/callback?access_token=raw-scope-token';
    const returnTo =
      `/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=${encodeURIComponent(unsafeScope)}&state=client-state-value`;
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-scope-token');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-scope-token');

    await app.close();
  });

  it('accepts a realistic MCP OAuth authorize return_to with resource through authorize and Keycloak start', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
    );
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools.read&state=client-state-value&code_challenge=pkce-code-challenge&code_challenge_method=S256&resource=https%3A%2F%2Fapi.pineconnect.local%2Fmcp';

    const authorizeResponse = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(authorizeResponse.statusCode).toBe(302);
    expect(authorizeResponse.headers.location).toBe(
      `http://localhost:3000/auth/pine-connect?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    );

    const startResponse = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools.read&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(startResponse.statusCode).toBe(302);
    const saveCall = keycloakAuthStateStore.save.mock.calls[0];
    if (!saveCall) {
      throw new Error('Expected Keycloak auth state to be saved.');
    }
    expect(saveCall[0].returnTo).toBe(
      'http://127.0.0.1:4000/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools.read&state=client-state-value&code_challenge=pkce-code-challenge&code_challenge_method=S256&resource=https%3A%2F%2Fapi.pineconnect.local%2Fmcp',
    );

    await app.close();
  });

  it('rejects pine-connect authorize redirect_uri values with scheme-like nested values safely', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const response = await app.inject({
      method: 'GET',
      url: '/auth/pine-connect/authorize?redirect_uri=https://chat.openai.com/aip/plugin?next=http:evil',
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('http:evil');
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('http:evil');

    await app.close();
  });

  it('rejects malformed scheme-like pine-connect authorize redirect_uri values', async () => {
    const app = await buildApp();

    for (const redirectUri of ['http:evil', 'http:/evil']) {
      const response = await app.inject({
        method: 'GET',
        url: `/auth/pine-connect/authorize?redirect_uri=${encodeURIComponent(redirectUri)}`,
      });

      expect(response.statusCode).toBe(400);
      expect(response.headers.location).toBeUndefined();
      expect(response.json()).toEqual({
        error: 'invalid_authorize_request',
        message: 'Authorize request contains invalid parameters.',
      });
      expect(response.body).not.toContain(redirectUri);
    }

    await app.close();
  });

  it('rejects OAuth authorize return_to values with malformed resource URLs', async () => {
    const app = await buildApp();
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&resource=http%3Aevil&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools.read&state=client-state';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('http:evil');

    await app.close();
  });

  it('rejects OAuth authorize return_to values with malformed redirect_uri URLs', async () => {
    const app = await buildApp();
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3Aevil&resource=https%3A%2F%2Fapi.example%2Fmcp&scope=mcp%3Atools.read&state=client-state';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('https:evil');

    await app.close();
  });

  it('rejects pine-connect authorize return_to values with unsafe OAuth resource URLs safely', async () => {
    const auditWriter = createAuditWriter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      createKeycloakAuthStateStore(),
      auditWriter,
    );
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fpine-connect%2Fcallback&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256&resource=https%3A%2F%2Fapi.example%2Fmcp%3Faccess_token%3Draw-token%23refresh_token%3Draw-refresh&scope=mcp%3Atools.read&state=client-state';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-token');
    expect(response.body).not.toContain('raw-refresh');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-token');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-refresh');

    await app.close();
  });

  it('rejects pine-connect authorize return_to values with double-encoded unsafe OAuth resource URLs safely', async () => {
    const logs = createLogCaptureStream();
    const auditWriter = createAuditWriter();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter,
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fpine-connect%2Fcallback&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256&resource=https%3A%2F%2Fapi.example%2Fmcp%253Faccess_token%253Draw-token&scope=mcp%3Atools.read&state=client-state';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-token');
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-token');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-token');

    await app.close();
  });

  it('rejects Keycloak start return_to values with unsafe OAuth resource URLs without storing state', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const auditWriter = createAuditWriter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
      auditWriter,
    );
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fpine-connect%2Fcallback&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256&resource=https%3A%2F%2Fapi.example%2Fmcp%3Faccess_token%3Draw-token%23refresh_token%3Draw-refresh&scope=mcp%3Atools.read&state=client-state';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fpine-connect%2Fcallback&scope=mcp%3Atools.read&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-token');
    expect(response.body).not.toContain('raw-refresh');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-token');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-refresh');

    await app.close();
  });

  it('rejects Keycloak start return_to values with double-encoded unsafe OAuth resource URLs without storing state', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const auditWriter = createAuditWriter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
      auditWriter,
    );
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fpine-connect%2Fcallback&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256&resource=https%3A%2F%2Fapi.example%2Fmcp%253Faccess_token%253Draw-token&scope=mcp%3Atools.read&state=client-state';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fpine-connect%2Fcallback&scope=mcp%3Atools.read&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-token');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-token');

    await app.close();
  });

  it('redacts rejected nested OAuth resource token values from request logs', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fpine-connect%2Fcallback&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256&resource=https%3A%2F%2Fapi.example%2Fmcp%3Fsession_token_value%3Draw-token%23my_secret_param%3Draw-refresh&scope=mcp%3Atools.read&state=client-state';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).toContain('client_name=ChatGPT');
    expect(logs.output()).not.toContain('raw-token');
    expect(logs.output()).not.toContain('raw-refresh');

    await app.close();
  });

  it('redacts rejected return_to cookie and session values from request logs', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const returnTo = '/connectors?cookie=raw-cookie&session=raw-session-cookie';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-cookie');
    expect(logs.output()).not.toContain('raw-session-cookie');

    await app.close();
  });

  it('redacts rejected return_to collapsed sensitive key values from request logs', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const returnTo = '/connectors?clientsecretvalue=raw-collapsed-secret';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-collapsed-secret');

    await app.close();
  });

  it('redacts rejected return_to credential vocabulary values from request logs', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const returnTo =
      '/connectors?bearer=raw-bearer-token&jwt=raw-jwt-token&otpcodevalue=raw-otp-code';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-bearer-token');
    expect(logs.output()).not.toContain('raw-jwt-token');
    expect(logs.output()).not.toContain('raw-otp-code');

    await app.close();
  });

  it('redacts URL-like values beyond the request log sanitizer depth limit', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const deeplyNestedCallback =
      'https://callback.example/final?access_token=deep-raw-token&client_secret=deep-raw-secret';
    const nestedRedirectUri = `https://redirect.example/callback?continue_to=${encodeURIComponent(
      deeplyNestedCallback,
    )}`;
    const nestedResource = `https://api.example/mcp?redirect_uri=${encodeURIComponent(nestedRedirectUri)}`;
    const returnTo = `/oauth/authorize?response_type=code&client_id=pc_client_test&resource=${encodeURIComponent(
      nestedResource,
    )}&scope=mcp%3Atools.read&state=client-state`;

    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).toContain('client_name=ChatGPT');
    expect(logs.output()).not.toContain('deep-raw-token');
    expect(logs.output()).not.toContain('deep-raw-secret');

    await app.close();
  });

  it('accepts OAuth authorize return_to values with clean resource URLs and client state', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
    );
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fpine-connect%2Fcallback&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256&resource=https%3A%2F%2Fapi.example%2Fmcp&scope=mcp%3Atools.read&state=client-state';

    const authorizeResponse = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });
    const startResponse = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fpine-connect%2Fcallback&scope=mcp%3Atools.read&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(authorizeResponse.statusCode).toBe(302);
    expect(authorizeResponse.headers.location).toBe(
      `http://localhost:3000/auth/pine-connect?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    );
    expect(startResponse.statusCode).toBe(302);
    expect(keycloakAuthStateStore.save).toHaveBeenCalledWith(
      expect.objectContaining({
        returnTo: `http://127.0.0.1:4000${returnTo}`,
      }),
      localDevConfig.auth.stateTtlSeconds,
    );

    await app.close();
  });

  it('accepts OAuth authorize return_to values with clean redirect_uri resource and state', async () => {
    const app = await buildApp();
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&resource=http%3A%2F%2Flocalhost%3A4000%2Fmcp&scope=mcp%3Atools.read&state=client-state';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(
      `http://localhost:3000/auth/pine-connect?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    );

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with unsafe nested URL values safely', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const nestedUrl = 'https://evil.example/callback?code=raw-code&state=raw-state';
    const returnTo = `/connectors?next=${encodeURIComponent(nestedUrl)}`;
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-code');
    expect(response.body).not.toContain('raw-state');
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-code');
    expect(logs.output()).not.toContain('raw-state');

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with bare nested query navigation safely', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const returnTo = '/connectors?next=admin?code=raw-code&state=raw-state';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-code');
    expect(response.body).not.toContain('raw-state');
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-code');
    expect(logs.output()).not.toContain('raw-state');

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with bare nested navigation values', async () => {
    const app = await buildApp();

    for (const returnTo of ['/connectors?next=admin', '/connectors?next=admin/callback']) {
      const response = await app.inject({
        method: 'GET',
        url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
      });

      expect(response.statusCode).toBe(400);
      expect(response.headers.location).toBeUndefined();
      expect(response.json()).toEqual({
        error: 'invalid_authorize_request',
        message: 'Authorize request contains invalid parameters.',
      });
    }

    await app.close();
  });

  it('accepts pine-connect authorize return_to app paths with slash-bearing ordinary query values', async () => {
    const app = await buildApp();

    for (const returnTo of ['/connectors?view=admin/path', '/connectors?category=admin%5Cpath']) {
      const response = await app.inject({
        method: 'GET',
        url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
      });

      expect(response.statusCode).toBe(302);
      expect(response.headers.location).toBe(
        `http://localhost:3000/auth/pine-connect?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
      );
    }

    await app.close();
  });

  it('accepts pine-connect authorize return_to app paths with ordinary query values', async () => {
    const app = await buildApp();

    for (const returnTo of ['/connectors?view=list', '/connectors?category=food']) {
      const response = await app.inject({
        method: 'GET',
        url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
      });

      expect(response.statusCode).toBe(302);
      expect(response.headers.location).toBe(
        `http://localhost:3000/auth/pine-connect?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
      );
    }

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with dot-relative nested query navigation', async () => {
    const app = await buildApp();

    for (const nestedTarget of ['./admin?code=raw-code', '../admin?code=raw-code']) {
      const returnTo = `/connectors?next=${nestedTarget}`;
      const response = await app.inject({
        method: 'GET',
        url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
      });

      expect(response.statusCode).toBe(400);
      expect(response.headers.location).toBeUndefined();
      expect(response.json()).toEqual({
        error: 'invalid_authorize_request',
        message: 'Authorize request contains invalid parameters.',
      });
      expect(response.body).not.toContain('raw-code');
    }

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with percent-encoded nested URL values safely', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const nestedUrl = 'https://evil.example/callback?code=raw-code&state=raw-state';
    const returnTo = `/connectors?next=${encodeURIComponent(encodeURIComponent(nestedUrl))}`;
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-code');
    expect(response.body).not.toContain('raw-state');
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-code');
    expect(logs.output()).not.toContain('raw-state');

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with deep percent-encoded nested URL values safely', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const nestedUrl = 'https://evil.example/callback?code=raw-code&state=raw-state';
    const returnTo = `/connectors?next=${encodeRepeated(nestedUrl, 4)}`;
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-code');
    expect(response.body).not.toContain('raw-state');
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-code');
    expect(logs.output()).not.toContain('raw-state');

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with percent-encoded protocol-relative nested URL values', async () => {
    const app = await buildApp();
    const nestedUrl = '//evil.example/callback?code=raw-code&state=raw-state';
    const returnTo = `/connectors?next=${encodeURIComponent(encodeURIComponent(nestedUrl))}`;
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-code');
    expect(response.body).not.toContain('raw-state');

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with clean absolute nested URL values', async () => {
    const app = await buildApp();
    const returnTo = '/connectors?next=https%3A%2F%2Fevil.example%2Fcallback';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with clean path-relative nested URL values', async () => {
    const app = await buildApp();
    const returnTo = '/connectors?next=%2Fadmin';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with unsafe protocol-relative nested URL values safely', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const returnTo = '/connectors?next=//evil.example/callback?code=raw-code%26state=raw-state';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-code');
    expect(response.body).not.toContain('raw-state');
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-code');
    expect(logs.output()).not.toContain('raw-state');

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with clean protocol-relative nested URL values', async () => {
    const app = await buildApp();
    const returnTo = '/connectors?next=%2F%2Fevil.example%2Fcallback';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with nested code or state values safely', async () => {
    const auditWriter = createAuditWriter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      createKeycloakAuthStateStore(),
      auditWriter,
    );
    const returnTo = '/connectors?code=raw-code&state=raw-state';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-code');
    expect(response.body).not.toContain('raw-state');
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'auth.pine_connect_authorize_denied',
        actorUserId: null,
        targetType: 'auth_redirect',
        targetId: null,
        environment: 'local',
        decision: 'deny',
        reason: 'invalid_authorize_request',
        metadata: { reason: 'invalid_authorize_request' },
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-code');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-state');

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with cookie or session values safely', async () => {
    const auditWriter = createAuditWriter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      createKeycloakAuthStateStore(),
      auditWriter,
    );
    const returnTo = '/connectors?cookie=raw-cookie&session=raw-session-cookie';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-cookie');
    expect(response.body).not.toContain('raw-session-cookie');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-cookie');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-session-cookie');

    await app.close();
  });

  it('rejects pine-connect authorize return_to app paths with key or auth values safely', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const response = await app.inject({
      method: 'GET',
      url: '/auth/pine-connect/authorize?return_to=/connectors?private_key=raw-private-key&auth=raw-auth',
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-private-key');
    expect(response.body).not.toContain('raw-auth');
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-private-key');
    expect(logs.output()).not.toContain('raw-auth');

    await app.close();
  });

  it('rejects pine-connect authorize return_to values with fragments safely', async () => {
    const app = await buildApp();
    const response = await app.inject({
      method: 'GET',
      url: '/auth/pine-connect/authorize?return_to=%2Fconnectors%23access_token%3Draw-fragment-token',
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-fragment-token');

    await app.close();
  });

  it('rejects pine-connect authorize redirect_uri values with unsafe nested URL values safely', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const nestedUrl = 'https://evil.example/callback?access_token=raw-token#secret=raw-secret';
    const redirectUri = `https://chat.openai.com/aip/plugin?next=${encodeURIComponent(nestedUrl)}`;
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&redirect_uri=${encodeURIComponent(redirectUri)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-token');
    expect(response.body).not.toContain('raw-secret');
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-token');
    expect(logs.output()).not.toContain('raw-secret');

    await app.close();
  });

  it('rejects pine-connect authorize redirect_uri values with double-encoded unsafe query values safely', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const redirectUri = 'https://chat.openai.com/aip/plugin%3Fclient_secret%3Draw-secret';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&redirect_uri=${encodeURIComponent(redirectUri)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-secret');
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-secret');

    await app.close();
  });

  it('rejects pine-connect authorize redirect_uri values with clean nested URL values safely', async () => {
    const app = await buildApp();
    const redirectUri =
      'https://chat.openai.com/aip/plugin?next=https%3A%2F%2Fevil.example%2Fcallback';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&redirect_uri=${encodeURIComponent(redirectUri)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });

    await app.close();
  });

  it('rejects pine-connect authorize redirect_uri values with nested token or secret query keys safely', async () => {
    const app = await buildApp();
    const redirectUri =
      'https://chat.openai.com/aip/plugin?accessToken=raw-access-token&clientSecret=raw-client-secret';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&redirect_uri=${encodeURIComponent(redirectUri)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-access-token');
    expect(response.body).not.toContain('raw-client-secret');

    await app.close();
  });

  it('rejects pine-connect authorize redirect_uri values with private key query keys safely', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const redirectUri = 'https://chat.openai.com/aip/plugin?private_key=raw-private-key';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?redirect_uri=${encodeURIComponent(redirectUri)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-private-key');
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-private-key');

    await app.close();
  });

  it('stores Keycloak auth state before redirecting to Keycloak', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    const auditWriter = createAuditWriter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      keycloakAuthAdapter,
      keycloakAuthStateStore,
      auditWriter,
    );

    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools.read&return_to=%2Fconnectors',
    });

    expect(response.statusCode).toBe(302);
    const saveCall = keycloakAuthStateStore.save.mock.calls[0];
    if (!saveCall) {
      throw new Error('Expected Keycloak auth state to be saved.');
    }
    const [savedState, savedTtlSeconds] = saveCall;
    expect(savedState.mode).toBe('login');
    expect(savedState.environment).toBe('local');
    expect(savedState.redirectUri).toBe('http://127.0.0.1:4000/auth/keycloak/callback');
    expect(savedState.returnTo).toBe('http://localhost:3000/connectors');
    expect(savedState.aiClient).toMatchObject({
      clientName: 'ChatGPT',
      clientType: 'chatgpt',
      redirectUri: 'https://chat.openai.com/aip/plugin',
      requestedScopes: ['mcp:tools.read'],
    });
    expect(savedState.consumedAt).toBeNull();
    expect(savedTtlSeconds).toBe(localDevConfig.auth.stateTtlSeconds);
    expect(keycloakAuthAdapter.buildAuthorizationUrl).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'login', redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback' }),
    );
    const startAuditCall = auditWriter.write.mock.calls[0];
    if (!startAuditCall) {
      throw new Error('Expected Keycloak start audit event to be written.');
    }
    const [startAuditEvent] = startAuditCall;
    expect(startAuditEvent.eventType).toBe('auth.keycloak_start_created');
    expect(startAuditEvent.targetType).toBe('keycloak_auth_state');
    expect(startAuditEvent.targetId).toBe(savedState.stateHash);
    expect(startAuditEvent.decision).toBe('allow');
    expect(startAuditEvent.reason).toBe('keycloak_start_created');
    expect(startAuditEvent.metadata).toEqual({
      mode: 'login',
      hasAiClient: true,
      returnToPath: '/connectors',
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('opaque-code');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(localDevConfig.keycloak.clientSecret);

    await app.close();
  });

  it('passes prompt login to Keycloak start only for login mode', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    const auditWriter = createAuditWriter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      keycloakAuthAdapter,
      keycloakAuthStateStore,
      auditWriter,
    );

    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/start?mode=login&prompt=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools.read&return_to=%2Fconnectors',
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toContain('prompt=login');
    expect(keycloakAuthAdapter.buildAuthorizationUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'login',
        promptLogin: true,
      }),
    );
    const [startAuditEvent] = auditWriter.write.mock.calls[0] ?? [];
    expect(startAuditEvent?.metadata).toEqual({
      mode: 'login',
      hasAiClient: true,
      returnToPath: '/connectors',
      promptLogin: true,
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('signed-session-cookie-value');

    await app.close();
  });

  it('rejects prompt login for Keycloak registration start', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      keycloakAuthAdapter,
      keycloakAuthStateStore,
    );
    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/start?mode=register&prompt=login&return_to=%2Fconnectors',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(keycloakAuthAdapter.buildAuthorizationUrl).not.toHaveBeenCalled();

    await app.close();
  });

  it('rejects unsupported Keycloak start prompt values', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      keycloakAuthAdapter,
      keycloakAuthStateStore,
    );
    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/start?mode=login&prompt=consent&return_to=%2Fconnectors',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(keycloakAuthAdapter.buildAuthorizationUrl).not.toHaveBeenCalled();

    await app.close();
  });

  it('rejects Keycloak start unsafe scope values without storing state', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const auditWriter = createAuditWriter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
      auditWriter,
    );
    const unsafeScope = 'https://evil.example/callback?access_token=raw-scope-token';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=${encodeURIComponent(unsafeScope)}&return_to=%2Fconnectors`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-scope-token');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-scope-token');

    await app.close();
  });

  it('rejects Keycloak start return_to app paths with unsafe nested URL values without storing state', async () => {
    const logs = createLogCaptureStream();
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore,
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const nestedUrl = 'https://evil.example/callback?code=raw-code&state=raw-state';
    const returnTo = `/connectors?next=${encodeURIComponent(nestedUrl)}`;
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-code');
    expect(response.body).not.toContain('raw-state');
    expect(logs.output()).toContain('/auth/keycloak/start');
    expect(logs.output()).not.toContain('raw-code');
    expect(logs.output()).not.toContain('raw-state');

    await app.close();
  });

  it('rejects Keycloak start return_to app paths with exact auth keys without storing state', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
    );
    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/start?mode=login&return_to=/connectors?auth=raw-auth',
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-auth');

    await app.close();
  });

  it('rejects Keycloak start return_to app paths with http scheme-like nested values without storing state', async () => {
    const logs = createLogCaptureStream();
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore,
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/start?mode=login&return_to=/connectors?next=http:evil',
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('http:evil');
    expect(logs.output()).toContain('/auth/keycloak/start');
    expect(logs.output()).not.toContain('http:evil');

    await app.close();
  });

  it('rejects Keycloak start return_to app paths with custom scheme-like nested values without storing state', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
    );
    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/start?mode=login&return_to=/connectors?target=custom:evil',
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('custom:evil');

    await app.close();
  });

  it('rejects Keycloak start return_to app paths with malformed scheme-like nested values without storing state', async () => {
    const logs = createLogCaptureStream();
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore,
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const returnTo = '/connectors?continue=https%ZZ://evil.example/callback?code=raw-code';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-code');
    expect(logs.output()).toContain('/auth/keycloak/start');
    expect(logs.output()).not.toContain('raw-code');

    await app.close();
  });

  it('rejects Keycloak start return_to app paths with percent-encoded nested URL values without storing state', async () => {
    const logs = createLogCaptureStream();
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore,
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const nestedUrl = 'https://evil.example/callback?code=raw-code&state=raw-state';
    const returnTo = `/connectors?next=${encodeURIComponent(encodeURIComponent(nestedUrl))}`;
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-code');
    expect(response.body).not.toContain('raw-state');
    expect(logs.output()).toContain('/auth/keycloak/start');
    expect(logs.output()).not.toContain('raw-code');
    expect(logs.output()).not.toContain('raw-state');

    await app.close();
  });

  it('rejects Keycloak start return_to app paths with deep percent-encoded nested URL values without storing state', async () => {
    const logs = createLogCaptureStream();
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore,
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const nestedUrl = 'https://evil.example/callback?code=raw-code&state=raw-state';
    const returnTo = `/connectors?next=${encodeRepeated(nestedUrl, 5)}`;
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-code');
    expect(response.body).not.toContain('raw-state');
    expect(logs.output()).toContain('/auth/keycloak/start');
    expect(logs.output()).not.toContain('raw-code');
    expect(logs.output()).not.toContain('raw-state');

    await app.close();
  });

  it('rejects Keycloak start return_to app paths with clean nested URL values without storing state', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
    );
    const returnTo = '/connectors?continue=https%3A%2F%2Fevil.example%2Fcallback';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });

    await app.close();
  });

  it('rejects Keycloak start return_to app paths with bare nested navigation values without storing state', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
    );
    const returnTo = '/connectors?continue=admin/callback';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });

    await app.close();
  });

  it('stores Keycloak start return_to app paths with slash-bearing ordinary query values', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      keycloakAuthAdapter,
      keycloakAuthStateStore,
    );
    const returnTo = '/connectors?category=admin/path';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(302);
    const saveCall = keycloakAuthStateStore.save.mock.calls[0];
    if (!saveCall) {
      throw new Error('Expected Keycloak auth state to be saved.');
    }
    const [savedState] = saveCall;
    expect(savedState.returnTo).toBe('http://localhost:3000/connectors?category=admin/path');
    expect(keycloakAuthAdapter.buildAuthorizationUrl).toHaveBeenCalled();

    await app.close();
  });

  it('rejects Keycloak start return_to app paths with unsafe protocol-relative nested URL values without storing state', async () => {
    const logs = createLogCaptureStream();
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore,
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const returnTo = '/connectors?next=//evil.example/callback?code=raw-code%26state=raw-state';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-code');
    expect(response.body).not.toContain('raw-state');
    expect(logs.output()).toContain('/auth/keycloak/start');
    expect(logs.output()).not.toContain('raw-code');
    expect(logs.output()).not.toContain('raw-state');

    await app.close();
  });

  it('rejects Keycloak start return_to app paths with nested code or state values safely', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const auditWriter = createAuditWriter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
      auditWriter,
    );
    const returnTo = '/connectors?code=raw-code&state=raw-state';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-code');
    expect(response.body).not.toContain('raw-state');
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'auth.keycloak_start_denied',
        actorUserId: null,
        targetType: 'keycloak_auth_state',
        targetId: null,
        environment: 'local',
        decision: 'deny',
        reason: 'invalid_keycloak_start_request',
        metadata: { reason: 'invalid_keycloak_start_request' },
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-code');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-state');

    await app.close();
  });

  it('rejects Keycloak start return_to app paths with session cookie values without storing state', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
    );
    const returnTo = '/connectors?session_cookie=raw-session-cookie';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-session-cookie');

    await app.close();
  });

  it('rejects Keycloak start return_to app paths with private key values without storing state', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
    );
    const returnTo = '/connectors?private_key=raw-private-key';
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/start?mode=login&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(keycloakAuthStateStore.save).not.toHaveBeenCalled();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-private-key');

    await app.close();
  });

  it('rejects Keycloak start redirect_uri values with fragments safely', async () => {
    const app = await buildApp();
    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/start?mode=login&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin%23code%3Draw-fragment-code',
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-fragment-code');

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

  it('returns a safe error when Keycloak start state cannot be persisted', async () => {
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    keycloakAuthStateStore.save.mockRejectedValueOnce(new Error('redis-secret unavailable'));
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      keycloakAuthAdapter,
      keycloakAuthStateStore,
    );
    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/start?mode=login',
    });

    expect(response.statusCode).toBe(503);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'keycloak_start_failed',
      message: 'Keycloak sign-in could not be started. Please try again.',
    });
    expect(response.body).not.toContain('redis-secret');
    expect(keycloakAuthAdapter.buildAuthorizationUrl).not.toHaveBeenCalled();

    await app.close();
  });

  it('rejects unsafe Keycloak start return_to values with a safe error', async () => {
    const app = await buildApp();
    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/start?mode=login&return_to=https%3A%2F%2Fevil.example%2Fconnectors%3Fcode%3Dopaque-code',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_start_request',
      message: 'Keycloak start request contains invalid parameters.',
    });
    expect(response.body).not.toContain('opaque-code');

    await app.close();
  });

  it('completes Keycloak callback, creates a session, sets cookie, and redirects safely', async () => {
    const authService = createAuthService();
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    const state = 'callback-state';
    const stateHash = hashKeycloakAuthState(state);
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    keycloakAuthStateStore.consume.mockResolvedValueOnce({
      stateHash,
      mode: 'login',
      environment: 'local',
      redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
      returnTo: 'http://localhost:3000/connectors',
      aiClient: null,
      createdAt: new Date('2026-05-08T00:00:00.000Z'),
      expiresAt: new Date('2026-05-08T00:10:00.000Z'),
      consumedAt: new Date('2026-05-08T00:01:00.000Z'),
    });
    const app = await buildApp(localDevConfig, authService, keycloakAuthAdapter, keycloakAuthStateStore);

    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/callback?code=opaque-code&state=${state}&iss=http%3A%2F%2Flocalhost%3A8080%2Frealms%2Fpine-connect&session_state=keycloak-session`,
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe('http://localhost:3000/connectors');
    expect(response.cookies.some((cookie) => cookie.name === 'pine_connect_session')).toBe(true);
    expect(keycloakAuthAdapter.handleCallback).toHaveBeenCalledWith({
      code: 'opaque-code',
      state,
      expectedState: state,
      redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
      issuer: 'http://localhost:8080/realms/pine-connect',
      sessionState: 'keycloak-session',
    });
    const continueWithIdentityCall = authService.continueWithIdentity.mock.calls[0]?.[0] as
      | {
          readonly requestId: unknown;
          readonly environment: unknown;
          readonly reason: unknown;
          readonly identity: { readonly authProvider?: unknown };
        }
      | undefined;
    if (!continueWithIdentityCall) {
      throw new Error('Expected auth service identity continuation to be called.');
    }
    expect(typeof continueWithIdentityCall.requestId).toBe('string');
    expect(continueWithIdentityCall.environment).toBe('local');
    expect(continueWithIdentityCall.reason).toBe('identity_provider_auth');
    expect(continueWithIdentityCall.identity.authProvider).toBe('keycloak');
    expect(response.body).not.toContain('opaque-code');
    expect(response.body).not.toContain(state);

    await app.close();
  });

  it('returns a safe error when Keycloak callback is missing state', async () => {
    const app = await buildApp();
    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/callback?code=opaque-code',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_callback',
      message: 'Keycloak callback contains invalid parameters.',
    });
    expect(response.body).not.toContain('opaque-code');
    expect(response.body).not.toContain(localDevConfig.keycloak.clientSecret);

    await app.close();
  });

  it('redacts Keycloak callback code and state values from request logs while preserving the route path', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );

    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/callback?code=opaque-code&state=callback-state',
    });

    expect(response.statusCode).toBe(400);
    expect(logs.output()).toContain('/auth/keycloak/callback');
    expect(logs.output()).not.toContain('opaque-code');
    expect(logs.output()).not.toContain('callback-state');

    await app.close();
  });

  it('redacts rejected credential-shaped scope values from request logs while preserving safe scope values', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const unsafeScopes = [
      { scope: 'access_token=raw-scope-token', raw: 'raw-scope-token' },
      { scope: 'jwt=raw-jwt', raw: 'raw-jwt' },
      { scope: 'credential=raw-credential-value', raw: 'raw-credential-value' },
      { scope: 'client_assertion=raw-client-assertion', raw: 'raw-client-assertion' },
      { scope: 'otpcodevalue=raw-otp-code', raw: 'raw-otp-code' },
      { scope: 'resetcodevalue=raw-reset-code', raw: 'raw-reset-code' },
    ];
    const safeScopes = [
      'mcp:tools',
      'mcp:tools.read',
      'mcp:tools.call',
      'mcp:tools mcp:resources',
      'openid email profile',
    ];

    for (const { scope, raw } of unsafeScopes) {
      const encodedScope = encodeURIComponent(scope);
      const unsafeAuthorizeUrl =
        `/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256&resource=https%3A%2F%2Fapi.pineconnect.local%2Fmcp&scope=${encodedScope}&state=client-state`;
      const unsafePineConnectUrl =
        `/auth/pine-connect/authorize?client_name=ChatGPT&scope=${encodedScope}`;
      const unsafeKeycloakStartUrl =
        `/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=${encodedScope}&return_to=%2Fconnectors`;

      for (const url of [unsafeAuthorizeUrl, unsafePineConnectUrl, unsafeKeycloakStartUrl]) {
        const response = await app.inject({ method: 'GET', url });
        expect(response.statusCode).toBe(400);
        expect(response.body).not.toContain(raw);
      }
    }
    for (const scope of safeScopes) {
      const response = await app.inject({
        method: 'GET',
        url: `/auth/pine-connect/authorize?client_name=ChatGPT&scope=${encodeURIComponent(scope)}`,
      });
      expect(response.statusCode).toBe(302);
    }

    const logOutput = logs.output();
    expect(logOutput).toContain('/oauth/authorize');
    expect(logOutput).toContain('/auth/pine-connect/authorize');
    expect(logOutput).toContain('/auth/keycloak/start');
    for (const { scope, raw } of unsafeScopes) {
      expect(logOutput).not.toContain(scope);
      expect(logOutput).not.toContain(raw);
    }
    expect(loggedScopeValues(logOutput)).toEqual(expect.arrayContaining(safeScopes));

    await app.close();
  });

  it('redacts rejected nested return_to code and state values from request logs while preserving safe authorize context', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );

    const response = await app.inject({
      method: 'GET',
      url: '/auth/pine-connect/authorize?client_name=ChatGPT&return_to=%2Fconnectors%3Fcode%3Dnested-code%26state%3Dnested-state',
    });

    expect(response.statusCode).toBe(400);
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).toContain('client_name=ChatGPT');
    expect(logs.output()).not.toContain('nested-code');
    expect(logs.output()).not.toContain('nested-state');

    await app.close();
  });

  it('preserves pine-connect authorize return_to benign auth and key substrings', async () => {
    const app = await buildApp();
    const returnTo = '/connectors?author=goutham&auth_boundary=none&keyboard=qwerty';

    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(
      `http://localhost:3000/auth/pine-connect?return_to=${encodeURIComponent(returnTo)}`,
    );

    await app.close();
  });

  it('rejects pine-connect authorize redirect_uri key variants without leaking values', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );

    const response = await app.inject({
      method: 'GET',
      url: '/auth/pine-connect/authorize?redirect_uri=https://chat.openai.com/aip/plugin?key_id=raw-key-id',
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers.location).toBeUndefined();
    expect(response.json()).toEqual({
      error: 'invalid_authorize_request',
      message: 'Authorize request contains invalid parameters.',
    });
    expect(response.body).not.toContain('raw-key-id');
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-key-id');

    await app.close();
  });

  it('preserves safe OAuth authorize return_to fields with PKCE and opaque state', async () => {
    const app = await buildApp();
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&resource=https%3A%2F%2Fapi.pineconnect.local%2Fmcp&scope=mcp%3Atools.read&state=opaque-client-state&code_challenge=pkce-code-challenge&code_challenge_method=S256';

    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(
      `http://localhost:3000/auth/pine-connect?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    );

    await app.close();
  });

  it('redacts path-relative and malformed nested return_to values from request logs', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );

    const pathRelativeReturnTo = '/connectors?next=admin?code=raw-code';
    const malformedReturnTo = '/connectors?continue=https%ZZ://evil.example/callback?code=raw-code';

    const pathRelativeResponse = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(pathRelativeReturnTo)}`,
    });
    const malformedResponse = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(malformedReturnTo)}`,
    });

    expect(pathRelativeResponse.statusCode).toBe(400);
    expect(malformedResponse.statusCode).toBe(400);
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).not.toContain('raw-code');

    await app.close();
  });

  it('redacts double-encoded nested return_to code and state values from request logs', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const nestedUrl = 'https://evil.example/callback?code=raw-code&state=raw-state';
    const returnTo = `/connectors?next=${encodeURIComponent(encodeURIComponent(nestedUrl))}`;

    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).toContain('client_name=ChatGPT');
    expect(logs.output()).not.toContain('raw-code');
    expect(logs.output()).not.toContain('raw-state');

    await app.close();
  });

  it('redacts deep percent-encoded nested return_to auth values from request logs', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );
    const nestedUrl =
      'https://evil.example/callback?access_token=raw-token&client_secret=raw-secret';
    const returnTo = `/connectors?next=${encodeRepeated(nestedUrl, 4)}`;

    const response = await app.inject({
      method: 'GET',
      url: `/auth/pine-connect/authorize?client_name=ChatGPT&return_to=${encodeURIComponent(returnTo)}`,
    });

    expect(response.statusCode).toBe(400);
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).toContain('client_name=ChatGPT');
    expect(logs.output()).toContain('[REDACTED]');
    expect(logs.output()).not.toContain('raw-token');
    expect(logs.output()).not.toContain('raw-secret');

    await app.close();
  });

  it('redacts rejected nested redirect_uri token and secret variants from request logs while preserving safe start context', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );

    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/start?mode=login&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin%3FaccessToken%3Draw-access%26clientSecret%3Draw-secret&return_to=%2Foauth%2Fauthorize%3Fresponse_type%3Dcode%26client_id%3Dpc_client_test%26state%3Draw-state',
    });

    expect(response.statusCode).toBe(400);
    expect(logs.output()).toContain('/auth/keycloak/start');
    expect(logs.output()).toContain('mode=login');
    expect(logs.output()).toContain('client_id%3Dpc_client_test');
    expect(logs.output()).not.toContain('raw-access');
    expect(logs.output()).not.toContain('raw-secret');
    expect(logs.output()).not.toContain('raw-state');

    await app.close();
  });

  it('redacts rejected nested return_to token and secret fragment keys from request logs', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );

    const response = await app.inject({
      method: 'GET',
      url: '/auth/pine-connect/authorize?client_name=ChatGPT&return_to=%2Fconnectors%3Fsession_token_value%3Dsession-token-value%26client_secret%3Dsecret-value',
    });

    expect(response.statusCode).toBe(400);
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).toContain('client_name=ChatGPT');
    expect(logs.output()).not.toContain('session-token-value');
    expect(logs.output()).not.toContain('secret-value');

    await app.close();
  });

  it('strips raw fragment values from request logs', async () => {
    const logs = createLogCaptureStream();
    const app = await (buildApiApp as BuildApiAppWithAuthOverrides)(
      createApiTestConfig({ logging: { enabled: true, level: 'info' } }),
      {
        loggerStream: logs.stream,
        serviceFactory: () => ({
          authService: createAuthService(),
          registryRepository: createRegistryRepository(),
          deepLinkService: createDeepLinkService(),
          auditWriter: createAuditWriter(),
          mcpOAuthService: createMcpOAuthService(),
          keycloakAuthStateStore: createKeycloakAuthStateStore(),
        }),
        keycloakAuthAdapter: createKeycloakAuthAdapter(),
      },
    );

    const nestedResponse = await app.inject({
      method: 'GET',
      url: '/auth/pine-connect/authorize?client_name=ChatGPT&return_to=%2Fconnectors%23access_token%3Draw-fragment-token',
    });
    const topLevelResponse = await app.inject({
      method: 'GET',
      url: '/auth/session#raw-top-level-fragment',
    });

    expect(nestedResponse.statusCode).toBe(400);
    expect(topLevelResponse.statusCode).toBe(200);
    expect(logs.output()).toContain('/auth/pine-connect/authorize');
    expect(logs.output()).toContain('/auth/session');
    expect(logs.output()).not.toContain('raw-fragment-token');
    expect(logs.output()).not.toContain('raw-top-level-fragment');

    await app.close();
  });

  it('preserves malformed Keycloak callback response mapping when denied audit writing fails', async () => {
    const auditWriter = createAuditWriter();
    auditWriter.write.mockRejectedValueOnce(new Error('audit unavailable opaque-code callback-state'));
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      createKeycloakAuthStateStore(),
      auditWriter,
    );

    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/callback?code=opaque-code',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_callback',
      message: 'Keycloak callback contains invalid parameters.',
    });
    expect(response.body).not.toContain('opaque-code');
    expect(response.body).not.toContain('callback-state');

    await app.close();
  });

  it('preserves consumed Keycloak state response mapping when denied audit writing fails', async () => {
    const auditWriter = createAuditWriter();
    auditWriter.write.mockRejectedValueOnce(new Error('audit unavailable opaque-code callback-state'));
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      createKeycloakAuthStateStore(),
      auditWriter,
    );

    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/callback?code=opaque-code&state=callback-state',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_callback',
      message: 'Keycloak callback contains invalid parameters.',
    });
    expect(response.body).not.toContain('opaque-code');
    expect(response.body).not.toContain('callback-state');

    await app.close();
  });

  it('preserves Keycloak exchange failure response mapping when denied audit writing fails', async () => {
    const auditWriter = createAuditWriter();
    auditWriter.write.mockRejectedValueOnce(new Error('audit unavailable opaque-code callback-state'));
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    keycloakAuthAdapter.handleCallback.mockRejectedValueOnce(new Error('keycloak unavailable opaque-code'));
    const state = 'callback-state';
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    keycloakAuthStateStore.consume.mockResolvedValueOnce(createStoredKeycloakAuthState(state));
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      keycloakAuthAdapter,
      keycloakAuthStateStore,
      auditWriter,
    );

    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/callback?code=opaque-code&state=${state}`,
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'keycloak_callback_failed',
      message: 'Keycloak sign-in could not be completed. Please try again.',
    });
    expect(response.body).not.toContain('opaque-code');
    expect(response.body).not.toContain('callback-state');

    await app.close();
  });

  it('preserves disabled Keycloak user response mapping when denied audit writing fails', async () => {
    const auditWriter = createAuditWriter();
    auditWriter.write.mockRejectedValueOnce(new Error('audit unavailable opaque-code callback-state'));
    const authService = createAuthService();
    authService.continueWithIdentity.mockRejectedValueOnce(new Error('Invalid Pine Connect session'));
    const state = 'callback-state';
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    keycloakAuthStateStore.consume.mockResolvedValueOnce(createStoredKeycloakAuthState(state));
    const app = await buildApp(
      localDevConfig,
      authService,
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
      auditWriter,
    );

    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/callback?code=opaque-code&state=${state}`,
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'keycloak_user_disabled',
      message: 'This Pine Connect user is disabled.',
    });
    expect(response.body).not.toContain('opaque-code');
    expect(response.body).not.toContain('callback-state');

    await app.close();
  });

  it('returns a safe error when Keycloak callback state is invalid or expired', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    const auditWriter = createAuditWriter();
    const app = await buildApp(
      localDevConfig,
      createAuthService(),
      createKeycloakAuthAdapter(),
      keycloakAuthStateStore,
      auditWriter,
    );
    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/callback?code=opaque-code&state=callback-state',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_keycloak_callback',
      message: 'Keycloak callback contains invalid parameters.',
    });
    expect(response.body).not.toContain('opaque-code');
    expect(response.body).not.toContain('callback-state');
    expect(response.body).not.toContain(localDevConfig.keycloak.clientSecret);
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'auth.keycloak_callback_denied',
        targetId: hashKeycloakAuthState('callback-state'),
        decision: 'deny',
        reason: 'invalid_or_expired_state',
        metadata: {
          reason: 'invalid_or_expired_state',
          stateHash: hashKeycloakAuthState('callback-state'),
        },
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('callback-state');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('opaque-code');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(localDevConfig.keycloak.clientSecret);

    await app.close();
  });

  it('returns a safe error when Keycloak callback exchange fails', async () => {
    const keycloakAuthAdapter = createKeycloakAuthAdapter();
    keycloakAuthAdapter.handleCallback.mockRejectedValueOnce(new Error('keycloak secret leaked opaque-code'));
    const state = 'callback-state';
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    keycloakAuthStateStore.consume.mockResolvedValueOnce({
      stateHash: hashKeycloakAuthState(state),
      mode: 'login',
      environment: 'local',
      redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
      returnTo: 'http://localhost:3000/connectors',
      aiClient: null,
      createdAt: new Date('2026-05-08T00:00:00.000Z'),
      expiresAt: new Date('2026-05-08T00:10:00.000Z'),
      consumedAt: new Date('2026-05-08T00:01:00.000Z'),
    });
    const app = await buildApp(localDevConfig, createAuthService(), keycloakAuthAdapter, keycloakAuthStateStore);
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/callback?code=opaque-code&state=${state}`,
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'keycloak_callback_failed',
      message: 'Keycloak sign-in could not be completed. Please try again.',
    });
    expect(response.body).not.toContain('opaque-code');
    expect(response.body).not.toContain('callback-state');
    expect(response.body).not.toContain(localDevConfig.keycloak.clientSecret);

    await app.close();
  });

  it('returns a safe disabled-user error when identity continuation rejects the user', async () => {
    const authService = createAuthService();
    authService.continueWithIdentity.mockRejectedValueOnce(new Error('Invalid Pine Connect session'));
    const state = 'callback-state';
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    keycloakAuthStateStore.consume.mockResolvedValueOnce({
      stateHash: hashKeycloakAuthState(state),
      mode: 'login',
      environment: 'local',
      redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
      returnTo: 'http://localhost:3000/connectors',
      aiClient: null,
      createdAt: new Date('2026-05-08T00:00:00.000Z'),
      expiresAt: new Date('2026-05-08T00:10:00.000Z'),
      consumedAt: new Date('2026-05-08T00:01:00.000Z'),
    });
    const app = await buildApp(localDevConfig, authService, createKeycloakAuthAdapter(), keycloakAuthStateStore);
    const response = await app.inject({
      method: 'GET',
      url: `/auth/keycloak/callback?code=opaque-code&state=${state}`,
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'keycloak_user_disabled',
      message: 'This Pine Connect user is disabled.',
    });
    expect(response.body).not.toContain('opaque-code');
    expect(response.body).not.toContain('callback-state');
    expect(response.body).not.toContain(localDevConfig.keycloak.clientSecret);

    await app.close();
  });

  it('returns a safe error when Keycloak state consumption fails operationally', async () => {
    const keycloakAuthStateStore = createKeycloakAuthStateStore();
    keycloakAuthStateStore.consume.mockRejectedValueOnce(new Error('redis unavailable callback-state'));
    const app = await buildApp(localDevConfig, createAuthService(), createKeycloakAuthAdapter(), keycloakAuthStateStore);
    const response = await app.inject({
      method: 'GET',
      url: '/auth/keycloak/callback?code=opaque-code&state=callback-state',
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'keycloak_callback_failed',
      message: 'Keycloak sign-in could not be completed. Please try again.',
    });
    expect(response.body).not.toContain('opaque-code');
    expect(response.body).not.toContain('callback-state');
    expect(response.body).not.toContain(localDevConfig.keycloak.clientSecret);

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

  it('redirects form-encoded local dev continuation to a safe returnTo while preserving AI-client metadata', async () => {
    const authService = createAuthService();
    const app = await buildApp(localDevConfig, authService);
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools&state=client-state-value';
    const response = await app.inject({
      method: 'POST',
      url: '/auth/dev/continue',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
      },
      payload: new URLSearchParams({
        clientName: 'ChatGPT',
        clientType: 'chatgpt',
        redirectUri: 'https://chat.openai.com/aip/plugin',
        requestedScopes: 'mcp:tools',
        returnTo,
      }).toString(),
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(`http://127.0.0.1:4000${returnTo}`);
    expect(authService.continueAsLocalUser).toHaveBeenCalledWith(
      expect.objectContaining({
        environment: 'local',
        aiClient: {
          clientName: 'ChatGPT',
          clientType: 'chatgpt',
          externalClientId: null,
          redirectUri: 'https://chat.openai.com/aip/plugin',
          requestedScopes: ['mcp:tools'],
        },
      }),
    );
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

describe('OpenIdClientKeycloakAuthAdapter', () => {
  it('builds the Keycloak end-session URL from the configured issuer path', async () => {
    const adapter = new OpenIdClientKeycloakAuthAdapter(
      createApiTestConfig({
        keycloak: {
          issuerUrl: 'http://localhost:8080/auth/realms/custom-realm',
          clientId: 'custom-client',
        },
      }),
    );

    await expect(adapter.buildEndSessionUrl({ postLogoutRedirectUri: 'http://localhost:3000/connectors' })).resolves.toBe(
      'http://localhost:8080/auth/realms/custom-realm/protocol/openid-connect/logout?client_id=custom-client&post_logout_redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fconnectors',
    );
  });
});
