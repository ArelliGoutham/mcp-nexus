import { auditEventSchema, type AuditEvent, type AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type { UserConnection } from '@pine-connect/connections';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { ProviderOAuthClient } from '../provider-oauth/provider-oauth-client.js';
import type { ProviderOAuthConfigResolver } from '../provider-oauth/provider-oauth-config.js';
import {
  ProviderTokenRevokeService,
  type ProviderTokenRevokeVaultTokenService,
} from '../provider-oauth/provider-token-revoke-service.js';
import { createApiTestConfig } from './api-test-config.js';

const now = new Date('2026-05-11T09:00:00.000Z');
const userId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const mcpServerId = '33333333-3333-4333-8333-333333333333';
const userConnectionId = '44444444-4444-4444-8444-444444444444';

interface ProviderTokenRevokeHarness {
  readonly service: ProviderTokenRevokeService;
  readonly auditEvents: AuditEvent[];
  readonly vaultTokenService: {
    readonly readRefreshToken: Mock;
    readonly readAccessToken: Mock;
  };
  readonly oauthClient: ProviderOAuthClient & {
    readonly revokeToken: Mock<ProviderOAuthClient['revokeToken']>;
  };
  readonly configResolver: ProviderOAuthConfigResolver & {
    readonly resolve: Mock;
  };
}

describe('ProviderTokenRevokeService', () => {
  it('revokes refresh token when provider revocation endpoint is configured', async () => {
    const harness = createProviderTokenRevokeHarness();
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: true,
      rawToken: 'provider-refresh-token',
      tokenType: 'refresh_token',
      vaultTokenId: 'refresh-vault-token-id',
      scopes: ['products.read'],
      expiresAt: null,
    });

    const result = await harness.service.revokeForDisconnect(createRevokeInput());

    expect(result).toEqual({ status: 'completed' });
    expect(harness.oauthClient.revokeToken).toHaveBeenCalledWith({
      revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
      clientId: 'swiggy-client-id',
      clientSecret: 'swiggy-client-secret',
      token: 'provider-refresh-token',
      tokenTypeHint: 'refresh_token',
      timeoutMs: 5000,
    });
    expect(harness.auditEvents).toEqual([
      expect.objectContaining({
        eventType: 'provider.token_revoke_started',
        decision: 'allow',
        reason: 'provider_token_revoke_started',
      }),
      expect.objectContaining({
        eventType: 'provider.token_revoke_completed',
        decision: 'allow',
        reason: 'provider_token_revoke_completed',
      }),
    ]);
    expect(harness.auditEvents[0]?.metadata).toMatchObject({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      authBoundary: 'mcp_server',
      revokeTarget: 'refresh',
    });
    expect(harness.auditEvents[1]?.metadata).toMatchObject({
      providerRevokeStatus: 'completed',
      revokeTarget: 'refresh',
    });
    expect(JSON.stringify({ result, auditEvents: harness.auditEvents })).not.toMatch(
      /provider-refresh-token|refresh-vault-token-id|swiggy-client-secret/iu,
    );
  });

  it('falls back to access token when refresh token is unavailable', async () => {
    const harness = createProviderTokenRevokeHarness();
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: false,
      reason: 'missing_provider_token',
    });
    harness.vaultTokenService.readAccessToken.mockResolvedValueOnce({
      available: true,
      rawToken: 'provider-access-token',
      tokenType: 'access_token',
      scopes: ['products.read'],
      expiresAt: new Date('2026-05-11T10:00:00.000Z'),
    });

    const result = await harness.service.revokeForDisconnect(createRevokeInput());

    expect(result).toEqual({ status: 'completed' });
    expect(harness.oauthClient.revokeToken).toHaveBeenCalledWith(
      expect.objectContaining({
        token: 'provider-access-token',
        tokenTypeHint: 'access_token',
      }),
    );
    expect(harness.auditEvents).toContainEqual(
      expect.objectContaining({ eventType: 'provider.token_revoke_started' }),
    );
    expect(harness.auditEvents[0]?.metadata).toMatchObject({ revokeTarget: 'access' });
    expect(JSON.stringify({ result, auditEvents: harness.auditEvents })).not.toMatch(
      /provider-access-token/iu,
    );
  });

  it('returns not_configured without reading local vault when revocation endpoint is absent', async () => {
    const harness = createProviderTokenRevokeHarness({
      providerOAuth: {
        configs: {
          'provider-auth-config:swiggy': {
            clientId: 'swiggy-client-id',
            clientSecret: 'swiggy-client-secret',
            authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
            tokenUrl: 'https://auth.swiggy.example/oauth/token',
            revocationUrl: null,
            scopes: ['products.read'],
          },
        },
      },
    });

    const result = await harness.service.revokeForDisconnect(createRevokeInput());

    expect(result).toEqual({ status: 'not_configured' });
    expect(harness.configResolver.resolve).toHaveBeenCalledWith('provider-auth-config:swiggy');
    expect(harness.vaultTokenService.readRefreshToken).not.toHaveBeenCalled();
    expect(harness.vaultTokenService.readAccessToken).not.toHaveBeenCalled();
    expect(harness.oauthClient.revokeToken).not.toHaveBeenCalled();
    expect(harness.auditEvents).toEqual([]);
  });

  it('returns skipped_no_credential when neither provider token exists', async () => {
    const harness = createProviderTokenRevokeHarness();
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: false,
      reason: 'missing_provider_token',
    });
    harness.vaultTokenService.readAccessToken.mockResolvedValueOnce({
      available: false,
      reason: 'missing_provider_token',
    });

    const result = await harness.service.revokeForDisconnect(createRevokeInput());

    expect(result).toEqual({ status: 'skipped_no_credential' });
    expect(harness.oauthClient.revokeToken).not.toHaveBeenCalled();
    expect(harness.auditEvents).toContainEqual(
      expect.objectContaining({
        eventType: 'provider.token_revoke_failed',
        decision: 'error',
        reason: 'provider_token_revoke_failed',
      }),
    );
    expect(harness.auditEvents[0]?.metadata).toMatchObject({
      providerRevokeStatus: 'skipped_no_credential',
      failureStage: 'local_read',
    });
  });

  it('records provider revoke failure safely and returns failed without throwing', async () => {
    const harness = createProviderTokenRevokeHarness();
    harness.vaultTokenService.readRefreshToken.mockResolvedValueOnce({
      available: true,
      rawToken: 'provider-refresh-token',
      tokenType: 'refresh_token',
      vaultTokenId: 'refresh-vault-token-id',
      scopes: ['products.read'],
      expiresAt: null,
    });
    harness.oauthClient.revokeToken.mockRejectedValueOnce(
      new Error('upstream leaked provider-refresh-token and swiggy-client-secret'),
    );

    const result = await harness.service.revokeForDisconnect(createRevokeInput());

    expect(result).toEqual({ status: 'failed' });
    expect(harness.auditEvents).toContainEqual(
      expect.objectContaining({
        eventType: 'provider.token_revoke_failed',
        decision: 'error',
        reason: 'provider_token_revoke_failed',
      }),
    );
    expect(harness.auditEvents[1]?.metadata).toMatchObject({
      providerRevokeStatus: 'failed',
      failureStage: 'upstream_revoke',
    });
    expect(JSON.stringify({ result, auditEvents: harness.auditEvents })).not.toMatch(
      /provider-refresh-token|refresh-vault-token-id|swiggy-client-secret/iu,
    );
  });
});

function createProviderTokenRevokeHarness(
  configOverrides: Partial<PineConfig> = {},
): ProviderTokenRevokeHarness {
  const config = createApiTestConfig({
    ...configOverrides,
    providerOAuth: {
      configs: {
        'provider-auth-config:swiggy': {
          clientId: 'swiggy-client-id',
          clientSecret: 'swiggy-client-secret',
          authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
          tokenUrl: 'https://auth.swiggy.example/oauth/token',
          revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
          scopes: ['products.read'],
        },
      },
      ...configOverrides.providerOAuth,
    },
  });
  const auditWriter = createAuditWriter();
  const vaultTokenService = {
    readRefreshToken: vi.fn<ProviderTokenRevokeVaultTokenService['readRefreshToken']>(),
    readAccessToken: vi.fn<ProviderTokenRevokeVaultTokenService['readAccessToken']>(),
  };
  const oauthClient: ProviderTokenRevokeHarness['oauthClient'] = {
    exchangeCode: vi.fn(),
    refreshToken: vi.fn(),
    revokeToken: vi.fn<ProviderOAuthClient['revokeToken']>(() =>
      Promise.resolve({ revoked: true }),
    ),
  };
  const configResolver: ProviderTokenRevokeHarness['configResolver'] = {
    resolve: vi.fn((authConfigRef: string) => config.providerOAuth.configs[authConfigRef] ?? null),
  };

  return {
    service: new ProviderTokenRevokeService({
      config,
      configResolver,
      oauthClient,
      vaultTokenService,
      auditWriter,
    }),
    auditEvents: auditWriter.events,
    vaultTokenService,
    oauthClient,
    configResolver,
  };
}

function createRevokeInput() {
  return {
    requestId: 'request-1',
    environment: 'local' as const,
    actorUserId: userId,
    userConnection: createConnection(),
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    authBoundary: 'mcp_server' as const,
    authConfigRef: 'provider-auth-config:swiggy',
  };
}

function createConnection(): UserConnection {
  return {
    id: userConnectionId,
    userId,
    providerId,
    mcpServerId,
    authBoundary: 'mcp_server',
    environment: 'local',
    externalAccountRef: 'swiggy-user-ref',
    status: 'active',
    scopes: ['products.read'],
    connectedAt: now,
    createdAt: now,
    updatedAt: now,
    revokedAt: null,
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
