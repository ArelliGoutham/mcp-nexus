import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';
const adminUserId = '11111111-1111-4111-8111-111111111111';
const membershipId = '22222222-2222-4222-8222-222222222222';
const providerId = '33333333-3333-4333-8333-333333333333';
const developerUserId = '44444444-4444-4444-8444-444444444444';

interface AdminRouteTestRequest {
  readonly method: 'GET' | 'POST' | 'PATCH';
  readonly url: string;
  readonly payload?: object;
  readonly cookies?: Record<string, string>;
}

const activeMembership = {
  id: membershipId,
  providerId,
  providerSlug: 'swiggy',
  providerDisplayName: 'Swiggy',
  userId: developerUserId,
  userSubject: 'keycloak|provider-dev',
  userEmail: 'developer@example.test',
  displayName: 'Provider Developer',
  membershipRole: 'developer',
  status: 'active',
  createdByUserId: adminUserId,
  updatedByUserId: adminUserId,
  createdAt: new Date('2026-05-14T00:00:00.000Z'),
  updatedAt: new Date('2026-05-14T00:00:00.000Z'),
} as const;

function createAuditWriter(
  onWrite?: (eventType: string) => void,
): AuditEventWriter & {
  readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
} {
  return {
    write: vi.fn<ApiServiceBundle['auditWriter']['write']>((event) => {
      auditEventSchema.parse(event);
      onWrite?.(event.eventType);
      return Promise.resolve();
    }),
  };
}

function createDeveloperMembershipRepository(
  overrides: Partial<ApiServiceBundle['developerMembershipRepository']> = {},
): ApiServiceBundle['developerMembershipRepository'] {
  return {
    createMembership: vi.fn<ApiServiceBundle['developerMembershipRepository']['createMembership']>(
      () => Promise.resolve(activeMembership),
    ),
    updateMembership: vi.fn<ApiServiceBundle['developerMembershipRepository']['updateMembership']>(
      () => Promise.resolve({ ...activeMembership, membershipRole: 'owner', status: 'inactive' }),
    ),
    listActiveMembershipsForUser: vi.fn<
      ApiServiceBundle['developerMembershipRepository']['listActiveMembershipsForUser']
    >(() => Promise.resolve([activeMembership])),
    listAdminMemberships: vi.fn<
      ApiServiceBundle['developerMembershipRepository']['listAdminMemberships']
    >(() => Promise.resolve([activeMembership])),
    findMembershipById: vi.fn<
      ApiServiceBundle['developerMembershipRepository']['findMembershipById']
    >(() => Promise.resolve(activeMembership)),
    ...overrides,
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly developerMembershipRepository?: ApiServiceBundle['developerMembershipRepository'];
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    };
  } = {},
): ApiLegacyServiceBundle & {
  readonly developerMembershipRepository: ApiServiceBundle['developerMembershipRepository'];
} {
  const roles = overrides.roles ?? (['pine_admin'] satisfies PineRole[]);

  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      continueWithIdentity: vi.fn(),
      resolveSession: vi.fn<ApiServiceBundle['authService']['resolveSession']>(
        ({ sessionCookieValue }) => {
          if (sessionCookieValue !== signedSessionCookie) {
            throw new Error('Invalid Pine Connect session');
          }

          const now = new Date('2026-05-14T00:00:00.000Z');
          return Promise.resolve({
            id: '55555555-5555-4555-8555-555555555555',
            userId: adminUserId,
            sessionBinding: 'hashed-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: adminUserId,
              authProvider: 'keycloak' as const,
              authSubject: 'keycloak|admin',
              email: 'admin@example.test',
              displayName: 'Admin User',
              roles: [...roles],
              status: 'active' as const,
            },
          });
        },
      ),
      logout: vi.fn(),
    },
    registryRepository: createRegistryRepository(),
    deepLinkService: {
      create: vi.fn(),
      consume: vi.fn(),
    },
    auditWriter: overrides.auditWriter ?? createAuditWriter(),
    mcpOAuthService: createMcpOAuthService(),
    developerMembershipRepository:
      overrides.developerMembershipRepository ?? createDeveloperMembershipRepository(),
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

function createRegistryRepository(): ApiLegacyServiceBundle['registryRepository'] {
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
    getMcpServerWithTools: vi.fn(),
  };
}

async function requestWithAdminSession(
  services: ReturnType<typeof createServices>,
  request: AdminRouteTestRequest,
) {
  const app = await buildApiApp(config, { serviceFactory: () => services });

  return app.inject({
    ...request,
    cookies: { ...request.cookies, pine_connect_session: signedSessionCookie },
  });
}

describe('admin provider developer membership routes', () => {
  it.each(['pine_admin', 'pine_security_admin', 'pine_readonly_admin'] satisfies PineRole[])(
    'allows %s to list provider developer memberships',
    async (role) => {
      const developerMembershipRepository = createDeveloperMembershipRepository();
      const services = createServices({
        roles: [role],
        developerMembershipRepository,
      });

      const response = await requestWithAdminSession(services, {
        method: 'GET',
        url: '/admin/provider-memberships',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        memberships: [
          {
            ...activeMembership,
            createdAt: '2026-05-14T00:00:00.000Z',
            updatedAt: '2026-05-14T00:00:00.000Z',
          },
        ],
      });
      expect(developerMembershipRepository.listAdminMemberships).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['end_user', 'provider_developer'] satisfies PineRole[])(
    'blocks %s from admin provider developer memberships',
    async (role) => {
      const developerMembershipRepository = createDeveloperMembershipRepository();
      const services = createServices({
        roles: [role],
        developerMembershipRepository,
      });

      const response = await requestWithAdminSession(services, {
        method: 'GET',
        url: '/admin/provider-memberships',
      });

      expect(response.statusCode).toBe(403);
      expect(developerMembershipRepository.listAdminMemberships).not.toHaveBeenCalled();
    },
  );

  it('allows pine_admin to create a provider developer membership after audit succeeds', async () => {
    const order: string[] = [];
    const auditWriter = createAuditWriter(() => order.push('audit'));
    const developerMembershipRepository = createDeveloperMembershipRepository({
      createMembership: vi.fn<
        ApiServiceBundle['developerMembershipRepository']['createMembership']
      >((input) => {
        order.push('repository');
        return Promise.resolve({ ...activeMembership, ...input });
      }),
    });
    const services = createServices({ auditWriter, developerMembershipRepository });

    const response = await requestWithAdminSession(services, {
      method: 'POST',
      url: '/admin/provider-memberships',
      payload: {
        providerId,
        userId: developerUserId,
        userSubject: 'keycloak|provider-dev',
        userEmail: 'developer@example.test',
        displayName: 'Provider Developer',
        membershipRole: 'developer',
        status: 'active',
      },
    });

    expect(response.statusCode).toBe(201);
    expect(order).toEqual(['audit', 'repository']);
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.membership_created',
        actorUserId: adminUserId,
        targetType: 'provider_developer_membership',
        decision: 'allow',
        reason: 'membership_created',
      }),
    );
    expect(response.body).not.toContain('hashed-session-binding');
  });

  it('allows pine_admin to update membership role and deactivate membership', async () => {
    const auditWriter = createAuditWriter();
    const developerMembershipRepository = createDeveloperMembershipRepository();
    const services = createServices({ auditWriter, developerMembershipRepository });

    const response = await requestWithAdminSession(services, {
      method: 'PATCH',
      url: `/admin/provider-memberships/${membershipId}`,
      payload: {
        membershipRole: 'owner',
        status: 'inactive',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(developerMembershipRepository.updateMembership).toHaveBeenCalledWith(membershipId, {
      membershipRole: 'owner',
      status: 'inactive',
      updatedByUserId: adminUserId,
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.membership_deactivated',
        targetId: membershipId,
        decision: 'allow',
        reason: 'membership_deactivated',
      }),
    );
  });

  it('blocks readonly admins from creating or updating memberships', async () => {
    const developerMembershipRepository = createDeveloperMembershipRepository();
    const services = createServices({
      roles: ['pine_readonly_admin'],
      developerMembershipRepository,
    });

    const createResponse = await requestWithAdminSession(services, {
      method: 'POST',
      url: '/admin/provider-memberships',
      payload: {
        providerId,
        userId: developerUserId,
        userSubject: 'keycloak|provider-dev',
        userEmail: 'developer@example.test',
        displayName: 'Provider Developer',
        membershipRole: 'developer',
        status: 'active',
      },
    });
    const updateResponse = await requestWithAdminSession(services, {
      method: 'PATCH',
      url: `/admin/provider-memberships/${membershipId}`,
      payload: {
        membershipRole: 'owner',
        status: 'inactive',
      },
    });

    expect(createResponse.statusCode).toBe(403);
    expect(updateResponse.statusCode).toBe(403);
    expect(developerMembershipRepository.createMembership).not.toHaveBeenCalled();
    expect(developerMembershipRepository.updateMembership).not.toHaveBeenCalled();
  });

  it('fails closed before creating a membership when audit write fails', async () => {
    const auditWriter = {
      write: vi.fn<ApiServiceBundle['auditWriter']['write']>(() =>
        Promise.reject(new Error('immutable audit unavailable raw-token')),
      ),
    };
    const developerMembershipRepository = createDeveloperMembershipRepository();
    const services = createServices({ auditWriter, developerMembershipRepository });

    const response = await requestWithAdminSession(services, {
      method: 'POST',
      url: '/admin/provider-memberships',
      payload: {
        providerId,
        userId: developerUserId,
        userSubject: 'keycloak|provider-dev',
        userEmail: 'developer@example.test',
        displayName: 'Provider Developer',
        membershipRole: 'developer',
        status: 'active',
      },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'provider_membership_mutation_unavailable',
      message: 'Pine Connect could not apply that developer membership change. Try again shortly.',
    });
    expect(response.body).not.toContain('raw-token');
    expect(developerMembershipRepository.createMembership).not.toHaveBeenCalled();
  });
});
