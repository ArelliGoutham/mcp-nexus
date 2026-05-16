import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketplaceListingDetailView } from '../marketplace-listing-detail-view.js';

const authenticatedSession = {
  authenticated: true,
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'user@example.test',
    displayName: 'End User',
    roles: ['end_user'],
  },
};

const listingDetail = {
  listingId: 'listing-1',
  listingSlug: 'pinecommerce-swiggy-mock',
  providerSlug: 'pinecommerce',
  providerDisplayName: 'Pinecommerce',
  mcpServerSlug: 'swiggy-mock',
  mcpServerDisplayName: 'Swiggy Mock',
  title: 'Swiggy Mock',
  shortDescription: 'Safe marketplace summary.',
  longDescription: 'Safe marketplace detail copy.',
  categorySlugs: ['quick_commerce'],
  tags: ['groceries', 'delivery'],
  targetEnvironments: ['local'],
  documentationUrl: 'https://docs.example.test',
  supportUrl: 'https://support.example.test',
  termsUrl: 'https://terms.example.test',
  privacyUrl: 'https://privacy.example.test',
  logoAssetRef: 'marketplace-assets/pinecommerce/swiggy-mock/logo.svg',
  screenshotAssetRefs: ['marketplace-assets/pinecommerce/swiggy-mock/screen.png'],
  securityReviewRequired: false,
  publishedAt: '2026-05-16T00:00:00.000Z',
  availability: {
    status: 'available',
    reason: 'active_endpoint_available',
  },
  toolSummary: {
    visibleToolCount: 5,
    highRiskToolCount: 1,
  },
  connectorHref: '/connectors/pinecommerce/swiggy-mock',
  connectHref: '/connectors/pinecommerce/swiggy-mock/connect',
  permissionsHref: '/connectors/pinecommerce/swiggy-mock/permissions',
};

describe('MarketplaceListingDetailView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows the sign-in path and does not fetch detail when unauthenticated', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ authenticated: false }),
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<MarketplaceListingDetailView providerSlug="pinecommerce" mcpServerSlug="swiggy-mock" />);

    expect(await screen.findByRole('heading', { name: 'Connect Pine Connect' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('renders safe detail data, links, availability, and tool summary', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(authenticatedSession),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              listing: {
                ...listingDetail,
                endpointUrl: 'https://internal.example.test/mcp',
                authConfigRef: 'provider-auth-config:raw',
                accessToken: 'raw-token',
                rawValidationEvidence: 'internal validation',
              },
            }),
        }),
    );

    const { container } = render(
      <MarketplaceListingDetailView providerSlug="pinecommerce" mcpServerSlug="swiggy-mock" />,
    );

    expect(await screen.findByRole('heading', { name: 'Swiggy Mock' })).toBeTruthy();
    expect(container.querySelector('.pc-detail-hero')).toBeTruthy();
    expect(screen.getAllByText('Pinecommerce')).toHaveLength(2);
    expect(screen.getByText('swiggy-mock')).toBeTruthy();
    expect(screen.getByText('Safe marketplace detail copy.')).toBeTruthy();
    expect(screen.getByText('quick commerce')).toBeTruthy();
    expect(screen.getByText('groceries')).toBeTruthy();
    expect(screen.getByText('delivery')).toBeTruthy();
    expect(screen.getByText('5 visible')).toBeTruthy();
    expect(screen.getByText('1 high risk')).toBeTruthy();

    const actions = screen.getByLabelText('Marketplace listing actions');
    expect(within(actions).getByRole('link', { name: 'Connector' }).getAttribute('href')).toBe(
      '/connectors/pinecommerce/swiggy-mock',
    );
    expect(within(actions).getByRole('link', { name: 'Connect' }).getAttribute('href')).toBe(
      '/connectors/pinecommerce/swiggy-mock/connect',
    );
    expect(within(actions).getByRole('link', { name: 'Permissions' }).getAttribute('href')).toBe(
      '/connectors/pinecommerce/swiggy-mock/permissions',
    );

    expect(screen.getByRole('link', { name: 'Documentation' }).getAttribute('href')).toBe(
      'https://docs.example.test',
    );
    expect(screen.getByRole('link', { name: 'Support' }).getAttribute('href')).toBe(
      'https://support.example.test',
    );
    expect(screen.getByRole('link', { name: 'Terms' }).getAttribute('href')).toBe(
      'https://terms.example.test',
    );
    expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe(
      'https://privacy.example.test',
    );

    expect(document.body.textContent).not.toContain('internal.example.test');
    expect(document.body.textContent).not.toContain('authConfigRef');
    expect(document.body.textContent).not.toContain('raw-token');
    expect(document.body.textContent).not.toContain('rawValidationEvidence');
  });

  it('de-emphasizes unavailable connect action and renders safe API errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(authenticatedSession),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              listing: {
                ...listingDetail,
                availability: {
                  status: 'temporarily_unavailable',
                  reason: 'no_visible_tools_for_environment',
                },
                toolSummary: {
                  visibleToolCount: 0,
                  highRiskToolCount: 0,
                },
              },
            }),
        }),
    );

    render(<MarketplaceListingDetailView providerSlug="pinecommerce" mcpServerSlug="swiggy-mock" />);

    expect(await screen.findByText('Temporarily unavailable')).toBeTruthy();
    const actions = screen.getByLabelText('Marketplace listing actions');
    expect(within(actions).queryByRole('link', { name: 'Connect' })).toBeNull();
    expect(within(actions).getByText('Connect unavailable')).toBeTruthy();
  });

  it('renders a safe not-found state from the detail API', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(authenticatedSession),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 404,
          json: () =>
            Promise.resolve({
              message: 'Pine Connect could not find that marketplace listing.',
              endpointUrl: 'https://internal.example.test/mcp',
            }),
        }),
    );

    render(<MarketplaceListingDetailView providerSlug="pinecommerce" mcpServerSlug="missing" />);

    expect(
      await screen.findByText('Pine Connect could not find that marketplace listing.'),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('internal.example.test');
  });

  it('clears stale detail while loading a different marketplace route', async () => {
    const nextDetailResponse = createDeferred<unknown>();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(authenticatedSession),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ listing: listingDetail }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(authenticatedSession),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => nextDetailResponse.promise,
      });
    vi.stubGlobal('fetch', fetchMock);

    const { rerender } = render(
      <MarketplaceListingDetailView providerSlug="pinecommerce" mcpServerSlug="swiggy-mock" />,
    );

    expect(await screen.findByRole('heading', { name: 'Swiggy Mock' })).toBeTruthy();

    rerender(<MarketplaceListingDetailView providerSlug="pinecommerce" mcpServerSlug="paused" />);

    expect(screen.queryByRole('heading', { name: 'Swiggy Mock' })).toBeNull();
    expect(screen.getByText('Loading marketplace listing')).toBeTruthy();

    await act(async () => {
      nextDetailResponse.resolve({
        listing: {
          ...listingDetail,
          listingId: 'listing-2',
          listingSlug: 'pinecommerce-paused',
          mcpServerSlug: 'paused',
          mcpServerDisplayName: 'Paused MCP',
          title: 'Paused MCP',
          connectorHref: '/connectors/pinecommerce/paused',
          connectHref: '/connectors/pinecommerce/paused/connect',
          permissionsHref: '/connectors/pinecommerce/paused/permissions',
        },
      });
      await Promise.resolve();
    });

    expect(await screen.findByRole('heading', { name: 'Paused MCP' })).toBeTruthy();
  });
});

function createDeferred<T>(): { readonly promise: Promise<T>; readonly resolve: (value: T) => void } {
  let resolveDeferred: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => {
    resolveDeferred = resolve;
  });

  return {
    promise,
    resolve: resolveDeferred,
  };
}
