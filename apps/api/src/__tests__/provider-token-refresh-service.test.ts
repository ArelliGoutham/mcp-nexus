import { auditEventSchema, type AuditEvent, type AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type { UserConnection } from '@pine-connect/connections';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { ProviderOAuthClient } from '../provider-oauth/provider-oauth-client.js';
import type { ProviderOAuthConfigResolver } from '../provider-oauth/provider-oauth-config.js';
import {
  ProviderTokenRefreshService,
  type ProviderTokenRefreshConnectionService,
  type ProviderTokenRefreshVaultTokenService,
} from '../provider-oauth/provider-token-refresh-service.js';
import { createApiTestConfig } from './api-test-config.js';

const now = new Date('2026-05-09T09:00:00.000Z');
const userId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const mcpServerId = '33333333-3333-4333-8333-333333333333';
const userConnectionId = '44444444-4444-4444-8444-444444444444';
const reconnectUrl = 'http://localhost:3000/connectors/swiggy/instamart?connection=reconnect_required';

interface ProviderTokenRefreshHarness {
  readonly service: ProviderTokenRefreshService;
  readonly auditEvents: AuditEvent[];
  readonly vaultTokenService: {
    readonly readAccessToken: Mock;
    readonly readRefreshToken: Mock;
    readonly storeToken: Mock;
  };
  readonly connectionService: {
    readonly markReconnectRequired: Mock;
    readonly updateConnectionAfterRefresh: Mock;
  };
  readonly oauthClient: ProviderOAuthClient & {
    readonly refreshToken: Mock;
  };
  readonly configResolver: ProviderOAuthConfigResolver & {
    readonly resolve: Mock;
  };
}

describe('ProviderTokenRefreshService', () => {
  it('returns the current access token without refresh when it is available', async () => {
    const harness = createProviderTokenRefreshHarness();
    harness.vaultTokenService.readAccessToken.mockResolvedValueOnce({
      available: true,
      rawToken: 'current-access-token',
      tokenType: 'access_token',
      scopes: ['products.read'],
      expiresAt: new Date('2026-05-09T10:00:00.000Z'),
    });

    const result = await harness.service.resolveProviderToken(createResolveInput());

    expect(result).toEqual({ available: true, rawToken: 'current-access-token' });
    expect(harness.vaultTokenService.readRefreshToken).not.toHaveBeenCalled();
    expect(harness.oauthClient.refreshToken).not.toHaveBeenCalled();
    expect(harness.vaultTokenService.storeToken).not.toHaveBeenCalled();
    expect(harness.connectionService.updateConnectionAfterRefresh).not.toHaveBeenCalled();
    expect(harness.connectionService.markReconnectRequired).not.toHaveBeenCalled();
  });

  it('refreshes expired access tokens, rotates vault tokens, updates scopes, and returns the new access token', async () => {
    const harness = createProviderTokenRefreshHarness();
    harness.vaultTokenService.readAccessToken.mockResolvedValueOnce({
      available: false,
      reason: 'provider_token_expired',
    });
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: true,
      rawToken: 'old-refresh-token',
      tokenType: 'refresh_token',
      scopes: ['products.read'],
      expiresAt: null,
    });
    harness.oauthClient.refreshToken.mockResolvedValueOnce({
      accessToken: 'new-access-token',
      refreshToken: 'rotated-refresh-token',
      expiresAt: new Date('2026-05-09T10:00:00.000Z'),
      scopes: ['products.read', 'inventory.read'],
      externalAccountRef: null,
    });

    const result = await harness.service.resolveProviderToken(createResolveInput());

    expect(result).toEqual({
      available: true,
      rawToken: 'new-access-token',
    });
    expect(harness.oauthClient.refreshToken).toHaveBeenCalledWith({
      tokenUrl: 'https://auth.swiggy.example/oauth/token',
      clientId: 'swiggy-client-id',
      clientSecret: 'swiggy-client-secret',
      refreshToken: 'old-refresh-token',
      timeoutMs: 5000,
    });
    expect(harness.vaultTokenService.storeToken).toHaveBeenCalledWith(
      expect.objectContaining({
        tokenType: 'access_token',
        rawToken: 'new-access-token',
        rotatedAt: now,
      }),
    );
    expect(harness.vaultTokenService.storeToken).toHaveBeenCalledWith(
      expect.objectContaining({
        tokenType: 'refresh_token',
        rawToken: 'rotated-refresh-token',
        rotatedAt: now,
      }),
    );
    expect(harness.connectionService.updateConnectionAfterRefresh).toHaveBeenCalledWith(
      expect.objectContaining({
        userConnectionId,
        scopes: ['products.read', 'inventory.read'],
      }),
    );
    expect(harness.auditEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          eventType: 'provider.token_refresh_started',
          decision: 'allow',
          reason: 'provider_token_refresh_started',
        }),
        expect.objectContaining({
          eventType: 'provider.token_refresh_completed',
          decision: 'allow',
          reason: 'provider_token_refreshed',
        }),
      ]),
    );
    expect(JSON.stringify(harness.auditEvents)).not.toMatch(
      /old-refresh-token|new-access-token|rotated-refresh-token|swiggy-client-secret/iu,
    );
  });

  it.each(['', '   '])(
    'does not store blank rotated refresh tokens returned by the provider: %j',
    async (rotatedRefreshToken) => {
      const harness = createProviderTokenRefreshHarness();
      harness.vaultTokenService.readAccessToken.mockResolvedValueOnce({
        available: false,
        reason: 'provider_token_expired',
      });
      harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
        available: true,
        rawToken: 'old-refresh-token',
        tokenType: 'refresh_token',
        scopes: ['products.read'],
        expiresAt: null,
      });
      harness.oauthClient.refreshToken.mockResolvedValueOnce({
        accessToken: 'new-access-token',
        refreshToken: rotatedRefreshToken,
        expiresAt: new Date('2026-05-09T10:00:00.000Z'),
        scopes: ['products.read'],
        externalAccountRef: null,
      });

      const result = await harness.service.resolveProviderToken(createResolveInput());

      expect(result).toEqual({ available: true, rawToken: 'new-access-token' });
      expect(harness.vaultTokenService.storeToken).toHaveBeenCalledWith(
        expect.objectContaining({
          tokenType: 'access_token',
          rawToken: 'new-access-token',
        }),
      );
      expect(harness.vaultTokenService.storeToken).not.toHaveBeenCalledWith(
        expect.objectContaining({
          tokenType: 'refresh_token',
        }),
      );
      expect(JSON.stringify(harness.auditEvents)).not.toMatch(
        /old-refresh-token|new-access-token|swiggy-client-secret/iu,
      );
    },
  );

  it('does not store a refresh token record when the provider omits refresh token rotation', async () => {
    const harness = createProviderTokenRefreshHarness();
    harness.vaultTokenService.readAccessToken.mockResolvedValueOnce({
      available: false,
      reason: 'provider_token_expired',
    });
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: true,
      rawToken: 'old-refresh-token',
      tokenType: 'refresh_token',
      scopes: ['products.read'],
      expiresAt: null,
    });
    harness.oauthClient.refreshToken.mockResolvedValueOnce({
      accessToken: 'new-access-token',
      refreshToken: null,
      expiresAt: new Date('2026-05-09T10:00:00.000Z'),
      scopes: ['products.read'],
      externalAccountRef: null,
    });

    const result = await harness.service.resolveProviderToken(createResolveInput());

    expect(result).toEqual({ available: true, rawToken: 'new-access-token' });
    expect(harness.vaultTokenService.storeToken).not.toHaveBeenCalledWith(
      expect.objectContaining({
        tokenType: 'refresh_token',
      }),
    );
    expect(JSON.stringify(harness.auditEvents)).not.toMatch(
      /old-refresh-token|new-access-token|swiggy-client-secret/iu,
    );
  });

  it('preserves existing connection scopes when the provider omits refreshed scopes', async () => {
    const harness = createProviderTokenRefreshHarness();
    harness.vaultTokenService.readAccessToken.mockResolvedValueOnce({
      available: false,
      reason: 'provider_token_expired',
    });
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: true,
      rawToken: 'old-refresh-token',
      tokenType: 'refresh_token',
      scopes: ['products.read'],
      expiresAt: null,
    });
    harness.oauthClient.refreshToken.mockResolvedValueOnce({
      accessToken: 'new-access-token',
      refreshToken: null,
      expiresAt: new Date('2026-05-09T10:00:00.000Z'),
      scopes: [],
      externalAccountRef: null,
    });

    const result = await harness.service.resolveProviderToken(
      createResolveInput({
        userConnection: createConnection('active', {
          scopes: ['products.read', 'inventory.read'],
        }),
      }),
    );

    expect(result).toEqual({ available: true, rawToken: 'new-access-token' });
    expect(harness.connectionService.updateConnectionAfterRefresh).toHaveBeenCalledWith(
      expect.objectContaining({
        userConnectionId,
        scopes: ['products.read', 'inventory.read'],
      }),
    );
  });

  it('marks reconnect required and returns a reconnect URL when the refresh token is missing', async () => {
    const harness = createProviderTokenRefreshHarness();
    harness.vaultTokenService.readAccessToken.mockResolvedValueOnce({
      available: false,
      reason: 'provider_token_expired',
    });
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: false,
      reason: 'missing_provider_token',
    });

    const result = await harness.service.resolveProviderToken(createResolveInput());

    expect(result).toEqual({
      available: false,
      reason: 'provider_reconnect_required',
      reconnectUrl,
    });
    expect(harness.connectionService.markReconnectRequired).toHaveBeenCalledWith(
      expect.objectContaining({
        userConnectionId,
        reason: 'provider_refresh_token_missing',
      }),
    );
    expect(harness.oauthClient.refreshToken).not.toHaveBeenCalled();
    expect(harness.vaultTokenService.storeToken).not.toHaveBeenCalled();
  });

  it('marks reconnect required when the refresh token is expired', async () => {
    const harness = createProviderTokenRefreshHarness();
    harness.vaultTokenService.readAccessToken.mockResolvedValueOnce({
      available: false,
      reason: 'provider_token_expired',
    });
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: false,
      reason: 'provider_refresh_token_expired',
    });

    const result = await harness.service.resolveProviderToken(createResolveInput());

    expect(result).toEqual({
      available: false,
      reason: 'provider_reconnect_required',
      reconnectUrl,
    });
    expect(harness.connectionService.markReconnectRequired).toHaveBeenCalledWith(
      expect.objectContaining({
        userConnectionId,
        reason: 'provider_refresh_token_missing',
      }),
    );
    expect(harness.oauthClient.refreshToken).not.toHaveBeenCalled();
    expect(harness.vaultTokenService.storeToken).not.toHaveBeenCalled();
    expect(harness.auditEvents).toContainEqual(
      expect.objectContaining({
        eventType: 'provider.token_refresh_failed',
        decision: 'error',
        reason: 'provider_refresh_token_expired',
      }),
    );
  });

  it('marks reconnect required when auth config is missing without leaking config or token details', async () => {
    const harness = createProviderTokenRefreshHarness();
    harness.vaultTokenService.readAccessToken.mockResolvedValueOnce({
      available: false,
      reason: 'provider_token_expired',
    });
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: true,
      rawToken: 'old-refresh-token',
      tokenType: 'refresh_token',
      scopes: ['products.read'],
      expiresAt: null,
    });

    const result = await harness.service.resolveProviderToken(
      createResolveInput({ authConfigRef: 'provider-auth-config:missing-secret-ref' }),
    );

    expect(result).toEqual({
      available: false,
      reason: 'provider_reconnect_required',
      reconnectUrl,
    });
    expect(harness.oauthClient.refreshToken).not.toHaveBeenCalled();
    expect(harness.vaultTokenService.storeToken).not.toHaveBeenCalled();
    expect(harness.connectionService.markReconnectRequired).toHaveBeenCalledWith(
      expect.objectContaining({
        userConnectionId,
        reason: 'provider_token_refresh_failed',
      }),
    );
    expect(JSON.stringify({ auditEvents: harness.auditEvents, result })).not.toMatch(
      /provider-auth-config:missing-secret-ref|old-refresh-token|swiggy-client-secret/iu,
    );
  });

  it('marks reconnect required on refresh failure without exposing token or client-secret values', async () => {
    const harness = createProviderTokenRefreshHarness();
    harness.vaultTokenService.readAccessToken.mockResolvedValueOnce({
      available: false,
      reason: 'provider_token_expired',
    });
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: true,
      rawToken: 'old-refresh-token',
      tokenType: 'refresh_token',
      scopes: ['products.read'],
      expiresAt: null,
    });
    harness.oauthClient.refreshToken.mockRejectedValueOnce(
      new Error('provider failed with swiggy-client-secret and old-refresh-token'),
    );

    const result = await harness.service.resolveProviderToken(createResolveInput());

    expect(result).toEqual({
      available: false,
      reason: 'provider_reconnect_required',
      reconnectUrl,
    });
    expect(harness.connectionService.markReconnectRequired).toHaveBeenCalledWith(
      expect.objectContaining({
        userConnectionId,
        reason: 'provider_token_refresh_failed',
      }),
    );
    expect(harness.vaultTokenService.storeToken).not.toHaveBeenCalled();
    expect(harness.connectionService.updateConnectionAfterRefresh).not.toHaveBeenCalled();
    expect(harness.auditEvents).toContainEqual(
      expect.objectContaining({
        eventType: 'provider.token_refresh_failed',
        decision: 'error',
        reason: 'provider_token_refresh_failed',
      }),
    );
    expect(JSON.stringify({ auditEvents: harness.auditEvents, result })).not.toMatch(
      /old-refresh-token|new-access-token|rotated-refresh-token|swiggy-client-secret/iu,
    );
  });
});

function createProviderTokenRefreshHarness(
  configOverrides: Partial<PineConfig> = {},
): ProviderTokenRefreshHarness {
  const config = createApiTestConfig({
    ...configOverrides,
    providerOAuth: {
      configs: {
        'provider-auth-config:swiggy': {
          clientId: 'swiggy-client-id',
          clientSecret: 'swiggy-client-secret',
          authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
          tokenUrl: 'https://auth.swiggy.example/oauth/token',
          scopes: ['products.read'],
        },
      },
      ...configOverrides.providerOAuth,
    },
  });
  const auditWriter = createAuditWriter();
  const vaultTokenService = {
    readAccessToken: vi.fn(),
    readRefreshToken: vi.fn(),
    storeToken: vi.fn<ProviderTokenRefreshVaultTokenService['storeToken']>(() =>
      Promise.resolve({}),
    ),
  };
  const connectionService = {
    markReconnectRequired: vi.fn<
      ProviderTokenRefreshConnectionService['markReconnectRequired']
    >(() => Promise.resolve({ connection: createConnection('reconnect_required') })),
    updateConnectionAfterRefresh: vi.fn<
      ProviderTokenRefreshConnectionService['updateConnectionAfterRefresh']
    >((input) =>
      Promise.resolve({ connection: createConnection('active', { scopes: [...input.scopes] }) }),
    ),
  };
  const oauthClient: ProviderTokenRefreshHarness['oauthClient'] = {
    exchangeCode: vi.fn(),
    refreshToken: vi.fn(),
  };
  const configResolver: ProviderTokenRefreshHarness['configResolver'] = {
    resolve: vi.fn((authConfigRef: string) => config.providerOAuth.configs[authConfigRef] ?? null),
  };
  const service = new ProviderTokenRefreshService({
    config,
    configResolver,
    oauthClient,
    vaultTokenService,
    connectionService,
    auditWriter,
    now: () => now,
  });

  return {
    service,
    auditEvents: auditWriter.events,
    vaultTokenService,
    connectionService,
    oauthClient,
    configResolver,
  };
}

function createResolveInput(
  overrides: Partial<{
    readonly userConnection: UserConnection;
    readonly authConfigRef: string | null;
  }> = {},
) {
  return {
    requestId: 'request-1',
    environment: 'local' as const,
    actorUserId: userId,
    userConnection: createConnection('active'),
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    authConfigRef: 'provider-auth-config:swiggy',
    ...overrides,
  };
}

function createConnection(
  status: UserConnection['status'],
  overrides: Partial<UserConnection> = {},
): UserConnection {
  return {
    id: userConnectionId,
    userId,
    providerId,
    mcpServerId,
    authBoundary: 'mcp_server',
    environment: 'local',
    externalAccountRef: 'swiggy-user-ref',
    status,
    scopes: ['products.read'],
    connectedAt: now,
    createdAt: now,
    updatedAt: now,
    revokedAt: null,
    ...overrides,
  };
}

function createAuditWriter(): AuditEventWriter & { readonly events: AuditEvent[] } {
  const events: AuditEvent[] = [];
  return {
    events,
    write: vi.fn((event) => {
      events.push(auditEventSchema.parse(event));
      return Promise.resolve();
    }),
  };
}
