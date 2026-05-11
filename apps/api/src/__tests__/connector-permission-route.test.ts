import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import { describe, expect, it, type Mock, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import { writeConnectionPermissionAuditEvent } from '../connections/connection-audit.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const userId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const mcpServerId = '33333333-3333-4333-8333-333333333333';
const echoToolId = '44444444-4444-4444-8444-444444444444';
const otherServerToolId = '55555555-5555-4555-8555-555555555555';
const hiddenToolId = '77777777-7777-4777-8777-777777777777';
const inactiveToolId = '88888888-8888-4888-8888-888888888888';
const now = new Date('2026-05-07T12:00:00.000Z');

type RegistryConnectorRecord = NonNullable<
  Awaited<ReturnType<ApiServiceBundle['registryRepository']['getMcpServerWithTools']>>
>;

type PermissionServiceMock = {
  readonly listToolPermissions: Mock<ApiServiceBundle['permissionService']['listToolPermissions']>;
  readonly setToolPermission: Mock<ApiServiceBundle['permissionService']['setToolPermission']>;
  readonly revokeToolPermission: Mock<
    ApiServiceBundle['permissionService']['revokeToolPermission']
  >;
};

interface PermissionRouteServiceBundle {
  readonly authService: ApiLegacyServiceBundle['authService'];
  readonly registryRepository: ApiLegacyServiceBundle['registryRepository'];
  readonly deepLinkService: ApiLegacyServiceBundle['deepLinkService'];
  readonly auditWriter: ApiLegacyServiceBundle['auditWriter'];
  readonly mcpOAuthService: ApiLegacyServiceBundle['mcpOAuthService'];
  readonly permissionService: PermissionServiceMock;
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
    readonly registry?: RegistryConnectorOverrides;
  } = {},
): PermissionRouteServiceBundle {
  const roles = overrides.roles ?? (['end_user'] satisfies PineRole[]);
  const auditWriter = overrides.auditWriter ?? createAuditWriter();
  const permissionService: PermissionServiceMock = {
    listToolPermissions: vi.fn<ApiServiceBundle['permissionService']['listToolPermissions']>(() =>
      Promise.resolve([
        {
          toolId: echoToolId,
          name: 'echo',
          wireName: 'local_test__echo',
          displayName: 'Echo',
          riskLevel: 'low',
          defaultPermission: 'ask_user',
          permission: 'deny',
          source: 'default_ask_user',
        },
      ]),
    ),
    setToolPermission: vi.fn<ApiServiceBundle['permissionService']['setToolPermission']>(
      async (input) => {
        await writeConnectionPermissionAuditEvent({
          writer: auditWriter,
          eventType: 'permission.granted',
          actorUserId: input.actorUserId,
          mcpToolId: input.mcpToolId,
          requestId: input.requestId,
          environment: input.environment,
          providerSlug: input.providerSlug,
          mcpServerSlug: input.mcpServerSlug,
          permission: input.permission,
        });

        return {
          toolId: input.mcpToolId,
          permission: input.permission,
          source: input.permission === 'allow' ? 'explicit_allow' : 'explicit_deny',
        };
      },
    ),
    revokeToolPermission: vi.fn<ApiServiceBundle['permissionService']['revokeToolPermission']>(
      async (input) => {
        await writeConnectionPermissionAuditEvent({
          writer: auditWriter,
          eventType: 'permission.revoked',
          actorUserId: input.actorUserId,
          mcpToolId: input.mcpToolId,
          requestId: input.requestId,
          environment: input.environment,
          providerSlug: input.providerSlug,
          mcpServerSlug: input.mcpServerSlug,
          reason: 'user_permission_revoked',
          effectivePermission: {
            permission: 'deny',
            source: 'default_ask_user',
          },
        });

        return {
          toolId: input.mcpToolId,
          permission: 'deny',
          source: 'default_ask_user',
        };
      },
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
    permissionService,
  } as unknown as PermissionRouteServiceBundle;
}

interface RegistryConnectorOverrides {
  readonly providerStatus?: RegistryConnectorRecord['provider']['status'];
  readonly serverStatus?: RegistryConnectorRecord['server']['status'];
  readonly authBoundary?: RegistryConnectorRecord['server']['authBoundary'];
  readonly endpointEnvironment?: RegistryConnectorRecord['endpoints'][number]['environment'];
  readonly endpointStatus?: RegistryConnectorRecord['endpoints'][number]['status'];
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
      authBoundary: overrides.authBoundary ?? ('mcp_server' as const),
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
        authType: 'none' as const,
        authConfigRef: null,
        status: overrides.endpointStatus ?? 'active',
      },
    ],
    tools: [
      {
        id: echoToolId,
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
      {
        id: hiddenToolId,
        mcpServerId,
        name: 'delete_catalog',
        wireName: 'local_test__delete_catalog',
        displayName: 'Delete catalog',
        description: 'Deletes catalog rows.',
        inputSchema: {},
        outputSchema: {},
        requiredScopes: ['echo.write'],
        riskLevel: 'restricted' as const,
        defaultPermission: 'deny' as const,
        defaultVisibility: 'hidden' as const,
        status: 'active' as const,
        discoveredAt: null,
      },
      {
        id: inactiveToolId,
        mcpServerId,
        name: 'sync_catalog',
        wireName: 'local_test__sync_catalog',
        displayName: 'Sync catalog',
        description: 'Synchronizes catalog rows.',
        inputSchema: {},
        outputSchema: {},
        requiredScopes: ['echo.write'],
        riskLevel: 'medium' as const,
        defaultPermission: 'ask_user' as const,
        defaultVisibility: 'visible' as const,
        status: 'disabled' as const,
        discoveredAt: null,
      },
      {
        id: '99999999-9999-4999-8999-999999999999',
        mcpServerId,
        name: 'reverse',
        wireName: 'local_test__reverse',
        displayName: 'Reverse',
        description: 'Reverses input.',
        inputSchema: {},
        outputSchema: {},
        requiredScopes: ['echo.read'],
        riskLevel: 'low' as const,
        defaultPermission: 'allow_after_connection' as const,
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

  expect(serialized).not.toMatch(
    /token|ciphertext|refresh|secret|access[_-]?token|raw[_-]?token/iu,
  );
}

describe('connector permission routes', () => {
  it('returns effective tool permissions for the selected connector', async () => {
    const services = createServices();
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/connectors/local_test/echo/permissions',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      providerSlug: 'local_test',
      mcpServerSlug: 'echo',
      tools: [
        {
          toolId: echoToolId,
          name: 'echo',
          wireName: 'local_test__echo',
          displayName: 'Echo',
          riskLevel: 'low',
          defaultPermission: 'ask_user',
          permission: 'deny',
          source: 'default_ask_user',
        },
      ],
    });
    const listInput = services.permissionService.listToolPermissions.mock.calls[0]?.[0];
    expect(listInput).toMatchObject({
      environment: 'local',
      actorUserId: userId,
      userId,
      providerId,
      providerSlug: 'local_test',
      mcpServerId,
      mcpServerSlug: 'echo',
      authBoundary: 'mcp_server',
      tools: [
        {
          mcpToolId: echoToolId,
          defaultPermission: 'ask_user',
          requiredScopes: ['echo.read'],
        },
        {
          mcpToolId: '99999999-9999-4999-8999-999999999999',
          defaultPermission: 'allow_after_connection',
          requiredScopes: ['echo.read'],
        },
      ],
    });
    expect(typeof listInput?.requestId).toBe('string');
    expectNoSensitiveFields(response.json());
    await app.close();
  });

  it.each([
    ['inactive provider', { providerStatus: 'disabled' as const }],
    ['inactive server', { serverStatus: 'disabled' as const }],
    ['no active endpoint for environment', { endpointEnvironment: 'uat' as const }],
  ])('rejects permission lists when the connector has %s', async (_caseName, registry) => {
    const services = createServices({ registry });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/connectors/local_test/echo/permissions',
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'connector_not_found',
      message: 'Pine Connect could not find that connector.',
    });
    expect(services.permissionService.listToolPermissions).not.toHaveBeenCalled();
    await app.close();
  });

  it.each(['allow', 'deny'] as const)(
    'sets %s as an explicit tool permission',
    async (permission) => {
      const auditWriter = createAuditWriter();
      const services = createServices({ auditWriter });
      const app = await buildApiApp(config, {
        serviceFactory: () => services,
      });

      const response = await app.inject({
        method: 'PUT',
        url: `/connectors/local_test/echo/permissions/${echoToolId}`,
        headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
        payload: { permission },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        toolId: echoToolId,
        permission,
        source: permission === 'allow' ? 'explicit_allow' : 'explicit_deny',
      });
      const setInput = services.permissionService.setToolPermission.mock.calls[0]?.[0];
      expect(setInput).toMatchObject({
        environment: 'local',
        actorUserId: userId,
        userId,
        providerId,
        providerSlug: 'local_test',
        mcpServerId,
        mcpServerSlug: 'echo',
        authBoundary: 'mcp_server',
        mcpToolId: echoToolId,
        defaultPermission: 'ask_user',
        requiredScopes: ['echo.read'],
        permission,
      });
      expect(typeof setInput?.requestId).toBe('string');
      expect(auditWriter.write).toHaveBeenCalledWith({
        eventType: 'permission.granted',
        actorUserId: userId,
        targetType: 'mcp_tool',
        targetId: echoToolId,
        requestId: setInput?.requestId,
        environment: 'local',
        decision: permission,
        reason: 'user_permission_granted',
        metadata: {
          providerSlug: 'local_test',
          mcpServerSlug: 'echo',
          permission,
          source: 'user',
        },
      });
      expectNoSensitiveFields(response.json());
      expectNoSensitiveFields(auditWriter.write.mock.calls);
      await app.close();
    },
  );

  it('revokes an explicit tool permission', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ auditWriter });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'DELETE',
      url: `/connectors/local_test/echo/permissions/${echoToolId}`,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      toolId: echoToolId,
      permission: 'deny',
      source: 'default_ask_user',
    });
    const revokeInput = services.permissionService.revokeToolPermission.mock.calls[0]?.[0];
    expect(revokeInput).toMatchObject({
      environment: 'local',
      actorUserId: userId,
      userId,
      providerId,
      providerSlug: 'local_test',
      mcpServerId,
      mcpServerSlug: 'echo',
      authBoundary: 'mcp_server',
      mcpToolId: echoToolId,
      defaultPermission: 'ask_user',
      requiredScopes: ['echo.read'],
    });
    expect(typeof revokeInput?.requestId).toBe('string');
    expect(auditWriter.write).toHaveBeenCalledWith({
      eventType: 'permission.revoked',
      actorUserId: userId,
      targetType: 'mcp_tool',
      targetId: echoToolId,
      requestId: revokeInput?.requestId,
      environment: 'local',
      decision: 'deny',
      reason: 'user_permission_revoked',
      metadata: {
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
        permission: 'deny',
        source: 'default_ask_user',
      },
    });
    expectNoSensitiveFields(response.json());
    expectNoSensitiveFields(auditWriter.write.mock.calls);
    await app.close();
  });

  it('passes provider-boundary connector metadata and tool scopes to permission service', async () => {
    const services = createServices({ registry: { authBoundary: 'provider' } });
    services.permissionService.setToolPermission.mockImplementationOnce((input) =>
      Promise.resolve({
        toolId: input.mcpToolId,
        permission: 'deny',
        source: 'missing_required_scope',
      }),
    );
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'PUT',
      url: `/connectors/local_test/echo/permissions/${echoToolId}`,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
      payload: { permission: 'allow' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      toolId: echoToolId,
      permission: 'deny',
      source: 'missing_required_scope',
    });
    expect(services.permissionService.setToolPermission).toHaveBeenCalledWith(
      expect.objectContaining({
        authBoundary: 'provider',
        requiredScopes: ['echo.read'],
      }),
    );
    expectNoSensitiveFields(response.json());
    await app.close();
  });

  it('rejects mutations for tools from a different MCP server', async () => {
    const services = createServices();
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'PUT',
      url: `/connectors/local_test/echo/permissions/${otherServerToolId}`,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
      payload: { permission: 'allow' },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'tool_not_found',
      message: 'Pine Connect could not find that tool for this connector.',
    });
    expect(services.permissionService.setToolPermission).not.toHaveBeenCalled();
    expectNoSensitiveFields(response.json());
    await app.close();
  });

  it.each([
    ['hidden', hiddenToolId],
    ['inactive', inactiveToolId],
  ])('rejects mutations for %s tools', async (_caseName, toolId) => {
    const services = createServices();
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'PUT',
      url: `/connectors/local_test/echo/permissions/${toolId}`,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
      payload: { permission: 'allow' },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'tool_not_found',
      message: 'Pine Connect could not find that tool for this connector.',
    });
    expect(services.permissionService.setToolPermission).not.toHaveBeenCalled();
    expectNoSensitiveFields(response.json());
    await app.close();
  });
});

describe('connection permission audit helper', () => {
  it.each([
    ['allow', { permission: 'allow' as const, source: 'default_allow_after_connection' as const }],
    ['deny', { permission: 'deny' as const, source: 'inactive_connection' as const }],
  ])(
    'audits permission revokes with the effective %s decision',
    async (decision, effectivePermission) => {
      const auditWriter = createAuditWriter();

      await writeConnectionPermissionAuditEvent({
        writer: auditWriter,
        eventType: 'permission.revoked',
        actorUserId: userId,
        mcpToolId: echoToolId,
        requestId: 'req-audit',
        environment: 'local',
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
        reason: 'user_permission_revoked',
        effectivePermission,
      });

      expect(auditWriter.write).toHaveBeenCalledWith({
        eventType: 'permission.revoked',
        actorUserId: userId,
        targetType: 'mcp_tool',
        targetId: echoToolId,
        requestId: 'req-audit',
        environment: 'local',
        decision,
        reason: 'user_permission_revoked',
        metadata: {
          providerSlug: 'local_test',
          mcpServerSlug: 'echo',
          permission: decision,
          source: effectivePermission.source,
        },
      });
    },
  );
});
