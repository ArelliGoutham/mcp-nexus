import type { PineConfig } from '@pine-connect/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const openIdClient = vi.hoisted(() => ({
  discovery: vi.fn(() => Promise.resolve({})),
  buildAuthorizationUrl: vi.fn(() => new URL('http://keycloak.local/authorize')),
  clientSecretPost: vi.fn(() => vi.fn()),
  allowInsecureRequests: vi.fn(),
}));

vi.mock('openid-client', () => ({
  authorizationCodeGrant: vi.fn(),
  buildAuthorizationUrl: openIdClient.buildAuthorizationUrl,
  ClientSecretPost: openIdClient.clientSecretPost,
  discovery: openIdClient.discovery,
  fetchUserInfo: vi.fn(),
  allowInsecureRequests: openIdClient.allowInsecureRequests,
}));

import {
  assertExpectedState,
  OpenIdClientKeycloakAuthAdapter,
} from '../auth/keycloak-auth-adapter.js';

const baseConfig = {
  environment: 'local',
  nodeEnvironment: 'test',
  api: {
    host: '127.0.0.1',
    port: 4000,
  },
  urls: {
    appBaseUrl: 'http://localhost:3001',
    apiPublicUrl: 'http://127.0.0.1:4000',
    mcpPublicUrl: 'http://127.0.0.1:4000/mcp',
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

beforeEach(() => {
  openIdClient.discovery.mockClear();
  openIdClient.buildAuthorizationUrl.mockClear();
  openIdClient.clientSecretPost.mockClear();
  openIdClient.allowInsecureRequests.mockClear();
});

describe('assertExpectedState', () => {
  it('rejects a callback state that does not match the expected state', () => {
    expect(() =>
      assertExpectedState({
        state: 'callback-state',
        expectedState: 'stored-state',
      }),
    ).toThrow('Invalid Keycloak callback state.');
  });

  it('accepts a callback state that matches the expected state', () => {
    expect(() =>
      assertExpectedState({
        state: 'stored-state',
        expectedState: 'stored-state',
      }),
    ).not.toThrow();
  });
});

describe('OpenIdClientKeycloakAuthAdapter', () => {
  it('allows insecure Keycloak discovery only for local runtime', async () => {
    const adapter = new OpenIdClientKeycloakAuthAdapter(baseConfig);

    await adapter.buildAuthorizationUrl({
      mode: 'login',
      state: 'state',
      redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
    });

    expect(openIdClient.discovery).toHaveBeenCalledWith(
      new URL(baseConfig.keycloak.issuerUrl),
      baseConfig.keycloak.clientId,
      undefined,
      expect.any(Function),
      { execute: [openIdClient.allowInsecureRequests] },
    );
  });

  it('keeps insecure Keycloak discovery disabled outside local runtime', async () => {
    const adapter = new OpenIdClientKeycloakAuthAdapter({
      ...baseConfig,
      environment: 'dev',
      keycloak: {
        ...baseConfig.keycloak,
        issuerUrl: 'https://keycloak.dev.pineconnect.example/realms/pine-connect',
      },
    });

    await adapter.buildAuthorizationUrl({
      mode: 'login',
      state: 'state',
      redirectUri: 'https://api.dev.pineconnect.example/auth/keycloak/callback',
    });

    expect(openIdClient.discovery).toHaveBeenCalledWith(
      new URL('https://keycloak.dev.pineconnect.example/realms/pine-connect'),
      baseConfig.keycloak.clientId,
      undefined,
      expect.any(Function),
      undefined,
    );
  });
});
