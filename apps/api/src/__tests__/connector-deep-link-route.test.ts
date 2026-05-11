import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();

const validSession = 'opaque-session-token_opaque-session-token';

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
    readonly deepLinkService?: ApiServiceBundle['deepLinkService'];
    readonly auditWriter?: ApiServiceBundle['auditWriter'];
  } = {},
): ApiLegacyServiceBundle {
  const roles = overrides.roles ?? (['end_user'] satisfies PineRole[]);

  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      continueWithIdentity: vi.fn(),
      resolveSession: vi.fn(({ sessionCookieValue }: { readonly sessionCookieValue?: string | null }) => {
        if (sessionCookieValue !== 'signed-session-cookie-value') {
          throw new Error('Invalid Pine Connect session');
        }

        const now = new Date('2026-05-07T00:00:00.000Z');
        return Promise.resolve({
          id: '22222222-2222-4222-8222-222222222222',
          userId: '11111111-1111-4111-8111-111111111111',
          sessionBinding: 'test-session-binding',
          roles: [...roles],
          createdAt: now,
          expiresAt: now,
          revokedAt: null,
          user: {
            id: '11111111-1111-4111-8111-111111111111',
            authProvider: 'dev' as const,
            authSubject: 'local-user@pineconnect.local',
            email: 'local-user@pineconnect.local',
            displayName: 'Local Test User',
            roles: [...roles],
            status: 'active' as const,
          },
        });
      }),
      logout: vi.fn(),
    },
    registryRepository: {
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
      getMcpServerWithTools: vi.fn(),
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
    },
    deepLinkService: overrides.deepLinkService ?? {
      create: vi.fn(),
      consume: vi.fn(() =>
        Promise.resolve({
          status: 'consumed',
          target: {
            providerSlug: 'swiggy',
            mcpServerSlug: 'instamart',
            action: 'connect_connector',
            environment: 'local',
          },
        } as const),
      ),
    },
    auditWriter: overrides.auditWriter ?? createAuditWriter(),
    mcpOAuthService: createMcpOAuthService(),
  } as ApiLegacyServiceBundle;
}

function createMcpOAuthService(): ApiServiceBundle['mcpOAuthService'] {
  return {
    registerClient: vi.fn(),
    createAuthorizationCode: vi.fn(),
    exchangeAuthorizationCode: vi.fn(),
    verifyAccessToken: vi.fn(),
  };
}

describe('connector deep-link consume route', () => {
  it('consumes a valid connect deep link with local connection persistence available', async () => {
    const deepLinkService: ApiServiceBundle['deepLinkService'] = {
      create: vi.fn(),
      consume: vi.fn(() =>
        Promise.resolve({
          status: 'consumed',
          target: {
            providerSlug: 'swiggy',
            mcpServerSlug: 'instamart',
            action: 'connect_connector',
            environment: 'local',
          },
        } as const),
      ),
    };
    const auditWriter = createAuditWriter();
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ deepLinkService, auditWriter }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/connector-deep-links/consume',
      headers: {
        cookie: `${config.session.cookieName}=signed-session-cookie-value`,
        'x-request-id': 'req-deep-link-allow',
      },
      payload: {
        session: validSession,
        action: 'connect_connector',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      valid: true,
      action: 'connect_connector',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      connectionPersistenceAvailable: true,
      message: 'Connector authorization can be completed in this local demo.',
    });
    expect(deepLinkService.consume).toHaveBeenCalledWith({
      token: validSession,
      userId: '11111111-1111-4111-8111-111111111111',
      action: 'connect_connector',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
    });
    expect(auditWriter.write).toHaveBeenCalledWith({
      eventType: 'deeplink.connect_connector',
      actorUserId: '11111111-1111-4111-8111-111111111111',
      targetType: 'mcp_server',
      targetId: 'swiggy/instamart',
      requestId: 'req-deep-link-allow',
      environment: 'local',
      decision: 'allow',
      reason: 'deep_link_consumed',
      metadata: {
        action: 'connect_connector',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      },
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('opaque-session-token');
    expect(response.body).not.toContain('opaque-session-token');
    await app.close();
  });

  it('consumes a valid manage-permissions deep link with local permission persistence available', async () => {
    const deepLinkService: ApiServiceBundle['deepLinkService'] = {
      create: vi.fn(),
      consume: vi.fn(() =>
        Promise.resolve({
          status: 'consumed',
          target: {
            providerSlug: 'swiggy',
            mcpServerSlug: 'instamart',
            action: 'manage_permissions',
            environment: 'local',
          },
        } as const),
      ),
    };
    const auditWriter = createAuditWriter();
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ deepLinkService, auditWriter }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/connector-deep-links/consume',
      headers: {
        cookie: `${config.session.cookieName}=signed-session-cookie-value`,
        'x-request-id': 'req-deep-link-permissions-allow',
      },
      payload: {
        session: validSession,
        action: 'manage_permissions',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      valid: true,
      action: 'manage_permissions',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      permissionPersistenceAvailable: true,
      message: 'Tool permissions can be managed in this local demo.',
    });
    expect(deepLinkService.consume).toHaveBeenCalledWith({
      token: validSession,
      userId: '11111111-1111-4111-8111-111111111111',
      action: 'manage_permissions',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
    });
    expect(auditWriter.write).toHaveBeenCalledWith({
      eventType: 'deeplink.manage_permissions',
      actorUserId: '11111111-1111-4111-8111-111111111111',
      targetType: 'mcp_server',
      targetId: 'swiggy/instamart',
      requestId: 'req-deep-link-permissions-allow',
      environment: 'local',
      decision: 'allow',
      reason: 'deep_link_consumed',
      metadata: {
        action: 'manage_permissions',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      },
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('opaque-session-token');
    expect(response.body).not.toContain('opaque-session-token');
    await app.close();
  });

  it('does not return stale Slice 6 deferred persistence copy', async () => {
    const app = await buildApiApp(config, { serviceFactory: () => createServices() });

    const response = await app.inject({
      method: 'POST',
      url: '/connector-deep-links/consume',
      headers: {
        cookie: `${config.session.cookieName}=signed-session-cookie-value`,
      },
      payload: {
        session: validSession,
        action: 'connect_connector',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.body).not.toContain('Slice 6');
    expect(response.body).not.toContain('arrives');
    await app.close();
  });

  it('returns a generic invalid response for expired, consumed, missing, or wrong-user links', async () => {
    const auditWriter = createAuditWriter();
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          deepLinkService: {
            create: vi.fn(),
            consume: vi.fn(() => Promise.resolve({ status: 'invalid_or_expired' } as const)),
          },
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/connector-deep-links/consume',
      headers: {
        cookie: `${config.session.cookieName}=signed-session-cookie-value`,
        'x-request-id': 'req-deep-link-deny',
      },
      payload: {
        session: validSession,
        action: 'manage_permissions',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      },
    });

    expect(response.statusCode).toBe(410);
    expect(response.json()).toEqual({
      valid: false,
      error: 'deep_link_unavailable',
      message:
        'This Pine Connect link is no longer available. Start the action again from your AI client or dashboard.',
    });
    expect(auditWriter.write).toHaveBeenCalledWith({
      eventType: 'deeplink.manage_permissions',
      actorUserId: '11111111-1111-4111-8111-111111111111',
      targetType: 'mcp_server',
      targetId: 'swiggy/instamart',
      requestId: 'req-deep-link-deny',
      environment: 'local',
      decision: 'deny',
      reason: 'invalid_or_expired',
      metadata: {
        action: 'manage_permissions',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      },
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('opaque-session-token');
    expect(response.body).not.toContain('opaque-session-token');
    await app.close();
  });

  it('rejects unauthenticated consume requests', async () => {
    const app = await buildApiApp(config, { serviceFactory: () => createServices() });

    const response = await app.inject({
      method: 'POST',
      url: '/connector-deep-links/consume',
      payload: {
        session: validSession,
        action: 'connect_connector',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      error: 'authentication_required',
      message: 'Sign in to Pine Connect to continue.',
    });
    expect(response.body).not.toContain('opaque-session-token');
    await app.close();
  });

  it('rejects authenticated users without the end_user role', async () => {
    const auditWriter = createAuditWriter();
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ roles: ['pine_readonly_admin'], auditWriter }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/connector-deep-links/consume',
      headers: {
        cookie: `${config.session.cookieName}=signed-session-cookie-value`,
        'x-request-id': 'req-deep-link-role-deny',
      },
      payload: {
        session: validSession,
        action: 'connect_connector',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'insufficient_role',
      message: 'Your Pine Connect account cannot access the user connector portal.',
    });
    expect(auditWriter.write).toHaveBeenCalledWith({
      eventType: 'deeplink.connect_connector',
      actorUserId: '11111111-1111-4111-8111-111111111111',
      targetType: 'mcp_server',
      targetId: 'swiggy/instamart',
      requestId: 'req-deep-link-role-deny',
      environment: 'local',
      decision: 'deny',
      reason: 'insufficient_role',
      metadata: {
        action: 'connect_connector',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      },
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('opaque-session-token');
    expect(response.body).not.toContain('opaque-session-token');
    await app.close();
  });

  it('returns a safe validation error for invalid consume requests', async () => {
    const auditWriter = createAuditWriter();
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ auditWriter }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/connector-deep-links/consume',
      headers: {
        cookie: `${config.session.cookieName}=signed-session-cookie-value`,
        'x-request-id': 'req-deep-link-invalid-body',
      },
      payload: {
        session: validSession,
        action: 'connect-connector',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_deep_link_request',
      message: 'Pine Connect could not validate this connector link.',
    });
    expect(auditWriter.write).toHaveBeenCalledWith({
      eventType: 'deeplink.consume',
      actorUserId: '11111111-1111-4111-8111-111111111111',
      targetType: 'connector_deep_link',
      targetId: null,
      requestId: 'req-deep-link-invalid-body',
      environment: 'local',
      decision: 'deny',
      reason: 'invalid_deep_link_request',
      metadata: {},
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('opaque-session-token');
    expect(response.body).not.toContain('opaque-session-token');
    await app.close();
  });
});
