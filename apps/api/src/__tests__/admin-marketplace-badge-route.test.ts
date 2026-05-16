import type { PineRole } from '@pine-connect/auth';
import {
  auditEventSchema,
  type AuditEvent,
  type AuditEventWriter,
} from '@pine-connect/audit';
import type {
  StoredMarketplaceListing,
  StoredMarketplaceVerificationBadge,
} from '@pine-connect/db';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';
const adminUserId = '11111111-1111-4111-8111-111111111111';
const securityAdminUserId = '12121212-1212-4121-8121-121212121212';
const readonlyAdminUserId = '13131313-1313-4131-8131-131313131313';
const endUserId = '14141414-1414-4141-8141-141414141414';
const providerId = '22222222-2222-4222-8222-222222222222';
const mcpServerId = '33333333-3333-4333-8333-333333333333';
const listingId = '44444444-4444-4444-8444-444444444444';
const activeBadgeId = '77777777-7777-4777-8777-777777777777';
const revokedBadgeId = '88888888-8888-4888-8888-888888888888';

const unsafeEvidencePattern =
  /https:\/\/internal\.swiggy\.example\/mcp|Bearer opaque-token|raw-provider-payload|admin@example\.test/iu;

type MarketplaceListingRepository = ApiServiceBundle['marketplaceListingRepository'];

interface BadgeRepositoryMethods {
  readonly listBadgesForAdmin: ReturnType<
    typeof vi.fn<MarketplaceListingRepository['listBadgesForAdmin']>
  >;
  readonly listBadgesForDeveloper: ReturnType<
    typeof vi.fn<MarketplaceListingRepository['listBadgesForDeveloper']>
  >;
  readonly listActiveBadgesForListings: ReturnType<
    typeof vi.fn<MarketplaceListingRepository['listActiveBadgesForListings']>
  >;
  readonly getBadgeGrantEligibility: ReturnType<
    typeof vi.fn<MarketplaceListingRepository['getBadgeGrantEligibility']>
  >;
  readonly grantBadge: ReturnType<typeof vi.fn<MarketplaceListingRepository['grantBadge']>>;
  readonly revokeBadge: ReturnType<typeof vi.fn<MarketplaceListingRepository['revokeBadge']>>;
}

type BadgeCapableMarketplaceListingRepository =
  MarketplaceListingRepository & BadgeRepositoryMethods;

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

function findWrittenAuditEvent(
  auditWriter: ReturnType<typeof createAuditWriter>,
  eventType: AuditEvent['eventType'],
): AuditEvent | undefined {
  return auditWriter.write.mock.calls.find(([event]) => event.eventType === eventType)?.[0];
}

function createMarketplaceListingRepository(
  overrides: Partial<BadgeCapableMarketplaceListingRepository> = {},
): BadgeCapableMarketplaceListingRepository {
  const listing = createListing({ status: 'published' });

  return {
    createDraft: vi.fn<MarketplaceListingRepository['createDraft']>(() =>
      Promise.resolve(listing),
    ),
    listForDeveloper: vi.fn<MarketplaceListingRepository['listForDeveloper']>(() =>
      Promise.resolve([]),
    ),
    findForDeveloper: vi.fn<MarketplaceListingRepository['findForDeveloper']>(() =>
      Promise.resolve(null),
    ),
    updateDeveloperDraft: vi.fn<MarketplaceListingRepository['updateDeveloperDraft']>(() =>
      Promise.resolve(listing),
    ),
    submitDeveloperDraft: vi.fn<MarketplaceListingRepository['submitDeveloperDraft']>(() =>
      Promise.resolve(listing),
    ),
    listForAdmin: vi.fn<MarketplaceListingRepository['listForAdmin']>(() =>
      Promise.resolve([listing]),
    ),
    findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
      Promise.resolve(listing),
    ),
    reviewListing: vi.fn<MarketplaceListingRepository['reviewListing']>(() =>
      Promise.resolve(listing),
    ),
    publishListing: vi.fn<MarketplaceListingRepository['publishListing']>(() =>
      Promise.resolve(listing),
    ),
    unpublishListing: vi.fn<MarketplaceListingRepository['unpublishListing']>(() =>
      Promise.resolve(listing),
    ),
    getPublishEligibility: vi.fn<MarketplaceListingRepository['getPublishEligibility']>(() =>
      Promise.resolve(null),
    ),
    listForUserMarketplace: vi.fn<MarketplaceListingRepository['listForUserMarketplace']>(
      ({ limit, offset }) =>
        Promise.resolve({
          items: [],
          limit,
          offset,
          totalVisible: 0,
          hasMore: false,
        }),
    ),
    findForUserMarketplace: vi.fn<MarketplaceListingRepository['findForUserMarketplace']>(
      () => Promise.resolve(null),
    ),
    listBadgesForAdmin: vi.fn<MarketplaceListingRepository['listBadgesForAdmin']>(
      () => Promise.resolve([activeBadge()]),
    ),
    listBadgesForDeveloper: vi.fn<MarketplaceListingRepository['listBadgesForDeveloper']>(
      () => Promise.resolve([]),
    ),
    listActiveBadgesForListings: vi.fn<
      MarketplaceListingRepository['listActiveBadgesForListings']
    >(() => Promise.resolve([])),
    getBadgeGrantEligibility: vi.fn<
      MarketplaceListingRepository['getBadgeGrantEligibility']
    >(() => Promise.resolve([])),
    grantBadge: vi.fn<MarketplaceListingRepository['grantBadge']>((input) =>
      Promise.resolve(
        activeBadge({
          badgeKey: input.badgeKey,
          environment: input.environment,
          evidenceSummary: input.evidenceSummary,
          grantedByUserId: input.grantedByUserId,
        }),
      ),
    ),
    revokeBadge: vi.fn<MarketplaceListingRepository['revokeBadge']>(() =>
      Promise.resolve(revokedBadge()),
    ),
    ...overrides,
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly marketplaceListingRepository?: BadgeCapableMarketplaceListingRepository;
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<(event: AuditEvent) => Promise<void>>>;
    };
  } = {},
): ApiLegacyServiceBundle & {
  readonly marketplaceListingRepository: BadgeCapableMarketplaceListingRepository;
  readonly auditWriter: AuditEventWriter & {
    readonly write: ReturnType<typeof vi.fn<(event: AuditEvent) => Promise<void>>>;
  };
} {
  const roles = overrides.roles ?? (['pine_admin'] satisfies PineRole[]);
  const userId = roles.includes('pine_security_admin')
    ? securityAdminUserId
    : roles.includes('pine_readonly_admin')
      ? readonlyAdminUserId
      : roles.includes('end_user')
        ? endUserId
        : adminUserId;
  const auditWriter = overrides.auditWriter ?? createAuditWriter();
  const marketplaceListingRepository =
    overrides.marketplaceListingRepository ?? createMarketplaceListingRepository();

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
    deepLinkService: { create: vi.fn(), consume: vi.fn() },
    auditWriter,
    mcpOAuthService: {
      registerClient: vi.fn(),
      createAuthorizationCode: vi.fn(),
      exchangeAuthorizationCode: vi.fn(),
      verifyAccessToken: vi.fn(),
    },
    marketplaceListingRepository,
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

describe('admin marketplace badge routes', () => {
  it('allows pine_admin to grant standard badges for eligible listings', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.resolve(createListing({ status: 'approved' })),
      ),
    });
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace/listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        badgeKey: 'identity_verified',
        environment: 'local',
        evidenceSummary: 'Provider identity verified against Pine Connect registry evidence.',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      badge: {
        id: activeBadgeId,
        badgeKey: 'identity_verified',
        label: 'Identity verified',
        environment: 'local',
        status: 'active',
      },
    });
    expect(marketplaceListingRepository.grantBadge).toHaveBeenCalledWith({
      listingId,
      badgeKey: 'identity_verified',
      environment: 'local',
      evidenceSummary: 'Provider identity verified against Pine Connect registry evidence.',
      grantedByUserId: adminUserId,
    });
    const grantAudit = findWrittenAuditEvent(auditWriter, 'MARKETPLACE_BADGE_GRANTED');
    expect(grantAudit).toMatchObject({
      actorUserId: adminUserId,
      decision: 'allow',
    });
    expect(grantAudit?.metadata).toMatchObject({
      listingId,
      badgeKey: 'identity_verified',
      environment: 'local',
      action: 'grant',
      fromStatus: 'missing',
      toStatus: 'active',
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeEvidencePattern);
  });

  it('does not turn a committed badge grant into a denied response when allow audit storage fails', async () => {
    const auditWriter = createAuditWriter();
    auditWriter.write.mockImplementation((event) => {
      auditEventSchema.parse(event);
      if (event.eventType === 'MARKETPLACE_BADGE_GRANTED') {
        return Promise.reject(new Error('audit unavailable'));
      }

      return Promise.resolve();
    });
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.resolve(createListing({ status: 'approved' })),
      ),
    });
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace/listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        badgeKey: 'identity_verified',
        environment: 'local',
        evidenceSummary: 'Provider identity verified against Pine Connect registry evidence.',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(marketplaceListingRepository.grantBadge).toHaveBeenCalledOnce();
    expect(findWrittenAuditEvent(auditWriter, 'MARKETPLACE_BADGE_ACCESS_DENIED')).toBeUndefined();
  });

  it('blocks pine_admin from granting security-sensitive badges', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository();
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace/listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        badgeKey: 'security_reviewed',
        environment: 'local',
        evidenceSummary: 'Security review completed for local environment.',
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: 'marketplace_badge_forbidden',
      reason: 'marketplace_badge_security_admin_required',
    });
    expect(marketplaceListingRepository.grantBadge).not.toHaveBeenCalled();
    const deniedAudit = findWrittenAuditEvent(
      auditWriter,
      'MARKETPLACE_BADGE_ACCESS_DENIED',
    );
    expect(deniedAudit).toMatchObject({
      actorUserId: adminUserId,
      decision: 'deny',
    });
    expect(deniedAudit?.metadata).toMatchObject({
      listingId,
      badgeKey: 'security_reviewed',
      environment: 'local',
      action: 'access_denied',
      reasonCode: 'marketplace_badge_security_admin_required',
    });
  });

  it('allows pine_security_admin to grant sensitive badges for eligible listings', async () => {
    const marketplaceListingRepository = createMarketplaceListingRepository();
    const services = createServices({
      roles: ['pine_security_admin'],
      marketplaceListingRepository,
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace/listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        badgeKey: 'production_ready',
        environment: 'prod',
        evidenceSummary: 'Production readiness review completed for prod marketplace launch.',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(marketplaceListingRepository.grantBadge).toHaveBeenCalledWith({
      listingId,
      badgeKey: 'production_ready',
      environment: 'prod',
      evidenceSummary: 'Production readiness review completed for prod marketplace launch.',
      grantedByUserId: securityAdminUserId,
    });
  });

  it('allows pine_readonly_admin to read badges but not mutate them', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      listBadgesForAdmin: vi.fn(() => Promise.resolve([activeBadge(), revokedBadge()])),
    });
    const services = createServices({
      roles: ['pine_readonly_admin'],
      auditWriter,
      marketplaceListingRepository,
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const readResponse = await app.inject({
      method: 'GET',
      url: `/admin/marketplace/listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
    });
    const mutateResponse = await app.inject({
      method: 'POST',
      url: `/admin/marketplace/listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        badgeKey: 'identity_verified',
        environment: 'local',
        evidenceSummary: 'Provider identity verified against Pine Connect registry evidence.',
      },
    });

    expect(readResponse.statusCode).toBe(200);
    expect(readResponse.json()).toMatchObject({
      badges: [
        { id: activeBadgeId, status: 'active' },
        { id: revokedBadgeId, status: 'revoked' },
      ],
    });
    expect(readResponse.body).toContain('"key":"identity_verified"');
    expect(readResponse.body).toContain('"sensitivity":"standard"');
    expect(readResponse.body).toContain('"eligibleListingStatuses":["approved","published"]');
    expect(mutateResponse.statusCode).toBe(403);
    expect(marketplaceListingRepository.grantBadge).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_BADGE_ACCESS_DENIED',
        actorUserId: readonlyAdminUserId,
        decision: 'deny',
      }),
    );
  });

  it('requires prod environment for production_ready', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository();
    const services = createServices({
      roles: ['pine_security_admin'],
      auditWriter,
      marketplaceListingRepository,
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace/listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        badgeKey: 'production_ready',
        environment: 'local',
        evidenceSummary: 'Production readiness review completed for local testing.',
      },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({
      error: 'marketplace_badge_not_grantable',
      reasons: ['environment_not_eligible'],
    });
    expect(marketplaceListingRepository.grantBadge).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_BADGE_ACCESS_DENIED',
        decision: 'deny',
        reason: 'environment_not_eligible',
      }),
    );
  });

  it('blocks unpublished or unapproved listings according to catalog grant rules', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.resolve(createListing({ status: 'submitted' })),
      ),
    });
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace/listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        badgeKey: 'identity_verified',
        environment: 'local',
        evidenceSummary: 'Provider identity verified against Pine Connect registry evidence.',
      },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({
      error: 'marketplace_badge_not_grantable',
      reasons: ['listing_status_not_eligible'],
    });
    expect(marketplaceListingRepository.grantBadge).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_BADGE_ACCESS_DENIED',
        decision: 'deny',
        reason: 'listing_status_not_eligible',
      }),
    );
  });

  it('blocks badge grants when provider or MCP server dependencies are inactive', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      getBadgeGrantEligibility: vi.fn<
        MarketplaceListingRepository['getBadgeGrantEligibility']
      >(() => Promise.resolve(['provider_inactive'])),
    });
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace/listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        badgeKey: 'identity_verified',
        environment: 'local',
        evidenceSummary: 'Provider identity verified against Pine Connect registry evidence.',
      },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({
      error: 'marketplace_badge_not_grantable',
      reasons: ['provider_inactive'],
    });
    expect(marketplaceListingRepository.grantBadge).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_BADGE_ACCESS_DENIED',
        decision: 'deny',
        reason: 'provider_inactive',
      }),
    );
  });

  it('rejects unsafe evidence summaries before mutation and audits deny without leaking evidence', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.resolve(createListing({ status: 'approved' })),
      ),
    });
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace/listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        badgeKey: 'identity_verified',
        environment: 'local',
        evidenceSummary:
          'Raw evidence https://internal.swiggy.example/mcp Bearer opaque-token raw-provider-payload.',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'marketplace_badge_invalid_input',
      message: 'Pine Connect could not validate that marketplace badge request.',
    });
    expect(marketplaceListingRepository.grantBadge).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_BADGE_ACCESS_DENIED',
        decision: 'deny',
        reason: 'marketplace_badge_evidence_unsafe',
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeEvidencePattern);
    expect(response.body).not.toMatch(unsafeEvidencePattern);
  });

  it('rejects unsafe revoke reasons before mutation and audits deny without leaking evidence', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      listBadgesForAdmin: vi.fn(() => Promise.resolve([activeBadge()])),
    });
    const services = createServices({
      roles: ['pine_security_admin'],
      auditWriter,
      marketplaceListingRepository,
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace/listings/${listingId}/badges/${activeBadgeId}/revoke`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        reason: 'Unsafe revoke reason includes Bearer opaque-token raw-provider-payload.',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(marketplaceListingRepository.revokeBadge).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_BADGE_ACCESS_DENIED',
        decision: 'deny',
        reason: 'marketplace_badge_evidence_unsafe',
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeEvidencePattern);
    expect(response.body).not.toMatch(unsafeEvidencePattern);
  });

  it('revokes active badges, keeps history readable, and audits revoke allow and deny decisions', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      listBadgesForAdmin: vi.fn(() => Promise.resolve([activeBadge(), revokedBadge()])),
      revokeBadge: vi
        .fn()
        .mockResolvedValueOnce(revokedBadge())
        .mockResolvedValueOnce(null),
    });
    const services = createServices({
      roles: ['pine_security_admin'],
      auditWriter,
      marketplaceListingRepository,
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const revokeResponse = await app.inject({
      method: 'POST',
      url: `/admin/marketplace/listings/${listingId}/badges/${activeBadgeId}/revoke`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        reason: 'Evidence expired for this environment.',
      },
    });
    const historyResponse = await app.inject({
      method: 'GET',
      url: `/admin/marketplace/listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
    });
    const secondRevokeResponse = await app.inject({
      method: 'POST',
      url: `/admin/marketplace/listings/${listingId}/badges/${activeBadgeId}/revoke`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        reason: 'Evidence expired for this environment.',
      },
    });

    expect(revokeResponse.statusCode).toBe(200);
    expect(revokeResponse.json()).toMatchObject({
      badge: { id: revokedBadgeId, status: 'revoked', revokedByUserId: securityAdminUserId },
    });
    expect(marketplaceListingRepository.revokeBadge).toHaveBeenCalledWith({
      listingId,
      badgeId: activeBadgeId,
      revokedByUserId: securityAdminUserId,
    });
    expect(historyResponse.statusCode).toBe(200);
    expect(historyResponse.json()).toMatchObject({
      badges: [{ id: activeBadgeId, status: 'active' }, { id: revokedBadgeId, status: 'revoked' }],
    });
    expect(secondRevokeResponse.statusCode).toBe(404);
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_BADGE_REVOKED',
        decision: 'allow',
        reason: 'marketplace_badge_revoked',
      }),
    );
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_BADGE_ACCESS_DENIED',
        decision: 'deny',
        reason: 'marketplace_badge_not_found',
      }),
    );
  });

  it('blocks end users from all admin badge routes', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository();
    const services = createServices({
      roles: ['end_user'],
      auditWriter,
      marketplaceListingRepository,
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/admin/marketplace/listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(marketplaceListingRepository.listBadgesForAdmin).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_BADGE_ACCESS_DENIED',
        actorUserId: endUserId,
        decision: 'deny',
      }),
    );
  });

  it('keeps admin badge route access denied when denial audit storage is unavailable', async () => {
    const auditWriter = createAuditWriter();
    auditWriter.write.mockRejectedValue(new Error('audit unavailable'));
    const marketplaceListingRepository = createMarketplaceListingRepository();
    const services = createServices({
      roles: ['end_user'],
      auditWriter,
      marketplaceListingRepository,
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/admin/marketplace/listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(marketplaceListingRepository.listBadgesForAdmin).not.toHaveBeenCalled();
  });
});

function createListing(
  overrides: Partial<StoredMarketplaceListing> = {},
): StoredMarketplaceListing {
  const now = new Date('2026-05-16T00:00:00.000Z');

  return {
    id: listingId,
    providerId,
    providerSlug: 'pinecommerce',
    providerDisplayName: 'Pinecommerce',
    mcpServerId,
    mcpServerSlug: 'swiggy-mock',
    mcpServerDisplayName: 'Swiggy Mock',
    status: 'published',
    title: 'Swiggy Mock',
    slug: 'swiggy-mock',
    shortDescription: 'Safe marketplace listing.',
    longDescription: 'Safe marketplace listing for local testing.',
    categorySlugs: ['quick_commerce'],
    tags: ['groceries'],
    targetEnvironments: ['local', 'prod'],
    documentationUrl: null,
    supportUrl: null,
    termsUrl: null,
    privacyUrl: null,
    logoAssetRef: null,
    screenshotAssetRefs: [],
    securityReviewRequired: false,
    createdByUserId: adminUserId,
    updatedByUserId: null,
    submittedByUserId: adminUserId,
    reviewedByUserId: adminUserId,
    publishedByUserId: adminUserId,
    unpublishedByUserId: null,
    reviewSummary: 'Safe review summary.',
    changeRequestSummary: null,
    createdAt: now,
    updatedAt: now,
    submittedAt: now,
    reviewedAt: now,
    publishedAt: now,
    unpublishedAt: null,
    ...overrides,
  };
}

function activeBadge(
  overrides: Partial<StoredMarketplaceVerificationBadge> = {},
): StoredMarketplaceVerificationBadge {
  const now = new Date('2026-05-16T00:00:00.000Z');

  return {
    id: activeBadgeId,
    listingId,
    badgeKey: 'identity_verified',
    label: 'Identity verified',
    environment: 'local',
    evidenceSummary: 'Provider identity verified against Pine Connect registry evidence.',
    status: 'active',
    grantedByUserId: adminUserId,
    revokedByUserId: null,
    grantedAt: now,
    revokedAt: null,
    updatedAt: now,
    ...overrides,
  };
}

function revokedBadge(
  overrides: Partial<StoredMarketplaceVerificationBadge> = {},
): StoredMarketplaceVerificationBadge {
  const now = new Date('2026-05-16T00:00:00.000Z');

  return {
    ...activeBadge({
      id: revokedBadgeId,
      status: 'revoked',
      revokedByUserId: securityAdminUserId,
      revokedAt: now,
      updatedAt: now,
    }),
    ...overrides,
  };
}
