import type { PineConfig } from '@pine-connect/config';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type {
  ApiAuthService,
  ApiAuthServiceFactoryResult,
} from '../auth/auth-service-factory.js';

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
} as const satisfies PineConfig;

const legacyAuthServiceFactoryResult: ApiAuthServiceFactoryResult = {
  authService: {
    continueAsLocalUser: vi.fn(),
    resolveSession: vi.fn(),
    logout: vi.fn(),
  },
};

void legacyAuthServiceFactoryResult;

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

  it('closes shared API service resources when the app closes', async () => {
    const close = vi.fn(() => Promise.resolve());
    const app = await buildApiApp(config, {
      serviceFactory: () => ({
        authService: {
          continueAsLocalUser: vi.fn(),
          resolveSession: vi.fn(),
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
          listMcpServerCatalog: vi.fn(),
        },
        close,
      }),
    });

    await app.close();

    expect(close).toHaveBeenCalledOnce();
  });
});
