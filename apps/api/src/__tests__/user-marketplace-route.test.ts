import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type {
  OrganizationMarketplacePolicyForUser,
  UserMarketplaceListing,
} from '@pine-connect/db';
import { Writable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import { UserMarketplaceService } from '../marketplace/user-marketplace-service.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';
const userId = '11111111-1111-4111-8111-111111111111';

const publishedListing = {
  listingId: '44444444-4444-4444-8444-444444444444',
  listingSlug: 'pinecommerce-swiggy-mock',
  providerSlug: 'pinecommerce',
  providerDisplayName: 'Pinecommerce',
  mcpServerSlug: 'swiggy-mock',
  mcpServerDisplayName: 'Swiggy Mock',
  title: 'Swiggy Mock',
  shortDescription: 'Safe marketplace summary.',
  longDescription: 'Safe marketplace detail copy.',
  categorySlugs: ['quick_commerce'],
  tags: ['groceries'],
  targetEnvironments: ['local'],
  documentationUrl: 'https://docs.example.test',
  supportUrl: 'https://support.example.test',
  termsUrl: 'https://terms.example.test',
  privacyUrl: 'https://privacy.example.test',
  logoAssetRef: 'marketplace-assets/pinecommerce/swiggy-mock/logo.svg',
  screenshotAssetRefs: [],
  securityReviewRequired: false,
  publishedAt: new Date('2026-05-16T00:00:00.000Z'),
  availability: {
    status: 'available',
    reason: 'active_endpoint_available',
  },
  badges: [],
  connectable: true,
  visibleToolCount: 5,
  highRiskToolCount: 1,
  riskClass: 'high',
} as const satisfies UserMarketplaceListing;

const activeBadge = {
  listingId: publishedListing.listingId,
  key: 'identity_verified',
  label: 'Identity verified',
  environment: 'local',
  summary: 'Provider identity verified for local testing.',
  grantedAt: new Date('2026-05-16T01:00:00.000Z'),
} as const;

type MarketplaceListingRepository = ApiServiceBundle['marketplaceListingRepository'] & {
  readonly listForUserMarketplace: ReturnType<typeof vi.fn>;
  readonly findForUserMarketplace: ReturnType<typeof vi.fn>;
};

type OrganizationPolicyRepository = ApiServiceBundle['organizationPolicyRepository'] & {
  readonly findPolicyForUser: ReturnType<typeof vi.fn>;
};

function createAuditWriter(): AuditEventWriter & {
  readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
} {
  return {
    write: vi.fn<ApiServiceBundle['auditWriter']['write']>((event) => {
      auditEventSchema.parse(event);
      return Promise.resolve();
    }),
  };
}

function createMarketplaceListingRepository(
  overrides: Partial<MarketplaceListingRepository> = {},
): MarketplaceListingRepository {
  const fn = vi.fn();

  return {
    createDraft: fn,
    listForDeveloper: fn,
    findForDeveloper: fn,
    updateDeveloperDraft: fn,
    submitDeveloperDraft: fn,
    listForAdmin: fn,
    findForAdmin: fn,
    reviewListing: fn,
    publishListing: fn,
    unpublishListing: fn,
    getPublishEligibility: fn,
    listForUserMarketplace: vi.fn(() =>
      Promise.resolve({
        items: [publishedListing],
        limit: 50,
        offset: 0,
        totalVisible: 1,
        hasMore: false,
      }),
    ),
    findForUserMarketplace: vi.fn(() => Promise.resolve(publishedListing)),
    listBadgesForAdmin: fn,
    listBadgesForDeveloper: fn,
    listActiveBadgesForListings: vi.fn(() => Promise.resolve([])),
    getBadgeGrantEligibility: fn,
    grantBadge: fn,
    revokeBadge: fn,
    ...overrides,
  };
}

function createOrganizationPolicyRepository(
  resolved: OrganizationMarketplacePolicyForUser | null = allowedOrganizationPolicy(),
): OrganizationPolicyRepository {
  const fn = vi.fn();

  return {
    listPolicyTemplates: fn,
    getPolicyForOrganization: fn,
    upsertPolicy: fn,
    applyTemplate: fn,
    findActiveMembershipForUser: fn,
    findPolicyForOrganization: fn,
    ensureLocalDefaultOrganization: fn,
    findPolicyForUser: vi.fn(() => Promise.resolve(resolved)),
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly marketplaceListingRepository?: MarketplaceListingRepository;
    readonly organizationPolicyRepository?: OrganizationPolicyRepository;
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    };
  } = {},
): ApiLegacyServiceBundle & {
  readonly marketplaceListingRepository: MarketplaceListingRepository;
} {
  const roles = overrides.roles ?? (['end_user'] satisfies PineRole[]);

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
            id: '22222222-2222-4222-8222-222222222222',
            userId,
            sessionBinding: 'hashed-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: userId,
              authProvider: 'keycloak' as const,
              authSubject: 'keycloak|end-user',
              email: 'user@example.test',
              displayName: 'End User',
              roles: [...roles],
              status: 'active' as const,
            },
          });
        },
      ),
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
    },
    deepLinkService: {
      create: vi.fn(),
      consume: vi.fn(),
    },
    auditWriter: overrides.auditWriter ?? createAuditWriter(),
    mcpOAuthService: {
      registerClient: vi.fn(),
      createAuthorizationCode: vi.fn(),
      exchangeAuthorizationCode: vi.fn(),
      verifyAccessToken: vi.fn(),
    },
    marketplaceListingRepository:
      overrides.marketplaceListingRepository ?? createMarketplaceListingRepository(),
    organizationPolicyRepository:
      overrides.organizationPolicyRepository ?? createOrganizationPolicyRepository(),
  };
}

function authHeader() {
  return {
    cookie: `${config.session.cookieName}=${signedSessionCookie}`,
  };
}

describe('user marketplace routes', () => {
  it('returns authenticated user-visible published listings and omits unsafe fields', async () => {
    const repository = createMarketplaceListingRepository();
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ marketplaceListingRepository: repository }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings?query=swiggy&categorySlug=quick_commerce&tag=groceries&providerSlug=pinecommerce&environment=local&limit=25&offset=5',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(200);
    expect(repository.listForUserMarketplace).toHaveBeenCalledWith({
      environment: 'local',
      query: 'swiggy',
      categorySlug: 'quick_commerce',
      tag: 'groceries',
      providerSlug: 'pinecommerce',
      limit: 25,
      offset: 5,
    });
    expect(response.json()).toEqual({
      listings: [
        {
          listingId: '44444444-4444-4444-8444-444444444444',
          listingSlug: 'pinecommerce-swiggy-mock',
          providerSlug: 'pinecommerce',
          providerDisplayName: 'Pinecommerce',
          mcpServerSlug: 'swiggy-mock',
          mcpServerDisplayName: 'Swiggy Mock',
          title: 'Swiggy Mock',
          shortDescription: 'Safe marketplace summary.',
          categorySlugs: ['quick_commerce'],
          tags: ['groceries'],
          targetEnvironments: ['local'],
          logoAssetRef: 'marketplace-assets/pinecommerce/swiggy-mock/logo.svg',
          availability: {
            status: 'available',
            reason: 'active_endpoint_available',
          },
          badges: [],
          visibleToolCount: 5,
          connectorHref: '/connectors/pinecommerce/swiggy-mock',
          connectHref: '/connectors/pinecommerce/swiggy-mock/connect',
          permissionsHref: '/connectors/pinecommerce/swiggy-mock/permissions',
        },
      ],
      pagination: {
        limit: 50,
        offset: 0,
        totalVisible: 1,
        hasMore: false,
      },
    });
    expect(response.body).not.toMatch(
      /endpointUrl|authConfigRef|provider-auth-config|accessToken|refreshToken|reviewSummary|changeRequestSummary|validationPayload|secret|password|cookie/iu,
    );
    await app.close();
  });

  it('omits organization policy blocked listings server-side', async () => {
    const allowedListing = {
      ...publishedListing,
      highRiskToolCount: 0,
      riskClass: 'low',
    } satisfies UserMarketplaceListing;
    const repository = createMarketplaceListingRepository({
      listForUserMarketplace: vi.fn(() =>
        Promise.resolve({
          items: [allowedListing],
          limit: 50,
          offset: 0,
          totalVisible: 1,
          hasMore: false,
        }),
      ),
    });
    const organizationPolicyRepository = createOrganizationPolicyRepository(
      allowedOrganizationPolicy({
        blockedProviderSlugs: ['blockedprovider'],
        blockedCategorySlugs: ['blocked_category'],
        blockedRiskClasses: ['medium', 'high', 'restricted'],
      }),
    );
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({ marketplaceListingRepository: repository, organizationPolicyRepository }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<{ listings: Array<{ listingSlug: string }> }>().listings).toEqual([
      expect.objectContaining({ listingSlug: allowedListing.listingSlug }),
    ]);
    expect(repository.listForUserMarketplace).toHaveBeenCalledWith({
      environment: 'local',
      limit: 50,
      offset: 0,
      organizationPolicy: {
        defaultListingAvailability: 'allow',
        status: 'active',
        allowedCategorySlugs: [],
        blockedCategorySlugs: ['blocked_category'],
        allowedProviderSlugs: [],
        blockedProviderSlugs: ['blockedprovider'],
        allowedMcpServerRefs: [],
        blockedMcpServerRefs: [],
        allowedRiskClasses: [],
        blockedRiskClasses: ['medium', 'high', 'restricted'],
      },
    });
    expect(organizationPolicyRepository.findPolicyForUser).toHaveBeenCalledWith({
      userId,
      environment: 'local',
    });
    await app.close();
  });

  it('filters repository-returned blocked listings as a service-level policy guard', async () => {
    const allowedListing = {
      ...publishedListing,
      listingId: '55555555-5555-4555-8555-555555555555',
      listingSlug: 'allowed-after-service-policy-check',
      highRiskToolCount: 0,
    } satisfies UserMarketplaceListing;
    const blockedListing = {
      ...publishedListing,
      listingId: '66666666-6666-4666-8666-666666666666',
      listingSlug: 'blocked-provider-leak',
      providerSlug: 'blockedprovider',
      providerDisplayName: 'Blocked Provider',
      highRiskToolCount: 0,
    } satisfies UserMarketplaceListing;
    const repository = createMarketplaceListingRepository({
      listForUserMarketplace: vi.fn(() =>
        Promise.resolve({
          items: [blockedListing, allowedListing],
          limit: 50,
          offset: 0,
          totalVisible: 2,
          hasMore: true,
        }),
      ),
    });
    const organizationPolicyRepository = createOrganizationPolicyRepository(
      allowedOrganizationPolicy({
        blockedProviderSlugs: ['blockedprovider'],
      }),
    );
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({ marketplaceListingRepository: repository, organizationPolicyRepository }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      listings: [{ listingSlug: 'allowed-after-service-policy-check' }],
      pagination: {
        limit: 50,
        offset: 0,
        totalVisible: 1,
        hasMore: false,
      },
    });
    expect(JSON.stringify(response.body)).not.toContain('blocked-provider-leak');
    await app.close();
  });

  it('fails closed for marketplace listings missing repository risk class', async () => {
    const { riskClass: _omittedRiskClass, ...missingRiskListing } = {
      ...publishedListing,
      listingId: '77777777-7777-4777-8777-777777777776',
      listingSlug: 'missing-risk-class',
      highRiskToolCount: 0,
    };
    void _omittedRiskClass;
    const repository = createMarketplaceListingRepository({
      listForUserMarketplace: vi.fn(() =>
        Promise.resolve({
          items: [missingRiskListing as unknown as UserMarketplaceListing],
          limit: 50,
          offset: 0,
          totalVisible: 1,
          hasMore: false,
        }),
      ),
    });
    const organizationPolicyRepository = createOrganizationPolicyRepository(
      allowedOrganizationPolicy({
        blockedRiskClasses: ['restricted'],
      }),
    );
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({ marketplaceListingRepository: repository, organizationPolicyRepository }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      listings: [],
      pagination: {
        limit: 50,
        offset: 0,
        totalVisible: 0,
        hasMore: false,
      },
    });
    await app.close();
  });

  it('delegates policy-filtered marketplace pagination to the repository', async () => {
    const allowedOne = {
      ...publishedListing,
      listingId: '77777777-7777-4777-8777-777777777777',
      listingSlug: 'allowed-one',
      highRiskToolCount: 0,
    } satisfies UserMarketplaceListing;
    const allowedTwo = {
      ...publishedListing,
      listingId: '88888888-8888-4888-8888-888888888888',
      listingSlug: 'allowed-two',
      highRiskToolCount: 0,
    } satisfies UserMarketplaceListing;
    const repository = createMarketplaceListingRepository({
      listForUserMarketplace: vi.fn(() =>
        Promise.resolve({
          items: [allowedOne, allowedTwo],
          limit: 2,
          offset: 0,
          totalVisible: 3,
          hasMore: true,
        }),
      ),
    });
    const organizationPolicyRepository = createOrganizationPolicyRepository(
      allowedOrganizationPolicy({
        blockedProviderSlugs: ['blockedprovider'],
      }),
    );
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({ marketplaceListingRepository: repository, organizationPolicyRepository }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings?limit=2&offset=0',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      listings: [
        { listingSlug: 'allowed-one' },
        { listingSlug: 'allowed-two' },
      ],
      pagination: {
        limit: 2,
        offset: 0,
        totalVisible: 3,
        hasMore: true,
      },
    });
    expect(repository.listForUserMarketplace).toHaveBeenCalledTimes(1);
    expect(repository.listForUserMarketplace).toHaveBeenCalledWith({
      environment: 'local',
      limit: 2,
      offset: 0,
      organizationPolicy: {
        defaultListingAvailability: 'allow',
        status: 'active',
        allowedCategorySlugs: [],
        blockedCategorySlugs: [],
        allowedProviderSlugs: [],
        blockedProviderSlugs: ['blockedprovider'],
        allowedMcpServerRefs: [],
        blockedMcpServerRefs: [],
        allowedRiskClasses: [],
        blockedRiskClasses: [],
      },
    });
    await app.close();
  });

  it('preserves repository bounded pagination metadata for filtered marketplace pages', async () => {
    const allowedListings = Array.from({ length: 102 }, (_, index) => ({
      ...publishedListing,
      listingId: `10000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      listingSlug: `allowed-${index + 1}`,
      highRiskToolCount: 0,
    })) satisfies UserMarketplaceListing[];
    const repository = createMarketplaceListingRepository({
      listForUserMarketplace: vi.fn(() =>
        Promise.resolve({
          items: allowedListings.slice(0, 2),
          limit: 2,
          offset: 0,
          totalVisible: 3,
          hasMore: true,
        }),
      ),
    });
    const organizationPolicyRepository = createOrganizationPolicyRepository(
      allowedOrganizationPolicy({
        blockedProviderSlugs: ['blockedprovider'],
      }),
    );
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({ marketplaceListingRepository: repository, organizationPolicyRepository }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings?limit=2&offset=0',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      listings: [{ listingSlug: 'allowed-1' }, { listingSlug: 'allowed-2' }],
      pagination: {
        limit: 2,
        offset: 0,
        totalVisible: 3,
        hasMore: true,
      },
    });
    expect(repository.listForUserMarketplace).toHaveBeenCalledTimes(1);
    await app.close();
  });

  it('returns later repository-filtered marketplace pages with bounded metadata', async () => {
    const allowedListings = Array.from({ length: 102 }, (_, index) => ({
      ...publishedListing,
      listingId: `30000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      listingSlug: `allowed-later-${index + 1}`,
      highRiskToolCount: 0,
    })) satisfies UserMarketplaceListing[];
    const repository = createMarketplaceListingRepository({
      listForUserMarketplace: vi.fn(() =>
        Promise.resolve({
          items: allowedListings.slice(100, 102),
          limit: 2,
          offset: 100,
          totalVisible: 102,
          hasMore: false,
        }),
      ),
    });
    const organizationPolicyRepository = createOrganizationPolicyRepository(
      allowedOrganizationPolicy({
        blockedProviderSlugs: ['blockedprovider'],
      }),
    );
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({ marketplaceListingRepository: repository, organizationPolicyRepository }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings?limit=2&offset=100',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      listings: [{ listingSlug: 'allowed-later-101' }, { listingSlug: 'allowed-later-102' }],
      pagination: {
        limit: 2,
        offset: 100,
        totalVisible: 102,
        hasMore: false,
      },
    });
    expect(repository.listForUserMarketplace).toHaveBeenCalledTimes(1);
    await app.close();
  });

  it('returns safe not-found and audits restricted-risk listing details blocked by balanced policy', async () => {
    const restrictedListing = {
      ...publishedListing,
      highRiskToolCount: 0,
      riskClass: 'restricted',
    } satisfies UserMarketplaceListing & { readonly riskClass: 'restricted' };
    const auditWriter = createAuditWriter();
    const repository = createMarketplaceListingRepository({
      findForUserMarketplace: vi.fn(() => Promise.resolve(restrictedListing)),
    });
    const organizationPolicyRepository = createOrganizationPolicyRepository(
      allowedOrganizationPolicy({
        templateKey: 'balanced_marketplace',
        blockedRiskClasses: ['restricted'],
      }),
    );
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          marketplaceListingRepository: repository,
          organizationPolicyRepository,
        }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings/pinecommerce/swiggy-mock',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(404);
    const policyDenyAudit = auditWriter.write.mock.calls[0]?.[0];
    expect(policyDenyAudit).toMatchObject({
      eventType: 'organization.marketplace_policy_access_denied',
      reason: 'organization_policy_risk_class_blocked',
      metadata: {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        riskClass: 'restricted',
        reasonCode: 'organization_policy_risk_class_blocked',
      },
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(
      /endpointUrl|authConfigRef|provider-auth-config|accessToken|refreshToken|rawArgs|providerResponse|secret|password|cookie|user@example.test/iu,
    );
    await app.close();
  });

  it('returns a safe detail DTO for one visible listing', async () => {
    const app = await buildApiApp(config, { serviceFactory: () => createServices() });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings/pinecommerce/swiggy-mock',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      listing: {
        listingId: '44444444-4444-4444-8444-444444444444',
        listingSlug: 'pinecommerce-swiggy-mock',
        providerSlug: 'pinecommerce',
        providerDisplayName: 'Pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        mcpServerDisplayName: 'Swiggy Mock',
        title: 'Swiggy Mock',
        shortDescription: 'Safe marketplace summary.',
        longDescription: 'Safe marketplace detail copy.',
        categorySlugs: ['quick_commerce'],
        tags: ['groceries'],
        targetEnvironments: ['local'],
        documentationUrl: 'https://docs.example.test',
        supportUrl: 'https://support.example.test',
        termsUrl: 'https://terms.example.test',
        privacyUrl: 'https://privacy.example.test',
        logoAssetRef: 'marketplace-assets/pinecommerce/swiggy-mock/logo.svg',
        screenshotAssetRefs: [],
        securityReviewRequired: false,
        publishedAt: '2026-05-16T00:00:00.000Z',
        availability: {
          status: 'available',
          reason: 'active_endpoint_available',
        },
        badges: [],
        toolSummary: {
          visibleToolCount: 5,
          highRiskToolCount: 1,
        },
        connectorHref: '/connectors/pinecommerce/swiggy-mock',
        connectHref: '/connectors/pinecommerce/swiggy-mock/connect',
        permissionsHref: '/connectors/pinecommerce/swiggy-mock/permissions',
      },
    });
    expect(response.body).not.toMatch(
      /endpointUrl|authConfigRef|provider-auth-config|accessToken|refreshToken|reviewSummary|changeRequestSummary|validationPayload|secret|password|cookie/iu,
    );
    await app.close();
  });

  it('returns safe not-found and audits policy-blocked direct listing details', async () => {
    const auditWriter = createAuditWriter();
    const organizationPolicyRepository = createOrganizationPolicyRepository(
      allowedOrganizationPolicy({
        blockedProviderSlugs: ['pinecommerce'],
      }),
    );
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          organizationPolicyRepository,
        }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings/pinecommerce/swiggy-mock',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'marketplace_listing_not_found',
      message: 'Pine Connect could not find that marketplace listing.',
    });
    const policyDenyAudit = auditWriter.write.mock.calls[0]?.[0];
    expect(policyDenyAudit).toMatchObject({
      eventType: 'organization.marketplace_policy_access_denied',
      actorUserId: userId,
      targetType: 'organization_marketplace_policy',
      targetId: '33333333-3333-4333-8333-333333333333',
      environment: 'local',
      decision: 'deny',
      reason: 'organization_policy_provider_blocked',
      metadata: {
        organizationId: '33333333-3333-4333-8333-333333333333',
        organizationResolved: true,
        organizationSlug: 'acme',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        riskClass: 'high',
        decision: 'deny',
        reasonCode: 'organization_policy_provider_blocked',
      },
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(
      /endpointUrl|authConfigRef|provider-auth-config|accessToken|refreshToken|reviewSummary|changeRequestSummary|validationPayload|secret|password|cookie|user@example.test/iu,
    );
    await app.close();
  });

  it('returns active marketplace badges with environment labels in list and detail responses', async () => {
    const listingWithBadges = {
      ...publishedListing,
      badges: [activeBadge],
    } satisfies UserMarketplaceListing;
    const repository = createMarketplaceListingRepository({
      listForUserMarketplace: vi.fn(() =>
        Promise.resolve({
          items: [listingWithBadges],
          limit: 50,
          offset: 0,
          totalVisible: 1,
          hasMore: false,
        }),
      ),
      findForUserMarketplace: vi.fn(() => Promise.resolve(listingWithBadges)),
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ marketplaceListingRepository: repository }),
    });

    const listResponse = await app.inject({
      method: 'GET',
      url: '/marketplace/listings',
      headers: authHeader(),
    });
    const detailResponse = await app.inject({
      method: 'GET',
      url: '/marketplace/listings/pinecommerce/swiggy-mock',
      headers: authHeader(),
    });

    expect(listResponse.statusCode).toBe(200);
    expect(detailResponse.statusCode).toBe(200);
    expect(listResponse.json()).toMatchObject({
      listings: [
        {
          badges: [
            {
              key: 'identity_verified',
              label: 'Identity verified',
              environment: 'local',
              environmentLabel: 'Local',
              summary: 'Provider identity verified for local testing.',
              grantedAt: '2026-05-16T01:00:00.000Z',
            },
          ],
        },
      ],
    });
    expect(detailResponse.json()).toMatchObject({
      listing: {
        badges: [
          {
            key: 'identity_verified',
            label: 'Identity verified',
            environment: 'local',
            environmentLabel: 'Local',
            summary: 'Provider identity verified for local testing.',
            grantedAt: '2026-05-16T01:00:00.000Z',
          },
        ],
      },
    });
    expect(`${listResponse.body}${detailResponse.body}`).not.toMatch(
      /revokedByUserId|grantedByUserId|internal note|rawReview|authConfigRef|accessToken|refreshToken|secret/iu,
    );
    await app.close();
  });

  it('does not leak badge status when a listing is unpublished or otherwise not visible', async () => {
    const repository = createMarketplaceListingRepository({
      findForUserMarketplace: vi.fn(() => Promise.resolve(null)),
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ marketplaceListingRepository: repository }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings/pinecommerce/unpublished',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(404);
    expect(response.body).not.toMatch(/identity_verified|oauth_verified|Production ready/iu);
    await app.close();
  });

  it('filters unsafe marketplace URL and asset fields before returning user DTOs', async () => {
    const unsafeListing = {
      ...publishedListing,
      documentationUrl: 'https://docs.example.test/start?api_key=raw-secret',
      supportUrl: 'https://support.example.test',
      termsUrl: 'https://user:pass@terms.example.test',
      privacyUrl: 'javascript:alert(1)',
      logoAssetRef: 'asset://provider-secret/logo.svg',
      screenshotAssetRefs: [
        'asset://safe/screenshot.png',
        'asset://provider-secret/screenshot.png',
      ],
    } satisfies UserMarketplaceListing;
    const repository = createMarketplaceListingRepository({
      listForUserMarketplace: vi.fn(() =>
        Promise.resolve({
          items: [unsafeListing],
          limit: 50,
          offset: 0,
          totalVisible: 1,
          hasMore: false,
        }),
      ),
      findForUserMarketplace: vi.fn(() => Promise.resolve(unsafeListing)),
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ marketplaceListingRepository: repository }),
    });

    const listResponse = await app.inject({
      method: 'GET',
      url: '/marketplace/listings',
      headers: authHeader(),
    });
    const detailResponse = await app.inject({
      method: 'GET',
      url: '/marketplace/listings/pinecommerce/swiggy-mock',
      headers: authHeader(),
    });

    expect(listResponse.statusCode).toBe(200);
    expect(detailResponse.statusCode).toBe(200);
    expect(listResponse.json<{ listings: Array<{ logoAssetRef: string | null }> }>()
      .listings[0]?.logoAssetRef).toBeNull();
    expect(detailResponse.json<{ listing: Record<string, unknown> }>().listing).toMatchObject({
      documentationUrl: null,
      supportUrl: 'https://support.example.test',
      termsUrl: null,
      privacyUrl: null,
      logoAssetRef: null,
      screenshotAssetRefs: ['asset://safe/screenshot.png'],
    });
    expect(`${listResponse.body}${detailResponse.body}`).not.toMatch(
      /raw-secret|provider-secret|javascript:alert|user:pass/iu,
    );
    await app.close();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const app = await buildApiApp(config, { serviceFactory: () => createServices() });

    const response = await app.inject({ method: 'GET', url: '/marketplace/listings' });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      error: 'authentication_required',
      message: 'Sign in to Pine Connect to browse the marketplace.',
    });
    await app.close();
  });

  it('returns 404 for unknown or invisible listing and emits a safe deny audit event', async () => {
    const auditWriter = createAuditWriter();
    const repository = createMarketplaceListingRepository({
      findForUserMarketplace: vi.fn(() => Promise.resolve(null)),
    });
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          marketplaceListingRepository: repository,
        }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings/pinecommerce/invisible',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'marketplace_listing_not_found',
      message: 'Pine Connect could not find that marketplace listing.',
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_LISTING_ACCESS_DENIED',
        actorUserId: userId,
        targetType: 'marketplace_listing',
        targetId: 'pinecommerce/invisible',
        environment: 'local',
        decision: 'deny',
        reason: 'not_found_or_not_visible',
        metadata: {
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'invisible',
          decision: 'deny',
          reasonCode: 'not_found_or_not_visible',
        },
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(
      /endpointUrl|authConfigRef|provider-auth-config|accessToken|refreshToken|reviewSummary|changeRequestSummary|validationPayload|secret|password|cookie/iu,
    );
    await app.close();
  });

  it('rejects unsafe detail slugs before denied audit handling', async () => {
    const auditWriter = createAuditWriter();
    const repository = createMarketplaceListingRepository({
      findForUserMarketplace: vi.fn(() => Promise.resolve(null)),
    });
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          marketplaceListingRepository: repository,
        }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings/BAD/invisible',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(400);
    expect(response.body).not.toMatch(/stack|audit|ZodError|endpointUrl|accessToken|secret/iu);
    expect(repository.findForUserMarketplace).not.toHaveBeenCalled();
    expect(auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it('rejects marketplace list environment filters outside the configured environment', async () => {
    const repository = createMarketplaceListingRepository();
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ marketplaceListingRepository: repository }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings?environment=prod',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(400);
    expect(repository.listForUserMarketplace).not.toHaveBeenCalled();
    await app.close();
  });

  it('redacts raw marketplace search text from request logs', async () => {
    const logs = createLogCaptureStream();
    const app = await buildApiApp(createApiTestConfig({ logging: { enabled: true, level: 'info' } }), {
      loggerStream: logs.stream,
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings?query=private-user-search&providerSlug=pinecommerce',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(200);
    expect(logs.output()).toContain('/marketplace/listings');
    expect(logs.output()).toContain('providerSlug=pinecommerce');
    expect(logs.output()).not.toContain('private-user-search');
    await app.close();
  });

  it('returns 403 for signed-in users without the end_user role and emits a catalog deny audit', async () => {
    const auditWriter = createAuditWriter();
    const repository = createMarketplaceListingRepository();
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          roles: ['pine_admin'],
          auditWriter,
          marketplaceListingRepository: repository,
        }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'insufficient_role',
      message: 'Your Pine Connect account cannot access the marketplace.',
    });
    expect(repository.listForUserMarketplace).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_LISTING_ACCESS_DENIED',
        actorUserId: userId,
        targetType: 'marketplace_catalog',
        targetId: null,
        environment: 'local',
        decision: 'deny',
        reason: 'insufficient_role',
        metadata: {
          decision: 'deny',
          reasonCode: 'insufficient_role',
        },
      }),
    );
    await app.close();
  });

  it('fails closed before listing lookup when organization policy cannot be resolved', async () => {
    const auditWriter = createAuditWriter();
    const repository = createMarketplaceListingRepository();
    const organizationPolicyRepository = createOrganizationPolicyRepository(null);
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          marketplaceListingRepository: repository,
          organizationPolicyRepository,
        }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'organization_policy_blocked',
      message: 'Your organization policy does not allow marketplace access.',
    });
    expect(repository.listForUserMarketplace).not.toHaveBeenCalled();
    const policyDenyAudit = auditWriter.write.mock.calls[0]?.[0];
    expect(policyDenyAudit).toMatchObject({
      eventType: 'organization.marketplace_policy_access_denied',
      actorUserId: userId,
      targetType: 'organization_marketplace_policy',
      targetId: null,
      decision: 'deny',
      reason: 'organization_policy_access_denied',
      metadata: {
        organizationId: null,
        organizationResolved: false,
      },
    });
    await app.close();
  });

  it('fails closed before listing lookup when no organization policy resolver is injected', async () => {
    const auditWriter = createAuditWriter();
    const repository = createMarketplaceListingRepository();
    const service = new UserMarketplaceService({
      repository,
      auditWriter,
    });

    const result = await service.listListings({
      user: {
        id: userId,
        email: 'user@example.test',
        displayName: 'End User',
        roles: ['end_user'],
      },
      requestId: 'req-missing-org-policy-resolver',
      environment: 'local',
      limit: 50,
      offset: 0,
    });

    expect(result).toEqual({
      status: 'denied',
      reason: 'organization_policy_blocked',
    });
    expect(repository.listForUserMarketplace).not.toHaveBeenCalled();
    const policyDenyAudit = auditWriter.write.mock.calls[0]?.[0];
    expect(policyDenyAudit).toMatchObject({
      eventType: 'organization.marketplace_policy_access_denied',
      actorUserId: userId,
      targetType: 'organization_marketplace_policy',
      targetId: null,
      decision: 'deny',
      reason: 'organization_policy_access_denied',
      metadata: {
        organizationId: null,
        organizationResolved: false,
      },
    });
  });

  it('audits real organization attribution when membership has no active marketplace policy', async () => {
    const auditWriter = createAuditWriter();
    const repository = createMarketplaceListingRepository();
    const organizationPolicyRepository = createOrganizationPolicyRepository({
      ...allowedOrganizationPolicy(),
      policy: null,
    });
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          marketplaceListingRepository: repository,
          organizationPolicyRepository,
        }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/marketplace/listings',
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(403);
    expect(repository.listForUserMarketplace).not.toHaveBeenCalled();
    const policyDenyAudit = auditWriter.write.mock.calls[0]?.[0];
    expect(policyDenyAudit).toMatchObject({
      eventType: 'organization.marketplace_policy_access_denied',
      actorUserId: userId,
      targetType: 'organization_marketplace_policy',
      targetId: '33333333-3333-4333-8333-333333333333',
      decision: 'deny',
      reason: 'organization_policy_access_denied',
      metadata: {
        organizationId: '33333333-3333-4333-8333-333333333333',
        organizationResolved: true,
        organizationSlug: 'acme',
      },
    });
    await app.close();
  });

  it.each([
    ['25abc'],
    ['1.9'],
    ['0'],
    ['101'],
  ])('rejects invalid limit value %s', async (limit) => {
    const repository = createMarketplaceListingRepository();
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ marketplaceListingRepository: repository }),
    });

    const response = await app.inject({
      method: 'GET',
      url: `/marketplace/listings?limit=${encodeURIComponent(limit)}`,
      headers: authHeader(),
    });

    expect(response.statusCode).toBe(400);
    expect(repository.listForUserMarketplace).not.toHaveBeenCalled();
    await app.close();
  });

  it('rejects negative offsets, excessive offsets, and array query values', async () => {
    const repository = createMarketplaceListingRepository();
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ marketplaceListingRepository: repository }),
    });

    const negativeOffset = await app.inject({
      method: 'GET',
      url: '/marketplace/listings?offset=-1',
      headers: authHeader(),
    });
    const arrayLimit = await app.inject({
      method: 'GET',
      url: '/marketplace/listings?limit=25&limit=26',
      headers: authHeader(),
    });
    const excessiveOffset = await app.inject({
      method: 'GET',
      url: '/marketplace/listings?offset=10001',
      headers: authHeader(),
    });

    expect(negativeOffset.statusCode).toBe(400);
    expect(excessiveOffset.statusCode).toBe(400);
    expect(arrayLimit.statusCode).toBe(400);
    expect(repository.listForUserMarketplace).not.toHaveBeenCalled();
    await app.close();
  });
});

function allowedOrganizationPolicy(
  rules: Partial<NonNullable<OrganizationMarketplacePolicyForUser['policy']>> = {},
): OrganizationMarketplacePolicyForUser {
  const now = new Date('2026-05-16T00:00:00.000Z');

  return {
    organization: {
      id: '33333333-3333-4333-8333-333333333333',
      slug: 'acme',
      displayName: 'Acme',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    },
    membership: {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      organizationId: '33333333-3333-4333-8333-333333333333',
      userId,
      role: 'member',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    },
    policy: {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      organizationId: '33333333-3333-4333-8333-333333333333',
      environment: 'local',
      status: 'active',
      templateKey: null,
      defaultListingAvailability: 'allow',
      allowedCategorySlugs: [],
      blockedCategorySlugs: [],
      allowedProviderSlugs: [],
      blockedProviderSlugs: [],
      allowedMcpServerRefs: [],
      blockedMcpServerRefs: [],
      allowedRiskClasses: [],
      blockedRiskClasses: [],
      safeSummary: null,
      createdByUserId: userId,
      updatedByUserId: null,
      createdAt: now,
      updatedAt: now,
      ...rules,
    },
  };
}

function createLogCaptureStream() {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer | string, _encoding, callback) {
      chunks.push(chunk.toString());
      callback();
    },
  });

  return {
    stream,
    output: () => chunks.join(''),
  };
}
