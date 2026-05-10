import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type {
  ApiAuthService,
  ApiAuthServiceFactoryResult,
  ApiLegacyAuthService,
} from '../auth/auth-service-factory.js';
import { createApiServiceFactory, type ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const routerMocks = vi.hoisted(() => {
  const runtimePolicyService = { decide: vi.fn() };
  const providerClient = { callTool: vi.fn() };
  const runtimeRouterService = { callExternalTool: vi.fn() };

  return {
    runtimePolicyService,
    providerClient,
    runtimeRouterService,
    RuntimePolicyService: vi.fn(function RuntimePolicyServiceMock() {
      return runtimePolicyService;
    }),
    HttpJsonRpcProviderMcpClient: vi.fn(function HttpJsonRpcProviderMcpClientMock() {
      return providerClient;
    }),
    RuntimeRouterService: vi.fn(function RuntimeRouterServiceMock() {
      return runtimeRouterService;
    }),
  };
});

const providerTokenRefreshMocks = vi.hoisted(() => {
  const providerTokenResolver = { resolveProviderToken: vi.fn() };

  return {
    providerTokenResolver,
    ProviderTokenRefreshService: vi.fn(function ProviderTokenRefreshServiceMock(_options: unknown) {
      return providerTokenResolver;
    }),
  };
});

vi.mock('@pine-connect/router', () => ({
  RuntimePolicyService: routerMocks.RuntimePolicyService,
  HttpJsonRpcProviderMcpClient: routerMocks.HttpJsonRpcProviderMcpClient,
  RuntimeRouterService: routerMocks.RuntimeRouterService,
}));

vi.mock('../provider-oauth/provider-token-refresh-service.js', () => ({
  ProviderTokenRefreshService: providerTokenRefreshMocks.ProviderTokenRefreshService,
}));

const config = createApiTestConfig();

const legacyAuthServiceFactoryResult: ApiAuthServiceFactoryResult = {
  authService: {
    continueAsLocalUser: vi.fn(),
    resolveSession: vi.fn(),
    logout: vi.fn(),
  },
};

void legacyAuthServiceFactoryResult;

beforeEach(() => {
  vi.clearAllMocks();
});

function firstMockCallArgument(mock: {
  readonly mock: { readonly calls: readonly (readonly unknown[])[] };
}): unknown {
  return mock.mock.calls[0]?.[0];
}

function createAuthService(): ApiAuthService {
  return {
    continueAsLocalUser: vi.fn(),
    continueWithIdentity: vi.fn(),
    resolveSession: vi.fn(),
    logout: vi.fn(),
  };
}

function createRegistryRepository(): ApiServiceBundle['registryRepository'] {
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
    recordDiscoveredMcpTools: vi.fn(),
    listAdminMcpTools: vi.fn(),
    updateAdminMcpTool: vi.fn(),
    updateAdminMcpToolStatus: vi.fn(),
    createAdminMcpEndpoint: vi.fn(),
    updateAdminMcpEndpoint: vi.fn(),
    updateAdminMcpEndpointStatus: vi.fn(),
  };
}

function createDeepLinkService(): ApiServiceBundle['deepLinkService'] {
  return {
    create: vi.fn(),
    consume: vi.fn(),
  };
}

function createKeycloakAuthStateStore(): ApiServiceBundle['keycloakAuthStateStore'] {
  return {
    save: vi.fn(),
    consume: vi.fn(),
  };
}

function createAuditWriter(): ApiServiceBundle['auditWriter'] {
  return {
    write: vi.fn(() => Promise.resolve()),
  };
}

function createMcpOAuthService(): ApiServiceBundle['mcpOAuthService'] {
  return {
    registerClient: vi.fn(),
    createAuthorizationCode: vi.fn(),
    exchangeAuthorizationCode: vi.fn(),
    verifyAccessToken: vi.fn(),
  };
}

function createConnectionService(): ApiServiceBundle['connectionService'] {
  return {
    getConnectionStatus: vi.fn(),
    completeLocalConnection: vi.fn(),
    completeOAuthConnection: vi.fn(),
    disconnect: vi.fn(),
  };
}

function createPermissionService(): ApiServiceBundle['permissionService'] {
  return {
    listToolPermissions: vi.fn(),
    setToolPermission: vi.fn(),
    revokeToolPermission: vi.fn(),
  };
}

function createVaultTokenService(): ApiServiceBundle['vaultTokenService'] {
  return {
    storeToken: vi.fn(),
    readAccessToken: vi.fn(),
    revokeTokensForConnection: vi.fn(),
  };
}

function createRuntimeRouterService(): ApiServiceBundle['runtimeRouterService'] {
  return {
    listExternalTools: vi.fn(() => Promise.resolve([])),
    callExternalTool: vi.fn(),
  };
}

function createProviderOAuthService(): ApiServiceBundle['providerOAuthService'] {
  return {
    start: vi.fn(),
    completeCallback: vi.fn(),
  };
}

function createProviderMcpClient(): ApiServiceBundle['providerMcpClient'] {
  return {
    callTool: vi.fn(),
    listTools: vi.fn(),
  };
}

function createCompleteServiceBundle(overrides: Partial<ApiServiceBundle> = {}): ApiServiceBundle {
  return {
    authService: createAuthService(),
    registryRepository: createRegistryRepository(),
    deepLinkService: createDeepLinkService(),
    keycloakAuthStateStore: createKeycloakAuthStateStore(),
    auditWriter: createAuditWriter(),
    mcpOAuthService: createMcpOAuthService(),
    connectionService: createConnectionService(),
    permissionService: createPermissionService(),
    vaultTokenService: createVaultTokenService(),
    runtimeRouterService: createRuntimeRouterService(),
    providerOAuthService: createProviderOAuthService(),
    providerMcpClient: createProviderMcpClient(),
    ...overrides,
  };
}

describe('createApiServiceFactory runtime router wiring', () => {
  it('creates a Redis-backed Keycloak auth state store in the service bundle', async () => {
    const factory = createApiServiceFactory(createApiTestConfig());
    const services = await factory();

    const store = services.keycloakAuthStateStore;
    expect(store).toBeDefined();
    if (!store) {
      throw new Error('Expected createApiServiceFactory to construct keycloakAuthStateStore.');
    }
    expect(typeof store.save).toBe('function');
    expect(typeof store.consume).toBe('function');

    await services.close?.();
  });

  it('constructs the runtime router services with provider policy and call options', async () => {
    const factoryConfig = createApiTestConfig({
      provider: {
        allowNoAuthMcp: false,
        callTimeoutMs: 12_345,
        callMaxRetries: 7,
      },
    });

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      if (bundle.runtimeRouterService === undefined) {
        throw new Error('Expected createApiServiceFactory to construct runtimeRouterService.');
      }

      expect(typeof bundle.runtimeRouterService.listExternalTools).toBe('function');
      expect(typeof bundle.runtimeRouterService.callExternalTool).toBe('function');
      expect(routerMocks.RuntimePolicyService).toHaveBeenCalledWith(
        expect.objectContaining({
          config: {
            environment: factoryConfig.environment,
            allowNoAuthMcp: false,
          },
        }),
      );
      expect(routerMocks.HttpJsonRpcProviderMcpClient).toHaveBeenCalledWith({
        timeoutMs: 12_345,
        maxRetries: 7,
      });
      expect(routerMocks.RuntimeRouterService).toHaveBeenCalledWith(
        expect.objectContaining({
          environment: factoryConfig.environment,
          runtimePolicyService: routerMocks.runtimePolicyService,
          providerClient: routerMocks.providerClient,
        }),
      );
      const routerOptions = firstMockCallArgument(routerMocks.RuntimeRouterService) as
        | {
            readonly providerTokenResolver?: {
              readonly resolveProviderToken?: unknown;
            };
          }
        | undefined;
      expect(typeof routerOptions?.providerTokenResolver?.resolveProviderToken).toBe('function');

      const refreshOptions = firstMockCallArgument(
        providerTokenRefreshMocks.ProviderTokenRefreshService,
      ) as
        | {
            readonly config?: typeof factoryConfig;
            readonly configResolver?: { readonly resolve?: unknown };
            readonly oauthClient?: {
              readonly exchangeCode?: unknown;
              readonly refreshToken?: unknown;
            };
            readonly vaultTokenService?: {
              readonly storeToken?: unknown;
              readonly readAccessToken?: unknown;
              readonly readRefreshToken?: unknown;
            };
            readonly connectionService?: {
              readonly markReconnectRequired?: unknown;
              readonly updateConnectionAfterRefresh?: unknown;
            };
            readonly auditWriter?: { readonly write?: unknown };
            readonly now?: unknown;
          }
        | undefined;
      expect(refreshOptions?.config).toBe(factoryConfig);
      expect(typeof refreshOptions?.configResolver?.resolve).toBe('function');
      expect(typeof refreshOptions?.oauthClient?.exchangeCode).toBe('function');
      expect(typeof refreshOptions?.oauthClient?.refreshToken).toBe('function');
      expect(typeof refreshOptions?.vaultTokenService?.storeToken).toBe('function');
      expect(typeof refreshOptions?.vaultTokenService?.readAccessToken).toBe('function');
      expect(typeof refreshOptions?.vaultTokenService?.readRefreshToken).toBe('function');
      expect(typeof refreshOptions?.connectionService?.markReconnectRequired).toBe('function');
      expect(typeof refreshOptions?.connectionService?.updateConnectionAfterRefresh).toBe(
        'function',
      );
      expect(typeof refreshOptions?.auditWriter?.write).toBe('function');
      expect(typeof refreshOptions?.now).toBe('function');
      expect(refreshOptions?.config?.urls.appBaseUrl).toBe(factoryConfig.urls.appBaseUrl);
      expect(routerOptions?.providerTokenResolver).toBe(
        providerTokenRefreshMocks.providerTokenResolver,
      );
    } finally {
      await bundle.close?.();
    }
  });
});

describe('buildApiApp service bundle wiring', () => {
  it('supports deprecated auth-only service factory overrides', async () => {
    const localUserResult: Awaited<ReturnType<ApiAuthService['continueAsLocalUser']>> = {
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'local-user@pineconnect.local',
        displayName: 'Local Test User',
        roles: ['end_user'],
        authProvider: 'dev',
        authSubject: 'local-test-user',
        status: 'active',
      },
      session: {
        id: '22222222-2222-4222-8222-222222222222',
        userId: '11111111-1111-4111-8111-111111111111',
        sessionBinding: 'sha256:stored-only',
        roles: ['end_user'],
        createdAt: new Date('2026-05-06T00:00:00.000Z'),
        expiresAt: new Date('2026-05-06T01:00:00.000Z'),
        revokedAt: null,
      },
      aiClientConnection: null,
      sessionCookieValue: 'signed-session-cookie-value',
    };
    const continueAsLocalUser = vi.fn(() => Promise.resolve(localUserResult));
    const authService: ApiLegacyAuthService = {
      continueAsLocalUser,
      resolveSession: vi.fn(),
      logout: vi.fn(),
    };
    const app = await buildApiApp(config, {
      authServiceFactory: () => authService,
    });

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

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      authenticated: true,
      user: { email: 'local-user@pineconnect.local' },
    });
    expect(continueAsLocalUser).toHaveBeenCalledOnce();

    await app.close();
  });

  it('closes deprecated auth-only service bundle resources when the app closes', async () => {
    const close = vi.fn(() => Promise.resolve());
    const app = await buildApiApp(config, {
      authServiceFactory: () => ({
        authService: createAuthService(),
        close,
      }),
    });

    await app.close();

    expect(close).toHaveBeenCalledOnce();
  });

  it('closes shared API service resources when the app closes', async () => {
    const close = vi.fn(() => Promise.resolve());
    const app = await buildApiApp(config, {
      serviceFactory: () => ({
        authService: createAuthService(),
        registryRepository: createRegistryRepository(),
        deepLinkService: createDeepLinkService(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
        close,
      }),
    });

    await app.close();

    expect(close).toHaveBeenCalledOnce();
  });

  it.each([
    ['null result', null],
    [
      'missing auth service',
      {
        registryRepository: createRegistryRepository(),
        deepLinkService: createDeepLinkService(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'invalid auth service',
      {
        authService: { continueAsLocalUser: vi.fn() },
        registryRepository: createRegistryRepository(),
        deepLinkService: createDeepLinkService(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'complete bundle missing continueWithIdentity',
      createCompleteServiceBundle({
        authService: {
          continueAsLocalUser: vi.fn(),
          resolveSession: vi.fn(),
          logout: vi.fn(),
        } as unknown as ApiServiceBundle['authService'],
      }),
    ],
    [
      'complete bundle with non-function continueWithIdentity',
      createCompleteServiceBundle({
        authService: {
          continueAsLocalUser: vi.fn(),
          continueWithIdentity: 'not-a-function',
          resolveSession: vi.fn(),
          logout: vi.fn(),
        } as unknown as ApiServiceBundle['authService'],
      }),
    ],
    [
      'null registry repository',
      {
        authService: createAuthService(),
        registryRepository: null,
        deepLinkService: createDeepLinkService(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'invalid registry repository',
      {
        authService: createAuthService(),
        registryRepository: { upsertCategory: vi.fn() } as unknown as ApiServiceBundle['registryRepository'],
        deepLinkService: createDeepLinkService(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'missing deep-link service',
      {
        authService: createAuthService(),
        registryRepository: createRegistryRepository(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'invalid keycloak auth state store',
      createCompleteServiceBundle({
        keycloakAuthStateStore: {
          save: 'not-a-function',
          consume: vi.fn(),
        } as unknown as ApiServiceBundle['keycloakAuthStateStore'],
      }),
    ],
    [
      'invalid audit writer',
      {
        authService: createAuthService(),
        registryRepository: createRegistryRepository(),
        deepLinkService: createDeepLinkService(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: {},
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'invalid MCP OAuth service',
      {
        authService: createAuthService(),
        registryRepository: createRegistryRepository(),
        deepLinkService: createDeepLinkService(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: { registerClient: vi.fn() },
      },
    ],
    [
      'invalid runtime router service',
      createCompleteServiceBundle({
        runtimeRouterService: {
          listExternalTools: vi.fn(),
        } as unknown as ApiServiceBundle['runtimeRouterService'],
      }),
    ],
    [
      'vault token service missing readAccessToken',
      createCompleteServiceBundle({
        vaultTokenService: {
          storeToken: vi.fn(),
          revokeTokensForConnection: vi.fn(),
        } as unknown as ApiServiceBundle['vaultTokenService'],
      }),
    ],
    [
      'vault token service missing revokeTokensForConnection',
      createCompleteServiceBundle({
        vaultTokenService: {
          storeToken: vi.fn(),
          readAccessToken: vi.fn(),
        } as unknown as ApiServiceBundle['vaultTokenService'],
      }),
    ],
    [
      'vault token service missing runtime token methods',
      createCompleteServiceBundle({
        vaultTokenService: {
          storeToken: vi.fn(),
        } as unknown as ApiServiceBundle['vaultTokenService'],
      }),
    ],
  ])('rejects invalid shared service factory output: %s', async (_name, serviceBundle) => {
    await expect(
      buildApiApp(config, {
        serviceFactory: () => serviceBundle as ApiServiceBundle,
      }),
    ).rejects.toThrow('Pine Connect API service factory returned an invalid service bundle.');
  });

  it.each([
    ['null result', null],
    ['unrelated object', {}],
    ['null auth service bundle', { authService: null }],
    ['missing auth method', { authService: { continueAsLocalUser: vi.fn() } }],
  ])('rejects invalid deprecated auth service factory output: %s', async (_name, authResult) => {
    await expect(
      buildApiApp(config, {
        authServiceFactory: () => authResult as ApiAuthService,
      }),
    ).rejects.toThrow('Pine Connect API auth service factory returned an invalid auth service.');
  });
});
