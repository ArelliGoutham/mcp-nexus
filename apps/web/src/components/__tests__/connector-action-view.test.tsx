import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectorActionView } from '../connector-action-view.js';

function mockPermissionConnectorDetailsResponse() {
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
          authBoundary: 'provider_oauth',
          authType: 'oauth2',
          transport: 'streamable_http',
        },
        tools: [
          {
            name: 'search',
            wireName: 'swiggy.search',
            displayName: 'Search',
            description: 'Search visible Instamart products.',
            requiredScopes: ['products.read'],
            riskLevel: 'low',
            defaultPermission: 'ask_user',
          },
          {
            name: 'delete_order',
            wireName: 'swiggy.delete_order',
            displayName: 'Delete order',
            description: 'Cancel an active order.',
            requiredScopes: ['orders.write'],
            riskLevel: 'high',
            defaultPermission: 'deny',
          },
        ],
      }),
  };
}

describe('ConnectorActionView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('completes local connection after a valid connect deep link without rendering secrets', async () => {
    const fetchMock = vi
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
            connectionPersistenceAvailable: true,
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
              description: null,
              categorySlug: 'quick_commerce',
              authBoundary: 'mcp_server',
              authType: 'none',
              transport: 'streamable_http',
            },
            tools: [],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            connected: true,
            status: 'active',
            authBoundary: 'mcp_server',
            scopes: ['products.read'],
            connectedAt: '2026-05-07T12:00:00.000Z',
            ciphertext: 'encrypted-token-value',
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ConnectorActionView
        action="connect_connector"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
        sessionToken="opaque-token"
      />,
    );

    expect(await screen.findByText('Connected')).toBeTruthy();
    expect(screen.queryByText(/Slice 6/u)).toBeNull();
    expect(document.body.textContent).not.toContain('token=secret');
    expect(document.body.textContent).not.toContain('encrypted-token-value');
    expect(screen.queryByText('opaque-token')).toBeNull();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/connectors/swiggy/instamart/connection/local-complete',
        expect.objectContaining({ credentials: 'include' }),
      );
    });
  });

  it('starts provider OAuth after a valid oauth2 connect deep link without rendering secrets', async () => {
    const assign = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { assign },
    });

    const fetchMock = vi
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
            message: 'ok',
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
              description: null,
              categorySlug: 'quick_commerce',
              authBoundary: 'provider',
              authType: 'oauth2',
              transport: 'streamable_http',
            },
            tools: [],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            authorizationUrl: 'https://auth.swiggy.example/oauth/authorize?state=opaque-state',
            expiresAt: '2026-05-09T12:00:00.000Z',
            client_secret: 'raw-secret',
          }),
      });

    vi.stubGlobal('fetch', fetchMock);

    render(
      <ConnectorActionView
        action="connect_connector"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
        sessionToken="opaque-token"
      />,
    );

    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        'https://auth.swiggy.example/oauth/authorize?state=opaque-state',
      ),
    );
    expect(document.body.textContent).not.toContain('raw-secret');
    expect(document.body.textContent).not.toContain('opaque-state');
    expect(screen.queryByText('opaque-token')).toBeNull();
  });

  it('loads persisted permissions after a valid permissions link and renders readable grouped controls', async () => {
    const fetchMock = vi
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
            connectionPersistenceAvailable: true,
            message: 'token=secret',
          }),
      })
      .mockResolvedValueOnce(mockPermissionConnectorDetailsResponse())
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            providerSlug: 'swiggy',
            mcpServerSlug: 'instamart',
            tools: [
              {
                toolId: '44444444-4444-4444-8444-444444444444',
                name: 'search',
                wireName: 'swiggy.search',
                displayName: 'Search',
                riskLevel: 'low',
                defaultPermission: 'deny',
                permission: 'deny',
                source: 'default_deny',
                secret: 'unexpected-secret',
              },
            ],
            refreshToken: 'refresh-token-value',
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(
      <ConnectorActionView
        action="manage_permissions"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
        sessionToken="opaque-token"
      />,
    );

    expect(await screen.findByText('Permissions loaded')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Review Instamart permissions' })).toBeTruthy();
    expect(screen.getByText('Swiggy')).toBeTruthy();
    expect(screen.getByText('Low risk / Default deny')).toBeTruthy();
    expect(screen.getByText('Search')).toBeTruthy();
    expect(screen.getByText('Search visible Instamart products.')).toBeTruthy();
    expect(screen.getByText('Effective permission: Denied')).toBeTruthy();
    expect(screen.getByText('Source: Connector default')).toBeTruthy();
    expect(screen.getByText('Changes apply immediately after each action.')).toBeTruthy();
    expect(container.querySelector('.pc-action-panel')).toBeTruthy();
    expect(container.querySelector('.pc-permission-row')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Allow Search' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Deny Search' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Use default Search' })).toBeTruthy();
    expect(screen.queryByText(/Slice 6/u)).toBeNull();
    expect(document.body.textContent).not.toContain('token=secret');
    expect(document.body.textContent).not.toContain('unexpected-secret');
    expect(document.body.textContent).not.toContain('refresh-token-value');
    expect(document.body.textContent).not.toContain('provider_oauth');
    expect(document.body.textContent).not.toContain('authBoundary');
    expect(screen.queryByText('opaque-token')).toBeNull();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/connectors/swiggy/instamart/permissions',
        expect.objectContaining({ credentials: 'include' }),
      );
    });
  });

  it('calls allow deny and use default permission endpoints from permission controls', async () => {
    const fetchMock = vi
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
            connectionPersistenceAvailable: true,
            message: 'Tool permissions can be managed in this local demo.',
          }),
      })
      .mockResolvedValueOnce(mockPermissionConnectorDetailsResponse())
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            providerSlug: 'swiggy',
            mcpServerSlug: 'instamart',
            tools: [
              {
                toolId: '44444444-4444-4444-8444-444444444444',
                name: 'search',
                wireName: 'swiggy.search',
                displayName: 'Search',
                riskLevel: 'low',
                defaultPermission: 'ask_user',
                permission: 'deny',
                source: 'default_ask_user',
              },
            ],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            toolId: '44444444-4444-4444-8444-444444444444',
            permission: 'allow',
            source: 'explicit_allow',
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            toolId: '44444444-4444-4444-8444-444444444444',
            permission: 'deny',
            source: 'explicit_deny',
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            toolId: '44444444-4444-4444-8444-444444444444',
            permission: 'deny',
            source: 'default_ask_user',
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ConnectorActionView
        action="manage_permissions"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
        sessionToken="opaque-token"
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Allow Search' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/connectors/swiggy/instamart/permissions/44444444-4444-4444-8444-444444444444',
        expect.objectContaining({
          body: JSON.stringify({ permission: 'allow' }),
          method: 'PUT',
        }),
      );
    });
    expect(await screen.findByText('Effective permission: Allowed')).toBeTruthy();
    expect(screen.getByText('Source: Your setting')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Deny Search' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/connectors/swiggy/instamart/permissions/44444444-4444-4444-8444-444444444444',
        expect.objectContaining({
          body: JSON.stringify({ permission: 'deny' }),
          method: 'PUT',
        }),
      );
    });
    expect(await screen.findByText('Effective permission: Denied')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Use default Search' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/connectors/swiggy/instamart/permissions/44444444-4444-4444-8444-444444444444',
        expect.objectContaining({ method: 'DELETE' }),
      );
    });
    expect(await screen.findByText('Source: Connector default')).toBeTruthy();
  });

  it('directly completes no-auth connector connection from the dashboard without a deep-link session', async () => {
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
            connector: {
              providerSlug: 'local_test',
              providerDisplayName: 'Local Test Provider',
              mcpServerSlug: 'echo',
              mcpServerDisplayName: 'Local Echo MCP',
              description: null,
              categorySlug: 'local_testing',
              authBoundary: 'mcp_server',
              authType: 'none',
              transport: 'streamable_http',
            },
            tools: [],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({ connected: true, status: 'active', authBoundary: 'mcp_server' }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ConnectorActionView
        action="connect_connector"
        providerSlug="local_test"
        mcpServerSlug="echo"
      />,
    );

    expect(await screen.findByText('Connected')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalledWith(
      'http://localhost:4000/connector-deep-links/consume',
      expect.anything(),
    );
  });

  it('directly starts OAuth connector authorization from the dashboard without a deep-link session', async () => {
    const assign = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { assign },
    });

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
            connector: {
              providerSlug: 'swiggy',
              providerDisplayName: 'Swiggy',
              mcpServerSlug: 'instamart',
              mcpServerDisplayName: 'Instamart',
              description: null,
              categorySlug: 'quick_commerce',
              authBoundary: 'mcp_server',
              authType: 'oauth2',
              transport: 'streamable_http',
            },
            tools: [],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            authorizationUrl: 'https://auth.swiggy.example/oauth/authorize?state=safe',
            expiresAt: '2026-05-07T12:10:00.000Z',
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ConnectorActionView
        action="connect_connector"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
      />,
    );

    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith('https://auth.swiggy.example/oauth/authorize?state=safe');
    });
    expect(fetchMock).not.toHaveBeenCalledWith(
      'http://localhost:4000/connector-deep-links/consume',
      expect.anything(),
    );
  });

  it('directly loads connector permissions from the dashboard without a deep-link session', async () => {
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
      .mockResolvedValueOnce(mockPermissionConnectorDetailsResponse())
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            providerSlug: 'swiggy',
            mcpServerSlug: 'instamart',
            tools: [
              {
                toolId: '44444444-4444-4444-8444-444444444444',
                name: 'search',
                wireName: 'swiggy.search',
                displayName: 'Search',
                riskLevel: 'low',
                defaultPermission: 'ask_user',
                permission: 'deny',
                source: 'default_ask_user',
              },
            ],
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ConnectorActionView
        action="manage_permissions"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
      />,
    );

    expect(await screen.findByText('Permissions loaded')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Allow Search' })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalledWith(
      'http://localhost:4000/connector-deep-links/consume',
      expect.anything(),
    );
  });

  it('renders permission mutation server errors safely', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
      })
      .mockResolvedValueOnce(mockPermissionConnectorDetailsResponse())
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            providerSlug: 'swiggy',
            mcpServerSlug: 'instamart',
            tools: [
              {
                toolId: '44444444-4444-4444-8444-444444444444',
                name: 'search',
                wireName: 'swiggy.search',
                displayName: 'Search',
                riskLevel: 'low',
                defaultPermission: 'ask_user',
                permission: 'deny',
                source: 'default_ask_user',
              },
            ],
          }),
      })
      .mockResolvedValueOnce({
        ok: false,
        json: () =>
          Promise.resolve({
            message: 'database stack includes client_secret=raw-secret',
            stack: 'internal stack trace',
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ConnectorActionView
        action="manage_permissions"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Allow Search' }));

    expect(
      await screen.findByText('Pine Connect could not load this data. Please try again.'),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('client_secret=raw-secret');
    expect(document.body.textContent).not.toContain('internal stack trace');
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
