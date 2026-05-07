import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectorActionView } from '../connector-action-view.js';

describe('ConnectorActionView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('validates connect deep links without exposing the session token', async () => {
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
              valid: true,
              action: 'connect_connector',
              providerSlug: 'swiggy',
              mcpServerSlug: 'instamart',
              connectionPersistenceAvailable: false,
              message: 'token=secret',
            }),
        }),
    );

    render(
      <ConnectorActionView
        action="connect_connector"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
        sessionToken="opaque-token"
      />,
    );

    expect(
      await screen.findByText(
        'Connector authorization can start here. Provider token storage is not enabled in this local demo.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Slice 6/u)).toBeNull();
    expect(document.body.textContent).not.toContain('token=secret');
    expect(screen.queryByText('opaque-token')).toBeNull();
    await waitFor(() => {
      expect(fetch).toHaveBeenLastCalledWith(
        'http://localhost:4000/connector-deep-links/consume',
        expect.objectContaining({ credentials: 'include' }),
      );
    });
  });

  it('validates permissions deep links with local deferred copy', async () => {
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
              valid: true,
              action: 'manage_permissions',
              providerSlug: 'swiggy',
              mcpServerSlug: 'instamart',
              connectionPersistenceAvailable: false,
              message: 'token=secret',
            }),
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
                  name: 'search',
                  wireName: 'swiggy.search',
                  displayName: 'Search',
                  description: 'Search grocery products.',
                  requiredScopes: [],
                  riskLevel: 'low',
                  defaultPermission: 'deny',
                },
              ],
            }),
        }),
    );

    render(
      <ConnectorActionView
        action="manage_permissions"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
        sessionToken="opaque-token"
      />,
    );

    expect(
      await screen.findByText(
        'Tool permissions can be reviewed here. Permission persistence is not enabled in this local demo.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Slice 6/u)).toBeNull();
    expect(document.body.textContent).not.toContain('token=secret');
    expect(screen.queryByText('opaque-token')).toBeNull();
  });

  it('shows a safe error when a successful consume response is missing action metadata', async () => {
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
          json: () => Promise.resolve({ valid: true }),
        }),
    );

    render(
      <ConnectorActionView
        action="connect_connector"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
        sessionToken="opaque-token"
      />,
    );

    expect(
      await screen.findByText('Pine Connect could not load this data. Please try again.'),
    ).toBeTruthy();
    expect(screen.queryByText('Validating Pine Connect link')).toBeNull();
  });

  it('shows a safe restart message for invalid links', async () => {
    const sessionToken = 'expired-token';
    const fetchMock = vi
      .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
        })
        .mockResolvedValueOnce({
          ok: false,
          json: () =>
            Promise.resolve({
              valid: false,
              error: 'deep_link_unavailable',
              message:
                'This Pine Connect link is no longer available. Start the action again from your AI client or dashboard.',
            }),
        });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ConnectorActionView
        action="manage_permissions"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
        sessionToken={sessionToken}
      />,
    );

    expect(await screen.findByText(/no longer available/u)).toBeTruthy();
    expect(screen.queryByText(sessionToken)).toBeNull();
    expect(document.body.textContent).not.toContain(sessionToken);
    expect(document.body.innerHTML).not.toContain(sessionToken);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    const consumeCall = fetchMock.mock.calls[1];
    const consumeInit = consumeCall?.[1] as RequestInit | undefined;
    const consumeBody = consumeInit?.body;
    expect(consumeCall?.[0]).toBe('http://localhost:4000/connector-deep-links/consume');
    expect(typeof consumeBody).toBe('string');
    if (typeof consumeBody !== 'string') {
      throw new Error('Expected consume request body to be serialized JSON');
    }
    expect(JSON.parse(consumeBody)).toMatchObject({ session: sessionToken });
    expect(JSON.stringify(fetchMock.mock.calls[0])).not.toContain(sessionToken);
  });
});
