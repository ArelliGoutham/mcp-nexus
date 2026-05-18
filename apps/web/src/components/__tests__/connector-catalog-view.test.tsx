import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

  it('renders the catalog before slow connection status requests finish', async () => {
    const statusResponse = createDeferredResponse({
      connected: true,
      status: 'active',
    });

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
                          mcpServerSlug: 'food',
                          mcpServerDisplayName: 'Food MCP',
                          description: 'Order groceries and restaurant food.',
                          categorySlug: 'quick_commerce',
                          authBoundary: 'mcp_server',
                          authType: 'oauth2',
                          transport: 'streamable_http',
                          toolCount: 34,
                        },
                      ],
                    },
                  ],
                },
              ],
            }),
        })
        .mockReturnValueOnce(statusResponse.promise),
    );

    render(<ConnectorCatalogView />);

    const foodRow = await screen.findByRole('article', { name: 'Food MCP by Swiggy' });
    expect(within(foodRow).getByText('Available')).toBeTruthy();
    expect(within(foodRow).getByRole('link', { name: 'Connect Food MCP' })).toBeTruthy();

    statusResponse.resolve();

    await waitFor(() => {
      expect(within(foodRow).getByText('Connected')).toBeTruthy();
    });
  });

  it('renders a searchable customer catalog without raw auth boundary copy', async () => {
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
                          mcpServerSlug: 'food',
                          mcpServerDisplayName: 'Food MCP',
                          description: 'Order groceries and restaurant food.',
                          categorySlug: 'quick_commerce',
                          authBoundary: 'mcp_server',
                          authType: 'oauth2',
                          transport: 'streamable_http',
                          toolCount: 34,
                        },
                      ],
                    },
                  ],
                },
                {
                  categorySlug: 'productivity',
                  providers: [
                    {
                      providerSlug: 'notion',
                      providerDisplayName: 'Notion',
                      connectors: [
                        {
                          providerSlug: 'notion',
                          providerDisplayName: 'Notion',
                          mcpServerSlug: 'workspace',
                          mcpServerDisplayName: 'Workspace MCP',
                          description: 'Search and summarize workspace pages.',
                          categorySlug: 'productivity',
                          authBoundary: 'provider_oauth',
                          authType: 'oauth2',
                          transport: 'streamable_http',
                          toolCount: 6,
                        },
                      ],
                    },
                  ],
                },
              ],
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              connected: true,
              status: 'active',
              connectedAt: '2026-05-17T08:30:00.000Z',
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              connected: false,
              status: 'unavailable',
            }),
        }),
    );

    const { container } = render(<ConnectorCatalogView />);

    expect(
      await screen.findByRole('heading', { name: 'Connect approved MCP services' }),
    ).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: 'Search connectors' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'All' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Quick commerce' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Productivity' })).toBeTruthy();
    const catalogSummary = screen.getByLabelText('Catalog summary');
    expect(within(catalogSummary).getByText('Available connectors')).toBeTruthy();
    expect(within(catalogSummary).getByText('Connected connectors')).toBeTruthy();
    expect(within(catalogSummary).getByText('Permissions needing review')).toBeTruthy();
    expect(within(catalogSummary).getAllByText('0')).toHaveLength(2);
    expect(within(catalogSummary).getByText('1')).toBeTruthy();

    const foodRow = screen.getByRole('article', { name: 'Food MCP by Swiggy' });
    expect(within(foodRow).getByText('Order groceries and restaurant food.')).toBeTruthy();
    expect(within(foodRow).getByText('Connected')).toBeTruthy();
    expect(within(foodRow).getByText('34 tools')).toBeTruthy();
    expect(
      within(foodRow).getByRole('link', { name: 'Review Food MCP permissions' }).getAttribute(
        'href',
      ),
    ).toBe('/connectors/swiggy/food/permissions');

    const workspaceRow = screen.getByRole('article', { name: 'Workspace MCP by Notion' });
    expect(within(workspaceRow).getByText('Unavailable')).toBeTruthy();
    expect(
      within(workspaceRow).getByRole('link', { name: 'View Workspace MCP' }).getAttribute(
        'href',
      ),
    ).toBe('/connectors/notion/workspace');
    expect(screen.queryByText('Provider login')).toBeNull();
    expect(screen.queryByText('Remote MCP')).toBeNull();
    const catalogList = container.querySelector('.pc-catalog-list');
    expect(catalogList?.tagName).toBe('UL');
    expect(within(catalogList as HTMLElement).getAllByRole('listitem')).toHaveLength(2);

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search connectors' }), {
      target: { value: 'notion' },
    });
    expect(screen.queryByRole('article', { name: 'Food MCP by Swiggy' })).toBeNull();
    expect(screen.getByRole('article', { name: 'Workspace MCP by Notion' })).toBeTruthy();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search connectors' }), {
      target: { value: '' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Quick commerce' }));
    expect(screen.getByRole('article', { name: 'Food MCP by Swiggy' })).toBeTruthy();
    expect(screen.queryByRole('article', { name: 'Workspace MCP by Notion' })).toBeNull();

    expect(document.body.textContent).not.toContain('provider_oauth');
    expect(document.body.textContent).not.toContain('mcp_server');
    expect(document.body.textContent).not.toContain('streamable_http');
    expect(container.querySelector('.pc-catalog-row')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Browse connectors' }).getAttribute('href'),
    ).toBe('#connector-catalog');
    expect(
      screen.getByRole('link', { name: 'Review connected connectors' }).getAttribute('href'),
    ).toBe('/connected');

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:4000/connectors/swiggy/food/connection',
        {
          credentials: 'include',
        },
      );
      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:4000/connectors/notion/workspace/connection',
        {
          credentials: 'include',
        },
      );
    });

    const customerNav = screen.getByRole('navigation', { name: 'Customer sections' });
    expect(within(customerNav).queryByRole('link', { name: 'Permissions' })).toBeNull();
    expect(within(customerNav).getByRole('link', { name: 'Activity' }).getAttribute('href')).toBe(
      '/activity',
    );
    expect(within(customerNav).queryByRole('link', { name: 'Account' })).toBeNull();

    const sidebar = screen.getByRole('navigation', { name: 'Workspace' });
    expect(
      within(sidebar).getByRole('link', { name: 'Workspace permissions' }).getAttribute('href'),
    ).toBe('/permissions');
    expect(
      within(sidebar).getByRole('link', { name: 'Workspace account' }).getAttribute('href'),
    ).toBe('/account');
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
    const catalogFilterRule = css.match(/\.pc-catalog-filter\s*\{(?<body>[^}]+)\}/u)?.groups
      ?.body;

    expect(css).toContain('.pc-app-shell');
    expect(css).toContain("@import '../styles/mcp-nexus-primitives.css';");
    expect(css).toContain('.pc-catalog-row-action .mn-button');
    expect(shellRule).not.toContain('margin: 0');
    expect(shellRule).not.toContain('box-shadow: none');
    expect(fullBleedRule).toMatch(/width:\s*100%/u);
    expect(fullBleedRule).toMatch(/min-height:\s*100vh/u);
    expect(fullBleedRule).toMatch(/margin:\s*0/u);
    expect(fullBleedRule).toMatch(/border-radius:\s*0/u);
    expect(fullBleedRule).toMatch(/box-shadow:\s*none/u);
    expect(catalogFilterRule).toMatch(/min-height:\s*44px/u);
  });
});

function createDeferredResponse(body: unknown): {
  readonly promise: Promise<{ readonly ok: true; readonly json: () => Promise<unknown> }>;
  readonly resolve: () => void;
} {
  let resolve!: () => void;
  const promise = new Promise<{ readonly ok: true; readonly json: () => Promise<unknown> }>(
    (nextResolve) => {
      resolve = () => {
        nextResolve({
          ok: true,
          json: () => Promise.resolve(body),
        });
      };
    },
  );

  return { promise, resolve };
}
