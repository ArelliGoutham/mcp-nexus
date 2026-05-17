import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { flushSync } from 'react-dom';
import { useState } from 'react';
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

type Deferred<T> = {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (reason?: unknown) => void;
};

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });

  return { promise, resolve, reject };
}

function mockJsonResponse(body: unknown) {
  return {
    ok: true,
    json: () => Promise.resolve(body),
  };
}

function connectorDetailsResponse(input: {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly authType: string;
}) {
  return {
    connector: {
      providerSlug: input.providerSlug,
      providerDisplayName: input.providerDisplayName,
      mcpServerSlug: input.mcpServerSlug,
      mcpServerDisplayName: input.mcpServerDisplayName,
      description: null,
      categorySlug: 'quick_commerce',
      authBoundary: input.authType === 'oauth2' ? 'provider_oauth' : 'mcp_server',
      authType: input.authType,
      transport: 'streamable_http',
    },
    tools: [],
  };
}

function parseMockRequestBody(init: RequestInit | undefined): Record<string, string> {
  if (typeof init?.body !== 'string') {
    throw new Error('Expected mocked request body to be serialized JSON');
  }

  return JSON.parse(init.body) as Record<string, string>;
}

describe('ConnectorActionView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders an AI-client connector approval review before OAuth redirect', async () => {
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
            mcpServerSlug: 'food',
            connectionPersistenceAvailable: true,
            message: 'ok',
            clientName: 'ChatGPT',
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            connector: {
              providerSlug: 'swiggy',
              providerDisplayName: 'Swiggy',
              mcpServerSlug: 'food',
              mcpServerDisplayName: 'Food MCP',
              description: 'Order groceries and restaurant food.',
              categorySlug: 'quick_commerce',
              authBoundary: 'provider_oauth',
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
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ConnectorActionView
        action="connect_connector"
        providerSlug="swiggy"
        mcpServerSlug="food"
        sessionToken="opaque-token"
      />,
    );

    expect(
      await screen.findByRole('heading', { name: /Approve connector access/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/This AI client is asking to connect/i)).toBeInTheDocument();
    expect(screen.getByText(/ChatGPT/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Food MCP/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Swiggy/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Requested action/i)).toBeInTheDocument();
    expect(screen.getByText(/Connect connector/i)).toBeInTheDocument();
    expect(screen.getByText(/Read tool list and metadata/i)).toBeInTheDocument();
    expect(screen.getByText(/Call approved tools/i)).toBeInTheDocument();
    expect(screen.getByText(/High-risk actions require confirmation/i)).toBeInTheDocument();
    expect(screen.getByText(/Provider login required/i)).toBeInTheDocument();
    expect(screen.getByText(/leaving MCP Nexus to authorize with Swiggy/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to connector/i })).toHaveAttribute(
      'href',
      '/connectors/swiggy/food',
    );
    expect(document.body.textContent).not.toContain('provider_oauth');
    expect(document.body.textContent).not.toContain('opaque-state');
    expect(document.body.textContent).not.toContain('opaque-token');
    expect(assign).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Continue to provider' }));

    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith(
        'https://auth.swiggy.example/oauth/authorize?state=opaque-state',
      );
    });
  });

  it('shows restart guidance when the connector action link is missing or invalid', async () => {
    const sessionToken = 'expired-token';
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
            valid: false,
            error: 'deep_link_unavailable',
            message:
              'Start the connector action again from your AI client or Pine Connect dashboard.',
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ConnectorActionView
        action="connect_connector"
        providerSlug="swiggy"
        mcpServerSlug="food"
        sessionToken={sessionToken}
      />,
    );

    expect(await screen.findByText(/Start the connector action again/i)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(sessionToken);
  });

  it('does not show or act on stale connector details after route and session changes', async () => {
    const oldDetails = createDeferred<unknown>();
    const newDetails = createDeferred<unknown>();
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === 'http://localhost:4000/auth/session') {
        return Promise.resolve(
          mockJsonResponse({ authenticated: true, user: { roles: ['end_user'] } }),
        );
      }

      if (url === 'http://localhost:4000/connector-deep-links/consume') {
        const body = parseMockRequestBody(init);

        return Promise.resolve(
          mockJsonResponse({
            valid: true,
            action: body.action,
            providerSlug: body.providerSlug,
            mcpServerSlug: body.mcpServerSlug,
            message: 'ok',
          }),
        );
      }

      if (url === 'http://localhost:4000/connectors/swiggy/instamart') {
        return oldDetails.promise;
      }

      if (url === 'http://localhost:4000/connectors/pinecommerce/grocery') {
        return newDetails.promise;
      }

      if (url === 'http://localhost:4000/connectors/pinecommerce/grocery/connection/local-complete') {
        return Promise.resolve(
          mockJsonResponse({ connected: true, status: 'active', authBoundary: 'mcp_server' }),
        );
      }

      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const { rerender } = render(
      <ConnectorActionView
        action="connect_connector"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
        sessionToken="old-token"
      />,
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/connectors/swiggy/instamart',
        expect.objectContaining({ credentials: 'include' }),
      );
    });

    rerender(
      <ConnectorActionView
        action="connect_connector"
        providerSlug="pinecommerce"
        mcpServerSlug="grocery"
        sessionToken="new-token"
      />,
    );

    oldDetails.resolve(
      mockJsonResponse(
        connectorDetailsResponse({
          providerSlug: 'swiggy',
          providerDisplayName: 'Swiggy',
          mcpServerSlug: 'instamart',
          mcpServerDisplayName: 'Instamart',
          authType: 'oauth2',
        }),
      ),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/connectors/pinecommerce/grocery',
        expect.objectContaining({ credentials: 'include' }),
      );
    });
    expect(screen.queryByText('Swiggy')).toBeNull();
    expect(screen.queryByText('Instamart')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Continue to provider' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Complete connection' })).toBeNull();

    newDetails.resolve(
      mockJsonResponse(
        connectorDetailsResponse({
          providerSlug: 'pinecommerce',
          providerDisplayName: 'Pinecommerce',
          mcpServerSlug: 'grocery',
          mcpServerDisplayName: 'Grocery MCP',
          authType: 'none',
        }),
      ),
    );

    expect(await screen.findByText('Ready for review')).toBeTruthy();
    expect(screen.getAllByText('Pinecommerce').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Grocery MCP').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Complete connection' }));

    expect(await screen.findByText('Connected')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:4000/connectors/pinecommerce/grocery/connection/local-complete',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      'http://localhost:4000/connectors/swiggy/instamart/connection/oauth/start',
      expect.anything(),
    );
  });

  it('ignores a stale provider OAuth response that resolves before the rerendered effect runs', async () => {
    const assign = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { assign },
    });

    const oldOAuth = createDeferred<unknown>();
    let resolveOldOAuthDuringNewRouteRender = false;
    let oldOAuthResolved = false;
    let switchConnectorRoute!: () => void;
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === 'http://localhost:4000/auth/session') {
        return Promise.resolve(
          mockJsonResponse({ authenticated: true, user: { roles: ['end_user'] } }),
        );
      }

      if (url === 'http://localhost:4000/connector-deep-links/consume') {
        const body = parseMockRequestBody(init);

        return Promise.resolve(
          mockJsonResponse({
            valid: true,
            action: body.action,
            providerSlug: body.providerSlug,
            mcpServerSlug: body.mcpServerSlug,
            message: 'ok',
          }),
        );
      }

      if (url === 'http://localhost:4000/connectors/swiggy/instamart') {
        return Promise.resolve(
          mockJsonResponse(
            connectorDetailsResponse({
              providerSlug: 'swiggy',
              providerDisplayName: 'Swiggy',
              mcpServerSlug: 'instamart',
              mcpServerDisplayName: 'Instamart',
              authType: 'oauth2',
            }),
          ),
        );
      }

      if (url === 'http://localhost:4000/connectors/swiggy/instamart/connection/oauth/start') {
        return oldOAuth.promise;
      }

      if (url === 'http://localhost:4000/connectors/pinecommerce/grocery') {
        return Promise.resolve(
          mockJsonResponse(
            connectorDetailsResponse({
              providerSlug: 'pinecommerce',
              providerDisplayName: 'Pinecommerce',
              mcpServerSlug: 'grocery',
              mcpServerDisplayName: 'Grocery MCP',
              authType: 'none',
            }),
          ),
        );
      }

      if (url === 'http://localhost:4000/connectors/pinecommerce/grocery/connection/local-complete') {
        return Promise.resolve(
          mockJsonResponse({ connected: true, status: 'active', authBoundary: 'mcp_server' }),
        );
      }

      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    function ConnectorRouteHarness() {
      const [route, setRoute] = useState({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        sessionToken: 'old-token',
      });
      switchConnectorRoute = () =>
        setRoute({
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'grocery',
          sessionToken: 'new-token',
        });

      if (
        resolveOldOAuthDuringNewRouteRender &&
        !oldOAuthResolved &&
        route.providerSlug === 'pinecommerce'
      ) {
        oldOAuthResolved = true;
        oldOAuth.resolve(
          mockJsonResponse({
            authorizationUrl: 'https://auth.swiggy.example/oauth/authorize?state=stale',
            expiresAt: '2026-05-09T12:00:00.000Z',
          }),
        );
      }

      return (
        <ConnectorActionView
          action="connect_connector"
          providerSlug={route.providerSlug}
          mcpServerSlug={route.mcpServerSlug}
          sessionToken={route.sessionToken}
        />
      );
    }

    render(<ConnectorRouteHarness />);

    fireEvent.click(await screen.findByRole('button', { name: 'Continue to provider' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/connectors/swiggy/instamart/connection/oauth/start',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    resolveOldOAuthDuringNewRouteRender = true;
    flushSync(() => {
      switchConnectorRoute();
    });

    expect(await screen.findByRole('button', { name: 'Complete connection' })).toBeTruthy();
    expect(assign).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Complete connection' }));
    expect(await screen.findByText('Connected')).toBeTruthy();
    expect(assign).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:4000/connectors/pinecommerce/grocery/connection/local-complete',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('completes local connection after approval of a valid connect deep link without rendering secrets', async () => {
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

    expect(await screen.findByText('Ready for review')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Complete connection' })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalledWith(
      'http://localhost:4000/connectors/swiggy/instamart/connection/local-complete',
      expect.anything(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Complete connection' }));

    expect(await screen.findByText('Connected')).toBeTruthy();
    expect(screen.queryByText(/Slice 6/u)).toBeNull();
    expect(document.body.textContent).not.toContain('token=secret');
    expect(document.body.textContent).not.toContain('encrypted-token-value');
    expect(screen.queryByText('opaque-token')).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:4000/connectors/swiggy/instamart/connection/local-complete',
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('starts provider OAuth after approval of a valid oauth2 connect deep link without rendering secrets', async () => {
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

    expect(await screen.findByText('Ready for review')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue to provider' })).toBeTruthy();
    expect(assign).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Continue to provider' }));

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

  it('directly reviews and completes no-auth connector connection from the dashboard without a deep-link session', async () => {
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

    expect(await screen.findByText('Ready for review')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Approve connector access/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Complete connection' })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalledWith(
      'http://localhost:4000/connectors/local_test/echo/connection/local-complete',
      expect.anything(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Complete connection' }));

    expect(await screen.findByText('Connected')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalledWith(
      'http://localhost:4000/connector-deep-links/consume',
      expect.anything(),
    );
  });

  it('directly reviews and starts OAuth connector authorization from the dashboard without a deep-link session', async () => {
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

    expect(await screen.findByText('Ready for review')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue to provider' })).toBeTruthy();
    expect(assign).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Continue to provider' }));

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
