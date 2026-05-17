import type { PineRole } from '@pine-connect/auth';
import {
  auditEventSchema,
  type AuditEvent,
  type AuditEventWriter,
} from '@pine-connect/audit';
import type {
  KyselyOrganizationPolicyRepository,
  StoredOrganizationMarketplacePolicy,
  StoredPineOrganization,
  StoredPineOrganizationMembership,
} from '@pine-connect/db';
import type { OrganizationMarketplacePolicyTemplate } from '@pine-connect/registry';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';
const organizationAdminUserId = '11111111-1111-4111-8111-111111111111';
const readonlyAdminUserId = '22222222-2222-4222-8222-222222222222';
const endUserId = '33333333-3333-4333-8333-333333333333';
const organizationId = '44444444-4444-4444-8444-444444444444';
const membershipId = '55555555-5555-4555-8555-555555555555';

const unsafeTextPattern =
  /https:\/\/internal\.swiggy\.example\/mcp|admin@example\.test|raw-provider-payload|Bearer opaque-token/iu;

type OrganizationPolicyRepository = Pick<
  KyselyOrganizationPolicyRepository,
  | 'listPolicyTemplates'
  | 'getPolicyForOrganization'
  | 'upsertPolicy'
  | 'applyTemplate'
  | 'findActiveMembershipForUser'
  | 'findPolicyForUser'
  | 'findPolicyForOrganization'
  | 'ensureLocalDefaultOrganization'
>;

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

function createOrganizationPolicyRepository(
  overrides: Partial<OrganizationPolicyRepository> = {},
): OrganizationPolicyRepository {
  return {
    listPolicyTemplates: vi.fn(() => [balancedTemplate()]),
    getPolicyForOrganization: vi.fn(() => Promise.resolve(policy())),
    upsertPolicy: vi.fn<OrganizationPolicyRepository['upsertPolicy']>((input) =>
      Promise.resolve(
        policy({
          templateKey: null,
          defaultListingAvailability: input.defaultListingAvailability,
          allowedCategorySlugs: input.allowedCategorySlugs ?? [],
          blockedProviderSlugs: input.blockedProviderSlugs ?? [],
          blockedRiskClasses: input.blockedRiskClasses ?? [],
          safeSummary: input.safeSummary ?? null,
          updatedByUserId: input.actorUserId,
        }),
      ),
    ),
    applyTemplate: vi.fn<OrganizationPolicyRepository['applyTemplate']>((input) =>
      Promise.resolve(
        policy({
          templateKey: input.templateKey,
          defaultListingAvailability: 'block',
          allowedRiskClasses: ['low'],
          safeSummary: 'Only allow marketplace entries and tools classified as low risk.',
          updatedByUserId: input.actorUserId,
        }),
      ),
    ),
    findActiveMembershipForUser: vi.fn(() => Promise.resolve(membership())),
    findPolicyForUser: vi.fn(() =>
      Promise.resolve({
        organization: organization(),
        membership: membership(),
        policy: policy(),
      }),
    ),
    findPolicyForOrganization: vi.fn(() =>
      Promise.resolve({
        organization: organization(),
        policy: policy(),
      }),
    ),
    ensureLocalDefaultOrganization: vi.fn(),
    ...overrides,
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly organizationPolicyRepository?: OrganizationPolicyRepository;
    readonly auditWriter?: ReturnType<typeof createAuditWriter>;
  } = {},
): ApiLegacyServiceBundle & {
  readonly organizationPolicyRepository: OrganizationPolicyRepository;
  readonly auditWriter: ReturnType<typeof createAuditWriter>;
} {
  const roles = overrides.roles ?? (['organization_admin'] satisfies PineRole[]);
  const userId = roles.includes('pine_readonly_admin')
    ? readonlyAdminUserId
    : roles.includes('end_user')
      ? endUserId
      : organizationAdminUserId;
  const auditWriter = overrides.auditWriter ?? createAuditWriter();

  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      continueWithIdentity: vi.fn(),
      resolveSession: vi.fn<ApiServiceBundle['authService']['resolveSession']>(
        ({ sessionCookieValue }) => {
          if (sessionCookieValue !== signedSessionCookie) {
            throw new Error('Invalid Pine Connect session');
          }

          const now = new Date('2026-05-16T00:00:00.000Z');
          return Promise.resolve({
            id: '66666666-6666-4666-8666-666666666666',
            userId,
            sessionBinding: 'hashed-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: userId,
              authProvider: 'keycloak' as const,
              authSubject: `keycloak|${userId}`,
              email: 'admin@example.test',
              displayName: 'Policy User',
              roles: [...roles],
              status: 'active' as const,
            },
          });
        },
      ),
      logout: vi.fn(),
    },
    registryRepository: createRegistryRepository(),
    deepLinkService: { create: vi.fn(), consume: vi.fn() },
    auditWriter,
    mcpOAuthService: {
      registerClient: vi.fn(),
      createAuthorizationCode: vi.fn(),
      exchangeAuthorizationCode: vi.fn(),
      verifyAccessToken: vi.fn(),
    },
    organizationPolicyRepository:
      overrides.organizationPolicyRepository ?? createOrganizationPolicyRepository(),
  };
}

function createRegistryRepository(): ApiLegacyServiceBundle['registryRepository'] {
  const fn = vi.fn();
  return {
    upsertCategory: fn,
    upsertProvider: fn,
    upsertMcpServer: fn,
    upsertMcpEndpoint: fn,
    upsertMcpTool: fn,
    createAdminProvider: fn,
    updateAdminProvider: fn,
    updateAdminProviderStatus: fn,
    createAdminMcpServer: fn,
    updateAdminMcpServer: fn,
    updateAdminMcpServerStatus: fn,
    listProviderServers: fn,
    listMcpServerCatalog: fn,
    getAdminRegistrySummary: fn,
    listAdminProviders: fn,
    getAdminProvider: fn,
    listAdminMcpServers: fn,
    listAdminMcpEndpoints: fn,
    getAdminMcpEndpoint: fn,
    recordDiscoveredMcpTools: fn,
    listAdminMcpTools: fn,
    updateAdminMcpTool: fn,
    updateAdminMcpToolStatus: fn,
    createAdminMcpEndpoint: fn,
    updateAdminMcpEndpoint: fn,
    updateAdminMcpEndpointStatus: fn,
    getMcpServerWithTools: fn,
  };
}

describe('organization marketplace policy admin routes', () => {
  it('lists code-owned policy templates for organization admins', async () => {
    const services = createServices();
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/organizations/marketplace-policy/templates',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      templates: [
        {
          key: 'balanced_marketplace',
          defaultListingAvailability: 'allow',
          blockedRiskClasses: ['restricted'],
        },
      ],
    });

    await app.close();
  });

  it('lists code-owned policy templates for readonly admins without organization membership', async () => {
    const repository = createOrganizationPolicyRepository({
      findPolicyForUser: vi.fn(() => Promise.resolve(null)),
      findPolicyForOrganization: vi.fn(() => Promise.resolve(null)),
    });
    const services = createServices({
      roles: ['pine_readonly_admin'],
      organizationPolicyRepository: repository,
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/organizations/marketplace-policy/templates',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      templates: [
        {
          key: 'balanced_marketplace',
          defaultListingAvailability: 'allow',
          blockedRiskClasses: ['restricted'],
        },
      ],
    });
    expect(repository.findPolicyForUser).not.toHaveBeenCalled();
    expect(repository.findPolicyForOrganization).not.toHaveBeenCalled();

    await app.close();
  });

  it('allows organization admins with active admin membership to read and update their organization policy', async () => {
    const auditWriter = createAuditWriter();
    const repository = createOrganizationPolicyRepository();
    const services = createServices({ auditWriter, organizationPolicyRepository: repository });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const readResponse = await app.inject({
      method: 'GET',
      url: `/admin/organizations/${organizationId}/marketplace-policy`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(readResponse.statusCode).toBe(200);
    expect(readResponse.json()).toMatchObject({
      organization: { id: organizationId, slug: 'acme-quick-commerce' },
      environment: config.environment,
      policy: { defaultListingAvailability: 'allow', blockedRiskClasses: ['restricted'] },
    });

    const updateResponse = await app.inject({
      method: 'PUT',
      url: `/admin/organizations/${organizationId}/marketplace-policy`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        defaultListingAvailability: 'block',
        allowedCategorySlugs: ['quick-commerce'],
        blockedProviderSlugs: ['legacy-provider'],
        blockedRiskClasses: ['high', 'restricted'],
        safeSummary: 'Approved quick commerce only.',
      },
    });

    expect(updateResponse.statusCode).toBe(200);
    expect(repository.upsertPolicy).toHaveBeenCalledWith({
      organizationId,
      environment: config.environment,
      actorUserId: organizationAdminUserId,
      defaultListingAvailability: 'block',
      allowedCategorySlugs: ['quick-commerce'],
      blockedProviderSlugs: ['legacy-provider'],
      blockedRiskClasses: ['high', 'restricted'],
      safeSummary: 'Approved quick commerce only.',
    });
    expect(updateResponse.json()).toMatchObject({
      organization: { id: organizationId, slug: 'acme-quick-commerce' },
      environment: config.environment,
      policy: {
        templateKey: null,
        defaultListingAvailability: 'block',
        allowedCategorySlugs: ['quick-commerce'],
        blockedProviderSlugs: ['legacy-provider'],
      },
      updateSummary: { status: 'updated' },
    });
    const updateAuditEvents = findAuditEvents(
      auditWriter,
      'organization.marketplace_policy_updated',
    );
    expect(updateAuditEvents).toHaveLength(1);
    const [updateAuditEvent] = updateAuditEvents;
    expect(updateAuditEvent?.requestId).toEqual(expect.any(String));
    expect(updateAuditEvent).toMatchObject({
      actorUserId: organizationAdminUserId,
      targetId: organizationId,
      environment: config.environment,
      decision: 'allow',
      reason: 'organization_policy_updated',
      metadata: {
        organizationId,
        organizationSlug: 'acme-quick-commerce',
        environment: config.environment,
        decision: 'allow',
        reasonCode: 'organization_policy_updated',
      },
    });
    expect(updateAuditEvent?.metadata).not.toHaveProperty('defaultListingAvailability');
    expect(updateAuditEvent?.metadata).not.toHaveProperty('allowedCategorySlugs');
    expect(updateAuditEvent?.metadata).not.toHaveProperty('blockedProviderSlugs');
    expect(updateAuditEvent?.metadata).not.toHaveProperty('blockedRiskClasses');

    await app.close();
  });

  it('returns 403 and writes safe audit when organization admin membership is missing', async () => {
    const auditWriter = createAuditWriter();
    const repository = createOrganizationPolicyRepository({
      findPolicyForUser: vi.fn(() => Promise.resolve(null)),
    });
    const services = createServices({ auditWriter, organizationPolicyRepository: repository });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'GET',
      url: `/admin/organizations/${organizationId}/marketplace-policy`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'organization_marketplace_policy_forbidden',
      message: 'Your Pine Connect account cannot access that organization policy.',
      reason: 'organization_membership_required',
    });
    expect(JSON.stringify(response.json())).not.toMatch(unsafeTextPattern);
    expect(findAuditEvent(auditWriter, 'organization.marketplace_policy_access_denied')).toMatchObject({
      actorUserId: organizationAdminUserId,
      targetId: null,
      decision: 'deny',
      reason: 'organization_policy_access_denied',
      metadata: {
        organizationId: null,
        organizationResolved: false,
        environment: config.environment,
        decision: 'deny',
        reasonCode: 'organization_policy_access_denied',
      },
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeTextPattern);

    await app.close();
  });

  it('denies organization admins with active member membership from reading organization policy', async () => {
    const auditWriter = createAuditWriter();
    const repository = createOrganizationPolicyRepository({
      findPolicyForUser: vi.fn(() =>
        Promise.resolve({
          organization: organization(),
          membership: membership({ role: 'member' }),
          policy: policy(),
        }),
      ),
    });
    const services = createServices({ auditWriter, organizationPolicyRepository: repository });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'GET',
      url: `/admin/organizations/${organizationId}/marketplace-policy`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'organization_marketplace_policy_forbidden',
      message: 'Your Pine Connect account cannot access that organization policy.',
      reason: 'organization_admin_membership_required',
    });
    expect(repository.findPolicyForOrganization).not.toHaveBeenCalled();
    expect(findAuditEvent(auditWriter, 'organization.marketplace_policy_access_denied')).toMatchObject({
      actorUserId: organizationAdminUserId,
      targetId: organizationId,
      decision: 'deny',
      reason: 'organization_policy_access_denied',
      metadata: {
        organizationId,
        organizationSlug: 'acme-quick-commerce',
        environment: config.environment,
        decision: 'deny',
        reasonCode: 'organization_policy_access_denied',
      },
    });

    await app.close();
  });

  it('forbids end users from mutating organization policy', async () => {
    const repository = createOrganizationPolicyRepository();
    const services = createServices({
      roles: ['end_user'],
      organizationPolicyRepository: repository,
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'PUT',
      url: `/admin/organizations/${organizationId}/marketplace-policy`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        defaultListingAvailability: 'allow',
        blockedRiskClasses: ['restricted'],
      },
    });

    expect(response.statusCode).toBe(403);
    expect(repository.upsertPolicy).not.toHaveBeenCalled();

    await app.close();
  });

  it('forbids pine admins without organization admin role from mutating organization policy', async () => {
    const repository = createOrganizationPolicyRepository();
    const services = createServices({
      roles: ['pine_admin'],
      organizationPolicyRepository: repository,
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'PUT',
      url: `/admin/organizations/${organizationId}/marketplace-policy`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        defaultListingAvailability: 'allow',
        blockedRiskClasses: ['restricted'],
      },
    });

    expect(response.statusCode).toBe(403);
    expect(repository.findPolicyForUser).not.toHaveBeenCalled();
    expect(repository.upsertPolicy).not.toHaveBeenCalled();

    await app.close();
  });

  it('forbids end users from reading organization policy admin API', async () => {
    const repository = createOrganizationPolicyRepository();
    const services = createServices({
      roles: ['end_user'],
      organizationPolicyRepository: repository,
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'GET',
      url: `/admin/organizations/${organizationId}/marketplace-policy`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(repository.findPolicyForUser).not.toHaveBeenCalled();
    expect(repository.findPolicyForOrganization).not.toHaveBeenCalled();

    await app.close();
  });

  it.each(['pine_admin', 'pine_security_admin', 'pine_readonly_admin'] satisfies PineRole[])(
    'allows %s to read policy without organization membership but not mutate it',
    async (role) => {
      const repository = createOrganizationPolicyRepository({
        findPolicyForUser: vi.fn(() => Promise.resolve(null)),
      });
      const services = createServices({
        roles: [role],
        organizationPolicyRepository: repository,
      });
      const app = await buildApiApp(config, {
        serviceFactory: () => services,
      });

      const readResponse = await app.inject({
        method: 'GET',
        url: `/admin/organizations/${organizationId}/marketplace-policy`,
        cookies: { pine_connect_session: signedSessionCookie },
      });
      const updateResponse = await app.inject({
        method: 'POST',
        url: `/admin/organizations/${organizationId}/marketplace-policy/apply-template`,
        cookies: { pine_connect_session: signedSessionCookie },
        payload: { templateKey: 'low_risk_only' },
      });

      expect(readResponse.statusCode).toBe(200);
      expect(updateResponse.statusCode).toBe(403);
      expect(repository.findPolicyForOrganization).toHaveBeenCalledWith({
        organizationId,
        environment: config.environment,
      });
      expect(repository.findPolicyForUser).not.toHaveBeenCalled();
      expect(repository.applyTemplate).not.toHaveBeenCalled();

      await app.close();
    },
  );

  it('surfaces unavailable when completed update audit writing fails after repository mutation', async () => {
    const auditWriter = createAuditWriter();
    auditWriter.write.mockRejectedValue(new Error('durable audit unavailable'));
    const repository = createOrganizationPolicyRepository();
    const services = createServices({ auditWriter, organizationPolicyRepository: repository });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'PUT',
      url: `/admin/organizations/${organizationId}/marketplace-policy`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        defaultListingAvailability: 'block',
        allowedCategorySlugs: ['quick-commerce'],
        blockedRiskClasses: ['high', 'restricted'],
        safeSummary: 'Approved quick commerce only.',
      },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'organization_marketplace_policy_unavailable',
      message: 'Pine Connect could not complete that organization policy request right now.',
    });
    expect(repository.upsertPolicy).toHaveBeenCalledWith({
      organizationId,
      environment: config.environment,
      actorUserId: organizationAdminUserId,
      defaultListingAvailability: 'block',
      allowedCategorySlugs: ['quick-commerce'],
      blockedRiskClasses: ['high', 'restricted'],
      safeSummary: 'Approved quick commerce only.',
    });

    await app.close();
  });

  it('surfaces unavailable when completed template audit writing fails after repository mutation', async () => {
    const auditWriter = createAuditWriter();
    auditWriter.write.mockRejectedValue(new Error('durable audit unavailable'));
    const repository = createOrganizationPolicyRepository();
    const services = createServices({ auditWriter, organizationPolicyRepository: repository });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/organizations/${organizationId}/marketplace-policy/apply-template`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { templateKey: 'low_risk_only' },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'organization_marketplace_policy_unavailable',
      message: 'Pine Connect could not complete that organization policy request right now.',
    });
    expect(repository.applyTemplate).toHaveBeenCalledWith({
      organizationId,
      environment: config.environment,
      actorUserId: organizationAdminUserId,
      templateKey: 'low_risk_only',
    });

    await app.close();
  });

  it('does not write completed update audit when policy repository update fails', async () => {
    const auditWriter = createAuditWriter();
    const repository = createOrganizationPolicyRepository({
      upsertPolicy: vi.fn<OrganizationPolicyRepository['upsertPolicy']>(() =>
        Promise.reject(new Error('repository unavailable')),
      ),
    });
    const services = createServices({ auditWriter, organizationPolicyRepository: repository });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'PUT',
      url: `/admin/organizations/${organizationId}/marketplace-policy`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        defaultListingAvailability: 'block',
        allowedCategorySlugs: ['quick-commerce'],
        blockedRiskClasses: ['high', 'restricted'],
        safeSummary: 'Approved quick commerce only.',
      },
    });

    expect(response.statusCode).toBe(503);
    expect(findAuditEvent(auditWriter, 'organization.marketplace_policy_updated')).toBeUndefined();

    await app.close();
  });

  it('does not write completed template audit when policy repository template application fails', async () => {
    const auditWriter = createAuditWriter();
    const repository = createOrganizationPolicyRepository({
      applyTemplate: vi.fn<OrganizationPolicyRepository['applyTemplate']>(() =>
        Promise.reject(new Error('repository unavailable')),
      ),
    });
    const services = createServices({ auditWriter, organizationPolicyRepository: repository });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/organizations/${organizationId}/marketplace-policy/apply-template`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { templateKey: 'low_risk_only' },
    });

    expect(response.statusCode).toBe(503);
    expect(
      findAuditEvent(auditWriter, 'organization.marketplace_policy_template_applied'),
    ).toBeUndefined();

    await app.close();
  });

  it('applies a policy template and writes audit metadata with template key but no raw rules', async () => {
    const auditWriter = createAuditWriter();
    const repository = createOrganizationPolicyRepository();
    const services = createServices({ auditWriter, organizationPolicyRepository: repository });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/organizations/${organizationId}/marketplace-policy/apply-template`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { templateKey: 'low_risk_only' },
    });

    expect(response.statusCode).toBe(200);
    expect(repository.applyTemplate).toHaveBeenCalledWith({
      organizationId,
      environment: config.environment,
      actorUserId: organizationAdminUserId,
      templateKey: 'low_risk_only',
    });
    const auditEvents = findAuditEvents(
      auditWriter,
      'organization.marketplace_policy_template_applied',
    );
    expect(auditEvents).toHaveLength(1);
    const [auditEvent] = auditEvents;
    expect(auditEvent).toMatchObject({
      decision: 'allow',
      reason: 'organization_policy_template_applied',
      metadata: {
        organizationId,
        organizationSlug: 'acme-quick-commerce',
        environment: config.environment,
        templateKey: 'low_risk_only',
        decision: 'allow',
        reasonCode: 'organization_policy_template_applied',
      },
    });
    expect(auditEvent?.metadata).not.toHaveProperty('allowedRiskClasses');
    expect(auditEvent?.metadata).not.toHaveProperty('defaultListingAvailability');

    await app.close();
  });

  it('rejects unsafe slugs and risk classes before policy mutation', async () => {
    const repository = createOrganizationPolicyRepository();
    const services = createServices({ organizationPolicyRepository: repository });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'PUT',
      url: `/admin/organizations/${organizationId}/marketplace-policy`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        defaultListingAvailability: 'allow',
        allowedProviderSlugs: ['https://internal.swiggy.example/mcp'],
        blockedRiskClasses: ['critical'],
      },
    });

    expect(response.statusCode).toBe(400);
    expect(repository.upsertPolicy).not.toHaveBeenCalled();
    expect(JSON.stringify(response.json())).not.toMatch(unsafeTextPattern);

    await app.close();
  });

  it('returns safe operational errors without endpoint URLs or user emails', async () => {
    const repository = createOrganizationPolicyRepository({
      findPolicyForUser: vi.fn(() =>
        Promise.reject(
          new Error(
            'database failed for https://internal.swiggy.example/mcp admin@example.test raw-provider-payload Bearer opaque-token',
          ),
        ),
      ),
    });
    const services = createServices({ organizationPolicyRepository: repository });
    const app = await buildApiApp(config, {
      serviceFactory: () => services,
    });

    const response = await app.inject({
      method: 'GET',
      url: `/admin/organizations/${organizationId}/marketplace-policy`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'organization_marketplace_policy_unavailable',
      message: 'Pine Connect could not complete that organization policy request right now.',
    });
    expect(JSON.stringify(response.json())).not.toMatch(unsafeTextPattern);

    await app.close();
  });
});

function organization(): StoredPineOrganization {
  const now = new Date('2026-05-16T00:00:00.000Z');
  return {
    id: organizationId,
    slug: 'acme-quick-commerce',
    displayName: 'Acme Quick Commerce',
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
}

function membership(
  overrides: Partial<StoredPineOrganizationMembership> = {},
): StoredPineOrganizationMembership {
  const now = new Date('2026-05-16T00:00:00.000Z');
  return {
    id: membershipId,
    organizationId,
    userId: organizationAdminUserId,
    role: 'admin',
    status: 'active',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function policy(
  overrides: Partial<StoredOrganizationMarketplacePolicy> = {},
): StoredOrganizationMarketplacePolicy {
  const now = new Date('2026-05-16T00:00:00.000Z');
  return {
    id: '77777777-7777-4777-8777-777777777777',
    organizationId,
    environment: config.environment,
    status: 'active',
    templateKey: 'balanced_marketplace',
    defaultListingAvailability: 'allow',
    allowedCategorySlugs: [],
    blockedCategorySlugs: [],
    allowedProviderSlugs: [],
    blockedProviderSlugs: [],
    allowedMcpServerRefs: [],
    blockedMcpServerRefs: [],
    allowedRiskClasses: [],
    blockedRiskClasses: ['restricted'],
    safeSummary: 'Allow approved marketplace entries while blocking restricted runtime risk.',
    createdByUserId: organizationAdminUserId,
    updatedByUserId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function balancedTemplate(): OrganizationMarketplacePolicyTemplate {
  return {
    key: 'balanced_marketplace',
    name: 'Balanced marketplace',
    summary: 'Allow approved marketplace entries while blocking restricted runtime risk.',
    status: 'active',
    defaultListingAvailability: 'allow',
    blockedRiskClasses: ['restricted'],
  };
}

function findAuditEvent(
  auditWriter: ReturnType<typeof createAuditWriter>,
  eventType: AuditEvent['eventType'],
): AuditEvent | undefined {
  return findAuditEvents(auditWriter, eventType)[0];
}

function findAuditEvents(
  auditWriter: ReturnType<typeof createAuditWriter>,
  eventType: AuditEvent['eventType'],
): AuditEvent[] {
  return auditWriter.write.mock.calls
    .filter(([event]) => event.eventType === eventType)
    .map(([event]) => event);
}
