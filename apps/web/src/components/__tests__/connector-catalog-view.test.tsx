import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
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

    expect(await screen.findByRole('heading', { name: 'Connect MCP Nexus' })).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Sign in or create account' }).getAttribute('href'),
    ).toBe('/auth/pine-connect');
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
    expect(screen.queryByRole('heading', { name: 'Connect MCP Nexus' })).toBeNull();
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
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('fetch failed'))),
    );

    render(<ConnectorCatalogView />);

    expect(
      await screen.findByText('Pine Connect API is unavailable. Try again shortly.'),
    ).toBeTruthy();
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
              user: {
                id: 'u1',
                email: 'user@example.com',
                displayName: 'User',
                roles: ['end_user'],
              },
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
    expect(screen.queryByRole('heading', { name: 'Connect MCP Nexus' })).toBeNull();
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

    expect(
      await screen.findByText('No connectors are available in this environment.'),
    ).toBeTruthy();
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
              user: {
                id: 'u1',
                email: 'user@example.com',
                displayName: 'User',
                roles: ['end_user'],
              },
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

    expect(await screen.findByText('Connect approved MCP services to your AI client')).toBeTruthy();
    expect(container.querySelector('.pc-hero-panel')).toBeTruthy();
    expect(container.querySelector('.pc-stat-grid')).toBeTruthy();
    expect(container.querySelector('.pc-connector-card')).toBeTruthy();
    expect(screen.getByText('Swiggy')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Instamart/u }).getAttribute('href')).toBe(
      '/connectors/swiggy/instamart',
    );
    const customerNav = screen.getByRole('navigation', { name: 'Customer sections' });
    expect(within(customerNav).getByRole('link', { name: 'Permissions' }).getAttribute('href')).toBe(
      '/permissions',
    );
    expect(within(customerNav).getByRole('link', { name: 'Activity' }).getAttribute('href')).toBe(
      '/activity',
    );
    expect(within(customerNav).getByRole('link', { name: 'Account' }).getAttribute('href')).toBe(
      '/account',
    );
    expect(
      screen.getByRole('link', { name: 'Workspace connected connectors' }).getAttribute('href'),
    ).toBe('/connected');
    expect(screen.getByRole('link', { name: 'Workspace permissions' }).getAttribute('href')).toBe(
      '/permissions',
    );
    expect(screen.getByRole('link', { name: 'Workspace account' }).getAttribute('href')).toBe(
      '/account',
    );
    expect(screen.getByRole('button', { name: 'Open profile menu for User' })).toBeTruthy();
    expect(screen.queryByText('Local user')).toBeNull();

    const shell = container.querySelector('.mn-product-shell');
    expect(shell).toBeTruthy();
    expect(shell?.classList.contains('mn-product-shell-customer')).toBe(true);
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith('http://localhost:4000/auth/session', {
        credentials: 'include',
      });
    });
  });

  it('keeps legacy app-shell full-bleed CSS for older shells while customer portal uses MCP Nexus', async () => {
    const [{ readFile }, { resolve }] = await Promise.all([
      import('node:fs/promises'),
      import('node:path'),
    ]);
    const css = await readFile(resolve(process.cwd(), 'src/app/globals.css'), 'utf8');
    const shellRule = css.match(/\.pc-app-shell,\s*\n\.app-shell\s*\{(?<body>[^}]+)\}/u)?.groups
      ?.body;
    const fullBleedRule = css.match(/\.pc-app-shell-full-bleed\s*\{(?<body>[^}]+)\}/u)?.groups
      ?.body;

    expect(css).toContain('.pc-app-shell');
    expect(css).toContain("@import '../styles/mcp-nexus-primitives.css';");
    expect(shellRule).not.toContain('margin: 0');
    expect(shellRule).not.toContain('box-shadow: none');
    expect(fullBleedRule).toContain('width: 100%');
    expect(fullBleedRule).toContain('min-height: 100vh');
    expect(fullBleedRule).toContain('margin: 0');
    expect(fullBleedRule).toContain('border-radius: 0');
    expect(fullBleedRule).toContain('box-shadow: none');
  });
});
