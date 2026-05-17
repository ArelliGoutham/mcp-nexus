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
          mcpServerSlug: 'food',
          mcpServerDisplayName: 'Food MCP',
          description: 'Search grocery products.',
          categorySlug: 'quick_commerce',
          authBoundary: 'provider_oauth',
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

    const { container } = render(<ConnectorDetailView providerSlug="swiggy" mcpServerSlug="food" />);

    expect(await screen.findByRole('heading', { name: 'Food MCP' })).toBeTruthy();
    expect(container.querySelector('.pc-detail-hero')).toBeTruthy();
    expect(container.querySelector('.pc-connection-summary')).toBeTruthy();
    expect(container.querySelector('.pc-tool-row')).toBeTruthy();
    expect(screen.getByText('Capability summary')).toBeTruthy();
    const connectorMetadata = screen.getByLabelText('Connection summary');
    expect(within(connectorMetadata).getByText('Connected')).toBeTruthy();
    expect(screen.getByText('Search products')).toBeTruthy();
    expect(screen.getByText('Low risk')).toBeTruthy();
    expect(screen.getByText('Default: Ask first')).toBeTruthy();
    const connectorActions = screen.getByLabelText('Connector actions');
    expect(
      within(connectorActions).getByRole('link', { name: 'Review permissions' }).getAttribute(
        'href',
      ),
    ).toBe('/connectors/swiggy/food/permissions');
    expect(screen.getByRole('link', { name: 'Open full permissions' }).getAttribute('href')).toBe(
      '/connectors/swiggy/food/permissions',
    );
    expect(screen.getByRole('button', { name: 'Disconnect Food MCP' })).toBeTruthy();
    expect(document.body.textContent).not.toContain('raw-provider-token');
    expect(document.body.textContent).not.toContain('encrypted-token-value');
    expect(document.body.textContent).not.toContain('unexpected-secret');
    expect(document.body.textContent).not.toContain('refresh-token-value');
    expect(document.body.textContent).not.toContain('provider_oauth');
    expect(document.body.textContent).not.toContain('Auth boundary');
    expect(document.body.textContent).not.toContain('streamable_http');
    expect(document.body.textContent).not.toContain('Transport');
  });

  it('links directly to connect and permission review when the connector is not connected', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(mockSessionResponse())
        .mockResolvedValueOnce(mockConnectorDetailsResponse())
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ connected: false }),
        }),
    );

    render(<ConnectorDetailView providerSlug="swiggy" mcpServerSlug="food" />);

    expect(await screen.findByRole('heading', { name: /Food MCP/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Connect Food MCP/i }).getAttribute('href')).toBe(
      '/connectors/swiggy/food/connect',
    );
    expect(screen.getByRole('link', { name: /Review permissions/i }).getAttribute('href')).toBe(
      '/connectors/swiggy/food/permissions',
    );
    expect(screen.queryByRole('button', { name: /Disconnect/i })).toBeNull();
    expect(document.body.textContent).not.toContain('provider_oauth');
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

    render(<ConnectorDetailView providerSlug="swiggy" mcpServerSlug="food" />);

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

    render(<ConnectorDetailView providerSlug="swiggy" mcpServerSlug="food" />);

    expect(
      await screen.findByText('Pine Connect could not load this data. Please try again.'),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Food MCP' })).toBeNull();
    expect(document.body.textContent).not.toContain('raw-provider-token');
  });
});
