import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectorDetailView } from '../connector-detail-view.js';

function mockSessionResponse() {
  return {
    ok: true,
    json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
  };
}

function mockConnectorDetailsResponse() {
  return {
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
          token: 'raw-provider-token',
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
            ciphertext: 'encrypted-token-value',
          },
        ],
        clientSecret: 'unexpected-secret',
      }),
  };
}

describe('ConnectorDetailView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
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
        .mockResolvedValueOnce(mockSessionResponse())
        .mockResolvedValueOnce(mockConnectorDetailsResponse())
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              connected: true,
              status: 'active',
              authBoundary: 'mcp_server',
              scopes: ['products.read'],
              connectedAt: '2026-05-07T12:00:00.000Z',
              refreshToken: 'refresh-token-value',
            }),
        }),
    );

    const { container } = render(
      <ConnectorDetailView providerSlug="swiggy" mcpServerSlug="instamart" />,
    );

    expect(await screen.findByRole('heading', { name: 'Instamart' })).toBeTruthy();
    expect(container.querySelector('.pc-detail-hero')).toBeTruthy();
    expect(container.querySelector('.pc-status-grid')).toBeTruthy();
    expect(container.querySelector('.pc-tool-row')).toBeTruthy();
    expect(screen.getByText('Visible tools')).toBeTruthy();
    const connectorMetadata = screen.getByLabelText('Connector metadata');
    expect(within(connectorMetadata).getByText('Connected')).toBeTruthy();
    expect(screen.getByText('Search products')).toBeTruthy();
    const connectorActions = screen.getByLabelText('Connector actions');
    expect(within(connectorActions).getByRole('link', { name: 'Connect' }).getAttribute('href')).toBe(
      '/connectors/swiggy/instamart/connect',
    );
    expect(
      within(connectorActions).getByRole('link', { name: 'Permissions' }).getAttribute('href'),
    ).toBe('/connectors/swiggy/instamart/permissions');
    expect(document.body.textContent).not.toContain('raw-provider-token');
    expect(document.body.textContent).not.toContain('encrypted-token-value');
    expect(document.body.textContent).not.toContain('unexpected-secret');
    expect(document.body.textContent).not.toContain('refresh-token-value');
  });

  it.each([
    ['not connected', { connected: false }, 'Not connected'],
    ['revoked connection', { connected: false, status: 'revoked_by_user' }, 'Reconnect required'],
  ])('renders %s connection status', async (_caseName, connectionResponse, expectedStatus) => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(mockSessionResponse())
        .mockResolvedValueOnce(mockConnectorDetailsResponse())
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(connectionResponse),
        }),
    );

    render(<ConnectorDetailView providerSlug="swiggy" mcpServerSlug="instamart" />);

    expect(await screen.findByText(expectedStatus)).toBeTruthy();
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
