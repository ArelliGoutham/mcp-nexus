import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import {
  MarketplaceListingNotFoundError,
  MarketplaceListingTransitionError,
  type DeveloperMarketplaceVerificationBadge,
  type StoredMarketplaceListing,
  type StoredProviderDeveloperMembership,
} from '@pine-connect/db';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';
const developerUserId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const otherProviderId = '99999999-9999-4999-8999-999999999999';
const mcpServerId = '33333333-3333-4333-8333-333333333333';
const listingId = '44444444-4444-4444-8444-444444444444';

const activeMembership = {
  id: '55555555-5555-4555-8555-555555555555',
  providerId,
  providerSlug: 'swiggy',
  providerDisplayName: 'Swiggy',
  userId: developerUserId,
  userSubject: 'keycloak|developer',
  userEmail: 'developer@example.test',
  displayName: 'Developer User',
  membershipRole: 'developer',
  status: 'active',
  createdByUserId: null,
  updatedByUserId: null,
  createdAt: new Date('2026-05-14T00:00:00.000Z'),
  updatedAt: new Date('2026-05-14T00:00:00.000Z'),
} as const satisfies StoredProviderDeveloperMembership;

const draftListing = {
  id: listingId,
  providerId,
  providerSlug: 'swiggy',
  providerDisplayName: 'Swiggy',
  mcpServerId,
  mcpServerSlug: 'checkout',
  mcpServerDisplayName: 'Checkout MCP',
  status: 'draft',
  title: 'Swiggy Checkout',
  slug: 'swiggy-checkout',
  shortDescription: 'Checkout and cart tools.',
  longDescription: 'A safe listing description for checkout and cart MCP tools.',
  categorySlugs: ['commerce'],
  tags: ['checkout', 'cart'],
  targetEnvironments: ['dev'],
  documentationUrl: 'https://docs.swiggy.example/checkout',
  supportUrl: 'https://support.swiggy.example',
  termsUrl: null,
  privacyUrl: null,
  logoAssetRef: 'asset:logos/swiggy',
  screenshotAssetRefs: ['asset:screenshots/checkout'],
  securityReviewRequired: false,
  createdByUserId: developerUserId,
  updatedByUserId: developerUserId,
  submittedByUserId: null,
  reviewedByUserId: null,
  publishedByUserId: null,
  unpublishedByUserId: null,
  reviewSummary: null,
  changeRequestSummary: null,
  createdAt: new Date('2026-05-14T00:00:00.000Z'),
  updatedAt: new Date('2026-05-14T00:00:00.000Z'),
  submittedAt: null,
  reviewedAt: null,
  publishedAt: null,
  unpublishedAt: null,
} as const satisfies StoredMarketplaceListing;

const developerBadgeStatus = {
  badgeKey: 'identity_verified',
  label: 'Identity verified',
  description: 'Pine verified the provider identity for the scoped environment.',
  environment: 'dev',
  status: 'active',
  evidenceSummary: 'Provider identity verified for dev testing.',
  grantedAt: new Date('2026-05-16T00:00:00.000Z'),
  guidance: 'Pine Connect has granted this badge for the scoped environment.',
  blockedReason: null,
} as const satisfies DeveloperMarketplaceVerificationBadge;

type MarketplaceListingRepository = ApiServiceBundle['marketplaceListingRepository'];

interface OpenApiRouteTestSchema {
  readonly anyOf?: readonly OpenApiRouteTestSchema[];
  readonly required?: readonly string[];
  readonly properties?: Record<string, unknown>;
}

interface OpenApiRouteTestDocument {
  readonly paths: Record<
    string,
    Record<
      string,
      {
        readonly responses?: Record<
          string,
          {
            readonly content?: {
              readonly 'application/json'?: {
                readonly schema?: OpenApiRouteTestSchema;
              };
            };
          }
        >;
      }
    >
  >;
}

interface MarketplaceListingPayload {
  readonly providerId: string;
  readonly mcpServerId: string;
  readonly title: string;
  readonly slug: string;
  readonly shortDescription: string;
  readonly longDescription: string;
  readonly categorySlugs: readonly string[];
  readonly tags: readonly string[];
  readonly targetEnvironments: readonly string[];
  readonly documentationUrl: string | null;
  readonly supportUrl: string | null;
  readonly termsUrl: string | null;
  readonly privacyUrl: string | null;
  readonly logoAssetRef: string | null;
  readonly screenshotAssetRefs: readonly string[];
  readonly securityReviewRequired: boolean;
}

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

function createDeveloperMembershipRepository(
  memberships: readonly StoredProviderDeveloperMembership[] = [activeMembership],
): ApiServiceBundle['developerMembershipRepository'] {
  return {
    createMembership: vi.fn(),
    updateMembership: vi.fn(),
    listActiveMembershipsForUser: vi.fn(() => Promise.resolve(memberships)),
    listAdminMemberships: vi.fn(),
    findMembershipById: vi.fn(),
  };
}

function createMarketplaceListingRepository(
  overrides: Partial<MarketplaceListingRepository> = {},
): MarketplaceListingRepository {
  const fn = vi.fn();
  return {
    createDraft: vi.fn(() => Promise.resolve(draftListing)),
    listForDeveloper: vi.fn(() => Promise.resolve([draftListing])),
    findForDeveloper: vi.fn(() => Promise.resolve(draftListing)),
    updateDeveloperDraft: vi.fn(() =>
      Promise.resolve({
        ...draftListing,
        title: 'Updated Swiggy Checkout',
        updatedAt: new Date('2026-05-14T00:01:00.000Z'),
      }),
    ),
    submitDeveloperDraft: vi.fn<MarketplaceListingRepository['submitDeveloperDraft']>(() =>
      Promise.resolve({
        ...draftListing,
        status: 'submitted' as const,
        submittedByUserId: developerUserId,
        submittedAt: new Date('2026-05-14T00:02:00.000Z'),
      }),
    ),
    listForAdmin: fn,
    findForAdmin: fn,
    reviewListing: fn,
    publishListing: fn,
    unpublishListing: fn,
    getPublishEligibility: fn,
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
    findForUserMarketplace: vi.fn<MarketplaceListingRepository['findForUserMarketplace']>(() =>
      Promise.resolve(null),
    ),
    listBadgesForAdmin: fn,
    listBadgesForDeveloper: vi.fn<MarketplaceListingRepository['listBadgesForDeveloper']>(
      () => Promise.resolve([]),
    ),
    listActiveBadgesForListings: vi.fn<
      MarketplaceListingRepository['listActiveBadgesForListings']
    >(() => Promise.resolve([])),
    getBadgeGrantEligibility: fn,
    grantBadge: fn,
    revokeBadge: fn,
    ...overrides,
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly memberships?: readonly StoredProviderDeveloperMembership[];
    readonly marketplaceListingRepository?: MarketplaceListingRepository;
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    };
  } = {},
): ApiLegacyServiceBundle & {
  readonly marketplaceListingRepository: MarketplaceListingRepository;
} {
  const roles = overrides.roles ?? (['provider_developer'] satisfies PineRole[]);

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
            id: '66666666-6666-4666-8666-666666666666',
            userId: developerUserId,
            sessionBinding: 'hashed-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: developerUserId,
              authProvider: 'keycloak' as const,
              authSubject: 'keycloak|developer',
              email: 'developer@example.test',
              displayName: 'Developer User',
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
    auditWriter: overrides.auditWriter ?? createAuditWriter(),
    mcpOAuthService: createMcpOAuthService(),
    developerMembershipRepository: createDeveloperMembershipRepository(overrides.memberships),
    providerSubmissionRepository: createProviderSubmissionRepository(),
    mcpServerSubmissionRepository: createMcpServerSubmissionRepository(),
    marketplaceListingRepository:
      overrides.marketplaceListingRepository ?? createMarketplaceListingRepository(),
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

function createProviderSubmissionRepository(): ApiServiceBundle['providerSubmissionRepository'] {
  const fn = vi.fn();
  return {
    createDraft: fn,
    listForDeveloper: fn,
    updateDeveloperDraft: fn,
    submitDeveloperDraft: fn,
    listForAdminReview: fn,
    findById: fn,
    reviewSubmission: fn,
  };
}

function createMcpServerSubmissionRepository(): ApiServiceBundle['mcpServerSubmissionRepository'] {
  const fn = vi.fn();
  return {
    createDraft: fn,
    listForDeveloper: fn,
    updateDeveloperDraft: fn,
    submitDeveloperDraft: fn,
    listForAdminReview: fn,
    findById: fn,
    findPromotionDetailsById: fn,
    reviewSubmission: fn,
  };
}

describe('developer marketplace listing routes', () => {
  it('documents typed developer marketplace listing 403 and 409 response payloads', async () => {
    const app = await buildApiApp(config, { serviceFactory: () => createServices() });

    await app.ready();
    const document = app.swagger() as OpenApiRouteTestDocument;

    for (const [path, method] of [
      ['/developer/marketplace-listings', 'get'],
      ['/developer/marketplace-listings', 'post'],
      ['/developer/marketplace-listings/{listingId}', 'patch'],
      ['/developer/marketplace-listings/{listingId}/submit', 'post'],
    ] as const) {
      const forbiddenSchema = responseSchema(document, path, method, '403');
      expect(forbiddenSchema?.required).toEqual(['error', 'message', 'reason']);
      expect(jsonLiteral(forbiddenSchema?.properties?.error)).toBe(
        'developer_marketplace_listing_denied',
      );
      expect(forbiddenSchema?.properties?.reason).toEqual({ type: 'string' });
    }

    for (const [path, method] of [
      ['/developer/marketplace-listings', 'post'],
      ['/developer/marketplace-listings/{listingId}', 'patch'],
      ['/developer/marketplace-listings/{listingId}/submit', 'post'],
    ] as const) {
      const variants = responseSchema(document, path, method, '409')?.anyOf ?? [];
      expect(
        variants.some(
          (schema) => jsonLiteral(schema.properties?.error) === 'marketplace_listing_conflict',
        ),
      ).toBe(true);
      const invalidStateSchema = variants.find(
        (schema) => jsonLiteral(schema.properties?.error) === 'marketplace_listing_invalid_state',
      );
      expect(invalidStateSchema?.required).toEqual(['error', 'message', 'status']);
    }
  });

  it('returns developer-visible badge status for an owned listing without actor IDs', async () => {
    const marketplaceListingRepository = createMarketplaceListingRepository({
      listBadgesForDeveloper: vi.fn(() => Promise.resolve([developerBadgeStatus])),
    });
    const services = createServices({ marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/marketplace-listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(marketplaceListingRepository.listBadgesForDeveloper).toHaveBeenCalledWith({
      listingId,
      userId: developerUserId,
    });
    const body = response.json<{
      readonly badges: readonly unknown[];
      readonly catalog: readonly unknown[];
    }>();
    expect(body.badges).toEqual([
      {
        badgeKey: 'identity_verified',
        label: 'Identity verified',
        description: 'Pine verified the provider identity for the scoped environment.',
        environment: 'dev',
        environmentLabel: 'Development',
        status: 'active',
        evidenceSummary: 'Provider identity verified for dev testing.',
        grantedAt: '2026-05-16T00:00:00.000Z',
        guidance: 'Pine Connect has granted this badge for the scoped environment.',
        blockedReason: null,
      },
    ]);
    expect(body.catalog).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: 'identity_verified',
          label: 'Identity verified',
          allowedEnvironments: ['local', 'dev', 'uat', 'prod'],
        }),
      ]),
    );
    expect(response.body).not.toMatch(
      /grantedByUserId|revokedByUserId|reviewer|internal note|rawReview|authConfigRef|accessToken|refreshToken|secret/iu,
    );
    await app.close();
  });

  it('does not reveal badge status for unowned listings', async () => {
    const marketplaceListingRepository = createMarketplaceListingRepository({
      listBadgesForDeveloper: vi.fn(() =>
        Promise.reject(new MarketplaceListingNotFoundError(listingId)),
      ),
    });
    const services = createServices({ marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/marketplace-listings/${listingId}/badges`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(404);
    expect(response.body).not.toMatch(/identity_verified|oauth_verified|Production ready/iu);
    await app.close();
  });

  it('requires authentication', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/developer/marketplace-listings',
    });

    expect(response.statusCode).toBe(401);
    expect(services.marketplaceListingRepository.listForDeveloper).not.toHaveBeenCalled();
  });

  it('denies non-members before listing, creating, updating, or submitting listings', async () => {
    const services = createServices({ memberships: [] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const listResponse = await app.inject({
      method: 'GET',
      url: '/developer/marketplace-listings',
      cookies: { pine_connect_session: signedSessionCookie },
    });
    const createResponse = await app.inject({
      method: 'POST',
      url: '/developer/marketplace-listings',
      cookies: { pine_connect_session: signedSessionCookie },
      payload: createPayload(),
    });
    const updateResponse = await app.inject({
      method: 'PATCH',
      url: `/developer/marketplace-listings/${listingId}`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: updatePayload(),
    });
    const submitResponse = await app.inject({
      method: 'POST',
      url: `/developer/marketplace-listings/${listingId}/submit`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(listResponse.statusCode).toBe(403);
    expect(createResponse.statusCode).toBe(403);
    expect(updateResponse.statusCode).toBe(403);
    expect(submitResponse.statusCode).toBe(403);
    expect(services.marketplaceListingRepository.listForDeveloper).not.toHaveBeenCalled();
    expect(services.marketplaceListingRepository.createDraft).not.toHaveBeenCalled();
    expect(services.marketplaceListingRepository.updateDeveloperDraft).not.toHaveBeenCalled();
    expect(services.marketplaceListingRepository.submitDeveloperDraft).not.toHaveBeenCalled();
  });

  it('denies creating listings for unowned providers', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/developer/marketplace-listings',
      cookies: { pine_connect_session: signedSessionCookie },
      payload: createPayload({ providerId: otherProviderId }),
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: 'developer_marketplace_listing_denied',
      reason: 'provider_membership_required',
    });
    expect(services.marketplaceListingRepository.createDraft).not.toHaveBeenCalled();
  });

  it.each([
    ['inactive provider', 'provider_inactive'],
    ['inactive MCP server', 'mcp_server_inactive'],
  ] as const)(
    'rejects creating listings for an %s with a safe denial audit',
    async (_label, reasonCode) => {
      const auditWriter = createAuditWriter();
      const marketplaceListingRepository = createMarketplaceListingRepository({
        createDraft: vi.fn(() => Promise.reject(dependencyInactiveError(reasonCode))),
      });
      const services = createServices({ auditWriter, marketplaceListingRepository });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'POST',
        url: '/developer/marketplace-listings',
        cookies: { pine_connect_session: signedSessionCookie },
        payload: createPayload(),
      });

      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({
        error: 'developer_marketplace_listing_denied',
        reason: reasonCode,
      });
      expect(auditWriter.write).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'MARKETPLACE_LISTING_ACCESS_DENIED',
          actorUserId: developerUserId,
          decision: 'deny',
          reason: reasonCode,
        }),
      );
      expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('postgres://pine');
    },
  );

  it('rejects dotted marketplace listing slugs before repository access', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const createResponse = await app.inject({
      method: 'POST',
      url: '/developer/marketplace-listings',
      cookies: { pine_connect_session: signedSessionCookie },
      payload: createPayload({ slug: 'swiggy.checkout' }),
    });
    const listResponse = await app.inject({
      method: 'GET',
      url: '/developer/marketplace-listings?providerSlug=swiggy.com',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(createResponse.statusCode).toBe(400);
    expect(listResponse.statusCode).toBe(400);
    expect(services.marketplaceListingRepository.createDraft).not.toHaveBeenCalled();
    expect(services.marketplaceListingRepository.listForDeveloper).not.toHaveBeenCalled();
  });

  it.each([
    ['documentationUrl', 'https://mcp.swiggy.example/in'],
    ['documentationUrl', 'https://docs.swiggy.example/checkout?access_token=raw-token'],
    ['documentationUrl', 'https://docs.swiggy.example/checkout?accessToken=raw-token'],
    ['documentationUrl', 'https://docs.swiggy.example/checkout?access%5Ftoken=raw-token'],
    ['documentationUrl', 'https://docs.swiggy.example/checkout?access%255Ftoken=raw-token'],
    ['documentationUrl', 'https://docs.swiggy.example/checkout?access%5Gtoken=raw-token'],
    ['documentationUrl', 'https://docs.swiggy.example/checkout?access_token=raw%ZZ'],
    [
      'documentationUrl',
      'https://docs.swiggy.example/guides/checkout?authConfigRef=mcp-auth-config:checkout',
    ],
    [
      'documentationUrl',
      'https://docs.swiggy.example/guides/checkout?auth%43onfig%52ef=mcp-auth-config:checkout',
    ],
    [
      'documentationUrl',
      'https://docs.swiggy.example/guides/checkout?auth%2543onfig%2552ef=mcp-auth-config:checkout',
    ],
    [
      'documentationUrl',
      'https://docs.swiggy.example/guides?endpoint=https%253A%252F%252Fmcp.swiggy.example%252Fin',
    ],
    [
      'documentationUrl',
      'https://docs.swiggy.example/guides#endpoint=https%3A%2F%2Fapi.swiggy.example%2Fmcp',
    ],
    ['documentationUrl', 'https://api.swiggy.example/mcp'],
    ['documentationUrl', 'https://docs.swiggy.example/mcp'],
    ['supportUrl', 'https://support.swiggy.example/mcp'],
    ['documentationUrl', 'https://api.provider.example/mcp-server/sse'],
    ['supportUrl', 'https://mcpserver.provider.example/sse'],
    ['documentationUrl', 'https://api.swiggy.example/mcp%2Ftools'],
    ['documentationUrl', 'https://docs.swiggy.example/guides?endpoint=mcp%2Ftools'],
    ['documentationUrl', 'https://docs.swiggy.example/guides?endpoint=../mcp/tools'],
    ['documentationUrl', 'https://docs.swiggy.example/guides?endpoint=./mcp/tools'],
    [
      'documentationUrl',
      'https://docs.swiggy.example/guides?endpoint=%2E%2E%2Fmcp%2Ftools',
    ],
    ['supportUrl', 'https://docs.swiggy.example/guides#endpoint=../mcp/tools'],
    ['documentationUrl', 'https://docs.swiggy.example/guides?endpoint=%2F%2Fmcp.swiggy.example%2Fin'],
    ['documentationUrl', 'https://docs.swiggy.example/guides?endpoint=mcp.swiggy.example%2Fin'],
    ['documentationUrl', 'https://mcp-api.provider.example/in'],
    ['documentationUrl', 'https://api-mcp.provider.example/in'],
    ['documentationUrl', 'https://docs.swiggy.example/guides?endpoint=mcp-api.provider.example%2Fin'],
    [
      'documentationUrl',
      'https://docs.swiggy.example/guides?endpoint=https%3A%2F%2Fapi.provider.example%2Fmcp-server%2Fsse',
    ],
    [
      'supportUrl',
      'https://support.swiggy.example/articles?endpoint=https%3A%2F%2Fmcpserver.provider.example%2Fsse',
    ],
    ['documentationUrl', 'https://access-token.docs.swiggy.example/guides'],
    [
      'supportUrl',
      'https://docs.swiggy.example/guides/checkout?auth%5Fconfig%5Fref=mcp-auth-config:checkout',
    ],
    [
      'supportUrl',
      'https://support.swiggy.example/help?endpoint=https%253A%252F%252Fmcp.swiggy.example%252Fin',
    ],
    [
      'termsUrl',
      'https://docs.swiggy.example/guides/checkout?auth%255Fconfig%255Fref=mcp-auth-config:checkout',
    ],
    ['supportUrl', 'https://support.swiggy.example/reset/password/raw-secret'],
    ['termsUrl', 'https://legal.swiggy.example/terms#client_assertion=raw'],
    ['privacyUrl', 'https://legal.swiggy.example/privacy/auth-code/raw-code'],
  ] as const)(
    'rejects marketplace listing %s values containing sensitive URL material before repository access',
    async (field, value) => {
      const services = createServices();
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const createResponse = await app.inject({
        method: 'POST',
        url: '/developer/marketplace-listings',
        cookies: { pine_connect_session: signedSessionCookie },
        payload: createPayload({ [field]: value }),
      });
      const updateResponse = await app.inject({
        method: 'PATCH',
        url: `/developer/marketplace-listings/${listingId}`,
        cookies: { pine_connect_session: signedSessionCookie },
        payload: { [field]: value },
      });

      expect(createResponse.statusCode).toBe(400);
      expect(updateResponse.statusCode).toBe(400);
      expect(services.marketplaceListingRepository.createDraft).not.toHaveBeenCalled();
      expect(services.marketplaceListingRepository.findForDeveloper).not.toHaveBeenCalled();
      expect(services.marketplaceListingRepository.updateDeveloperDraft).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['logoAssetRef', 'asset:logos/swiggy?token=raw-token'],
    ['logoAssetRef', 'asset:logos/swiggy?apiKey=raw-token'],
    ['logoAssetRef', 'asset:logos/swiggy?api%5Fkey=raw-token'],
    ['logoAssetRef', 'asset:logos/swiggy?api%255Fkey=raw-token'],
    ['logoAssetRef', 'asset:logo?access%5Gtoken=raw'],
    ['logoAssetRef', 'asset:logos/swiggy?api_key=raw%ZZ'],
    ['logoAssetRef', 'asset:logo?endpoint=mcp%2Ftools'],
    ['logoAssetRef', 'asset:logo?endpoint=../mcp/tools'],
    ['logoAssetRef', 'asset:logo?endpoint=./mcp/tools'],
    ['logoAssetRef', 'asset:logo?endpoint=%2E%2E%2Fmcp%2Ftools'],
    ['logoAssetRef', 'asset:logo?endpoint=https%3A%2F%2Fapi.provider.example%2Fmcp-server%2Fsse'],
    ['screenshotAssetRefs', ['asset:screenshots/order?ref=https%3A%2F%2Fmcpserver.provider.example%2Fsse']],
    ['logoAssetRef', 'asset:logo?ref=https%253A%252F%252Finternal.example'],
    ['logoAssetRef', 'asset:logo?ref=%2F%2Fmcp.swiggy.example%2Fin'],
    ['logoAssetRef', '//assets.swiggy.example/logo.png'],
    ['logoAssetRef', 'javascript:alert(1)'],
    ['logoAssetRef', 'asset:javascript:alert(1)'],
    ['logoAssetRef', 'data:image/png;base64,raw'],
    ['logoAssetRef', 'asset:data:image/png;base64,raw'],
    ['logoAssetRef', 'file:///tmp/logo.png'],
    ['logoAssetRef', 'asset:file:///tmp/logo.png'],
    ['logoAssetRef', 'blob:https://assets.swiggy.example/logo'],
    ['logoAssetRef', 'mailto:security@swiggy.example'],
    ['logoAssetRef', 'asset:mailto:security@example.test'],
    ['logoAssetRef', 'provider-secret:logos/swiggy'],
    ['screenshotAssetRefs', ['asset:screenshots/order-authConfigRef']],
    ['screenshotAssetRefs', ['https://assets.swiggy.example/screenshot.png?api_key=raw-key']],
    ['screenshotAssetRefs', ['//assets.swiggy.example/screenshot.png']],
    ['screenshotAssetRefs', ['javascript:alert(1)']],
    ['screenshotAssetRefs', ['asset:javascript:alert(1)']],
    ['screenshotAssetRefs', ['data:image/png;base64,raw']],
    ['screenshotAssetRefs', ['asset:data:image/png;base64,raw']],
    ['screenshotAssetRefs', ['file:///tmp/screenshot.png']],
    ['screenshotAssetRefs', ['asset:file:///tmp/screenshot.png']],
    ['screenshotAssetRefs', ['blob:https://assets.swiggy.example/screenshot']],
    ['screenshotAssetRefs', ['mailto:security@swiggy.example']],
    ['screenshotAssetRefs', ['asset:mailto:security@example.test']],
  ] as const)(
    'rejects marketplace listing %s values containing sensitive asset material before repository access',
    async (field, value) => {
      const services = createServices();
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const createResponse = await app.inject({
        method: 'POST',
        url: '/developer/marketplace-listings',
        cookies: { pine_connect_session: signedSessionCookie },
        payload: createPayload({ [field]: value }),
      });
      const updateResponse = await app.inject({
        method: 'PATCH',
        url: `/developer/marketplace-listings/${listingId}`,
        cookies: { pine_connect_session: signedSessionCookie },
        payload: { [field]: value },
      });

      expect(createResponse.statusCode).toBe(400);
      expect(updateResponse.statusCode).toBe(400);
      expect(services.marketplaceListingRepository.createDraft).not.toHaveBeenCalled();
      expect(services.marketplaceListingRepository.findForDeveloper).not.toHaveBeenCalled();
      expect(services.marketplaceListingRepository.updateDeveloperDraft).not.toHaveBeenCalled();
    },
  );

  it('creates, updates, lists, and submits only owned listings with safe audit events', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ auditWriter });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const createResponse = await app.inject({
      method: 'POST',
      url: '/developer/marketplace-listings',
      cookies: { pine_connect_session: signedSessionCookie },
      payload: createPayload(),
    });
    const listResponse = await app.inject({
      method: 'GET',
      url: '/developer/marketplace-listings?providerSlug=swiggy&mcpServerSlug=checkout&status=draft',
      cookies: { pine_connect_session: signedSessionCookie },
    });
    const updateResponse = await app.inject({
      method: 'PATCH',
      url: `/developer/marketplace-listings/${listingId}`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: updatePayload(),
    });
    const submitResponse = await app.inject({
      method: 'POST',
      url: `/developer/marketplace-listings/${listingId}/submit`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(createResponse.statusCode).toBe(201);
    expect(listResponse.statusCode).toBe(200);
    expect(updateResponse.statusCode).toBe(200);
    expect(submitResponse.statusCode).toBe(200);
    expect(services.marketplaceListingRepository.createDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId,
        mcpServerId,
        createdByUserId: developerUserId,
        updatedByUserId: developerUserId,
        title: 'Swiggy Checkout',
        documentationUrl: 'https://docs.swiggy.example/guides/checkout',
      }),
    );
    expect(services.marketplaceListingRepository.listForDeveloper).toHaveBeenCalledWith({
      userId: developerUserId,
      providerSlug: 'swiggy',
      mcpServerSlug: 'checkout',
      status: 'draft',
    });
    expect(services.marketplaceListingRepository.updateDeveloperDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        listingId,
        userId: developerUserId,
        updatedByUserId: developerUserId,
        title: 'Updated Swiggy Checkout',
      }),
    );
    expect(services.marketplaceListingRepository.submitDeveloperDraft).toHaveBeenCalledWith({
      listingId,
      userId: developerUserId,
      submittedByUserId: developerUserId,
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_LISTING_CREATED',
        actorUserId: developerUserId,
        decision: 'allow',
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(
      'https://dev.swiggy.example/mcp',
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-provider-secret');
  });

  it.each(['submitted', 'approved', 'published'] as const)(
    'rejects developer updates when a listing is %s',
    async (status) => {
      const terminalListing = { ...draftListing, status } satisfies StoredMarketplaceListing;
      const marketplaceListingRepository = createMarketplaceListingRepository({
        findForDeveloper: vi.fn(() => Promise.resolve(terminalListing)),
      });
      const services = createServices({ marketplaceListingRepository });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'PATCH',
        url: `/developer/marketplace-listings/${listingId}`,
        cookies: { pine_connect_session: signedSessionCookie },
        payload: updatePayload(),
      });

      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({
        error: 'marketplace_listing_invalid_state',
        status,
      });
      expect(services.marketplaceListingRepository.updateDeveloperDraft).not.toHaveBeenCalled();
    },
  );

  it('rejects cross-provider MCP server references', async () => {
    const marketplaceListingRepository = createMarketplaceListingRepository({
      createDraft: vi.fn(() =>
        Promise.reject(new Error('MCP server does not belong to the provider.')),
      ),
    });
    const services = createServices({ marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/developer/marketplace-listings',
      cookies: { pine_connect_session: signedSessionCookie },
      payload: createPayload(),
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: 'developer_marketplace_listing_denied',
      reason: 'mcp_server_provider_mismatch',
    });
  });

  it('maps repository transition denials to safe conflict responses', async () => {
    const marketplaceListingRepository = createMarketplaceListingRepository({
      updateDeveloperDraft: vi.fn(() =>
        Promise.reject(
          new MarketplaceListingTransitionError(listingId, 'developer_update', 'submitted'),
        ),
      ),
    });
    const services = createServices({ marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: `/developer/marketplace-listings/${listingId}`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: updatePayload(),
    });

    expect(response.statusCode).toBe(409);
    expect(response.body).not.toContain('Cannot developer_update marketplace listing');
  });

  it('returns unavailable without access-denied audit when owned listing lookup fails', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForDeveloper: vi.fn(() =>
        Promise.reject(new Error('database unavailable postgres://pine:pinedev@localhost')),
      ),
    });
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: `/developer/marketplace-listings/${listingId}`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: updatePayload(),
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      error: 'marketplace_listing_unavailable',
    });
    expect(response.body).not.toContain('postgres://pine');
    expect(auditWriter.write).not.toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_LISTING_ACCESS_DENIED',
      }),
    );
  });

  it('does not expose endpoint URLs, auth refs, tokens, secrets, or raw review notes in responses', async () => {
    const unsafeListing = {
      ...draftListing,
      reviewSummary: 'Raw review note https://internal.swiggy.example/mcp Bearer opaque-token',
      changeRequestSummary:
        'Internal change request authConfigRef=mcp-auth-config:checkout raw-secret',
      endpointUrl: 'https://dev.swiggy.example/mcp',
      authConfigRef: 'mcp-auth-config:checkout',
      token: 'provider-access-token',
      rawProviderSecret: 'raw-provider-secret',
      rawReviewNotes: 'internal reviewer note',
    } as StoredMarketplaceListing & Record<string, unknown>;
    const services = createServices({
      marketplaceListingRepository: createMarketplaceListingRepository({
        listForDeveloper: vi.fn(() => Promise.resolve([unsafeListing])),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/developer/marketplace-listings',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.body).not.toContain('https://dev.swiggy.example/mcp');
    expect(response.body).not.toContain('mcp-auth-config:checkout');
    expect(response.body).not.toContain('provider-access-token');
    expect(response.body).not.toContain('raw-provider-secret');
    expect(response.body).not.toContain('internal reviewer note');
    const body = response.json<{
      readonly listings: readonly [
        {
          readonly reviewSummary: string | null;
          readonly changeRequestSummary: string | null;
        },
      ];
    }>();
    expect(body.listings[0]).toMatchObject({
      reviewSummary: null,
      changeRequestSummary: null,
    });
    expect(response.body).not.toContain('Raw review note');
    expect(response.body).not.toContain('Internal change request');
    expect(response.body).not.toContain('hashed-session-binding');
  });

  it('does not expose developer publish or unpublish routes', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const publishResponse = await app.inject({
      method: 'POST',
      url: `/developer/marketplace-listings/${listingId}/publish`,
      cookies: { pine_connect_session: signedSessionCookie },
    });
    const unpublishResponse = await app.inject({
      method: 'POST',
      url: `/developer/marketplace-listings/${listingId}/unpublish`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(publishResponse.statusCode).toBe(404);
    expect(unpublishResponse.statusCode).toBe(404);
  });
});

function createPayload(
  overrides: Partial<MarketplaceListingPayload> = {},
): MarketplaceListingPayload {
  return {
    providerId,
    mcpServerId,
    title: 'Swiggy Checkout',
    slug: 'swiggy-checkout',
    shortDescription: 'Checkout and cart tools.',
    longDescription: 'A safe listing description for checkout and cart MCP tools.',
    categorySlugs: ['commerce'],
    tags: ['checkout', 'cart'],
    targetEnvironments: ['dev'],
    documentationUrl: 'https://docs.swiggy.example/guides/checkout',
    supportUrl: 'https://support.swiggy.example',
    termsUrl: null,
    privacyUrl: null,
    logoAssetRef: 'asset:logos/swiggy',
    screenshotAssetRefs: ['asset:screenshots/checkout'],
    securityReviewRequired: false,
    ...overrides,
  };
}

function responseSchema(
  document: OpenApiRouteTestDocument,
  path: string,
  method: string,
  statusCode: string,
): OpenApiRouteTestSchema | undefined {
  return document.paths[path]?.[method]?.responses?.[statusCode]?.content?.['application/json']
    ?.schema;
}

function jsonLiteral(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }

  const constant = (value as { readonly const?: unknown }).const;
  if (typeof constant === 'string') {
    return constant;
  }

  const enumValues = (value as { readonly enum?: unknown }).enum;
  return Array.isArray(enumValues) && enumValues.length === 1 && typeof enumValues[0] === 'string'
    ? enumValues[0]
    : undefined;
}

function updatePayload() {
  return {
    title: 'Updated Swiggy Checkout',
    slug: 'swiggy-checkout',
    shortDescription: 'Updated checkout tools.',
    longDescription: 'Updated safe listing copy for checkout MCP tools.',
    categorySlugs: ['commerce'],
    tags: ['checkout'],
    targetEnvironments: ['dev'],
    documentationUrl: 'https://docs.swiggy.example/guides/checkout',
    supportUrl: 'https://support.swiggy.example',
    termsUrl: null,
    privacyUrl: null,
    logoAssetRef: 'asset:logos/swiggy',
    screenshotAssetRefs: ['asset:screenshots/checkout'],
    securityReviewRequired: false,
  };
}

function dependencyInactiveError(
  code: 'provider_inactive' | 'mcp_server_inactive',
): Error & { readonly code: 'provider_inactive' | 'mcp_server_inactive' } {
  const error = new Error(`${code} postgres://pine:pinedev@localhost`);
  Object.defineProperty(error, 'code', { value: code });
  return error as Error & { readonly code: 'provider_inactive' | 'mcp_server_inactive' };
}
