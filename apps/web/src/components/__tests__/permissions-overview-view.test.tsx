import { cleanup, render, screen } from '@testing-library/react';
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

  it('lists connector permission entry points from the authenticated catalog', async () => {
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
        }),
    );

    render(<PermissionsOverviewView />);

    expect(await screen.findByRole('heading', { name: 'Permissions' })).toBeTruthy();
    expect(screen.getByText('Instamart')).toBeTruthy();
    expect(screen.getByText('3 tool(s)')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Manage Instamart permissions' }).getAttribute('href')).toBe(
      '/connectors/swiggy/instamart/permissions',
    );
    expect(screen.getByRole('link', { name: 'View Instamart connector' }).getAttribute('href')).toBe(
      '/connectors/swiggy/instamart',
    );
  });
});
