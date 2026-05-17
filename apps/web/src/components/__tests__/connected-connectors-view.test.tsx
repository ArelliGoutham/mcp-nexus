import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectedConnectorsView } from '../connected-connectors-view.js';

describe('ConnectedConnectorsView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('lists active and disconnected connectors with safe management links', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: { email: 'user@example.com', roles: ['end_user'] },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              categories: [
                {
                  categorySlug: 'local_testing',
                  providers: [
                    {
                      providerSlug: 'local_test',
                      providerDisplayName: 'Local Test Provider',
                      connectors: [
                        {
                          providerSlug: 'local_test',
                          providerDisplayName: 'Local Test Provider',
                          mcpServerSlug: 'echo',
                          mcpServerDisplayName: 'Local Echo MCP',
                          description: 'Local no-auth MCP fixture.',
                          categorySlug: 'local_testing',
                          authBoundary: 'mcp_server',
                          authType: 'none',
                          transport: 'streamable_http',
                          toolCount: 1,
                        },
                        {
                          providerSlug: 'swiggy',
                          providerDisplayName: 'Swiggy',
                          mcpServerSlug: 'instamart',
                          mcpServerDisplayName: 'Instamart',
                          description: 'Grocery MCP.',
                          categorySlug: 'quick_commerce',
                          authBoundary: 'mcp_server',
                          authType: 'oauth2',
                          transport: 'streamable_http',
                          toolCount: 3,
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
              authBoundary: 'mcp_server',
              scopes: ['echo.read'],
              connectedAt: '2026-05-07T12:00:00.000Z',
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ connected: false }),
        }),
    );

    render(<ConnectedConnectorsView />);

    expect(await screen.findByRole('heading', { name: 'Connected connectors' })).toBeTruthy();
    const activeSection = screen.getByRole('region', { name: 'Active connectors' });
    const disconnectedSection = screen.getByRole('region', { name: 'Disconnected' });
    expect(screen.getByText('Local Echo MCP')).toBeTruthy();
    expect(within(disconnectedSection).getByText('Instamart')).toBeTruthy();
    expect(within(disconnectedSection).getByText('Not connected')).toBeTruthy();
    expect(
      within(activeSection)
        .getByRole('link', { name: 'Manage Local Echo MCP permissions' })
        .getAttribute('href'),
    ).toBe('/connectors/local_test/echo/permissions');
    expect(
      within(activeSection)
        .getByRole('link', { name: 'Open Local Echo MCP' })
        .getAttribute('href'),
    ).toBe('/connectors/local_test/echo');
    expect(
      within(disconnectedSection)
        .getByRole('link', { name: 'Open Instamart' })
        .getAttribute('href'),
    ).toBe('/connectors/swiggy/instamart');
    expect(
      within(disconnectedSection)
        .getByRole('link', { name: 'Connect Instamart' })
        .getAttribute('href'),
    ).toBe('/connectors/swiggy/instamart/connect');
    expect(
      within(disconnectedSection).queryByRole('link', {
        name: 'Manage Instamart permissions',
      }),
    ).toBeNull();
    expect(
      within(disconnectedSection).queryByRole('button', { name: 'Disconnect Instamart' }),
    ).toBeNull();
    expect(screen.queryByRole('heading', { name: 'No connected connectors yet' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Browse connectors' })).toBeNull();
    expect(document.body.textContent).not.toContain('mcp_server');
    expect(document.body.textContent).not.toContain('streamable_http');
    expect(document.body.textContent).not.toContain('oauth2');
    expect(document.body.textContent).not.toContain('raw-provider-token');
  });

  it('renders a disconnected-only state instead of the empty browse state', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: { email: 'user@example.com', roles: ['end_user'] },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              categories: [
                {
                  categorySlug: 'local_testing',
                  providers: [
                    {
                      providerSlug: 'local_test',
                      providerDisplayName: 'Local Test Provider',
                      connectors: [
                        {
                          providerSlug: 'local_test',
                          providerDisplayName: 'Local Test Provider',
                          mcpServerSlug: 'echo',
                          mcpServerDisplayName: 'Local Echo MCP',
                          description: 'Local no-auth MCP fixture.',
                          categorySlug: 'local_testing',
                          authBoundary: 'mcp_server',
                          authType: 'none',
                          transport: 'streamable_http',
                          toolCount: 1,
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
          json: () => Promise.resolve({ connected: false, accessToken: 'raw-provider-token' }),
        }),
    );

    render(<ConnectedConnectorsView />);

    const disconnectedSection = await screen.findByRole('region', { name: 'Disconnected' });
    expect(within(disconnectedSection).getByText('Local Echo MCP')).toBeTruthy();
    expect(within(disconnectedSection).getByText('Not connected')).toBeTruthy();
    expect(
      within(disconnectedSection)
        .getByRole('link', { name: 'Connect Local Echo MCP' })
        .getAttribute('href'),
    ).toBe('/connectors/local_test/echo/connect');
    expect(screen.queryByRole('heading', { name: 'No connected connectors yet' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Browse connectors' })).toBeNull();
    expect(document.body.textContent).not.toContain('raw-provider-token');
    expect(document.body.textContent).not.toContain('mcp_server');
    expect(document.body.textContent).not.toContain('streamable_http');
  });

  it('keeps connected rows visible when another connector status lookup fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: { email: 'user@example.com', roles: ['end_user'] },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              categories: [
                {
                  categorySlug: 'local_testing',
                  providers: [
                    {
                      providerSlug: 'local_test',
                      providerDisplayName: 'Local Test Provider',
                      connectors: [
                        {
                          providerSlug: 'local_test',
                          providerDisplayName: 'Local Test Provider',
                          mcpServerSlug: 'echo',
                          mcpServerDisplayName: 'Local Echo MCP',
                          description: 'Local no-auth MCP fixture.',
                          categorySlug: 'local_testing',
                          authBoundary: 'mcp_server',
                          authType: 'none',
                          transport: 'streamable_http',
                          toolCount: 1,
                        },
                        {
                          providerSlug: 'swiggy',
                          providerDisplayName: 'Swiggy',
                          mcpServerSlug: 'instamart',
                          mcpServerDisplayName: 'Instamart',
                          description: 'Grocery MCP.',
                          categorySlug: 'quick_commerce',
                          authBoundary: 'mcp_server',
                          authType: 'oauth2',
                          transport: 'streamable_http',
                          toolCount: 3,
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
          json: () => Promise.resolve({ connected: true, status: 'active' }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 503,
          json: () =>
            Promise.resolve({
              message:
                'Pine Connect could not update connector connection state. Try again shortly.',
              accessToken: 'raw-provider-token',
            }),
        }),
    );

    render(<ConnectedConnectorsView />);

    expect(await screen.findByText('Local Echo MCP')).toBeTruthy();
    expect(
      screen.queryByText(
        'Pine Connect could not update connector connection state. Try again shortly.',
      ),
    ).toBeNull();
    expect(document.body.textContent).not.toContain('raw-provider-token');
  });

  it('renders resolved connected rows before slower status lookups finish', async () => {
    const slowStatus = createDeferred<unknown>();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            authenticated: true,
            user: { email: 'user@example.com', roles: ['end_user'] },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            categories: [
              {
                categorySlug: 'local_testing',
                providers: [
                  {
                    providerSlug: 'local_test',
                    providerDisplayName: 'Local Test Provider',
                    connectors: [
                      {
                        providerSlug: 'local_test',
                        providerDisplayName: 'Local Test Provider',
                        mcpServerSlug: 'fast',
                        mcpServerDisplayName: 'Fast MCP',
                        description: 'Fast status fixture.',
                        categorySlug: 'local_testing',
                        authBoundary: 'mcp_server',
                        authType: 'none',
                        transport: 'streamable_http',
                        toolCount: 1,
                      },
                      {
                        providerSlug: 'local_test',
                        providerDisplayName: 'Local Test Provider',
                        mcpServerSlug: 'slow',
                        mcpServerDisplayName: 'Slow MCP',
                        description: 'Slow status fixture.',
                        categorySlug: 'local_testing',
                        authBoundary: 'mcp_server',
                        authType: 'none',
                        transport: 'streamable_http',
                        toolCount: 1,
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
        json: () => Promise.resolve({ connected: true, status: 'active' }),
      })
      .mockReturnValueOnce(slowStatus.promise);
    vi.stubGlobal('fetch', fetchMock);

    try {
      render(<ConnectedConnectorsView />);

      await waitFor(() => expect(screen.getByText('Fast MCP')).toBeTruthy(), { timeout: 250 });
      expect(screen.queryByText('Slow MCP')).toBeNull();
    } finally {
      slowStatus.resolve({
        ok: true,
        json: () => Promise.resolve({ connected: false }),
      });
    }
  });

  it('deduplicates pending disconnect clicks and announces the success', async () => {
    const disconnectResponse = createDeferred<unknown>();
    const fetchMock = createActiveConnectionFetchMock(disconnectResponse.promise);
    vi.stubGlobal('fetch', fetchMock);

    render(<ConnectedConnectorsView />);

    const disconnectButton = await screen.findByRole('button', { name: 'Disconnect Local Echo MCP' });
    fireEvent.click(disconnectButton);
    fireEvent.click(disconnectButton);

    expect((disconnectButton as HTMLButtonElement).disabled).toBe(true);
    expect(countDisconnectCalls(fetchMock)).toBe(1);

    disconnectResponse.resolve({
      ok: true,
      json: () => Promise.resolve({ connected: false }),
    });

    expect(await screen.findByRole('status')).toHaveTextContent('Local Echo MCP disconnected.');
    await waitFor(() => expect(screen.queryByText('Local Echo MCP')).toBeNull());
  });

  it('preserves the row and renders only sanitized error copy when disconnect fails', async () => {
    const fetchMock = createActiveConnectionFetchMock(
      Promise.resolve({
        ok: false,
        status: 500,
        json: () =>
          Promise.resolve({
            message: 'raw backend token raw-provider-token',
            accessToken: 'raw-provider-token',
            clientSecret: 'client-secret-value',
          }),
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<ConnectedConnectorsView />);

    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect Local Echo MCP' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Pine Connect could not load this data. Please try again.',
    );
    expect(screen.getByText('Local Echo MCP')).toBeTruthy();
    expect(document.body.textContent).not.toContain('raw-provider-token');
    expect(document.body.textContent).not.toContain('client-secret-value');
    expect(countDisconnectCalls(fetchMock)).toBe(1);
  });

  it('renders active connectors first and needs-action connectors second with safe actions', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: { email: 'user@example.com', roles: ['end_user'] },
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
                          authBoundary: 'provider_oauth',
                          authType: 'oauth2',
                          transport: 'streamable_http',
                          toolCount: 34,
                        },
                        {
                          providerSlug: 'swiggy',
                          providerDisplayName: 'Swiggy',
                          mcpServerSlug: 'instamart',
                          mcpServerDisplayName: 'Instamart',
                          description: 'Grocery MCP.',
                          categorySlug: 'quick_commerce',
                          authBoundary: 'mcp_server',
                          authType: 'oauth2',
                          transport: 'streamable_http',
                          toolCount: 3,
                        },
                        {
                          providerSlug: 'swiggy',
                          providerDisplayName: 'Swiggy',
                          mcpServerSlug: 'policy',
                          mcpServerDisplayName: 'Policy MCP',
                          description: 'Policy blocked connector.',
                          categorySlug: 'quick_commerce',
                          authBoundary: 'mcp_server',
                          authType: 'oauth2',
                          transport: 'streamable_http',
                          toolCount: 2,
                        },
                        {
                          providerSlug: 'swiggy',
                          providerDisplayName: 'Swiggy',
                          mcpServerSlug: 'offline',
                          mcpServerDisplayName: 'Offline MCP',
                          description: 'Unavailable connector.',
                          categorySlug: 'quick_commerce',
                          authBoundary: 'mcp_server',
                          authType: 'oauth2',
                          transport: 'streamable_http',
                          toolCount: 4,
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
              scopes: ['raw-provider-token'],
              connectedAt: '2026-05-07T12:00:00.000Z',
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              connected: false,
              status: 'revoked',
              authBoundary: 'endpoint auth',
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              connected: false,
              status: 'policy_blocked',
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

    render(<ConnectedConnectorsView />);

    expect(await screen.findByRole('heading', { name: 'Connected connectors' })).toBeTruthy();

    const activeSection = screen.getByRole('region', { name: 'Active connectors' });
    const needsAttentionSection = screen.getByRole('region', { name: 'Needs attention' });
    const activeList = within(activeSection).getByRole('list');
    const needsAttentionList = within(needsAttentionSection).getByRole('list');

    expect(document.body.textContent?.indexOf('Active connectors')).toBeLessThan(
      document.body.textContent?.indexOf('Needs attention') ?? 0,
    );
    expect(within(activeList).getAllByRole('listitem')).toHaveLength(1);
    expect(within(needsAttentionList).getAllByRole('listitem')).toHaveLength(3);
    expect(within(activeSection).getByText('Food MCP')).toBeTruthy();
    expect(within(activeSection).getByText('Swiggy')).toBeTruthy();
    expect(within(activeSection).getByText('Connected')).toBeTruthy();
    expect(within(activeSection).getByText('Connected May 7, 2026, 12:00 PM')).toBeTruthy();
    expect(within(activeSection).getByText('34 tools')).toBeTruthy();
    expect(
      within(activeSection)
        .getByRole('link', { name: 'Manage Food MCP permissions' })
        .getAttribute('href'),
    ).toBe('/connectors/swiggy/food/permissions');
    expect(within(activeSection).getByRole('link', { name: 'Open Food MCP' }).getAttribute('href')).toBe(
      '/connectors/swiggy/food',
    );
    expect(within(activeSection).getByRole('button', { name: 'Disconnect Food MCP' })).toBeTruthy();

    expect(within(needsAttentionSection).getByText('Instamart')).toBeTruthy();
    expect(within(needsAttentionSection).getByText('Reconnect required')).toBeTruthy();
    expect(
      within(needsAttentionSection)
        .getByRole('link', { name: 'Reconnect Instamart' })
        .getAttribute('href'),
    ).toBe('/connectors/swiggy/instamart/connect');
    expect(within(needsAttentionSection).getByText('Policy MCP')).toBeTruthy();
    expect(within(needsAttentionSection).getByText('Blocked by policy')).toBeTruthy();
    expect(within(needsAttentionSection).queryByRole('link', { name: 'Reconnect Policy MCP' })).toBeNull();
    expect(
      within(needsAttentionSection)
        .getByRole('link', { name: 'Open Policy MCP' })
        .getAttribute('href'),
    ).toBe('/connectors/swiggy/policy');
    expect(
      within(needsAttentionSection)
        .getByRole('link', { name: 'Manage Policy MCP permissions' })
        .getAttribute('href'),
    ).toBe('/connectors/swiggy/policy/permissions');
    expect(within(needsAttentionSection).getByText('Offline MCP')).toBeTruthy();
    expect(within(needsAttentionSection).getByText('Unavailable')).toBeTruthy();
    expect(within(needsAttentionSection).queryByRole('link', { name: 'Reconnect Offline MCP' })).toBeNull();
    expect(
      within(needsAttentionSection)
        .getByRole('link', { name: 'Open Offline MCP' })
        .getAttribute('href'),
    ).toBe('/connectors/swiggy/offline');
    expect(document.body.textContent).not.toContain('raw-provider-token');
    expect(document.body.textContent).not.toContain('provider_oauth');
    expect(document.body.textContent).not.toContain('endpoint auth');
    expect(document.body.textContent).not.toContain('streamable_http');
  });

  it('shows a direct browse link when no connector status can be shown', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: { email: 'user@example.com', roles: ['end_user'] },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              categories: [
                {
                  categorySlug: 'local_testing',
                  providers: [
                    {
                      providerSlug: 'local_test',
                      providerDisplayName: 'Local Test Provider',
                      connectors: [
                        {
                          providerSlug: 'local_test',
                          providerDisplayName: 'Local Test Provider',
                          mcpServerSlug: 'echo',
                          mcpServerDisplayName: 'Local Echo MCP',
                          description: 'Local no-auth MCP fixture.',
                          categorySlug: 'local_testing',
                          authBoundary: 'mcp_server',
                          authType: 'none',
                          transport: 'streamable_http',
                          toolCount: 1,
                        },
                      ],
                    },
                  ],
                },
              ],
            }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 503,
          json: () =>
            Promise.resolve({
              message:
                'Pine Connect could not update connector connection state. Try again shortly.',
            }),
        }),
    );

    render(<ConnectedConnectorsView />);

    expect(await screen.findByRole('heading', { name: 'Connected connectors' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'No connected connectors yet' })).toBeTruthy();
    expect(screen.getByText('Browse the catalog to connect an approved connector.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Browse connectors' }).getAttribute('href')).toBe(
      '/connectors',
    );
  });
});

function createDeferred<T>(): {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
} {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve;
  });

  return { promise, resolve };
}

function createActiveConnectionFetchMock(disconnectResponse: Promise<unknown>) {
  return vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          authenticated: true,
          user: { email: 'user@example.com', roles: ['end_user'] },
        }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          categories: [
            {
              categorySlug: 'local_testing',
              providers: [
                {
                  providerSlug: 'local_test',
                  providerDisplayName: 'Local Test Provider',
                  connectors: [
                    {
                      providerSlug: 'local_test',
                      providerDisplayName: 'Local Test Provider',
                      mcpServerSlug: 'echo',
                      mcpServerDisplayName: 'Local Echo MCP',
                      description: 'Local no-auth MCP fixture.',
                      categorySlug: 'local_testing',
                      authBoundary: 'mcp_server',
                      authType: 'none',
                      transport: 'streamable_http',
                      toolCount: 1,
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
      json: () => Promise.resolve({ connected: true, status: 'active' }),
    })
    .mockReturnValue(disconnectResponse);
}

function countDisconnectCalls(fetchMock: ReturnType<typeof vi.fn>): number {
  return fetchMock.mock.calls.filter(([url]) => String(url).includes('/disconnect')).length;
}
