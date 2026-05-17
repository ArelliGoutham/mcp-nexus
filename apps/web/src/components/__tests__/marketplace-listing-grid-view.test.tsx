import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketplaceListingGridView } from '../marketplace-listing-grid-view.js';

const authenticatedSession = {
  authenticated: true,
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'user@example.test',
    displayName: 'End User',
    roles: ['end_user'],
  },
};

const availableListing = {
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
  badges: [
    {
      key: 'identity_verified',
      label: 'Identity verified',
      environment: 'local',
      environmentLabel: 'Local',
      summary: 'Provider identity verified for local testing.',
      grantedAt: '2026-05-16T00:00:00.000Z',
    },
    {
      key: 'production_ready',
      label: 'Production ready',
      environment: 'prod',
      environmentLabel: 'Production',
      summary: 'Pine security approved production marketplace readiness.',
      grantedAt: '2026-05-16T00:00:00.000Z',
    },
  ],
  visibleToolCount: 5,
  connectorHref: '/connectors/pinecommerce/swiggy-mock',
  connectHref: '/connectors/pinecommerce/swiggy-mock/connect',
  permissionsHref: '/connectors/pinecommerce/swiggy-mock/permissions',
};

const unavailableListing = {
  ...availableListing,
  listingId: 'listing-2',
  listingSlug: 'pinecommerce-paused',
  mcpServerSlug: 'paused',
  mcpServerDisplayName: 'Paused MCP',
  title: 'Paused MCP',
  shortDescription: 'Published but not currently connectable.',
  availability: {
    status: 'temporarily_unavailable',
    reason: 'no_active_endpoint_for_environment',
  },
  visibleToolCount: 0,
  connectorHref: '/connectors/pinecommerce/paused',
  connectHref: '/connectors/pinecommerce/paused/connect',
  permissionsHref: '/connectors/pinecommerce/paused/permissions',
};

const organizationPolicyBlockedListing = {
  ...availableListing,
  listingId: 'listing-3',
  listingSlug: 'pinecommerce-policy-blocked',
  mcpServerSlug: 'policy-blocked',
  mcpServerDisplayName: 'Policy Blocked MCP',
  title: 'Policy Blocked MCP',
  availability: {
    status: 'blocked_by_policy',
    reason: 'organization_policy_blocked',
  },
  connectorHref: '/connectors/pinecommerce/policy-blocked',
  connectHref: '/connectors/pinecommerce/policy-blocked/connect',
  permissionsHref: '/connectors/pinecommerce/policy-blocked/permissions',
};

describe('MarketplaceListingGridView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows the sign-in path and does not fetch listings when unauthenticated', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ authenticated: false }),
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<MarketplaceListingGridView />);

    expect(await screen.findByRole('heading', { name: 'Connect Pine Connect' })).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Sign in or create account' }).getAttribute('href'),
    ).toBe('/auth/pine-connect');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:4000/auth/session', {
      credentials: 'include',
    });
  });

  it('renders safe API errors without leaking unsafe response fields', async () => {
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
          status: 503,
          json: () =>
            Promise.resolve({
              message: 'Pine Connect could not load marketplace data. Please try again.',
              endpointUrl: 'https://internal.example.test/mcp?token=raw',
              rawReviewNotes: 'internal notes',
            }),
        }),
    );

    render(<MarketplaceListingGridView />);

    expect(
      await screen.findByText('Pine Connect could not load marketplace data. Please try again.'),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('internal.example.test');
    expect(document.body.textContent).not.toContain('rawReviewNotes');
    expect(document.body.textContent).not.toContain('token=raw');
  });

  it('renders API-backed listing cards and de-emphasizes unavailable connect actions', async () => {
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
              listings: [availableListing, unavailableListing],
              pagination: {
                limit: 50,
                offset: 0,
                totalVisible: 2,
                hasMore: false,
              },
            }),
        }),
    );

    const { container } = render(<MarketplaceListingGridView />);

    expect(await screen.findByRole('heading', { name: 'Discover marketplace MCP services' })).toBeTruthy();
    expect(container.querySelector('.pc-hero-panel')).toBeTruthy();
    expect(container.querySelectorAll('.pc-connector-card')).toHaveLength(2);

    const availableCard = screen.getByLabelText('Marketplace listing Swiggy Mock');
    expect(within(availableCard).getByText('Identity verified (Local)')).toBeTruthy();
    expect(within(availableCard).getByText('Production ready (Production)')).toBeTruthy();
    expect(within(availableCard).getByRole('link', { name: 'View listing' }).getAttribute('href')).toBe(
      '/marketplace/pinecommerce/swiggy-mock',
    );
    expect(within(availableCard).getByRole('link', { name: 'Connector' }).getAttribute('href')).toBe(
      '/connectors/pinecommerce/swiggy-mock',
    );
    expect(within(availableCard).getByRole('link', { name: 'Connect' }).getAttribute('href')).toBe(
      '/connectors/pinecommerce/swiggy-mock/connect',
    );
    expect(
      within(availableCard).getByRole('link', { name: 'Permissions' }).getAttribute('href'),
    ).toBe('/connectors/pinecommerce/swiggy-mock/permissions');

    const unavailableCard = screen.getByLabelText('Marketplace listing Paused MCP');
    expect(within(unavailableCard).queryByRole('link', { name: 'Connect' })).toBeNull();
    expect(within(unavailableCard).getByText('Connect unavailable')).toBeTruthy();
    expect(document.body.textContent).not.toContain('endpointUrl');
    expect(document.body.textContent).not.toContain('authConfigRef');
    expect(document.body.textContent).not.toContain('rawReviewNotes');
  });

  it('renders organization-policy blocked listings without exposing policy internals', async () => {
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
              listings: [organizationPolicyBlockedListing],
              pagination: {
                limit: 50,
                offset: 0,
                totalVisible: 1,
                hasMore: false,
              },
            }),
        }),
    );

    render(<MarketplaceListingGridView />);

    const blockedCard = await screen.findByLabelText('Marketplace listing Policy Blocked MCP');
    expect(within(blockedCard).getByText('Blocked by organization policy')).toBeTruthy();
    expect(within(blockedCard).queryByRole('link', { name: 'Connect' })).toBeNull();
    expect(within(blockedCard).getByText('Connect unavailable')).toBeTruthy();
    expect(document.body.textContent).not.toContain('organization_policy_blocked');
    expect(document.body.textContent).not.toContain('blockedProviderSlugs');
    expect(document.body.textContent).not.toContain('blockedRiskClasses');
  });

  it('does not render lower-environment badges as production-ready trust', async () => {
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
              listings: [
                {
                  ...availableListing,
                  badges: [
                    {
                      key: 'identity_verified',
                      label: 'Identity verified',
                      environment: 'uat',
                      environmentLabel: 'UAT',
                      summary: 'Provider identity verified for UAT.',
                      grantedAt: '2026-05-16T00:00:00.000Z',
                    },
                  ],
                },
              ],
              pagination: {
                limit: 50,
                offset: 0,
                totalVisible: 1,
                hasMore: false,
              },
            }),
        }),
    );

    render(<MarketplaceListingGridView />);

    const card = await screen.findByLabelText('Marketplace listing Swiggy Mock');
    expect(within(card).getByText('Identity verified (UAT)')).toBeTruthy();
    expect(within(card).queryByText(/Production ready/u)).toBeNull();
  });

  it('fails closed when a lower-environment production-ready badge is returned', async () => {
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
              listings: [
                {
                  ...availableListing,
                  badges: [
                    {
                      key: 'production_ready',
                      label: 'Production ready',
                      environment: 'uat',
                      environmentLabel: 'UAT',
                      summary: 'Pine security approved UAT marketplace readiness.',
                      grantedAt: '2026-05-16T00:00:00.000Z',
                    },
                  ],
                },
              ],
              pagination: {
                limit: 50,
                offset: 0,
                totalVisible: 1,
                hasMore: false,
              },
            }),
        }),
    );

    render(<MarketplaceListingGridView />);

    expect(
      await screen.findByText('Pine Connect could not load marketplace data. Please try again.'),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('Production ready (UAT)');
  });

  it('fails closed when badge environment labels do not match code-owned labels', async () => {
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
              listings: [
                {
                  ...availableListing,
                  badges: [
                    {
                      key: 'identity_verified',
                      label: 'Identity verified',
                      environment: 'local',
                      environmentLabel: 'Local token=raw',
                      summary: 'Provider identity verified for local testing.',
                      grantedAt: '2026-05-16T00:00:00.000Z',
                    },
                  ],
                },
              ],
              pagination: {
                limit: 50,
                offset: 0,
                totalVisible: 1,
                hasMore: false,
              },
            }),
        }),
    );

    render(<MarketplaceListingGridView />);

    expect(
      await screen.findByText('Pine Connect could not load marketplace data. Please try again.'),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('Local token=raw');
  });

  it('fails closed when an unknown marketplace badge key is returned', async () => {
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
              listings: [
                {
                  ...availableListing,
                  badges: [
                    {
                      key: 'self_attested_soc2',
                      label: 'SOC 2 verified',
                      environment: 'prod',
                      environmentLabel: 'Production',
                      summary: 'Provider supplied external attestation.',
                      grantedAt: '2026-05-16T00:00:00.000Z',
                    },
                  ],
                },
              ],
              pagination: {
                limit: 50,
                offset: 0,
                totalVisible: 1,
                hasMore: false,
              },
            }),
        }),
    );

    render(<MarketplaceListingGridView />);

    expect(
      await screen.findByText('Pine Connect could not load marketplace data. Please try again.'),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('SOC 2 verified');
  });

  it('submits search and filter controls to the marketplace API', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(authenticatedSession),
      })
      .mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            listings: [],
            pagination: {
              limit: 50,
              offset: 0,
              totalVisible: 0,
              hasMore: false,
            },
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(<MarketplaceListingGridView />);

    expect(await screen.findByText('No marketplace listings are visible right now.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Search marketplace'), {
      target: { value: 'swiggy groceries' },
    });
    fireEvent.change(screen.getByLabelText('Provider slug'), {
      target: { value: 'pinecommerce' },
    });
    fireEvent.change(screen.getByLabelText('Category slug'), {
      target: { value: 'quick_commerce' },
    });
    fireEvent.change(screen.getByLabelText('Tag'), {
      target: { value: 'groceries' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenLastCalledWith(
        'http://localhost:4000/marketplace/listings?query=swiggy+groceries&categorySlug=quick_commerce&tag=groceries&providerSlug=pinecommerce&limit=50&offset=0',
        { credentials: 'include' },
      );
    });
  });

  it('requests next and previous marketplace pages with bounded offsets', async () => {
    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = getFetchUrl(input);

      if (url.endsWith('/auth/session')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(authenticatedSession),
        });
      }

      if (url.includes('offset=50')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              listings: [{ ...availableListing, title: 'Second Page Result' }],
              pagination: {
                limit: 50,
                offset: 50,
                totalVisible: 75,
                hasMore: false,
              },
            }),
        });
      }

      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            listings: [availableListing],
            pagination: {
              limit: 50,
              offset: 0,
              totalVisible: 75,
              hasMore: true,
            },
          }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<MarketplaceListingGridView />);

    expect(await screen.findByLabelText('Marketplace listing Swiggy Mock')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByLabelText('Marketplace listing Second Page Result')).toBeTruthy();
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://localhost:4000/marketplace/listings?limit=50&offset=50',
      { credentials: 'include' },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(await screen.findByLabelText('Marketplace listing Swiggy Mock')).toBeTruthy();
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://localhost:4000/marketplace/listings?limit=50&offset=0',
      { credentials: 'include' },
    );
  });

  it('keeps the latest filter results when earlier filter requests resolve later', async () => {
    const olderFilterResponse = createDeferred<unknown>();
    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = getFetchUrl(input);

      if (url.endsWith('/auth/session')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(authenticatedSession),
        });
      }

      if (url.includes('query=older')) {
        return Promise.resolve({
          ok: true,
          json: () => olderFilterResponse.promise,
        });
      }

      if (url.includes('query=newer')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              listings: [{ ...availableListing, title: 'Newer Result' }],
              pagination: {
                limit: 50,
                offset: 0,
                totalVisible: 1,
                hasMore: false,
              },
            }),
        });
      }

      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            listings: [],
            pagination: {
              limit: 50,
              offset: 0,
              totalVisible: 0,
              hasMore: false,
            },
          }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<MarketplaceListingGridView />);

    expect(await screen.findByText('No marketplace listings are visible right now.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Search marketplace'), {
      target: { value: 'older' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    fireEvent.change(screen.getByLabelText('Search marketplace'), {
      target: { value: 'newer' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    expect(await screen.findByLabelText('Marketplace listing Newer Result')).toBeTruthy();

    await act(async () => {
      olderFilterResponse.resolve({
        listings: [{ ...availableListing, title: 'Older Result' }],
        pagination: {
          limit: 50,
          offset: 0,
          totalVisible: 1,
          hasMore: false,
        },
      });
      await Promise.resolve();
    });

    expect(screen.getByLabelText('Marketplace listing Newer Result')).toBeTruthy();
    expect(screen.queryByLabelText('Marketplace listing Older Result')).toBeNull();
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

function getFetchUrl(input: string | URL | Request): string {
  if (typeof input === 'string') {
    return input;
  }

  if (input instanceof URL) {
    return input.href;
  }

  return input.url;
}
