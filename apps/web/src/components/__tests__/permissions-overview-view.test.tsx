import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PermissionsOverviewView } from '../permissions-overview-view.js';

describe('PermissionsOverviewView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders a readable permission overview without raw internal metadata', async () => {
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
                          description: 'Uses client_secret from the provider payload.',
                          categorySlug: 'quick_commerce',
                          authBoundary: 'provider_oauth',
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
        }),
    );

    render(<PermissionsOverviewView />);

    expect(await screen.findByRole('heading', { name: 'Permissions' })).toBeTruthy();
    expect(
      screen.getByText(/Permissions control which tools AI clients can use/i),
    ).toBeTruthy();
    expect(screen.getByText('Food MCP')).toBeTruthy();
    expect(screen.getByText('3 tools')).toBeTruthy();
    expect(screen.getByText('Allowed tools')).toBeTruthy();
    expect(screen.getByText('Review available tools')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Review Food MCP permissions' }).getAttribute('href'),
    ).toBe('/connectors/swiggy/food/permissions');
    expect(screen.queryByText(/client_secret/i)).toBeNull();
    expect(screen.queryByText(/provider_oauth/i)).toBeNull();
    expect(screen.queryByText(/mcp_server/i)).toBeNull();
    expect(screen.queryByText(/streamable_http/i)).toBeNull();
    expect(screen.queryByText(/endpoint auth/i)).toBeNull();
  });

  it('renders an empty permission state when no connectors are available', async () => {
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
          json: () => Promise.resolve({ categories: [] }),
        }),
    );

    render(<PermissionsOverviewView />);

    expect(await screen.findByRole('heading', { name: 'Permissions' })).toBeTruthy();
    expect(screen.getByText('No connectors available')).toBeTruthy();
    expect(
      screen.getByText(/Connectors with reviewable tools will appear here after they are enabled/i),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Review .* permissions/i })).toBeNull();
  });

  it('summarizes connected tools without fetching permission details on the overview', async () => {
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
                        description: 'Order food and groceries.',
                        categorySlug: 'quick_commerce',
                        authBoundary: 'provider_oauth',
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
      });
    vi.stubGlobal('fetch', fetchMock);

    render(<PermissionsOverviewView />);

    expect(await screen.findByText('Food MCP')).toBeTruthy();
    const summary = screen.getByRole('region', { name: 'Permission summary' });
    expect(within(summary).getByText('Connectors with tools')).toBeTruthy();
    expect(within(summary).getByText('1 connector')).toBeTruthy();
    expect(within(summary).getByText('Allowed tools')).toBeTruthy();
    expect(within(summary).getAllByText('Known after review')).toHaveLength(4);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).not.toHaveBeenCalledWith(
      'http://localhost:4000/connectors/swiggy/food/permissions',
      expect.anything(),
    );
  });
});
