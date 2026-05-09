import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectorCatalogView } from '../connector-catalog-view.js';

describe('ConnectorCatalogView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows the sign-in path when the user is unauthenticated', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ authenticated: false }),
        }),
      ),
    );

    render(<ConnectorCatalogView />);

    expect(await screen.findByRole('heading', { name: 'Connect Pine Connect' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in or create account' }).getAttribute('href')).toBe(
      '/auth/pine-connect',
    );
  });

  it('shows a safe unavailable message when the session API fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 503,
          json: () =>
            Promise.resolve({
              message: 'Pine Connect could not load this data. Please try again.',
              internal: 'postgres://user:password@localhost/pine_connect',
            }),
        }),
      ),
    );

    render(<ConnectorCatalogView />);

    expect(
      await screen.findByText('Pine Connect could not load this data. Please try again.'),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Connect Pine Connect' })).toBeNull();
    expect(document.body.textContent).not.toContain('postgres://');
  });

  it('does not render arbitrary non-OK API messages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 503,
          json: () =>
            Promise.resolve({
              message: 'postgres://secret-db token=leak',
            }),
        }),
      ),
    );

    render(<ConnectorCatalogView />);

    expect(
      await screen.findByText('Pine Connect could not load this data. Please try again.'),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('postgres://secret-db');
    expect(document.body.textContent).not.toContain('token=leak');
  });

  it('shows a stable local API unavailable message when the session check cannot reach the API', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('fetch failed'))));

    render(<ConnectorCatalogView />);

    expect(await screen.findByText('Pine Connect API is unavailable. Try again shortly.')).toBeTruthy();
  });

  it('shows a safe unavailable message when an OK catalog response is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: { id: 'u1', email: 'user@example.com', displayName: 'User', roles: ['end_user'] },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.reject(new Error('not-json')),
        }),
    );

    render(<ConnectorCatalogView />);

    expect(
      await screen.findByText('Pine Connect could not load this data. Please try again.'),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Connectors' })).toBeNull();
  });

  it('shows a safe unavailable message when an OK session response has the wrong shape', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ user: { roles: ['end_user'] } }),
        }),
      ),
    );

    render(<ConnectorCatalogView />);

    expect(
      await screen.findByText('Pine Connect could not load this data. Please try again.'),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Connect Pine Connect' })).toBeNull();
  });

  it('shows an authenticated empty catalog state', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              authenticated: true,
              user: {
                id: '11111111-1111-4111-8111-111111111111',
                email: 'local-user@pineconnect.local',
                displayName: 'Local Test User',
                roles: ['end_user'],
              },
            }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(new Response(JSON.stringify({ categories: [] }), { status: 200 })),
    );

    render(<ConnectorCatalogView />);

    expect(await screen.findByText('No connectors are available in this environment.')).toBeTruthy();
  });

  it('renders grouped connectors for authenticated end users', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: { id: 'u1', email: 'user@example.com', displayName: 'User', roles: ['end_user'] },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              categories: [
                {
                  categorySlug: 'quick_commerce',
                  providers: [
                    {
                      providerSlug: 'swiggy',
                      providerDisplayName: 'Swiggy',
                      connectors: [
                        {
                          providerSlug: 'swiggy',
                          providerDisplayName: 'Swiggy',
                          mcpServerSlug: 'instamart',
                          mcpServerDisplayName: 'Instamart',
                          description: 'Search grocery products.',
                          categorySlug: 'quick_commerce',
                          authBoundary: 'mcp_server',
                          authType: 'oauth2',
                          transport: 'streamable_http',
                          toolCount: 2,
                        },
                      ],
                    },
                  ],
                },
              ],
            }),
        }),
    );

    const { container } = render(<ConnectorCatalogView />);

    expect(
      await screen.findByText('Connect approved MCP services to your AI client'),
    ).toBeTruthy();
    expect(container.querySelector('.pc-hero-panel')).toBeTruthy();
    expect(container.querySelector('.pc-stat-grid')).toBeTruthy();
    expect(container.querySelector('.pc-connector-card')).toBeTruthy();
    expect(screen.getByText('Swiggy')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Instamart/u }).getAttribute('href')).toBe(
      '/connectors/swiggy/instamart',
    );
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith('http://localhost:4000/auth/session', {
        credentials: 'include',
      });
    });
  });
});
