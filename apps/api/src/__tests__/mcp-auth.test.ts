import type { PineSessionWithUser, ResolveSessionInput } from '@pine-connect/auth';
import type { PineConfig } from '@pine-connect/config';
import { describe, expect, it, vi } from 'vitest';
import { resolveMcpCurrentUser } from '../mcp/mcp-auth.js';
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

const devConfig = {
  ...config,
  environment: 'dev',
} as const satisfies PineConfig;

const authService = {
  resolveSession: vi.fn((input: ResolveSessionInput): Promise<PineSessionWithUser> => {
    const { sessionCookieValue } = input;
    if (sessionCookieValue !== 'signed-session-cookie-value') {
      throw new Error('Invalid Pine Connect session');
    }

    return Promise.resolve({
      id: '22222222-2222-4222-8222-222222222222',
      userId: '11111111-1111-4111-8111-111111111111',
      sessionBinding: 'sha256:stored-only',
      roles: ['end_user'],
      createdAt: new Date('2026-05-06T00:00:00.000Z'),
      expiresAt: new Date('2026-05-06T01:00:00.000Z'),
      revokedAt: null,
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        authProvider: 'dev',
        authSubject: 'local-test-user',
        email: 'local-user@pineconnect.local',
        displayName: 'Local Test User',
        roles: ['end_user'],
        status: 'active',
      },
    });
  }),
};

function createMcpOAuthService(
  verifyAccessToken: ApiServiceBundle['mcpOAuthService']['verifyAccessToken'] = vi.fn(() =>
    Promise.reject(new Error('Invalid MCP access token')),
  ),
): Pick<ApiServiceBundle['mcpOAuthService'], 'verifyAccessToken'> {
  return { verifyAccessToken };
}

describe('resolveMcpCurrentUser', () => {
  it('resolves bearer session values for local MCP testing', async () => {
    await expect(
      resolveMcpCurrentUser({
        config,
        authService,
        mcpOAuthService: createMcpOAuthService(),
        requestId: 'req-mcp-auth',
        authorizationHeader: 'Bearer signed-session-cookie-value',
        sessionCookieValue: undefined,
      }),
    ).resolves.toEqual({
      authenticated: true,
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'local-user@pineconnect.local',
        displayName: 'Local Test User',
        roles: ['end_user'],
      },
    });
  });

  it('falls back to the Pine Connect session cookie', async () => {
    await expect(
      resolveMcpCurrentUser({
        config,
        authService,
        mcpOAuthService: createMcpOAuthService(),
        requestId: 'req-mcp-auth',
        authorizationHeader: undefined,
        sessionCookieValue: 'signed-session-cookie-value',
      }),
    ).resolves.toMatchObject({ authenticated: true });
  });

  it('rejects missing or invalid auth without leaking raw values', async () => {
    await expect(
      resolveMcpCurrentUser({
        config,
        authService,
        mcpOAuthService: createMcpOAuthService(),
        requestId: 'req-mcp-auth',
        authorizationHeader: 'Bearer invalid-secret',
        sessionCookieValue: undefined,
      }),
    ).resolves.toEqual({ authenticated: false });
  });

  it('ignores bearer session values outside local environments', async () => {
    await expect(
      resolveMcpCurrentUser({
        config: devConfig,
        authService,
        mcpOAuthService: createMcpOAuthService(),
        requestId: 'req-mcp-auth',
        authorizationHeader: 'Bearer signed-session-cookie-value',
        sessionCookieValue: undefined,
      }),
    ).resolves.toEqual({ authenticated: false });
  });

  it('uses the Pine Connect session cookie outside local environments when bearer is invalid', async () => {
    await expect(
      resolveMcpCurrentUser({
        config: devConfig,
        authService,
        mcpOAuthService: createMcpOAuthService(),
        requestId: 'req-mcp-auth',
        authorizationHeader: 'Bearer invalid-secret',
        sessionCookieValue: 'signed-session-cookie-value',
      }),
    ).resolves.toMatchObject({ authenticated: true });
  });

  it('resolves Pine Connect MCP OAuth bearer access tokens before session fallback', async () => {
    const verifyAccessToken = vi.fn(() =>
      Promise.resolve({
        userId: '99999999-9999-4999-8999-999999999999',
        clientId: 'pc_client_test',
        roles: ['end_user' as const],
        scope: ['mcp:tools.read'],
        expiresAt: new Date('2026-05-07T01:00:00.000Z'),
      }),
    );

    await expect(
      resolveMcpCurrentUser({
        config: devConfig,
        authService,
        mcpOAuthService: createMcpOAuthService(verifyAccessToken),
        requestId: 'req-mcp-auth',
        authorizationHeader: 'Bearer signed-mcp-access-token',
        sessionCookieValue: undefined,
      }),
    ).resolves.toEqual({
      authenticated: true,
      user: {
        id: '99999999-9999-4999-8999-999999999999',
        email: '99999999-9999-4999-8999-999999999999@mcp.pineconnect.local',
        displayName: 'MCP OAuth User',
        roles: ['end_user'],
      },
    });
    expect(verifyAccessToken).toHaveBeenCalledWith({
      token: 'signed-mcp-access-token',
      audience: 'http://localhost:4000/mcp',
    });
  });
});
