import { cleanup, render, screen } from '@testing-library/react';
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
        }),
    );

    render(createElement(HomePage));

    expect(screen.getByRole('heading', { name: 'Pine Connect' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Connectors' }).getAttribute('href')).toBe(
      '/connectors',
    );
    expect(await screen.findByRole('heading', { name: 'Commerce connectors' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Instamart/u }).getAttribute('href')).toBe(
      '/connectors/swiggy/instamart',
    );
  });

  it('renders the Pine Connect design-system customer shell', async () => {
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
    expect(container.querySelector('.pc-app-shell')).toBeTruthy();
    expect(container.querySelector('.pc-topbar')).toBeTruthy();
    expect(container.querySelector('.pc-sidebar-panel')).toBeTruthy();
  });
});
