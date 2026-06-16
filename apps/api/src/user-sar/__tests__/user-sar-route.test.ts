import type { AuditEvent, AuditEventWriter } from '@pine-connect/audit';
import { auditEventSchema } from '@pine-connect/audit';
import type { PineRole } from '@pine-connect/auth';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../../runtime/api-service-factory.js';
import { createApiTestConfig } from '../../__tests__/api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';
const endUserId = '14141414-1414-4141-8141-141414141414';

function createAuditWriter(): AuditEventWriter & {
  readonly write: ReturnType<typeof vi.fn<(event: AuditEvent) => Promise<void>>>;
} {
  return {
    write: vi.fn<(event: AuditEvent) => Promise<void>>((event) => {
      auditEventSchema.parse(event);
      return Promise.resolve();
    }),
  };
}

function createRegistryRepository(): ApiLegacyServiceBundle['registryRepository'] {
  const fn = vi.fn();
  return {
    upsertCategory: fn, upsertProvider: fn, upsertMcpServer: fn,
    upsertMcpEndpoint: fn, upsertMcpTool: fn,
    createAdminProvider: fn, updateAdminProvider: fn, updateAdminProviderStatus: fn,
    createAdminMcpServer: fn, updateAdminMcpServer: fn, updateAdminMcpServerStatus: fn,
    listProviderServers: fn, listMcpServerCatalog: fn, getAdminRegistrySummary: fn,
    listAdminProviders: fn, getAdminProvider: fn, listAdminMcpServers: fn,
    listAdminMcpEndpoints: fn, getAdminMcpEndpoint: fn, recordDiscoveredMcpTools: fn,
    listAdminMcpTools: fn, updateAdminMcpTool: fn, updateAdminMcpToolStatus: fn,
    createAdminMcpEndpoint: fn, updateAdminMcpEndpoint: fn, updateAdminMcpEndpointStatus: fn,
    getMcpServerWithTools: fn,
  };
}

function createAuthService(roles: PineRole[] = ['end_user']): ApiServiceBundle['authService'] {
  return {
    continueAsLocalUser: vi.fn(),
    continueWithIdentity: vi.fn(),
    resolveSession: vi.fn(({ sessionCookieValue }) => {
      if (sessionCookieValue !== signedSessionCookie) {
        throw new Error('Invalid Pine Connect session');
      }
      const now = new Date('2026-06-01T00:00:00.000Z');
      return Promise.resolve({
        id: 'session-id-1',
        userId: endUserId,
        sessionBinding: 'hashed-binding',
        roles: [...roles],
        createdAt: now,
        expiresAt: now,
        revokedAt: null,
        user: {
          id: endUserId,
          authProvider: 'keycloak' as const,
          authSubject: 'keycloak|end-user',
          email: 'jane@example.com',
          displayName: 'Jane Doe',
          roles: [...roles],
          status: 'active' as const,
        },
      });
    }),
    logout: vi.fn(),
  };
}

type TestServices = ApiLegacyServiceBundle & {
  readonly userRepository: NonNullable<ApiLegacyServiceBundle['userRepository']>;
  readonly connectionRepository: NonNullable<ApiLegacyServiceBundle['connectionRepository']>;
  readonly permissionRepository: NonNullable<ApiLegacyServiceBundle['permissionRepository']>;
  readonly auditEventReader: NonNullable<ApiLegacyServiceBundle['auditEventReader']>;
};

function createServices(
  overrides: {
    auditWriter?: AuditEventWriter & { readonly write: ReturnType<typeof vi.fn> };
    roles?: PineRole[];
  } = {},
): TestServices {
  const auditWriter = overrides.auditWriter ?? createAuditWriter();
  const noop = vi.fn();

  return {
    authService: createAuthService(overrides.roles ?? ['end_user']),
    registryRepository: createRegistryRepository(),
    deepLinkService: { create: noop, consume: noop },
    keycloakAuthStateStore: { save: noop, consume: noop },
    mcpOAuthService: {
      registerClient: noop, createAuthorizationCode: noop,
      exchangeAuthorizationCode: noop, verifyAccessToken: noop,
    },
    auditWriter,
    auditEventReader: {
      listAuditEvents: vi.fn(() => Promise.resolve({ events: [], limit: 50 })),
      getOperationsSummary: vi.fn(() =>
        Promise.resolve({
          environment: 'local' as const,
          generatedAt: new Date().toISOString(),
          totals: {
            providerCount: 0, mcpServerCount: 0, endpointCount: 0, toolCount: 0,
            healthyProviderCount: 0, degradedProviderCount: 0, unavailableProviderCount: 0,
          },
          providers: [],
        }),
      ),
      listUserAuditEventsForSar: vi.fn(() =>
        Promise.resolve({ events: [], total: 0 }),
      ),
    },
    userRepository: {
      findById: vi.fn(() =>
        Promise.resolve({
          id: endUserId,
          email: 'jane@example.com',
          displayName: 'Jane Doe',
          roles: ['end_user'],
          createdAt: new Date('2026-01-01'),
        }),
      ),
      findUserConsents: vi.fn().mockResolvedValue([]),
    },
    connectionRepository: {
      findByUserId: vi.fn(() => Promise.resolve([])),
    },
    permissionRepository: {
      findByUserId: vi.fn(() => Promise.resolve([])),
    },
  };
}

describe('GET /user/data', () => {
  it('returns 401 when unauthenticated', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/user/data',
    });

    expect(response.statusCode).toBe(401);
    expect(response.json<{ error: string }>().error).toBe('authentication_required');
  });

  it('returns 200 with gdpr.article "15" for authenticated end user', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/user/data',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<{ gdpr: { article: string } }>();
    expect(body.gdpr.article).toBe('15');
  });

  it('writes user.subject_access_request_fulfilled audit event on success', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ auditWriter });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    await app.inject({
      method: 'GET',
      url: '/user/data',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    const sarAuditCall = auditWriter.write.mock.calls.find(
      ([event]) => event.eventType === 'user.subject_access_request_fulfilled',
    );
    expect(sarAuditCall).toBeDefined();
    expect(sarAuditCall![0].actorUserId).toBe(endUserId);
  });
});
