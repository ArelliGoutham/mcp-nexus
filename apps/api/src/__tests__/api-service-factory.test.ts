import type { PineConfig } from '@pine-connect/config';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type {
  ApiAuthService,
  ApiAuthServiceFactoryResult,
} from '../auth/auth-service-factory.js';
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

const legacyAuthServiceFactoryResult: ApiAuthServiceFactoryResult = {
  authService: {
    continueAsLocalUser: vi.fn(),
    resolveSession: vi.fn(),
    logout: vi.fn(),
  },
};

void legacyAuthServiceFactoryResult;

function createAuthService(): ApiAuthService {
  return {
    continueAsLocalUser: vi.fn(),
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
    listProviderServers: vi.fn(),
    getMcpServerWithTools: vi.fn(),
    listMcpServerCatalog: vi.fn(),
  };
}

function createDeepLinkService(): ApiServiceBundle['deepLinkService'] {
  return {
    create: vi.fn(),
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
    const authService: ApiAuthService = {
      ...createAuthService(),
      continueAsLocalUser,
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
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'null registry repository',
      {
        authService: createAuthService(),
        registryRepository: null,
        deepLinkService: createDeepLinkService(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'invalid registry repository',
      {
        authService: createAuthService(),
        registryRepository: { upsertCategory: vi.fn() },
        deepLinkService: createDeepLinkService(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'missing deep-link service',
      {
        authService: createAuthService(),
        registryRepository: createRegistryRepository(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'invalid audit writer',
      {
        authService: createAuthService(),
        registryRepository: createRegistryRepository(),
        deepLinkService: createDeepLinkService(),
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
        auditWriter: createAuditWriter(),
        mcpOAuthService: { registerClient: vi.fn() },
      },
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
