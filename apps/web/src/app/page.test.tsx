import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HomePage from './page.js';

describe('HomePage', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders the connector portal catalog entry', async () => {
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
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              connected: false,
            }),
        }),
    );

    render(createElement(HomePage));

    expect(screen.getByRole('heading', { name: 'MCP Nexus' })).toBeTruthy();
    const sidebar = screen.getByRole('navigation', { name: 'Workspace' });
    expect(
      within(sidebar).getByRole('link', { name: 'Workspace connector catalog' }),
    ).toHaveAttribute('href', '/connectors');
    expect(
      await screen.findByRole('heading', { name: 'Connect approved MCP services' }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Connect Instamart' }).getAttribute('href')).toBe(
      '/connectors/swiggy/instamart/connect',
    );
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:4000/connectors/swiggy/instamart/connection',
        {
          credentials: 'include',
        },
      );
    });
  });

  it('renders the MCP Nexus design-system customer shell', async () => {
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
          json: () => Promise.resolve({ categories: [] }),
        }),
    );

    const { container } = render(createElement(HomePage));

    expect(await screen.findByRole('banner')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Customer sections' })).toBeTruthy();
    expect(container.querySelector('.mn-product-shell')).toBeTruthy();
    expect(container.querySelector('.mn-product-topbar')).toBeTruthy();
    expect(container.querySelector('.mn-product-sidebar-panel')).toBeTruthy();
  });
});
