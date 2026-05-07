import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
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
): ApiServiceBundle {
  const roles = overrides.roles ?? (['end_user'] satisfies PineRole[]);

  return {
    authService: {
      continueAsLocalUser: vi.fn(),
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
      listProviderServers: vi.fn(),
      getMcpServerWithTools: vi.fn(),
      listMcpServerCatalog: vi.fn(),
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
  } as ApiServiceBundle;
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
  it('consumes a valid connect deep link for the authenticated end user', async () => {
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
      connectionPersistenceAvailable: false,
      message: 'Connector authorization can start here. Provider token storage arrives in Slice 6.',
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
