import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getMarketplaceApiErrorMessage,
  getMarketplaceListingDetail,
  getMarketplaceListings,
} from './marketplace-api-client.js';

const listingSummary = {
  listingId: 'listing-1',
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
  visibleToolCount: 5,
  connectorHref: '/connectors/pinecommerce/swiggy-mock',
  connectHref: '/connectors/pinecommerce/swiggy-mock/connect',
  permissionsHref: '/connectors/pinecommerce/swiggy-mock/permissions',
};

describe('marketplace-api-client', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
    vi.restoreAllMocks();
  });

  it('lists marketplace listings with encoded filters and discards unsafe response fields', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            listings: [
              {
                ...listingSummary,
                endpointUrl: 'https://mcp.example.test/sse?token=raw',
                authConfigRef: 'provider-auth-config:raw',
              },
            ],
            pagination: {
              limit: 25,
              offset: 5,
              totalVisible: 1,
              hasMore: false,
            },
            rawReviewNotes: 'internal secret',
          }),
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await getMarketplaceListings({
      query: 'swiggy grocery',
      categorySlug: 'quick_commerce',
      tag: 'groceries',
      providerSlug: 'pinecommerce',
      environment: 'local',
      limit: 25,
      offset: 5,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:4000/marketplace/listings?query=swiggy+grocery&categorySlug=quick_commerce&tag=groceries&providerSlug=pinecommerce&environment=local&limit=25&offset=5',
      { credentials: 'include' },
    );
    expect(result.listings[0]).toEqual(listingSummary);
    expect(result.pagination).toEqual({
      limit: 25,
      offset: 5,
      totalVisible: 1,
      hasMore: false,
    });
    expect(JSON.stringify(result)).not.toContain('endpointUrl');
    expect(JSON.stringify(result)).not.toContain('authConfigRef');
    expect(JSON.stringify(result)).not.toContain('rawReviewNotes');
    expect(JSON.stringify(result)).not.toContain('raw');
  });

  it('reads marketplace listing detail and never surfaces arbitrary API error messages', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              listing: {
                ...listingSummary,
                longDescription: 'Safe marketplace detail copy.',
                documentationUrl: 'https://docs.example.test',
                supportUrl: 'https://support.example.test',
                termsUrl: null,
                privacyUrl: null,
                screenshotAssetRefs: ['marketplace-assets/pinecommerce/swiggy-mock/screen.png'],
                securityReviewRequired: false,
                publishedAt: '2026-05-16T00:00:00.000Z',
                toolSummary: {
                  visibleToolCount: 5,
                  highRiskToolCount: 1,
                },
                accessToken: 'raw-token',
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          json: () => Promise.resolve({ message: 'database secret raw-token' }),
        }),
    );

    const detail = await getMarketplaceListingDetail('pinecommerce', 'swiggy-mock');
    await expect(getMarketplaceListings()).rejects.toThrow(
      'Pine Connect could not load marketplace data. Please try again.',
    );

    const { visibleToolCount: _visibleToolCount, ...listingDetailBase } = listingSummary;
    expect(detail.listing).toEqual({
      ...listingDetailBase,
      longDescription: 'Safe marketplace detail copy.',
      documentationUrl: 'https://docs.example.test',
      supportUrl: 'https://support.example.test',
      termsUrl: null,
      privacyUrl: null,
      screenshotAssetRefs: ['marketplace-assets/pinecommerce/swiggy-mock/screen.png'],
      securityReviewRequired: false,
      publishedAt: '2026-05-16T00:00:00.000Z',
      toolSummary: {
        visibleToolCount: 5,
        highRiskToolCount: 1,
      },
    });
    expect(JSON.stringify(detail)).not.toContain('accessToken');
    expect(getMarketplaceApiErrorMessage(new TypeError('network failed'))).toBe(
      'Pine Connect API is unavailable. Try again shortly.',
    );
  });

  it('surfaces the safe organization policy marketplace block message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: () =>
          Promise.resolve({
            message: 'Your organization policy does not allow marketplace access.',
            endpointUrl: 'https://internal.example.test/mcp?token=raw',
          }),
      }),
    );

    await expect(getMarketplaceListings()).rejects.toThrow(
      'Your organization policy does not allow marketplace access.',
    );
  });

  it('derives connector hrefs from safe slugs and drops unsafe response hrefs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            listings: [
              {
                ...listingSummary,
                connectorHref: 'javascript:alert(1)',
                connectHref: 'https://evil.example/connect',
                permissionsHref: '/admin/security',
              },
            ],
            pagination: {
              limit: 10,
              offset: 0,
              totalVisible: 1,
              hasMore: false,
            },
          }),
      }),
    );

    const result = await getMarketplaceListings();

    expect(result.listings[0]).toMatchObject({
      connectorHref: '/connectors/pinecommerce/swiggy-mock',
      connectHref: '/connectors/pinecommerce/swiggy-mock/connect',
      permissionsHref: '/connectors/pinecommerce/swiggy-mock/permissions',
    });
    expect(JSON.stringify(result)).not.toContain('javascript:alert');
    expect(JSON.stringify(result)).not.toContain('evil.example');
    expect(JSON.stringify(result)).not.toContain('/admin/security');
  });

  it('accepts registry-compatible underscore slugs when deriving connector hrefs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            listings: [
              {
                ...listingSummary,
                listingSlug: 'local_test-echo_server',
                providerSlug: 'local_test',
                mcpServerSlug: 'echo_server',
              },
            ],
            pagination: {
              limit: 10,
              offset: 0,
              totalVisible: 1,
              hasMore: false,
            },
          }),
      }),
    );

    const result = await getMarketplaceListings();

    expect(result.listings[0]).toMatchObject({
      providerSlug: 'local_test',
      mcpServerSlug: 'echo_server',
      connectorHref: '/connectors/local_test/echo_server',
      connectHref: '/connectors/local_test/echo_server/connect',
      permissionsHref: '/connectors/local_test/echo_server/permissions',
    });
  });

  it('rejects unsafe marketplace slugs before deriving connector hrefs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            listings: [
              {
                ...listingSummary,
                providerSlug: '../admin',
              },
            ],
            pagination: {
              limit: 10,
              offset: 0,
              totalVisible: 1,
              hasMore: false,
            },
          }),
      }),
    );

    await expect(getMarketplaceListings()).rejects.toThrow(
      'Pine Connect could not load marketplace data. Please try again.',
    );
  });

  it('filters unsafe marketplace detail URLs and media refs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            listing: {
              ...listingSummary,
              logoAssetRef: 'javascript:alert(1)',
              longDescription: 'Safe marketplace detail copy.',
              documentationUrl: 'javascript:alert(1)',
              supportUrl: 'https://support.example.test',
              termsUrl: 'data:text/html,unsafe',
              privacyUrl: 'https://user:pass@example.test/privacy',
              screenshotAssetRefs: [
                'marketplace-assets/pinecommerce/swiggy-mock/screen.png',
                'javascript:alert(1)',
                'https://evil.example/screen.png',
                'marketplace-assets/pinecommerce/../secret.png',
              ],
              securityReviewRequired: false,
              publishedAt: '2026-05-16T00:00:00.000Z',
              toolSummary: {
                visibleToolCount: 5,
                highRiskToolCount: 1,
              },
            },
          }),
      }),
    );

    const detail = await getMarketplaceListingDetail('pinecommerce', 'swiggy-mock');

    expect(detail.listing).toMatchObject({
      documentationUrl: null,
      supportUrl: 'https://support.example.test',
      termsUrl: null,
      privacyUrl: null,
      logoAssetRef: null,
      screenshotAssetRefs: ['marketplace-assets/pinecommerce/swiggy-mock/screen.png'],
    });
    expect(JSON.stringify(detail)).not.toContain('javascript:alert');
    expect(JSON.stringify(detail)).not.toContain('evil.example');
    expect(JSON.stringify(detail)).not.toContain('../secret');
    expect(JSON.stringify(detail)).not.toContain('user:pass');
  });
});
