import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectorDetailView } from '../connector-detail-view.js';

describe('ConnectorDetailView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://127.0.0.1:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders connector details and visible tool metadata', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              connector: {
                providerSlug: 'swiggy',
                providerDisplayName: 'Swiggy',
                mcpServerSlug: 'instamart',
                mcpServerDisplayName: 'Instamart',
                description: 'Search grocery products.',
                categorySlug: 'quick_commerce',
                authBoundary: 'mcp_server',
                authType: 'oauth2',
                transport: 'streamable_http',
                toolCount: 1,
              },
              tools: [
                {
                  name: 'search_products',
                  wireName: 'swiggy_instamart__search_products',
                  displayName: 'Search products',
                  description: 'Search visible Instamart products.',
                  requiredScopes: ['products.read'],
                  riskLevel: 'low',
                  defaultPermission: 'ask_user',
                },
              ],
            }),
        }),
    );

    render(<ConnectorDetailView providerSlug="swiggy" mcpServerSlug="instamart" />);

    expect(await screen.findByRole('heading', { name: 'Instamart' })).toBeTruthy();
    expect(screen.getByText('Search products')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Connect' }).getAttribute('href')).toBe(
      '/connectors/swiggy/instamart/connect',
    );
    expect(screen.getByRole('link', { name: 'Permissions' }).getAttribute('href')).toBe(
      '/connectors/swiggy/instamart/permissions',
    );
  });

  it('shows a safe unavailable message when connector details fail', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 503,
          json: () =>
            Promise.resolve({
              message: 'Pine Connect could not load this data. Please try again.',
              token: 'raw-provider-token',
            }),
        }),
    );

    render(<ConnectorDetailView providerSlug="swiggy" mcpServerSlug="instamart" />);

    expect(
      await screen.findByText('Pine Connect could not load this data. Please try again.'),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Instamart' })).toBeNull();
    expect(document.body.textContent).not.toContain('raw-provider-token');
  });
});
