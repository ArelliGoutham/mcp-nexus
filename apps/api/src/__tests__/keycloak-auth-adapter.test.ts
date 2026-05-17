import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiTestConfig } from './api-test-config.js';

const openIdClient = vi.hoisted(() => ({
  authorizationCodeGrant: vi.fn(),
  discovery: vi.fn(() => Promise.resolve({})),
  buildAuthorizationUrl: vi.fn(() => new URL('http://keycloak.local/authorize')),
  clientSecretPost: vi.fn(() => vi.fn()),
  fetchUserInfo: vi.fn(),
  allowInsecureRequests: vi.fn(),
}));

vi.mock('openid-client', () => ({
  authorizationCodeGrant: openIdClient.authorizationCodeGrant,
  buildAuthorizationUrl: openIdClient.buildAuthorizationUrl,
  ClientSecretPost: openIdClient.clientSecretPost,
  discovery: openIdClient.discovery,
  fetchUserInfo: openIdClient.fetchUserInfo,
  allowInsecureRequests: openIdClient.allowInsecureRequests,
}));

import {
  assertExpectedState,
  OpenIdClientKeycloakAuthAdapter,
} from '../auth/keycloak-auth-adapter.js';

const baseConfig = createApiTestConfig({
  urls: {
    appBaseUrl: 'http://localhost:3001',
    mcpPublicUrl: 'http://127.0.0.1:4000/mcp',
  },
});

beforeEach(() => {
  openIdClient.discovery.mockClear();
  openIdClient.authorizationCodeGrant.mockClear();
  openIdClient.buildAuthorizationUrl.mockClear();
  openIdClient.clientSecretPost.mockClear();
  openIdClient.fetchUserInfo.mockClear();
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

  it('requests the Keycloak roles scope for Pine Connect RBAC claims', async () => {
    const adapter = new OpenIdClientKeycloakAuthAdapter(baseConfig);

    await adapter.buildAuthorizationUrl({
      mode: 'login',
      state: 'state',
      redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
    });

    expect(openIdClient.buildAuthorizationUrl).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        scope: 'openid email profile roles',
      }),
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

  it('passes Keycloak issuer and session state through callback validation', async () => {
    openIdClient.authorizationCodeGrant.mockResolvedValueOnce({
      claims: () => ({
        sub: 'keycloak-subject',
        email: 'local-user@pineconnect.local',
        name: 'Local User',
      }),
    });
    const adapter = new OpenIdClientKeycloakAuthAdapter(baseConfig);

    await adapter.handleCallback({
      code: 'opaque-code',
      state: 'stored-state',
      expectedState: 'stored-state',
      redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
      issuer: 'http://localhost:8080/realms/pine-connect',
      sessionState: 'keycloak-session',
    });

    const callbackUrl = openIdClient.authorizationCodeGrant.mock.calls[0]?.[1] as URL | undefined;
    expect(callbackUrl?.searchParams.get('code')).toBe('opaque-code');
    expect(callbackUrl?.searchParams.get('state')).toBe('stored-state');
    expect(callbackUrl?.searchParams.get('iss')).toBe('http://localhost:8080/realms/pine-connect');
    expect(callbackUrl?.searchParams.get('session_state')).toBe('keycloak-session');
  });

  it('maps Pine Connect admin roles from Keycloak access token realm roles', async () => {
    openIdClient.authorizationCodeGrant.mockResolvedValueOnce({
      claims: () => ({
        sub: 'local-admin-subject',
        email: 'local-admin@pineconnect.local',
        name: 'Local Admin',
      }),
      access_token: createUnsignedJwt({
        realm_access: {
          roles: ['pine_admin'],
        },
      }),
    });
    openIdClient.fetchUserInfo.mockResolvedValueOnce({});
    const adapter = new OpenIdClientKeycloakAuthAdapter(baseConfig);

    const identity = await adapter.handleCallback({
      code: 'opaque-code',
      state: 'stored-state',
      expectedState: 'stored-state',
      redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
    });

    expect(identity.roles).toEqual(['pine_admin']);
  });

  it('maps provider developer roles from Keycloak access token realm roles', async () => {
    openIdClient.authorizationCodeGrant.mockResolvedValueOnce({
      claims: () => ({
        sub: 'local-developer-subject',
        email: 'local-developer@pineconnect.local',
        name: 'Local Developer',
      }),
      access_token: createUnsignedJwt({
        realm_access: {
          roles: ['provider_developer'],
        },
      }),
    });
    openIdClient.fetchUserInfo.mockResolvedValueOnce({});
    const adapter = new OpenIdClientKeycloakAuthAdapter(baseConfig);

    const identity = await adapter.handleCallback({
      code: 'opaque-code',
      state: 'stored-state',
      expectedState: 'stored-state',
      redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
    });

    expect(identity.roles).toEqual(['provider_developer']);
  });

  it('preserves organization admin roles from Keycloak access token realm roles', async () => {
    openIdClient.authorizationCodeGrant.mockResolvedValueOnce({
      claims: () => ({
        sub: 'local-organization-admin-subject',
        email: 'local-organization-admin@pineconnect.local',
        name: 'Local Organization Admin',
      }),
      access_token: createUnsignedJwt({
        realm_access: {
          roles: ['organization_admin'],
        },
      }),
    });
    openIdClient.fetchUserInfo.mockResolvedValueOnce({});
    const adapter = new OpenIdClientKeycloakAuthAdapter(baseConfig);

    const identity = await adapter.handleCallback({
      code: 'opaque-code',
      state: 'stored-state',
      expectedState: 'stored-state',
      redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
    });

    expect(identity.roles).toEqual(['organization_admin']);
  });
});

function createUnsignedJwt(payload: Record<string, unknown>): string {
  return [
    encodeBase64Url({ alg: 'none', typ: 'JWT' }),
    encodeBase64Url(payload),
    '',
  ].join('.');
}

function encodeBase64Url(value: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}
