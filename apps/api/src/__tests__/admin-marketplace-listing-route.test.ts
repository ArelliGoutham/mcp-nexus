import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import {
  MarketplaceListingTransitionError,
  type MarketplaceListingPublishEligibility,
  type StoredMarketplaceListing,
} from '@pine-connect/db';
import { Writable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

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

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';
const adminUserId = '11111111-1111-4111-8111-111111111111';
const securityAdminUserId = '12121212-1212-4121-8121-121212121212';
const providerId = '22222222-2222-4222-8222-222222222222';
const mcpServerId = '33333333-3333-4333-8333-333333333333';
const listingId = '44444444-4444-4444-8444-444444444444';
const developerUserId = '55555555-5555-4555-8555-555555555555';

const unsafeResponsePattern =
  /https:\/\/internal\.swiggy\.example\/mcp|mcp-auth-config:checkout|opaque-token|raw-secret|Raw review note|Internal unpublish note/iu;

type MarketplaceListingRepository = ApiServiceBundle['marketplaceListingRepository'];

const submittedListing = createListing({ status: 'submitted' });
const approvedListing = createListing({ status: 'approved' });
const publishedListing = createListing({ status: 'published' });
const unpublishedListing = createListing({ status: 'unpublished' });

const eligibleLocalPublish: MarketplaceListingPublishEligibility = {
  listingId,
  eligible: true,
  reasons: [],
  requiresSecurityAdmin: false,
  activeEndpointEnvironments: ['local'],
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
  return {
    createDraft: vi.fn<MarketplaceListingRepository['createDraft']>(() =>
      Promise.resolve(submittedListing),
    ),
    listForDeveloper: vi.fn<MarketplaceListingRepository['listForDeveloper']>(() =>
      Promise.resolve([submittedListing]),
    ),
    findForDeveloper: vi.fn<MarketplaceListingRepository['findForDeveloper']>(() =>
      Promise.resolve(submittedListing),
    ),
    updateDeveloperDraft: vi.fn<MarketplaceListingRepository['updateDeveloperDraft']>(() =>
      Promise.resolve(submittedListing),
    ),
    submitDeveloperDraft: vi.fn<MarketplaceListingRepository['submitDeveloperDraft']>(() =>
      Promise.resolve(submittedListing),
    ),
    listForAdmin: vi.fn<MarketplaceListingRepository['listForAdmin']>(() =>
      Promise.resolve([submittedListing]),
    ),
    findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
      Promise.resolve(submittedListing),
    ),
    reviewListing: vi.fn<MarketplaceListingRepository['reviewListing']>((input) =>
      Promise.resolve(
        createListing({
          status:
            input.decision === 'approve'
              ? 'approved'
              : input.decision === 'reject'
                ? 'rejected'
                : 'changes_requested',
          reviewSummary: input.decision === 'request_changes' ? null : 'Safe review summary.',
          changeRequestSummary:
            input.decision === 'request_changes' ? 'Safe change request summary.' : null,
        }),
      ),
    ),
    publishListing: vi.fn<MarketplaceListingRepository['publishListing']>(() =>
      Promise.resolve(publishedListing),
    ),
    unpublishListing: vi.fn<MarketplaceListingRepository['unpublishListing']>(() =>
      Promise.resolve(unpublishedListing),
    ),
    getPublishEligibility: vi.fn<MarketplaceListingRepository['getPublishEligibility']>(() =>
      Promise.resolve(eligibleLocalPublish),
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
    findForUserMarketplace: vi.fn<MarketplaceListingRepository['findForUserMarketplace']>(() =>
      Promise.resolve(null),
    ),
    listBadgesForAdmin: vi.fn<MarketplaceListingRepository['listBadgesForAdmin']>(() =>
      Promise.resolve([]),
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
    grantBadge: vi.fn<MarketplaceListingRepository['grantBadge']>(),
    revokeBadge: vi.fn<MarketplaceListingRepository['revokeBadge']>(() =>
      Promise.resolve(null),
    ),
    ...overrides,
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly marketplaceListingRepository?: MarketplaceListingRepository;
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    };
  } = {},
): ApiLegacyServiceBundle & {
  readonly marketplaceListingRepository: MarketplaceListingRepository;
  readonly auditWriter: AuditEventWriter & {
    readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
  };
} {
  const roles = overrides.roles ?? (['pine_admin'] satisfies PineRole[]);
  const userId = roles.includes('pine_security_admin') ? securityAdminUserId : adminUserId;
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
    mcpOAuthService: createMcpOAuthService(),
    marketplaceListingRepository,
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

describe('admin marketplace listing routes', () => {
  it('blocks non-admin users from marketplace listing review APIs with 403', async () => {
    const services = createServices({ roles: ['end_user'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/marketplace-listings',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(services.marketplaceListingRepository.listForAdmin).not.toHaveBeenCalled();
    expect(services.auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_LISTING_ACCESS_DENIED',
        actorUserId: adminUserId,
        decision: 'deny',
      }),
    );
  });

  it('documents typed admin marketplace listing 409 response payloads', async () => {
    const app = await buildApiApp(config, { serviceFactory: () => createServices() });

    await app.ready();
    const document = app.swagger() as OpenApiRouteTestDocument;
    const publishSchema = responseSchema(
      document,
      '/admin/marketplace-listings/{listingId}/publish',
      'post',
      '409',
    );
    const reviewSchema = responseSchema(
      document,
      '/admin/marketplace-listings/{listingId}/review',
      'post',
      '409',
    );
    const unpublishSchema = responseSchema(
      document,
      '/admin/marketplace-listings/{listingId}/unpublish',
      'post',
      '409',
    );

    const publishSchemaVariants = schemaVariants(publishSchema);
    expect(publishSchemaVariants).toHaveLength(2);
    assertPublishEligibilityFailureSchema(
      publishSchemaVariants.find(
        (schema) =>
          jsonLiteral(schema.properties?.error) === 'marketplace_listing_publish_not_eligible',
      ),
    );
    assertInvalidStateTransitionSchema(
      publishSchemaVariants.find(
        (schema) =>
          jsonLiteral(schema.properties?.error) === 'marketplace_listing_invalid_transition',
      ),
    );

    for (const schema of [reviewSchema, unpublishSchema]) {
      assertInvalidStateTransitionSchema(schema);
    }
  });

  it('documents marketplace listing 403 responses with forbidden reasons', async () => {
    const app = await buildApiApp(config, { serviceFactory: () => createServices() });

    await app.ready();
    const document = app.swagger() as OpenApiRouteTestDocument;

    for (const [path, method] of [
      ['/admin/marketplace-listings', 'get'],
      ['/admin/marketplace-listings/{listingId}', 'get'],
      ['/admin/marketplace-listings/{listingId}/review', 'post'],
      ['/admin/marketplace-listings/{listingId}/publish', 'post'],
      ['/admin/marketplace-listings/{listingId}/unpublish', 'post'],
    ] as const) {
      assertMarketplaceListingForbiddenSchema(responseSchema(document, path, method, '403'));
    }
  });

  it('allows Pine admins to list and review marketplace listings safely', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository();
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const listResponse = await app.inject({
      method: 'GET',
      url: '/admin/marketplace-listings?status=submitted&providerSlug=swiggy&mcpServerSlug=checkout&environment=local',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(listResponse.statusCode).toBe(200);
    expect(listResponse.json()).toEqual({ listings: [toListingJson(submittedListing)] });
    expect(marketplaceListingRepository.listForAdmin).toHaveBeenCalledWith({
      status: 'submitted',
      providerSlug: 'swiggy',
      mcpServerSlug: 'checkout',
      environment: 'local',
    });

    const reviewResponse = await app.inject({
      method: 'POST',
      url: `/admin/marketplace-listings/${listingId}/review`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { decision: 'approve', summary: 'Raw review note should stay internal.' },
    });

    expect(reviewResponse.statusCode).toBe(200);
    expect(reviewResponse.json()).toMatchObject({
      listing: { id: listingId, status: 'approved' },
    });
    expect(marketplaceListingRepository.reviewListing).toHaveBeenCalledWith({
      listingId,
      reviewedByUserId: adminUserId,
      decision: 'approve',
      summary: 'Raw review note should stay internal.',
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_LISTING_REVIEWED',
        actorUserId: adminUserId,
        decision: 'allow',
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeResponsePattern);
    expect(reviewResponse.body).not.toMatch(unsafeResponsePattern);
  });

  it.each([
    [
      'review',
      `/admin/marketplace-listings/${listingId}/review`,
      'POST',
      { decision: 'approve', summary: 'Bearer opaque-token https://internal.swiggy.example/mcp' },
      'MARKETPLACE_LISTING_REVIEWED',
    ],
    [
      'unpublish',
      `/admin/marketplace-listings/${listingId}/unpublish`,
      'POST',
      { summary: 'client_secret=raw-secret mcp-auth-config:checkout' },
      'MARKETPLACE_LISTING_UNPUBLISHED',
    ],
  ] as const)(
    'rejects unsafe marketplace listing %s summaries before repository mutation and audits safely',
    async (_caseName, url, method, payload, eventType) => {
      const auditWriter = createAuditWriter();
      const marketplaceListingRepository = createMarketplaceListingRepository({
        findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
          Promise.resolve(publishedListing),
        ),
      });
      const services = createServices({ auditWriter, marketplaceListingRepository });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method,
        url,
        cookies: { pine_connect_session: signedSessionCookie },
        payload,
      });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({
        error: 'invalid_marketplace_listing_input',
        message: 'Pine Connect could not validate that marketplace listing request.',
      });
      expect(marketplaceListingRepository.reviewListing).not.toHaveBeenCalled();
      expect(marketplaceListingRepository.unpublishListing).not.toHaveBeenCalled();
      const auditEvent = auditWriter.write.mock.calls.at(-1)?.[0];
      expect(auditEvent).toMatchObject({
        eventType,
        actorUserId: adminUserId,
        decision: 'deny',
      });
      expect(auditEvent?.metadata).toEqual(
        expect.objectContaining({
          listingId,
          decision: _caseName === 'review' ? 'approve' : 'unpublish',
        }),
      );
      expect(auditEvent?.reason).toMatch(/sensitive_material|contains_url/u);
      expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeResponsePattern);
      expect(response.body).not.toMatch(unsafeResponsePattern);
    },
  );

  it('strips unsafe repository review and change-request summary echoes from route responses', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      reviewListing: vi.fn<MarketplaceListingRepository['reviewListing']>(() =>
        Promise.resolve(
          createListing({
            status: 'changes_requested',
            reviewSummary:
              'Raw review note https://internal.swiggy.example/mcp Bearer opaque-token',
            changeRequestSummary:
              'Internal change request authConfigRef=mcp-auth-config:checkout raw-secret',
          }),
        ),
      ),
    });
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace-listings/${listingId}/review`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { decision: 'request_changes', summary: 'Safe change request summary.' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      listing: {
        id: listingId,
        status: 'changes_requested',
        reviewSummary: null,
        changeRequestSummary: null,
      },
    });
    expect(response.body).not.toMatch(unsafeResponsePattern);
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeResponsePattern);
  });

  it('sanitizes listing URL and asset fields at the admin response boundary', async () => {
    const publicDocumentationUrl = 'https://docs.swiggy.example/guides/public-start';
    const publicCheckoutGuideUrl = 'https://docs.swiggy.example/guides/checkout';
    const unsafeListing = createListing({
      documentationUrl: 'https://docs.swiggy.example/mcp',
      supportUrl: 'https://support.swiggy.example/mcp',
      termsUrl: 'https://docs.swiggy.example/guides?endpoint=%2E%2E%2Fmcp%2Ftools',
      privacyUrl: 'https://api.provider.example/mcp-server/sse',
      logoAssetRef: 'asset:javascript:alert(1)',
      screenshotAssetRefs: [
        'asset:screenshots/public-overview',
        'asset://screenshots/order-flow',
        'asset:screenshots/cb?ref=https%3A%2F%2Fmcpserver.provider.example%2Fsse',
        '//assets.swiggy.example/screenshot.png',
        'javascript:alert(1)',
        'asset:javascript:alert(1)',
        'data:image/png;base64,raw',
        'asset:data:image/png;base64,raw',
        'file:///tmp/screenshot.png',
        'asset:file:///tmp/screenshot.png',
        'blob:https://assets.swiggy.example/screenshot.png',
        'mailto:security@swiggy.example',
        'asset:mailto:security@example.test',
        'asset:screenshots/cb?providerSecret=raw',
        'asset:screenshots/cb?provider%5Fsecret=raw',
        'asset:screenshots/cb?provider%255Fsecret=raw',
        'asset:screenshots/cb?provider_secret=raw%ZZ',
        'asset:screenshots/cb?endpoint=%2E%2E%2Fmcp%2Ftools',
      ],
    });
    const safeListing = createListing({
      documentationUrl: publicDocumentationUrl,
      supportUrl: 'https://docs.swiggy.example/guides/mcp-oauth-flow',
      termsUrl: null,
      privacyUrl: publicCheckoutGuideUrl,
      logoAssetRef: 'asset://logos/public-swiggy',
      screenshotAssetRefs: ['asset:screenshots/public-overview', 'asset://screenshots/order-flow'],
    });
    const marketplaceListingRepository = createMarketplaceListingRepository({
      listForAdmin: vi.fn<MarketplaceListingRepository['listForAdmin']>(() =>
        Promise.resolve([unsafeListing, safeListing]),
      ),
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.resolve(unsafeListing),
      ),
      reviewListing: vi.fn<MarketplaceListingRepository['reviewListing']>(() =>
        Promise.resolve(unsafeListing),
      ),
      publishListing: vi.fn<MarketplaceListingRepository['publishListing']>(() =>
        Promise.resolve(unsafeListing),
      ),
      unpublishListing: vi.fn<MarketplaceListingRepository['unpublishListing']>(() =>
        Promise.resolve(unsafeListing),
      ),
    });
    const services = createServices({ marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const listResponse = await app.inject({
      method: 'GET',
      url: '/admin/marketplace-listings',
      cookies: { pine_connect_session: signedSessionCookie },
    });
    const detailResponse = await app.inject({
      method: 'GET',
      url: `/admin/marketplace-listings/${listingId}`,
      cookies: { pine_connect_session: signedSessionCookie },
    });
    const reviewResponse = await app.inject({
      method: 'POST',
      url: `/admin/marketplace-listings/${listingId}/review`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { decision: 'approve', summary: 'Safe review summary.' },
    });
    const publishResponse = await app.inject({
      method: 'POST',
      url: `/admin/marketplace-listings/${listingId}/publish`,
      cookies: { pine_connect_session: signedSessionCookie },
    });
    const unpublishResponse = await app.inject({
      method: 'POST',
      url: `/admin/marketplace-listings/${listingId}/unpublish`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { summary: 'Safe unpublish summary.' },
    });

    expect(listResponse.statusCode).toBe(200);
    expect(detailResponse.statusCode).toBe(200);
    expect(reviewResponse.statusCode).toBe(200);
    expect(publishResponse.statusCode).toBe(200);
    expect(unpublishResponse.statusCode).toBe(200);
    expect(listResponse.json()).toMatchObject({
      listings: [
        {
          documentationUrl: null,
          supportUrl: null,
          termsUrl: null,
          privacyUrl: null,
          logoAssetRef: null,
          screenshotAssetRefs: ['asset:screenshots/public-overview', 'asset://screenshots/order-flow'],
        },
        {
          documentationUrl: publicDocumentationUrl,
          supportUrl: 'https://docs.swiggy.example/guides/mcp-oauth-flow',
          privacyUrl: publicCheckoutGuideUrl,
          logoAssetRef: 'asset://logos/public-swiggy',
          screenshotAssetRefs: ['asset:screenshots/public-overview', 'asset://screenshots/order-flow'],
        },
      ],
    });
    for (const response of [detailResponse, reviewResponse, publishResponse, unpublishResponse]) {
      expect(response.json()).toMatchObject({
        listing: {
          documentationUrl: null,
          supportUrl: null,
          termsUrl: null,
          privacyUrl: null,
          logoAssetRef: null,
          screenshotAssetRefs: ['asset:screenshots/public-overview', 'asset://screenshots/order-flow'],
        },
      });
      expect(response.body).not.toContain('accessToken');
      expect(response.body).not.toContain('access%5Ftoken');
      expect(response.body).not.toContain('access%5Gtoken');
      expect(response.body).not.toContain('access%255Ftoken');
      expect(response.body).not.toContain('https://mcp.swiggy.example/in');
      expect(response.body).not.toContain('https%253A%252F%252Fmcp.swiggy.example%252Fin');
      expect(response.body).not.toContain('https://docs.swiggy.example/mcp');
      expect(response.body).not.toContain('https://support.swiggy.example/mcp');
      expect(response.body).not.toContain('https%3A%2F%2Fapi.swiggy.example%2Fmcp');
      expect(response.body).not.toContain('https://api.provider.example/mcp-server/sse');
      expect(response.body).not.toContain('mcpserver.provider.example');
      expect(response.body).not.toContain('mcp-api.provider.example');
      expect(response.body).not.toContain('api-mcp.provider.example');
      expect(response.body).not.toContain('authConfigRef');
      expect(response.body).not.toContain('auth%5Fconfig%5Fref');
      expect(response.body).not.toContain('auth%255Fconfig%255Fref');
      expect(response.body).not.toContain('mcp-auth-config:checkout');
      expect(response.body).not.toContain('providerSecret');
      expect(response.body).not.toContain('provider%5Fsecret');
      expect(response.body).not.toContain('provider%255Fsecret');
      expect(response.body).not.toContain('internal.example');
      expect(response.body).not.toContain('//assets.swiggy.example');
      expect(response.body).not.toContain('javascript:alert');
      expect(response.body).not.toContain('data:image');
      expect(response.body).not.toContain('file:///tmp');
      expect(response.body).not.toContain('blob:https://assets.swiggy.example');
      expect(response.body).not.toContain('mailto:security');
      expect(response.body).not.toContain('asset:javascript');
      expect(response.body).not.toContain('asset:data');
      expect(response.body).not.toContain('asset:file');
      expect(response.body).not.toContain('asset:mailto');
    }
  });

  it('strips unsafe repository summary echoes from unpublish route responses', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.resolve(publishedListing),
      ),
      unpublishListing: vi.fn<MarketplaceListingRepository['unpublishListing']>(() =>
        Promise.resolve(
          createListing({
            status: 'unpublished',
            reviewSummary:
              'Raw review note https://internal.swiggy.example/mcp Bearer opaque-token',
            changeRequestSummary: 'Internal unpublish note mcp-auth-config:checkout raw-secret',
          }),
        ),
      ),
    });
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace-listings/${listingId}/unpublish`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { summary: 'Safe unpublish summary.' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      listing: {
        id: listingId,
        status: 'unpublished',
        reviewSummary: null,
        changeRequestSummary: null,
      },
    });
    expect(response.body).not.toMatch(unsafeResponsePattern);
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeResponsePattern);
  });

  it('returns safe detail with publish eligibility and strips unsafe repository extras', async () => {
    const unsafeListing = {
      ...approvedListing,
      endpointUrl: 'https://internal.swiggy.example/mcp',
      authConfigRef: 'mcp-auth-config:checkout',
      token: 'opaque-token',
      secret: 'raw-secret',
      rawReviewNotes: 'Raw review note should stay internal.',
    } as unknown as StoredMarketplaceListing & Record<string, string>;
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.resolve(unsafeListing),
      ),
    });
    const services = createServices({ marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/admin/marketplace-listings/${listingId}`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      listing: toListingJson(approvedListing),
      publishEligibility: eligibleLocalPublish,
    });
    expect(response.body).not.toMatch(unsafeResponsePattern);
  });

  it('maps marketplace listing list repository failures to a safe 503 response and logs', async () => {
    const logs = createLogCaptureStream();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      listForAdmin: vi.fn<MarketplaceListingRepository['listForAdmin']>(() =>
        Promise.reject(
          new Error(
            'Repository leaked https://internal.swiggy.example/mcp Bearer opaque-token raw-secret',
          ),
        ),
      ),
    });
    const services = createServices({ marketplaceListingRepository });
    const app = await buildApiApp(
      createApiTestConfig({ logging: { enabled: true, level: 'warn' } }),
      { serviceFactory: () => services, loggerStream: logs.stream },
    );

    const response = await app.inject({
      method: 'GET',
      url: '/admin/marketplace-listings',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'marketplace_listing_unavailable',
      message: 'Pine Connect could not complete that marketplace listing action right now.',
    });
    expect(response.body).not.toMatch(unsafeResponsePattern);
    expect(logs.output()).not.toMatch(unsafeResponsePattern);
    expect(logs.output()).toMatch(/marketplace_listing_list_failed/u);
  });

  it('maps marketplace listing detail lookup repository failures to a safe 503 response and logs', async () => {
    const logs = createLogCaptureStream();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.reject(
          new Error(
            'Repository leaked https://internal.swiggy.example/mcp Bearer opaque-token raw-secret',
          ),
        ),
      ),
    });
    const services = createServices({ marketplaceListingRepository });
    const app = await buildApiApp(
      createApiTestConfig({ logging: { enabled: true, level: 'warn' } }),
      { serviceFactory: () => services, loggerStream: logs.stream },
    );

    const response = await app.inject({
      method: 'GET',
      url: `/admin/marketplace-listings/${listingId}`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'marketplace_listing_unavailable',
      message: 'Pine Connect could not complete that marketplace listing action right now.',
    });
    expect(response.body).not.toMatch(unsafeResponsePattern);
    expect(logs.output()).not.toMatch(unsafeResponsePattern);
    expect(logs.output()).toMatch(/marketplace_listing_detail_failed/u);
  });

  it('maps marketplace listing eligibility repository failures to a safe 503 response and logs', async () => {
    const logs = createLogCaptureStream();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.resolve(approvedListing),
      ),
      getPublishEligibility: vi.fn<MarketplaceListingRepository['getPublishEligibility']>(() =>
        Promise.reject(
          new Error(
            'Repository leaked https://internal.swiggy.example/mcp Bearer opaque-token raw-secret',
          ),
        ),
      ),
    });
    const services = createServices({ marketplaceListingRepository });
    const app = await buildApiApp(
      createApiTestConfig({ logging: { enabled: true, level: 'warn' } }),
      { serviceFactory: () => services, loggerStream: logs.stream },
    );

    const response = await app.inject({
      method: 'GET',
      url: `/admin/marketplace-listings/${listingId}`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'marketplace_listing_unavailable',
      message: 'Pine Connect could not complete that marketplace listing action right now.',
    });
    expect(response.body).not.toMatch(unsafeResponsePattern);
    expect(logs.output()).not.toMatch(unsafeResponsePattern);
    expect(logs.output()).toMatch(/marketplace_listing_detail_failed/u);
  });

  it('prevents publishing listings before approval with a typed 409 and safe denial audit', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.resolve(submittedListing),
      ),
      getPublishEligibility: vi.fn<MarketplaceListingRepository['getPublishEligibility']>(() =>
        Promise.resolve({
          ...eligibleLocalPublish,
          eligible: false,
          reasons: ['listing_not_approved'],
        }),
      ),
    });
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace-listings/${listingId}/publish`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({
      error: 'marketplace_listing_publish_not_eligible',
      code: 'publish_not_eligible',
      reasons: ['listing_not_approved'],
    });
    expect(marketplaceListingRepository.publishListing).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_LISTING_PUBLISH_DENIED',
        decision: 'deny',
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeResponsePattern);
  });

  it.each([
    ['inactive provider', 'provider_inactive'],
    ['inactive MCP server', 'mcp_server_inactive'],
    ['missing active endpoint', 'no_active_endpoint_for_target_environment'],
  ] as const)(
    'prevents publishing listings with %s eligibility failures',
    async (_caseName, reason) => {
      const marketplaceListingRepository = createMarketplaceListingRepository({
        getPublishEligibility: vi.fn<MarketplaceListingRepository['getPublishEligibility']>(() =>
          Promise.resolve({
            ...eligibleLocalPublish,
            eligible: false,
            reasons: [reason],
            activeEndpointEnvironments:
              reason === 'no_active_endpoint_for_target_environment' ? [] : ['local'],
          }),
        ),
      });
      const services = createServices({ marketplaceListingRepository });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'POST',
        url: `/admin/marketplace-listings/${listingId}/publish`,
        cookies: { pine_connect_session: signedSessionCookie },
      });

      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({
        error: 'marketplace_listing_publish_not_eligible',
        reasons: [reason],
      });
      expect(marketplaceListingRepository.publishListing).not.toHaveBeenCalled();
    },
  );

  it('prevents Pine security admins from publishing ordinary listings without registry mutation permission', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.resolve(approvedListing),
      ),
    });
    const services = createServices({
      roles: ['pine_security_admin'],
      auditWriter,
      marketplaceListingRepository,
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace-listings/${listingId}/publish`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'marketplace_listing_forbidden',
      message: 'Your Pine Connect account cannot perform that marketplace listing action.',
      reason: 'marketplace_listing_publish_forbidden',
    });
    expect(marketplaceListingRepository.getPublishEligibility).not.toHaveBeenCalled();
    expect(marketplaceListingRepository.publishListing).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_LISTING_ACCESS_DENIED',
        actorUserId: securityAdminUserId,
        decision: 'deny',
        reason: 'marketplace_listing_publish_forbidden',
      }),
    );
  });

  it.each([
    ['production listings', createListing({ status: 'approved', targetEnvironments: ['prod'] })],
    [
      'security-sensitive listings',
      createListing({ status: 'approved', securityReviewRequired: true }),
    ],
  ] as const)(
    'prevents non-security Pine admins from publishing %s even when the repository reports eligible',
    async (_caseName, listing) => {
      const auditWriter = createAuditWriter();
      const marketplaceListingRepository = createMarketplaceListingRepository({
        findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
          Promise.resolve(listing),
        ),
        getPublishEligibility: vi.fn<MarketplaceListingRepository['getPublishEligibility']>(() =>
          Promise.resolve({
            listingId,
            eligible: true,
            reasons: [],
            requiresSecurityAdmin: true,
            activeEndpointEnvironments: listing.targetEnvironments,
          }),
        ),
      });
      const services = createServices({
        roles: ['pine_admin'],
        auditWriter,
        marketplaceListingRepository,
      });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'POST',
        url: `/admin/marketplace-listings/${listingId}/publish`,
        cookies: { pine_connect_session: signedSessionCookie },
      });

      expect(response.statusCode).toBe(403);
      expect(response.json()).toEqual({
        error: 'marketplace_listing_forbidden',
        message: 'Your Pine Connect account cannot perform that marketplace listing action.',
        reason: 'marketplace_listing_security_admin_required',
      });
      expect(marketplaceListingRepository.getPublishEligibility).not.toHaveBeenCalled();
      expect(marketplaceListingRepository.publishListing).not.toHaveBeenCalled();
      expect(auditWriter.write).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'MARKETPLACE_LISTING_PUBLISH_DENIED',
          actorUserId: adminUserId,
          decision: 'deny',
          reason: 'marketplace_listing_security_admin_required',
        }),
      );
    },
  );

  it('allows Pine security admins to publish security-gated eligible listings without broad registry mutation permission', async () => {
    const auditWriter = createAuditWriter();
    const securityGatedListing = createListing({
      status: 'approved',
      targetEnvironments: ['prod'],
      securityReviewRequired: true,
    });
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.resolve(securityGatedListing),
      ),
      getPublishEligibility: vi.fn<MarketplaceListingRepository['getPublishEligibility']>(() =>
        Promise.resolve({
          ...eligibleLocalPublish,
          activeEndpointEnvironments: ['prod'],
          requiresSecurityAdmin: true,
        }),
      ),
    });
    const services = createServices({
      roles: ['pine_security_admin'],
      auditWriter,
      marketplaceListingRepository,
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace-listings/${listingId}/publish`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ listing: { id: listingId, status: 'published' } });
    expect(marketplaceListingRepository.getPublishEligibility).toHaveBeenCalledWith({
      listingId,
      hasSecurityAdminCapability: true,
    });
    expect(marketplaceListingRepository.publishListing).toHaveBeenCalledWith({
      listingId,
      publishedByUserId: securityAdminUserId,
      hasSecurityAdminCapability: true,
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_LISTING_PUBLISHED',
        actorUserId: securityAdminUserId,
        decision: 'allow',
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeResponsePattern);
  });

  it.each([
    [
      'review',
      `/admin/marketplace-listings/${listingId}/review`,
      { decision: 'approve', summary: 'Safe review summary.' },
      submittedListing,
    ],
    ['publish', `/admin/marketplace-listings/${listingId}/publish`, undefined, approvedListing],
    [
      'unpublish',
      `/admin/marketplace-listings/${listingId}/unpublish`,
      { summary: 'Safe unpublish summary.' },
      publishedListing,
    ],
  ] as const)(
    'blocks readonly admins from marketplace listing %s mutations',
    async (_caseName, url, payload, listing) => {
      const auditWriter = createAuditWriter();
      const marketplaceListingRepository = createMarketplaceListingRepository({
        findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
          Promise.resolve(listing),
        ),
      });
      const services = createServices({
        roles: ['pine_readonly_admin'],
        auditWriter,
        marketplaceListingRepository,
      });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'POST',
        url,
        cookies: { pine_connect_session: signedSessionCookie },
        ...(payload !== undefined ? { payload } : {}),
      });

      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({
        error: 'marketplace_listing_forbidden',
      });
      expect(marketplaceListingRepository.reviewListing).not.toHaveBeenCalled();
      expect(marketplaceListingRepository.getPublishEligibility).not.toHaveBeenCalled();
      expect(marketplaceListingRepository.publishListing).not.toHaveBeenCalled();
      expect(marketplaceListingRepository.unpublishListing).not.toHaveBeenCalled();
      expect(auditWriter.write).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'MARKETPLACE_LISTING_ACCESS_DENIED',
          decision: 'deny',
        }),
      );
    },
  );

  it('maps invalid marketplace listing review transitions to typed 409 responses', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      reviewListing: vi.fn<MarketplaceListingRepository['reviewListing']>(() =>
        Promise.reject(
          new MarketplaceListingTransitionError(listingId, 'review_approve', 'published'),
        ),
      ),
    });
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace-listings/${listingId}/review`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { decision: 'approve', summary: 'Safe review summary.' },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      error: 'marketplace_listing_invalid_transition',
      message: 'Marketplace listing cannot transition from its current status.',
      code: 'invalid_state_transition',
      action: 'review_approve',
      fromStatus: 'published',
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_LISTING_REVIEWED',
        decision: 'deny',
        reason: 'invalid_state_transition',
      }),
    );
    expect(response.body).not.toMatch(unsafeResponsePattern);
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeResponsePattern);
  });

  it('maps unknown marketplace listing mutation failures to safe 503 responses and logs', async () => {
    const logs = createLogCaptureStream();
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.resolve(approvedListing),
      ),
      publishListing: vi.fn<MarketplaceListingRepository['publishListing']>(() =>
        Promise.reject(
          new Error(
            'Repository leaked https://internal.swiggy.example/mcp Bearer opaque-token raw-secret',
          ),
        ),
      ),
    });
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(
      createApiTestConfig({ logging: { enabled: true, level: 'warn' } }),
      { serviceFactory: () => services, loggerStream: logs.stream },
    );

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace-listings/${listingId}/publish`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'marketplace_listing_unavailable',
      message: 'Pine Connect could not complete that marketplace listing action right now.',
    });
    expect(response.body).not.toMatch(unsafeResponsePattern);
    expect(logs.output()).not.toMatch(unsafeResponsePattern);
    expect(logs.output()).toMatch(/marketplace_listing_mutation_failed/u);
  });

  it('allows Pine admins to unpublish published marketplace listings', async () => {
    const auditWriter = createAuditWriter();
    const marketplaceListingRepository = createMarketplaceListingRepository({
      findForAdmin: vi.fn<MarketplaceListingRepository['findForAdmin']>(() =>
        Promise.resolve(publishedListing),
      ),
    });
    const services = createServices({ auditWriter, marketplaceListingRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/marketplace-listings/${listingId}/unpublish`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { summary: 'Internal unpublish note should stay out of audit.' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ listing: { id: listingId, status: 'unpublished' } });
    expect(marketplaceListingRepository.unpublishListing).toHaveBeenCalledWith({
      listingId,
      unpublishedByUserId: adminUserId,
      summary: 'Internal unpublish note should stay out of audit.',
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'MARKETPLACE_LISTING_UNPUBLISHED',
        actorUserId: adminUserId,
        decision: 'allow',
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeResponsePattern);
    expect(response.body).not.toMatch(unsafeResponsePattern);
  });
});

function createListing(
  overrides: Partial<StoredMarketplaceListing> = {},
): StoredMarketplaceListing {
  return {
    id: listingId,
    providerId,
    providerSlug: 'swiggy',
    providerDisplayName: 'Swiggy',
    mcpServerId,
    mcpServerSlug: 'checkout',
    mcpServerDisplayName: 'Checkout MCP',
    status: 'submitted',
    title: 'Swiggy Checkout',
    slug: 'swiggy-checkout',
    shortDescription: 'Checkout and cart workflows.',
    longDescription: 'Safe public marketplace copy for checkout and cart workflows.',
    categorySlugs: ['commerce'],
    tags: ['checkout', 'cart'],
    targetEnvironments: ['local'],
    documentationUrl: 'https://docs.swiggy.example/checkout',
    supportUrl: 'https://support.swiggy.example',
    termsUrl: 'https://legal.swiggy.example/terms',
    privacyUrl: 'https://legal.swiggy.example/privacy',
    logoAssetRef: 'asset:swiggy-logo',
    screenshotAssetRefs: ['asset:swiggy-screenshot'],
    securityReviewRequired: false,
    createdByUserId: developerUserId,
    updatedByUserId: developerUserId,
    submittedByUserId: developerUserId,
    reviewedByUserId: null,
    publishedByUserId: null,
    unpublishedByUserId: null,
    reviewSummary: null,
    changeRequestSummary: null,
    createdAt: new Date('2026-05-16T00:00:00.000Z'),
    updatedAt: new Date('2026-05-16T00:01:00.000Z'),
    submittedAt: new Date('2026-05-16T00:02:00.000Z'),
    reviewedAt: null,
    publishedAt: null,
    unpublishedAt: null,
    ...overrides,
  };
}

function toListingJson(listing: StoredMarketplaceListing) {
  return {
    id: listing.id,
    providerId: listing.providerId,
    providerSlug: listing.providerSlug,
    providerDisplayName: listing.providerDisplayName,
    mcpServerId: listing.mcpServerId,
    mcpServerSlug: listing.mcpServerSlug,
    mcpServerDisplayName: listing.mcpServerDisplayName,
    status: listing.status,
    title: listing.title,
    slug: listing.slug,
    shortDescription: listing.shortDescription,
    longDescription: listing.longDescription,
    categorySlugs: listing.categorySlugs,
    tags: listing.tags,
    targetEnvironments: listing.targetEnvironments,
    documentationUrl: listing.documentationUrl,
    supportUrl: listing.supportUrl,
    termsUrl: listing.termsUrl,
    privacyUrl: listing.privacyUrl,
    logoAssetRef: listing.logoAssetRef,
    screenshotAssetRefs: listing.screenshotAssetRefs,
    securityReviewRequired: listing.securityReviewRequired,
    createdByUserId: listing.createdByUserId,
    updatedByUserId: listing.updatedByUserId,
    submittedByUserId: listing.submittedByUserId,
    reviewedByUserId: listing.reviewedByUserId,
    publishedByUserId: listing.publishedByUserId,
    unpublishedByUserId: listing.unpublishedByUserId,
    reviewSummary: listing.reviewSummary,
    changeRequestSummary: listing.changeRequestSummary,
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
    submittedAt: listing.submittedAt?.toISOString() ?? null,
    reviewedAt: listing.reviewedAt?.toISOString() ?? null,
    publishedAt: listing.publishedAt?.toISOString() ?? null,
    unpublishedAt: listing.unpublishedAt?.toISOString() ?? null,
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

function jsonArrayItemEnum(value: unknown): readonly string[] | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }

  const items = (value as { readonly items?: unknown }).items;
  return jsonEnum(items);
}

function schemaVariants(
  schema: OpenApiRouteTestSchema | undefined,
): readonly OpenApiRouteTestSchema[] {
  return schema?.anyOf ?? (schema ? [schema] : []);
}

function assertPublishEligibilityFailureSchema(schema: OpenApiRouteTestSchema | undefined): void {
  expect(schema?.required).toEqual(['error', 'message', 'code', 'reasons']);
  expect(jsonLiteral(schema?.properties?.error)).toBe('marketplace_listing_publish_not_eligible');
  expect(jsonLiteral(schema?.properties?.code)).toBe('publish_not_eligible');
  expect(jsonArrayItemEnum(schema?.properties?.reasons)).toEqual([
    'listing_not_approved',
    'provider_inactive',
    'mcp_server_inactive',
    'no_active_endpoint_for_target_environment',
    'security_admin_required',
  ]);
}

function assertInvalidStateTransitionSchema(schema: OpenApiRouteTestSchema | undefined): void {
  expect(schema?.required).toEqual(['error', 'message', 'code', 'action', 'fromStatus']);
  expect(jsonLiteral(schema?.properties?.error)).toBe('marketplace_listing_invalid_transition');
  expect(jsonLiteral(schema?.properties?.code)).toBe('invalid_state_transition');
  expect(jsonEnum(schema?.properties?.action)).toEqual([
    'developer_update',
    'submit',
    'review_approve',
    'review_request_changes',
    'review_reject',
    'publish',
    'unpublish',
  ]);
}

function assertMarketplaceListingForbiddenSchema(schema: OpenApiRouteTestSchema | undefined): void {
  expect(schema?.required).toEqual(['error', 'message', 'reason']);
  expect(jsonLiteral(schema?.properties?.error)).toBe('marketplace_listing_forbidden');
  expect(schema?.properties?.reason).toEqual({ type: 'string' });
}

function jsonEnum(value: unknown): readonly string[] | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }

  const enumValues = (value as { readonly enum?: unknown }).enum;
  return Array.isArray(enumValues) && enumValues.every((entry) => typeof entry === 'string')
    ? enumValues
    : undefined;
}

function jsonLiteral(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }

  const constValue = (value as { readonly const?: unknown }).const;
  if (typeof constValue === 'string') {
    return constValue;
  }

  const enumValues = (value as { readonly enum?: unknown }).enum;
  return Array.isArray(enumValues) && enumValues.length === 1 && typeof enumValues[0] === 'string'
    ? enumValues[0]
    : undefined;
}
