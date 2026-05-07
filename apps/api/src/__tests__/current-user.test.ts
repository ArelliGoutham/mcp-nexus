import type { PineSessionWithUser, ResolveSessionInput } from '@pine-connect/auth';
import type { PineConfig } from '@pine-connect/config';
import { describe, expect, it, vi } from 'vitest';
import { CurrentUserResolutionError, resolveCurrentUser } from '../auth/current-user.js';

const config = {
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

const service = {
  resolveSession: vi.fn((input: ResolveSessionInput): Promise<PineSessionWithUser> => {
    const { sessionCookieValue } = input;
    if (sessionCookieValue !== 'valid-cookie') {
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

describe('resolveCurrentUser', () => {
  it('resolves missing cookie as unauthenticated current user', async () => {
    const currentUser = await resolveCurrentUser({
      config,
      authService: service,
      requestId: 'req-current-user',
      sessionCookieValue: undefined,
    });

    expect(currentUser).toEqual({ authenticated: false });
  });

  it('resolves a valid cookie to a safe current user', async () => {
    const currentUser = await resolveCurrentUser({
      config,
      authService: service,
      requestId: 'req-current-user',
      sessionCookieValue: 'valid-cookie',
    });

    expect(currentUser).toEqual({
      authenticated: true,
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'local-user@pineconnect.local',
        displayName: 'Local Test User',
        roles: ['end_user'],
      },
    });
    expect(JSON.stringify(currentUser)).not.toContain('valid-cookie');
    expect(JSON.stringify(currentUser)).not.toContain('local-test-user');
  });

  it('resolves an invalid cookie as unauthenticated without leaking the raw cookie', async () => {
    const currentUser = await resolveCurrentUser({
      config,
      authService: service,
      requestId: 'req-current-user',
      sessionCookieValue: 'raw-invalid-cookie',
    });

    expect(currentUser).toEqual({ authenticated: false });
    expect(JSON.stringify(currentUser)).not.toContain('raw-invalid-cookie');
  });

  it('rejects operational session resolution failures with a safe error', async () => {
    const failingService = {
      resolveSession: vi.fn(() => {
        throw new Error('database unavailable postgres://pine:pinedev@localhost');
      }),
    };

    await expect(
      resolveCurrentUser({
        config,
        authService: failingService,
        requestId: 'req-current-user',
        sessionCookieValue: 'valid-cookie',
      }),
    ).rejects.toThrow(CurrentUserResolutionError);
    await expect(
      resolveCurrentUser({
        config,
        authService: failingService,
        requestId: 'req-current-user',
        sessionCookieValue: 'valid-cookie',
      }),
    ).rejects.toThrow('Current user could not be resolved.');

    try {
      await resolveCurrentUser({
        config,
        authService: failingService,
        requestId: 'req-current-user',
        sessionCookieValue: 'valid-cookie',
      });
    } catch (error) {
      expect(error).toBeInstanceOf(CurrentUserResolutionError);
      expect(error).toMatchObject({ message: 'Current user could not be resolved.' });
      expect(String(error)).not.toContain('postgres://');
      expect(String(error)).not.toContain('pinedev');
    }
  });
});
