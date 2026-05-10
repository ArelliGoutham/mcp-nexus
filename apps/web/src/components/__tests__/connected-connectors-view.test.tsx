import { cleanup, render, screen } from '@testing-library/react';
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

  it('lists only connectors with an active user connection and keeps management links visible', async () => {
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
    expect(screen.getByText('Local Echo MCP')).toBeTruthy();
    expect(screen.queryByText('Instamart')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Manage Local Echo MCP permissions' }).getAttribute('href'),
    ).toBe('/connectors/local_test/echo/permissions');
    expect(screen.getByRole('link', { name: 'Open Local Echo MCP' }).getAttribute('href')).toBe(
      '/connectors/local_test/echo',
    );
    expect(document.body.textContent).not.toContain('raw-provider-token');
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
});
