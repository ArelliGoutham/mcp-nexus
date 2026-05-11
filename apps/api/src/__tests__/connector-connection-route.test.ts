import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type { UserConnection } from '@pine-connect/connections';
import type { VaultTokenServiceResult } from '@pine-connect/vault';
import { describe, expect, it, type Mock, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ProviderRevokeStatus } from '../provider-oauth/provider-token-revoke-service.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const userId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const mcpServerId = '33333333-3333-4333-8333-333333333333';
const connectionId = '44444444-4444-4444-8444-444444444444';
const tokenId = '55555555-5555-4555-8555-555555555555';
const now = new Date('2026-05-07T12:00:00.000Z');

type RegistryConnectorRecord = NonNullable<
  Awaited<ReturnType<ApiServiceBundle['registryRepository']['getMcpServerWithTools']>>
>;

type ConnectionServiceMock = {
  readonly getConnectionStatus: Mock<ApiServiceBundle['connectionService']['getConnectionStatus']>;
  readonly completeLocalConnection: Mock<
    ApiServiceBundle['connectionService']['completeLocalConnection']
  >;
  readonly completeOAuthConnection: Mock<
    ApiServiceBundle['connectionService']['completeOAuthConnection']
  >;
  readonly disconnect: Mock<ApiServiceBundle['connectionService']['disconnect']>;
};

type VaultTokenServiceMock = {
  readonly storeToken: Mock<ApiServiceBundle['vaultTokenService']['storeToken']>;
  readonly readAccessToken: Mock<ApiServiceBundle['vaultTokenService']['readAccessToken']>;
  readonly revokeTokensForConnection: Mock<
    ApiServiceBundle['vaultTokenService']['revokeTokensForConnection']
  >;
};

type ProviderTokenRevokeServiceMock = {
  readonly revokeForDisconnect: Mock<
    ApiServiceBundle['providerTokenRevokeService']['revokeForDisconnect']
  >;
};

interface ConnectionRouteServiceBundle {
  readonly authService: ApiLegacyServiceBundle['authService'];
  readonly registryRepository: ApiLegacyServiceBundle['registryRepository'];
  readonly deepLinkService: ApiLegacyServiceBundle['deepLinkService'];
  readonly auditWriter: ApiLegacyServiceBundle['auditWriter'];
  readonly mcpOAuthService: ApiLegacyServiceBundle['mcpOAuthService'];
  readonly connectionService: ConnectionServiceMock;
  readonly vaultTokenService: VaultTokenServiceMock;
  readonly providerTokenRevokeService: ProviderTokenRevokeServiceMock;
}

function createAuditWriter(): AuditEventWriter & {
  readonly write: ReturnType<typeof vi.fn>;
} {
  return {
    write: vi.fn((event) => {
      auditEventSchema.parse(event);
      return Promise.resolve();
    }),
  };
}

function createServices(
  overrides: {
    readonly roles?: PineRole[];
    readonly auditWriter?: AuditEventWriter & { readonly write: ReturnType<typeof vi.fn> };
    readonly connection?: UserConnection | null;
    readonly registry?: RegistryConnectorOverrides;
    readonly providerRevokeStatus?: ProviderRevokeStatus;
  } = {},
): ConnectionRouteServiceBundle {
  const roles = overrides.roles ?? (['end_user'] satisfies PineRole[]);
  const auditWriter = overrides.auditWriter ?? createAuditWriter();
  const connectionService: ConnectionServiceMock = {
    getConnectionStatus: vi.fn<ApiServiceBundle['connectionService']['getConnectionStatus']>(() =>
      Promise.resolve({
        connected: overrides.connection?.status === 'active',
        connection: overrides.connection ?? null,
      }),
    ),
    completeLocalConnection: vi.fn<
      ApiServiceBundle['connectionService']['completeLocalConnection']
    >(async (input) => {
      const connection = createConnection({
        authBoundary: input.authBoundary,
        mcpServerId: input.authBoundary === 'provider' ? null : input.mcpServerId,
        status: 'active',
      });

      await auditWriter.write({
        eventType: 'connection.local_completed',
        actorUserId: input.actorUserId,
        targetType: 'user_connection',
        targetId: connection.id,
        requestId: input.requestId,
        environment: input.environment,
        decision: 'allow',
        reason: 'local_connection_completed',
        metadata: {
          providerSlug: input.providerSlug,
          mcpServerSlug: input.mcpServerSlug,
          authBoundary: input.authBoundary,
        },
      });

      return { connection };
    }),
    completeOAuthConnection:
      vi.fn<ApiServiceBundle['connectionService']['completeOAuthConnection']>(),
    disconnect: vi.fn<ApiServiceBundle['connectionService']['disconnect']>(async (input) => {
      const connection = createConnection({
        status: 'revoked_by_user',
        revokedAt: now,
      });

      await auditWriter.write({
        eventType: 'connection.disconnected',
        actorUserId: input.actorUserId,
        targetType: 'user_connection',
        targetId: connection.id,
        requestId: input.requestId,
        environment: input.environment,
        decision: 'allow',
        reason: 'user_disconnected',
        metadata: {
          providerSlug: input.providerSlug,
          ...(input.mcpServerSlug ? { mcpServerSlug: input.mcpServerSlug } : {}),
          authBoundary: connection.authBoundary,
        },
      });

      return { connection };
    }),
  };
  const vaultTokenService: VaultTokenServiceMock = {
    storeToken: vi.fn<ApiServiceBundle['vaultTokenService']['storeToken']>(
      async (input): Promise<VaultTokenServiceResult> => {
        await auditWriter.write({
          eventType: 'vault.token_stored',
          actorUserId: input.actorUserId,
          targetType: 'vault_token',
          targetId: tokenId,
          requestId: input.requestId,
          environment: input.environment,
          decision: 'allow',
          reason: 'vault_value_stored',
          metadata: {
            storedType: input.tokenType,
            keyVersion: 'local-v1',
            scopeCount: input.scopes.length,
          },
        });

        return {
          token: {
            id: tokenId,
            userConnectionId: input.userConnectionId,
            tokenType: input.tokenType,
            keyId: 'local',
            keyVersion: 'local-v1',
            algorithm: 'AES-256-GCM',
            expiresAt: null,
            scopes: [...input.scopes],
            createdAt: now,
            updatedAt: now,
            rotatedAt: null,
            revokedAt: null,
          },
        };
      },
    ),
    readAccessToken: vi.fn<ApiServiceBundle['vaultTokenService']['readAccessToken']>(),
    revokeTokensForConnection: vi.fn<
      ApiServiceBundle['vaultTokenService']['revokeTokensForConnection']
    >(async (input) => {
      await auditWriter.write({
        eventType: 'vault.tokens_revoked',
        actorUserId: input.actorUserId,
        targetType: 'user_connection',
        targetId: input.userConnectionId,
        requestId: input.requestId,
        environment: input.environment,
        decision: 'allow',
        reason: 'vault_values_revoked',
        metadata: {
          revokedCount: 1,
        },
      });

      return { revokedCount: 1 };
    }),
  };
  const providerTokenRevokeService: ProviderTokenRevokeServiceMock = {
    revokeForDisconnect: vi.fn<
      ApiServiceBundle['providerTokenRevokeService']['revokeForDisconnect']
    >(() =>
      Promise.resolve({
        status: overrides.providerRevokeStatus ?? 'not_configured',
      }),
    ),
  };

  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      continueWithIdentity: vi.fn(),
      resolveSession: vi.fn(
        ({ sessionCookieValue }: { readonly sessionCookieValue?: string | null }) => {
          if (sessionCookieValue !== 'signed-session-cookie-value') {
            throw new Error('Invalid Pine Connect session');
          }

          return Promise.resolve({
            id: '66666666-6666-4666-8666-666666666666',
            userId,
            sessionBinding: 'test-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: userId,
              authProvider: 'dev' as const,
              authSubject: 'local-user@pineconnect.local',
              email: 'local-user@pineconnect.local',
              displayName: 'Local Test User',
              roles: [...roles],
              status: 'active' as const,
            },
          });
        },
      ),
      logout: vi.fn(),
    },
    registryRepository: createRegistryRepository(overrides.registry),
    deepLinkService: {
      create: vi.fn(),
      consume: vi.fn(),
    },
    auditWriter,
    mcpOAuthService: createMcpOAuthService(),
    connectionService,
    vaultTokenService,
    providerTokenRevokeService,
  } as unknown as ConnectionRouteServiceBundle;
}

function createConnection(
  overrides: Partial<UserConnection> & Pick<UserConnection, 'status'> = { status: 'active' },
): UserConnection {
  const { status, ...rest } = overrides;

  return {
    id: connectionId,
    userId,
    providerId,
    mcpServerId,
    authBoundary: 'mcp_server',
    environment: 'local',
    externalAccountRef: 'local-test-user',
    status,
    scopes: ['echo.read'],
    connectedAt: now,
    createdAt: now,
    updatedAt: now,
    revokedAt: null,
    ...rest,
  };
}

interface RegistryConnectorOverrides {
  readonly providerStatus?: RegistryConnectorRecord['provider']['status'];
  readonly serverStatus?: RegistryConnectorRecord['server']['status'];
  readonly endpointEnvironment?: RegistryConnectorRecord['endpoints'][number]['environment'];
  readonly endpointStatus?: RegistryConnectorRecord['endpoints'][number]['status'];
  readonly authType?: RegistryConnectorRecord['endpoints'][number]['authType'];
  readonly authConfigRef?: RegistryConnectorRecord['endpoints'][number]['authConfigRef'];
}

function createRegistryRepository(
  overrides: RegistryConnectorOverrides = {},
): ApiServiceBundle['registryRepository'] {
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
    getMcpServerWithTools: vi.fn(() => Promise.resolve(createRegistryConnector(overrides))),
  };
}

function createRegistryConnector(
  overrides: RegistryConnectorOverrides = {},
): RegistryConnectorRecord {
  return {
    provider: {
      id: providerId,
      slug: 'local_test',
      displayName: 'Local Test',
      description: null,
      status: overrides.providerStatus ?? 'active',
    },
    server: {
      id: mcpServerId,
      providerId,
      categoryId: '77777777-7777-4777-8777-777777777777',
      slug: 'echo',
      displayName: 'Echo',
      description: 'Local echo MCP server.',
      authBoundary: 'mcp_server' as const,
      status: overrides.serverStatus ?? 'active',
    },
    categorySlug: 'local_testing',
    endpoints: [
      {
        id: '88888888-8888-4888-8888-888888888888',
        mcpServerId,
        environment: overrides.endpointEnvironment ?? 'local',
        endpointUrl: 'http://127.0.0.1:4010/mcp',
        transport: 'streamable_http' as const,
        authType: overrides.authType ?? 'none',
        authConfigRef: overrides.authConfigRef === undefined ? null : overrides.authConfigRef,
        status: overrides.endpointStatus ?? 'active',
      },
    ],
    tools: [
      {
        id: '99999999-9999-4999-8999-999999999999',
        mcpServerId,
        name: 'echo',
        wireName: 'local_test__echo',
        displayName: 'Echo',
        description: 'Echoes input.',
        inputSchema: {},
        outputSchema: {},
        requiredScopes: ['echo.read'],
        riskLevel: 'low' as const,
        defaultPermission: 'ask_user' as const,
        defaultVisibility: 'visible' as const,
        status: 'active' as const,
        discoveredAt: null,
      },
    ],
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

function expectNoSensitiveFields(value: unknown): void {
  const serialized = JSON.stringify(value);

  expect(serialized).not.toMatch(/ciphertext|refresh|secret|raw[_-]?token/iu);
}

describe('connector connection routes', () => {
  it('rejects unauthenticated connection status requests', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/connectors/local_test/echo/connection',
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      error: 'authentication_required',
      message: 'Sign in to Pine Connect to manage connectors.',
    });
    await app.close();
  });

  it('returns disconnected status before local completion', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/connectors/local_test/echo/connection',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ connected: false });
    await app.close();
  });

  it.each([
    ['inactive provider', { providerStatus: 'disabled' as const }],
    ['inactive server', { serverStatus: 'disabled' as const }],
    ['no active endpoint for environment', { endpointEnvironment: 'uat' as const }],
  ])('rejects connection status when the connector has %s', async (_caseName, registry) => {
    const services = createServices({ registry });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/connectors/local_test/echo/connection',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'connector_not_found',
      message: 'Pine Connect could not find that connector.',
    });
    expect(services.connectionService.getConnectionStatus).not.toHaveBeenCalled();
    await app.close();
  });

  it('completes local connections in local dev-auth mode and stores fake token material through the vault path', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ auditWriter });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/connectors/local_test/echo/connection/local-complete',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      connected: true,
      status: 'active',
      authBoundary: 'mcp_server',
      scopes: ['echo.read'],
      connectedAt: now.toISOString(),
    });
    const completeInput = services.connectionService.completeLocalConnection.mock.calls[0]?.[0];
    expect(completeInput).toMatchObject({
      environment: 'local',
      actorUserId: userId,
      userId,
      providerId,
      providerSlug: 'local_test',
      mcpServerId,
      mcpServerSlug: 'echo',
      authBoundary: 'mcp_server',
      externalAccountRef: 'local-user@pineconnect.local',
      scopes: ['echo.read'],
    });
    expect(typeof completeInput?.requestId).toBe('string');
    const vaultInput = services.vaultTokenService.storeToken.mock.calls[0]?.[0];
    expect(vaultInput).toMatchObject({
      environment: 'local',
      actorUserId: userId,
      userConnectionId: connectionId,
      tokenType: 'access_token',
      scopes: ['echo.read'],
      expiresAt: null,
    });
    expect(typeof vaultInput?.requestId).toBe('string');
    expect(vaultInput?.rawToken).toContain('local_test.echo.local.');
    expectNoSensitiveFields(response.json());
    for (const [event] of auditWriter.write.mock.calls) {
      expectNoSensitiveFields(event);
    }
    await app.close();
  });

  it('completes local no-auth connections in local Keycloak mode for production-like testing', async () => {
    const keycloakLocalConfig = createApiTestConfig({
      environment: 'local',
      auth: { mode: 'keycloak' },
    });
    const auditWriter = createAuditWriter();
    const services = createServices({ auditWriter });
    const app = await buildApiApp(keycloakLocalConfig, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/connectors/local_test/echo/connection/local-complete',
      headers: { cookie: `${keycloakLocalConfig.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      connected: true,
      status: 'active',
      authBoundary: 'mcp_server',
    });
    expect(services.connectionService.completeLocalConnection).toHaveBeenCalledOnce();
    expect(services.vaultTokenService.storeToken).toHaveBeenCalledOnce();
    expectNoSensitiveFields(response.json());
    for (const [event] of auditWriter.write.mock.calls) {
      expectNoSensitiveFields(event);
    }
    await app.close();
  });

  it('rejects local completion outside local environment without creating tokens', async () => {
    const unavailableConfig = createApiTestConfig({
      environment: 'dev',
      auth: { mode: 'keycloak' },
    });
    const services = createServices();
    const app = await buildApiApp(unavailableConfig, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/connectors/local_test/echo/connection/local-complete',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'local_completion_unavailable',
      message: 'Local connector completion is available only in local environments.',
    });
    expect(services.connectionService.completeLocalConnection).not.toHaveBeenCalled();
    expect(services.vaultTokenService.storeToken).not.toHaveBeenCalled();
    await app.close();
  });

  it('does not local-complete oauth2 connectors', async () => {
    const services = createServices({
      registry: {
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:swiggy',
      },
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/connectors/local_test/echo/connection/local-complete',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ error: 'local_completion_unavailable' });
    expect(services.connectionService.completeLocalConnection).not.toHaveBeenCalled();
    expect(services.vaultTokenService.storeToken).not.toHaveBeenCalled();
    await app.close();
  });

  it('disconnect revokes provider tokens, tombstones local vault tokens, then marks the connection revoked', async () => {
    const services = createServices({
      connection: createConnection(),
      providerRevokeStatus: 'completed',
      registry: {
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:swiggy',
      },
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/connectors/local_test/echo/disconnect',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      connected: false,
      status: 'revoked_by_user',
      providerRevokeStatus: 'completed',
    });
    const providerRevokeInput = services.providerTokenRevokeService.revokeForDisconnect.mock
      .calls[0]?.[0];
    expect(providerRevokeInput).toMatchObject({
      environment: 'local',
      actorUserId: userId,
      userConnection: { id: connectionId },
      providerSlug: 'local_test',
      mcpServerSlug: 'echo',
      authBoundary: 'mcp_server',
      authConfigRef: 'provider-auth-config:swiggy',
    });
    expect(typeof providerRevokeInput?.requestId).toBe('string');
    const disconnectInput = services.connectionService.disconnect.mock.calls[0]?.[0];
    expect(disconnectInput).toMatchObject({
      environment: 'local',
      actorUserId: userId,
      userConnectionId: connectionId,
      providerSlug: 'local_test',
      mcpServerSlug: 'echo',
    });
    expect(typeof disconnectInput?.requestId).toBe('string');
    expect(services.vaultTokenService.revokeTokensForConnection).toHaveBeenCalledWith({
      requestId: disconnectInput?.requestId,
      environment: 'local',
      actorUserId: userId,
      userConnectionId: connectionId,
    });
    const providerRevokeCallOrder =
      services.providerTokenRevokeService.revokeForDisconnect.mock.invocationCallOrder[0];
    const vaultRevokeCallOrder =
      services.vaultTokenService.revokeTokensForConnection.mock.invocationCallOrder[0];
    const disconnectCallOrder =
      services.connectionService.disconnect.mock.invocationCallOrder[0];
    expect(providerRevokeCallOrder).toBeDefined();
    expect(vaultRevokeCallOrder).toBeDefined();
    expect(disconnectCallOrder).toBeDefined();
    expect(providerRevokeCallOrder as number).toBeLessThan(vaultRevokeCallOrder as number);
    expect(vaultRevokeCallOrder as number).toBeLessThan(disconnectCallOrder as number);
    expectNoSensitiveFields(response.json());
    await app.close();
  });

  it('disconnect treats unexpected provider revoke rejections as failed and continues local cleanup', async () => {
    const services = createServices({ connection: createConnection() });
    services.providerTokenRevokeService.revokeForDisconnect.mockRejectedValueOnce(
      new Error('provider revoke failed for ciphertext=abc123 client_secret=shh refresh_token=raw'),
    );
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/connectors/local_test/echo/disconnect',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      connected: false,
      status: 'revoked_by_user',
      providerRevokeStatus: 'failed',
    });
    expect(services.providerTokenRevokeService.revokeForDisconnect).toHaveBeenCalledOnce();
    expect(services.vaultTokenService.revokeTokensForConnection).toHaveBeenCalledOnce();
    expect(services.connectionService.disconnect).toHaveBeenCalledOnce();
    expectNoSensitiveFields(response.json());
    await app.close();
  });

  it('disconnect continues local cleanup when provider revoke fails and returns a safe provider status', async () => {
    const services = createServices({
      connection: createConnection(),
      providerRevokeStatus: 'failed',
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/connectors/local_test/echo/disconnect',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      connected: false,
      status: 'revoked_by_user',
      providerRevokeStatus: 'failed',
    });
    expect(services.providerTokenRevokeService.revokeForDisconnect).toHaveBeenCalledOnce();
    expect(services.vaultTokenService.revokeTokensForConnection).toHaveBeenCalledOnce();
    expect(services.connectionService.disconnect).toHaveBeenCalledOnce();
    expectNoSensitiveFields(response.json());
    await app.close();
  });

  it('disconnect returns a safe unavailable response when local vault tombstone fails without revoking the connection', async () => {
    const services = createServices({ connection: createConnection() });
    services.vaultTokenService.revokeTokensForConnection.mockRejectedValueOnce(
      new Error('ciphertext backend unavailable: kms://local-test-key'),
    );
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/connectors/local_test/echo/disconnect',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'connection_service_unavailable',
      message: 'Pine Connect could not update connector connection state. Try again shortly.',
    });
    expect(services.providerTokenRevokeService.revokeForDisconnect).toHaveBeenCalledOnce();
    expect(services.vaultTokenService.revokeTokensForConnection).toHaveBeenCalledOnce();
    expect(services.connectionService.disconnect).not.toHaveBeenCalled();
    expectNoSensitiveFields(response.json());
    await app.close();
  });
});
