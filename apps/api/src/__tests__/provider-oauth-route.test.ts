import cookie from '@fastify/cookie';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type { PineSessionWithUser, ResolveSessionInput } from '@pine-connect/auth';
import type { UserConnection } from '@pine-connect/connections';
import Fastify, { type FastifyInstance } from 'fastify';
import { describe, expect, it, type Mock, vi } from 'vitest';
import { PineConfigProviderOAuthConfigResolver } from '../provider-oauth/provider-oauth-config.js';
import type { ProviderOAuthClient } from '../provider-oauth/provider-oauth-client.js';
import { registerProviderOAuthRoute } from '../provider-oauth/provider-oauth-route.js';
import { InMemoryProviderOAuthStateStore } from '../provider-oauth/provider-oauth-state-store.js';
import { ProviderOAuthService } from '../provider-oauth/provider-oauth-service.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const userId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const mcpServerId = '33333333-3333-4333-8333-333333333333';
const connectionId = '44444444-4444-4444-8444-444444444444';
const newConnectionId = '45454545-4545-4545-8545-454545454545';
const tokenId = '55555555-5555-4555-8555-555555555555';
const now = new Date('2026-05-09T09:00:00.000Z');

type RegistryConnectorRecord = NonNullable<
  Awaited<ReturnType<ApiServiceBundle['registryRepository']['getMcpServerWithTools']>>
>;

interface ProviderOAuthHarness {
  readonly app: FastifyInstance;
  readonly auditWriter: AuditEventWriter & {
    readonly write: Mock<AuditEventWriter['write']>;
  };
  readonly connectionService: {
    readonly completeOAuthConnection: Mock<
      ApiServiceBundle['connectionService']['completeOAuthConnection']
    >;
  };
  readonly vaultTokenService: {
    readonly storeToken: Mock<ApiServiceBundle['vaultTokenService']['storeToken']>;
  };
  readonly oauthClient: ProviderOAuthClient & {
    readonly exchangeCode: Mock<ProviderOAuthClient['exchangeCode']>;
    readonly refreshToken: Mock<ProviderOAuthClient['refreshToken']>;
    readonly revokeToken: Mock<ProviderOAuthClient['revokeToken']>;
  };
}

describe('provider OAuth route', () => {
  it('starts provider OAuth for an oauth2 connector without exposing client secret', async () => {
    const harness = await createProviderOAuthHarness();

    const response = await harness.app.inject({
      method: 'POST',
      url: '/connectors/swiggy/instamart/connection/oauth/start',
      headers: { cookie: 'pine_connect_session=signed-session-cookie-value' },
    });

    expect(response.statusCode).toBe(200);
    const body = parseProviderOAuthStartBody(response.body);
    expect(body.expiresAt).toEqual(expect.any(String));
    const authorizationUrl = new URL(body.authorizationUrl);
    expect(authorizationUrl.origin).toBe('https://auth.swiggy.example');
    expect(authorizationUrl.searchParams.get('client_id')).toBe('swiggy-client-id');
    expect(authorizationUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authorizationUrl.searchParams.get('redirect_uri')).toBe(
      'http://127.0.0.1:4000/provider-oauth/callback',
    );
    expect(response.body).not.toMatch(/client-secret|refresh-token|access-token|cookie/iu);

    await harness.app.close();
  });

  it('blocks provider OAuth start for no-auth local endpoints', async () => {
    const harness = await createProviderOAuthHarness({ authType: 'none', authConfigRef: null });

    const response = await harness.app.inject({
      method: 'POST',
      url: '/connectors/swiggy/instamart/connection/oauth/start',
      headers: { cookie: 'pine_connect_session=signed-session-cookie-value' },
    });

    expect(response.statusCode).toBe(400);
    expect(parseJsonObject(response.body)).toMatchObject({
      error: 'provider_oauth_unavailable',
    });

    await harness.app.close();
  });

  it('completes provider OAuth callback, stores tokens, and redirects without code or state', async () => {
    const harness = await createProviderOAuthHarness();
    const start = await harness.app.inject({
      method: 'POST',
      url: '/connectors/swiggy/instamart/connection/oauth/start',
      headers: { cookie: 'pine_connect_session=signed-session-cookie-value' },
    });
    const state = new URL(
      parseProviderOAuthStartBody(start.body).authorizationUrl,
    ).searchParams.get('state');

    const callback = await harness.app.inject({
      method: 'GET',
      url: `/provider-oauth/callback?code=provider-auth-code&state=${state}`,
    });

    expect(callback.statusCode).toBe(302);
    expect(callback.headers.location).toBe(
      'http://localhost:3000/connectors/swiggy/instamart?connection=active',
    );
    expect(callback.headers.location).not.toMatch(/provider-auth-code|state=/u);
    expect(harness.oauthClient.exchangeCode).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'provider-auth-code',
        tokenUrl: 'https://auth.swiggy.example/oauth/token',
        clientId: 'swiggy-client-id',
        clientSecret: 'swiggy-client-secret',
      }),
    );
    expect(harness.connectionService.completeOAuthConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        externalAccountRef: 'swiggy-user-ref',
        scopes: ['products.read'],
      }),
    );
    expect(harness.vaultTokenService.storeToken).toHaveBeenCalledWith(
      expect.objectContaining({ tokenType: 'access_token', rawToken: 'provider-access-token' }),
    );
    expect(harness.vaultTokenService.storeToken).toHaveBeenCalledWith(
      expect.objectContaining({ tokenType: 'refresh_token', rawToken: 'provider-refresh-token' }),
    );

    await harness.app.close();
  });

  it('reconnects an existing provider OAuth connection and stores rotated tokens against the same connection', async () => {
    const harness = await createProviderOAuthHarness({
      existingConnectionStatus: 'reconnect_required',
    });
    const start = await harness.app.inject({
      method: 'POST',
      url: '/connectors/swiggy/instamart/connection/oauth/start',
      headers: { cookie: 'pine_connect_session=signed-session-cookie-value' },
    });
    const state = new URL(
      parseProviderOAuthStartBody(start.body).authorizationUrl,
    ).searchParams.get('state');

    const response = await harness.app.inject({
      method: 'GET',
      url: `/provider-oauth/callback?code=provider-auth-code&state=${state}`,
    });

    expect(response.statusCode).toBe(302);
    expect(harness.connectionService.completeOAuthConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      }),
    );
    expect(harness.vaultTokenService.storeToken).toHaveBeenCalledWith(
      expect.objectContaining({
        userConnectionId: connectionId,
        tokenType: 'access_token',
      }),
    );
    expect(harness.vaultTokenService.storeToken).toHaveBeenCalledWith(
      expect.objectContaining({
        userConnectionId: connectionId,
        tokenType: 'refresh_token',
      }),
    );
    expect(response.headers.location).not.toMatch(
      /provider-auth-code|state=|provider-access-token|provider-refresh-token|swiggy-client-secret|ciphertext/iu,
    );
    expect(response.body).not.toMatch(
      /provider-auth-code|provider-access-token|provider-refresh-token|swiggy-client-secret|ciphertext/iu,
    );
    expect(JSON.stringify(harness.auditWriter.write.mock.calls)).not.toMatch(
      /provider-auth-code|provider-access-token|provider-refresh-token|swiggy-client-secret|ciphertext/iu,
    );

    await harness.app.close();
  });

  it('rejects invalid provider OAuth state without leaking callback values', async () => {
    const harness = await createProviderOAuthHarness();

    const response = await harness.app.inject({
      method: 'GET',
      url: '/provider-oauth/callback?code=raw-code&state=invalid-state',
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(
      'http://localhost:3000/connectors?connection_error=provider_oauth_unavailable',
    );
    expect(response.headers.location).not.toMatch(/raw-code|invalid-state/u);

    await harness.app.close();
  });
});

interface ProviderOAuthHarnessOptions {
  readonly authType?: RegistryConnectorRecord['endpoints'][number]['authType'];
  readonly authConfigRef?: RegistryConnectorRecord['endpoints'][number]['authConfigRef'];
  readonly existingConnectionStatus?: UserConnection['status'];
}

async function createProviderOAuthHarness(
  endpointOverrides: ProviderOAuthHarnessOptions = {},
): Promise<ProviderOAuthHarness> {
  const { authType, authConfigRef, existingConnectionStatus } = endpointOverrides;
  const registryOverrides: {
    readonly authType?: RegistryConnectorRecord['endpoints'][number]['authType'];
    readonly authConfigRef?: RegistryConnectorRecord['endpoints'][number]['authConfigRef'];
  } = {
    ...(authType === undefined ? {} : { authType }),
    ...(authConfigRef === undefined ? {} : { authConfigRef }),
  };
  const config = createApiTestConfig({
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
  const auditWriter = createAuditWriter();
  const connectionService = {
    completeOAuthConnection: vi.fn<
      ApiServiceBundle['connectionService']['completeOAuthConnection']
    >((input) =>
      Promise.resolve({
        connection: createConnection({
          id: existingConnectionStatus ? connectionId : newConnectionId,
          authBoundary: input.authBoundary,
          mcpServerId: input.authBoundary === 'provider' ? null : input.mcpServerId,
          externalAccountRef: input.externalAccountRef,
          scopes: [...input.scopes],
          status: 'active',
        }),
      }),
    ),
  };
  const vaultTokenService = {
    storeToken: vi.fn<ApiServiceBundle['vaultTokenService']['storeToken']>((input) =>
      Promise.resolve({
        token: {
          id: tokenId,
          userConnectionId: input.userConnectionId,
          tokenType: input.tokenType,
          keyId: 'local',
          keyVersion: 'local-v1',
          algorithm: 'AES-256-GCM',
          expiresAt: input.expiresAt,
          scopes: [...input.scopes],
          createdAt: now,
          updatedAt: now,
          rotatedAt: null,
          revokedAt: null,
        },
      }),
    ),
  };
  const oauthClient: ProviderOAuthHarness['oauthClient'] = {
    exchangeCode: vi.fn<ProviderOAuthClient['exchangeCode']>(() =>
      Promise.resolve({
        accessToken: 'provider-access-token',
        refreshToken: 'provider-refresh-token',
        expiresAt: new Date('2026-05-09T10:00:00.000Z'),
        scopes: ['products.read'],
        externalAccountRef: 'swiggy-user-ref',
      }),
    ),
    refreshToken: vi.fn(),
    revokeToken: vi.fn<ProviderOAuthClient['revokeToken']>(() =>
      Promise.resolve({ revoked: true }),
    ),
  };
  const service = new ProviderOAuthService({
    config,
    registryRepository: createRegistryRepository(registryOverrides),
    configResolver: new PineConfigProviderOAuthConfigResolver(config),
    stateStore: new InMemoryProviderOAuthStateStore(),
    oauthClient,
    connectionService,
    vaultTokenService,
    auditWriter,
    now: () => now,
  });
  const app = Fastify({ genReqId: () => 'provider-oauth-route-test' });

  await app.register(cookie, { secret: config.session.secret });
  await registerProviderOAuthRoute(app, config, {
    authService: createAuthService(),
    providerOAuthService: service,
  });

  return { app, auditWriter, connectionService, vaultTokenService, oauthClient };
}

function createAuthService(): Pick<ApiServiceBundle['authService'], 'resolveSession'> {
  return {
    resolveSession: vi.fn<ApiServiceBundle['authService']['resolveSession']>(
      (input: ResolveSessionInput): Promise<PineSessionWithUser> => {
        const { sessionCookieValue } = input;

        if (sessionCookieValue !== 'signed-session-cookie-value') {
          throw new Error('Invalid Pine Connect session');
        }

        return Promise.resolve({
          id: '66666666-6666-4666-8666-666666666666',
          userId,
          sessionBinding: 'test-session-binding',
          roles: ['end_user'],
          createdAt: now,
          expiresAt: now,
          revokedAt: null,
          user: {
            id: userId,
            authProvider: 'dev',
            authSubject: 'local-user@pineconnect.local',
            email: 'local-user@pineconnect.local',
            displayName: 'Local Test User',
            roles: ['end_user'],
            status: 'active',
          },
        });
      },
    ),
  };
}

function createRegistryRepository(
  endpointOverrides: {
    readonly authType?: RegistryConnectorRecord['endpoints'][number]['authType'];
    readonly authConfigRef?: RegistryConnectorRecord['endpoints'][number]['authConfigRef'];
  } = {},
): Pick<ApiServiceBundle['registryRepository'], 'getMcpServerWithTools'> {
  return {
    getMcpServerWithTools: vi.fn<ApiServiceBundle['registryRepository']['getMcpServerWithTools']>(
      () => Promise.resolve(createRegistryConnector(endpointOverrides)),
    ),
  };
}

function createRegistryConnector(
  endpointOverrides: {
    readonly authType?: RegistryConnectorRecord['endpoints'][number]['authType'];
    readonly authConfigRef?: RegistryConnectorRecord['endpoints'][number]['authConfigRef'];
  } = {},
): RegistryConnectorRecord {
  return {
    provider: {
      id: providerId,
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    },
    server: {
      id: mcpServerId,
      providerId,
      categoryId: '77777777-7777-4777-8777-777777777777',
      slug: 'instamart',
      displayName: 'Instamart',
      description: 'Swiggy Instamart MCP server.',
      authBoundary: 'mcp_server',
      status: 'active',
    },
    categorySlug: 'commerce',
    endpoints: [
      {
        id: '88888888-8888-4888-8888-888888888888',
        mcpServerId,
        environment: 'local',
        endpointUrl: 'https://mcp.swiggy.example/instamart',
        transport: 'streamable_http',
        authType: endpointOverrides.authType ?? 'oauth2',
        authConfigRef:
          endpointOverrides.authConfigRef === undefined
            ? 'provider-auth-config:swiggy'
            : endpointOverrides.authConfigRef,
        status: 'active',
      },
    ],
    tools: [
      {
        id: '99999999-9999-4999-8999-999999999999',
        mcpServerId,
        name: 'list_products',
        wireName: 'swiggy__instamart__list_products',
        displayName: 'List Products',
        description: 'Lists products.',
        inputSchema: {},
        outputSchema: {},
        requiredScopes: ['products.read'],
        riskLevel: 'low',
        defaultPermission: 'ask_user',
        defaultVisibility: 'visible',
        status: 'active',
        discoveredAt: null,
      },
    ],
  };
}

function createConnection(
  overrides: Partial<UserConnection> & Pick<UserConnection, 'status'> = { status: 'active' },
): UserConnection {
  const { status, ...connectionOverrides } = overrides;

  return {
    id: connectionId,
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
    ...connectionOverrides,
  };
}

function createAuditWriter(): AuditEventWriter & {
  readonly write: Mock<AuditEventWriter['write']>;
} {
  return {
    write: vi.fn<AuditEventWriter['write']>((event) => {
      auditEventSchema.parse(event);
      return Promise.resolve();
    }),
  };
}

function parseProviderOAuthStartBody(body: string): {
  readonly authorizationUrl: string;
  readonly expiresAt: string;
} {
  const parsed = parseJsonObject(body);
  if (typeof parsed.authorizationUrl !== 'string' || typeof parsed.expiresAt !== 'string') {
    throw new Error('Invalid provider OAuth start response.');
  }

  return {
    authorizationUrl: parsed.authorizationUrl,
    expiresAt: parsed.expiresAt,
  };
}

function parseJsonObject(body: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(body);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Expected JSON object response.');
  }

  return parsed as Record<string, unknown>;
}
