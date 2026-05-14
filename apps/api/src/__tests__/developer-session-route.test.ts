import type {
  PineRole,
  ProviderDeveloperMembership,
} from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const currentUserId = '11111111-1111-4111-8111-111111111111';
const activeMembership = {
  id: '22222222-2222-4222-8222-222222222222',
  providerId: '33333333-3333-4333-8333-333333333333',
  providerSlug: 'swiggy',
  providerDisplayName: 'Swiggy',
  userId: currentUserId,
  userSubject: 'keycloak|developer',
  userEmail: 'developer@example.test',
  displayName: 'Developer User',
  membershipRole: 'developer',
  status: 'active',
} as const satisfies ProviderDeveloperMembership;

interface TestDeveloperMembershipRepository {
  readonly createMembership: ReturnType<typeof vi.fn>;
  readonly updateMembership: ReturnType<typeof vi.fn>;
  readonly listActiveMembershipsForUser: ReturnType<typeof vi.fn>;
  readonly listAdminMemberships: ReturnType<typeof vi.fn>;
  readonly findMembershipById: ReturnType<typeof vi.fn>;
}

function createDeveloperMembershipRepository(
  overrides: Partial<TestDeveloperMembershipRepository> = {},
): TestDeveloperMembershipRepository {
  return {
    createMembership: vi.fn(),
    updateMembership: vi.fn(),
    listActiveMembershipsForUser: vi.fn(() => Promise.resolve([activeMembership])),
    listAdminMemberships: vi.fn(),
    findMembershipById: vi.fn(),
    ...overrides,
  };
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
    readonly roles?: readonly PineRole[];
    readonly resolveSession?: ApiServiceBundle['authService']['resolveSession'];
    readonly developerMembershipRepository?: TestDeveloperMembershipRepository;
    readonly auditWriter?: AuditEventWriter & { readonly write: ReturnType<typeof vi.fn> };
  } = {},
): ApiLegacyServiceBundle & {
  readonly developerMembershipRepository: TestDeveloperMembershipRepository;
} {
  const roles = overrides.roles ?? (['provider_developer'] satisfies PineRole[]);

  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      continueWithIdentity: vi.fn(),
      resolveSession:
        overrides.resolveSession ??
        vi.fn(({ sessionCookieValue }: { readonly sessionCookieValue?: string | null }) => {
          if (sessionCookieValue !== 'signed-session-cookie-value') {
            throw new Error('Invalid Pine Connect session');
          }

          const now = new Date('2026-05-14T00:00:00.000Z');
          return Promise.resolve({
            id: '44444444-4444-4444-8444-444444444444',
            userId: currentUserId,
            sessionBinding: 'hashed-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: currentUserId,
              authProvider: 'keycloak' as const,
              authSubject: 'keycloak|developer',
              email: 'developer@example.test',
              displayName: 'Developer User',
              roles: [...roles],
              status: 'active' as const,
            },
          });
        }),
      logout: vi.fn(),
    },
    registryRepository: createUnsupportedRegistryRepository(),
    deepLinkService: {
      create: vi.fn(),
      consume: vi.fn(),
    },
    auditWriter: overrides.auditWriter ?? createAuditWriter(),
    mcpOAuthService: createMcpOAuthService(),
    developerMembershipRepository:
      overrides.developerMembershipRepository ?? createDeveloperMembershipRepository(),
  } as ApiLegacyServiceBundle & {
    readonly developerMembershipRepository: TestDeveloperMembershipRepository;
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

function createUnsupportedRegistryRepository(): ApiLegacyServiceBundle['registryRepository'] {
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

describe('developer session route', () => {
  it('returns 401 when the request is unauthenticated', async () => {
    const app = await buildApiApp(config, { serviceFactory: () => createServices() });

    const response = await app.inject({ method: 'GET', url: '/developer/session' });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      error: 'unauthenticated',
      message: 'Sign in to access Pine Connect developer onboarding.',
    });
  });

  it('returns 403 for end users', async () => {
    const auditWriter = createAuditWriter();
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ roles: ['end_user'], auditWriter }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/developer/session',
      cookies: { pine_connect_session: 'signed-session-cookie-value' },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: 'developer_access_denied',
      reason: 'provider_developer_role_required',
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.access_denied',
        actorUserId: currentUserId,
        decision: 'deny',
        reason: 'provider_developer_role_required',
      }),
    );
  });

  it('returns 403 for provider developers without an active provider membership', async () => {
    const auditWriter = createAuditWriter();
    const developerMembershipRepository = createDeveloperMembershipRepository({
      listActiveMembershipsForUser: vi.fn(() => Promise.resolve([])),
    });
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({ developerMembershipRepository, auditWriter }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/developer/session',
      cookies: { pine_connect_session: 'signed-session-cookie-value' },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: 'developer_access_denied',
      reason: 'active_provider_membership_required',
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.access_denied',
        actorUserId: currentUserId,
        decision: 'deny',
        reason: 'active_provider_membership_required',
      }),
    );
  });

  it('returns a safe developer session for provider developers with active membership', async () => {
    const auditWriter = createAuditWriter();
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ auditWriter }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/developer/session',
      cookies: { pine_connect_session: 'signed-session-cookie-value' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      authenticated: true,
      user: {
        id: currentUserId,
        email: 'developer@example.test',
        displayName: 'Developer User',
        roles: ['provider_developer'],
      },
      capabilities: {
        canAccessDeveloperPortal: true,
        canManageProviderSubmissions: false,
        reason: 'active_provider_membership',
      },
      memberships: [activeMembership],
    });
    expect(response.body).not.toContain('hashed-session-binding');
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.session_accessed',
        actorUserId: currentUserId,
        decision: 'allow',
        reason: 'active_provider_membership',
      }),
    );
  });

  it('fails closed when membership persistence is unavailable', async () => {
    const developerMembershipRepository = createDeveloperMembershipRepository({
      listActiveMembershipsForUser: vi.fn(() =>
        Promise.reject(new Error('database unavailable with raw-token')),
      ),
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ developerMembershipRepository }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/developer/session',
      cookies: { pine_connect_session: 'signed-session-cookie-value' },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'developer_session_unavailable',
      message: 'Pine Connect could not verify developer access. Try again shortly.',
    });
    expect(response.body).not.toContain('raw-token');
  });
});
