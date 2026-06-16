import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AdminApiError,
  listAdminMcpEndpoints,
  listAdminMcpTools,
} from '../../lib/admin-api-client.js';
import { AdminRegistryOverview } from './admin-registry-overview.js';

const originalFetch = globalThis.fetch;

interface MockFetchOptions {
  readonly canMutateRegistry: boolean;
  readonly providers?: readonly unknown[];
  readonly mcpServers?: readonly unknown[];
  readonly endpoints?: readonly unknown[];
  readonly tools?: readonly unknown[];
  readonly endpointLoadFailure?: boolean;
  readonly toolLoadFailure?: boolean;
  readonly discoverFailure?: {
    readonly message: string;
    readonly token?: string;
  };
  readonly statusMutationFailure?: {
    readonly pathSuffix: string;
    readonly status: number;
    readonly message: string;
    readonly token?: string;
  };
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

function mockFetch({
  canMutateRegistry,
  providers = [],
  mcpServers = [],
  endpoints = [],
  tools = [],
  endpointLoadFailure = false,
  toolLoadFailure = false,
  discoverFailure,
  statusMutationFailure,
}: MockFetchOptions) {
  const calls: string[] = [];

  globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = getRequestUrl(input);
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url}`);

    if (url.endsWith('/admin/session')) {
      return Promise.resolve(
        Response.json({
          authenticated: true,
          user: {
            id: 'admin-user-id',
            email: 'admin@pineconnect.local',
            roles: canMutateRegistry ? ['pine_admin'] : ['pine_readonly_admin'],
          },
          adminAccess: {
            isAdmin: true,
            canReadRegistry: true,
            canMutateRegistry,
            canViewSecurity: true,
            role: canMutateRegistry ? 'pine_admin' : 'pine_readonly_admin',
          },
        }),
      );
    }

    if (url.endsWith('/admin/registry/summary')) {
      return Promise.resolve(
        Response.json({
          summary: {
            environment: 'local',
            providerCount: providers.length,
            mcpServerCount: mcpServers.length,
            endpointCount: 0,
            toolCount: 0,
            disabledObjectCount: 0,
          },
        }),
      );
    }

    if (url.endsWith('/admin/providers') && method === 'POST') {
      return Promise.resolve(
        Response.json(
          {
            provider: {
              id: 'provider-id',
              providerSlug: 'zomato',
              providerDisplayName: 'Zomato',
              description: 'Food delivery.',
              status: 'draft',
            },
          },
          { status: 201 },
        ),
      );
    }

    if (url.endsWith('/admin/providers/pinecommerce/status') && method === 'PATCH') {
      if (statusMutationFailure?.pathSuffix === '/admin/providers/pinecommerce/status') {
        return Promise.resolve(
          Response.json(
            {
              error: 'admin_registry_mutation_failed',
              message: statusMutationFailure.message,
              token: statusMutationFailure.token,
            },
            { status: statusMutationFailure.status },
          ),
        );
      }

      return Promise.resolve(
        Response.json({
          provider: {
            id: 'provider-id',
            providerSlug: 'pinecommerce',
            providerDisplayName: 'Pine Commerce',
            description: 'Commerce provider registry row.',
            status: 'disabled',
            previousStatus: 'active',
            newStatus: 'disabled',
          },
        }),
      );
    }

    if (url.endsWith('/admin/providers')) {
      return Promise.resolve(Response.json({ providers }));
    }

    if (url.endsWith('/admin/providers/pinecommerce/mcp-servers') && method === 'POST') {
      return Promise.resolve(
        Response.json(
          {
            mcpServer: {
              id: 'mcp-server-id',
              providerSlug: 'pinecommerce',
              mcpServerSlug: 'checkout',
              mcpServerDisplayName: 'Checkout MCP',
              description: 'Checkout tools.',
              categorySlug: 'commerce_ops',
              authBoundary: 'provider',
              status: 'draft',
              endpointCount: 0,
              activeEndpointCount: 0,
              toolCount: 0,
              highRiskToolCount: 0,
              restrictedToolCount: 0,
            },
          },
          { status: 201 },
        ),
      );
    }

    if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
      return Promise.resolve(Response.json({ mcpServers }));
    }

    if (
      url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/status') &&
      method === 'PATCH'
    ) {
      return Promise.resolve(
        Response.json({
          mcpServer: {
            id: 'mcp-server-id',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'checkout',
            mcpServerDisplayName: 'Checkout MCP',
            description: 'Checkout tools.',
            categorySlug: 'commerce_ops',
            authBoundary: 'mcp_server',
            status: 'disabled',
            previousStatus: 'active',
            newStatus: 'disabled',
          },
        }),
      );
    }

    if (
      url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints') &&
      method === 'POST'
    ) {
      return Promise.resolve(
        Response.json(
          {
            endpoint: {
              id: 'endpoint-id',
              providerSlug: 'pinecommerce',
              mcpServerSlug: 'checkout',
              environment: 'dev',
              endpointHost: 'checkout.dev.pinecommerce.example',
              endpointPath: '/mcp',
              transport: 'streamable_http',
              authType: 'oauth2',
              hasAuthConfigRef: true,
              status: 'draft',
            },
          },
          { status: 201 },
        ),
      );
    }

    if (
      url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints/dev/status') &&
      method === 'PATCH'
    ) {
      return Promise.resolve(
        Response.json({
          endpoint: {
            id: 'endpoint-id',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'checkout',
            environment: 'dev',
            endpointHost: 'checkout.dev.pinecommerce.example',
            endpointPath: '/mcp',
            transport: 'streamable_http',
            authType: 'oauth2',
            hasAuthConfigRef: true,
            status: 'disabled',
            previousStatus: 'active',
            newStatus: 'disabled',
          },
        }),
      );
    }

    if (
      url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints/dev') &&
      method === 'PATCH'
    ) {
      return Promise.resolve(
        Response.json({
          endpoint: {
            id: 'endpoint-id',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'checkout',
            environment: 'dev',
            endpointHost: 'checkout.dev.pinecommerce.example',
            endpointPath: '/mcp/v2',
            transport: 'sse',
            authType: 'oauth2',
            hasAuthConfigRef: true,
            status: 'active',
          },
        }),
      );
    }

    if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints')) {
      if (endpointLoadFailure) {
        return Promise.resolve(
          Response.json(
            {
              error: 'provider_http_error',
              message: 'Endpoint details could not load raw-token.',
            },
            { status: 503 },
          ),
        );
      }

      return Promise.resolve(Response.json({ endpoints }));
    }

    if (
      url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/tools/discover') &&
      method === 'POST'
    ) {
      if (discoverFailure !== undefined) {
        return Promise.resolve(
          Response.json(
            {
              error: 'provider_auth_required_for_discovery',
              message: discoverFailure.message,
              token: discoverFailure.token,
            },
            { status: 424 },
          ),
        );
      }

      return Promise.resolve(Response.json({ tools }));
    }

    if (url.endsWith('/admin/tools/tool-checkout-create/status') && method === 'PATCH') {
      return Promise.resolve(
        Response.json({
          tool: {
            id: 'tool-checkout-create',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'checkout',
            wireName: 'create_checkout',
            displayName: 'Create checkout',
            riskLevel: 'medium',
            defaultPermission: 'ask_user',
            defaultVisibility: 'hidden',
            status: 'active',
            previousStatus: 'draft',
            newStatus: 'active',
          },
        }),
      );
    }

    if (url.endsWith('/admin/tools/tool-checkout-create') && method === 'PATCH') {
      return Promise.resolve(
        Response.json({
          tool: {
            ...(tools[0] as Record<string, unknown>),
            displayName: 'Create Checkout Session',
            description: 'Creates a reviewed checkout session.',
            riskLevel: 'high',
            defaultPermission: 'deny',
            defaultVisibility: 'visible',
            status: 'active',
          },
        }),
      );
    }

    if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/tools')) {
      if (toolLoadFailure) {
        return Promise.resolve(
          Response.json(
            {
              error: 'provider_http_error',
              message: 'Tool details could not load raw-secret.',
            },
            { status: 503 },
          ),
        );
      }

      return Promise.resolve(Response.json({ tools }));
    }

    if (url.includes('/endpoints')) {
      return Promise.resolve(Response.json({ endpoints: [] }));
    }

    if (url.includes('/tools')) {
      return Promise.resolve(Response.json({ tools: [] }));
    }

    return Promise.resolve(Response.json({ mcpServers: [] }));
  });

  return calls;
}

function getRequestUrl(input: RequestInfo | URL): string {
  if (input instanceof URL) return input.toString();
  if (typeof input === 'string') return input;
  return input.url;
}

describe('AdminRegistryOverview management controls', () => {
  const pineCommerceProvider = {
    providerSlug: 'pinecommerce',
    providerDisplayName: 'Pine Commerce',
    description: 'Commerce provider registry row.',
    status: 'active',
    mcpServerCount: 1,
    activeMcpServerCount: 1,
    toolCount: 0,
    endpointEnvironmentCount: 1,
  };

  const checkoutServer = {
    providerSlug: 'pinecommerce',
    mcpServerSlug: 'checkout',
    mcpServerDisplayName: 'Checkout MCP',
    description: 'Checkout tools.',
    categorySlug: 'commerce_ops',
    authBoundary: 'mcp_server',
    status: 'active',
    endpointCount: 1,
    activeEndpointCount: 1,
    toolCount: 0,
    highRiskToolCount: 0,
    restrictedToolCount: 0,
  };

  const devEndpoint = {
    id: 'endpoint-id',
    providerSlug: 'pinecommerce',
    mcpServerSlug: 'checkout',
    environment: 'dev',
    endpointHost: 'checkout.dev.pinecommerce.example',
    endpointPath: '/mcp',
    transport: 'streamable_http',
    authType: 'oauth2',
    hasAuthConfigRef: true,
    status: 'active',
  };

  const checkoutTool = {
    id: 'tool-checkout-create',
    providerSlug: 'pinecommerce',
    mcpServerSlug: 'checkout',
    name: 'create_checkout',
    wireName: 'checkout.create',
    displayName: 'Create checkout',
    description: 'Creates a checkout session.',
    inputSchema: {
      type: 'object',
      properties: {
        amount: { type: 'number' },
        currency: { type: 'string' },
      },
    },
    outputSchema: {
      type: 'object',
      properties: {
        checkoutId: { type: 'string' },
      },
    },
    requiredScopes: ['checkout:write'],
    riskLevel: 'medium',
    defaultPermission: 'ask_user',
    defaultVisibility: 'hidden',
    status: 'draft',
    discoveredAt: '2026-05-10T08:00:00.000Z',
  };

  it('hides mutation controls when the admin cannot mutate the registry', async () => {
    mockFetch({ canMutateRegistry: false });

    render(<AdminRegistryOverview />);

    expect(await screen.findByText('Read-only')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /new provider/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /edit provider/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /new mcp server/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /edit mcp server/i })).toBeNull();
  });

  it('shows safe endpoint rows to read-only admins without endpoint mutation buttons', async () => {
    mockFetch({
      canMutateRegistry: false,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpoints: [devEndpoint],
    });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /checkout mcp/i }));
    expect(await screen.findByText('checkout.dev.pinecommerce.example')).toBeTruthy();
    expect(screen.getByText('/mcp')).toBeTruthy();
    expect(screen.getByText('dev')).toBeTruthy();
    expect(screen.getByText('streamable_http')).toBeTruthy();
    expect(screen.getByText('oauth2')).toBeTruthy();
    expect(screen.getByText('auth config')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /new endpoint/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /edit endpoint/i })).toBeNull();
  });

  it('calls the tools endpoint while loading registry data', async () => {
    const calls = mockFetch({
      canMutateRegistry: false,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpoints: [devEndpoint],
      tools: [checkoutTool],
    });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /checkout mcp/i }));
    expect(await screen.findByText('Create checkout')).toBeTruthy();
    expect(calls).toContain(
      'GET http://localhost:4000/admin/providers/pinecommerce/mcp-servers/checkout/tools',
    );
  });

  it('shows safe partial load errors instead of silently hiding endpoint and tool data', async () => {
    mockFetch({
      canMutateRegistry: false,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpointLoadFailure: true,
      toolLoadFailure: true,
    });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /checkout mcp/i }));
    expect(
      await screen.findByText('Pine Connect could not load endpoint data for this MCP server.'),
    ).toBeTruthy();
    expect(
      screen.getByText('Pine Connect could not load tool data for this MCP server.'),
    ).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/raw-token|raw-secret|provider_http_error/iu);
  });

  it('shows safe tool metadata to read-only admins without discovery or edit controls', async () => {
    mockFetch({
      canMutateRegistry: false,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpoints: [devEndpoint],
      tools: [checkoutTool],
    });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /checkout mcp/i }));
    expect(await screen.findByText('Create checkout')).toBeTruthy();
    expect(screen.getByText('create_checkout')).toBeTruthy();
    expect(screen.getByText('checkout.create')).toBeTruthy();
    expect(screen.getByText('medium risk')).toBeTruthy();
    expect(screen.getByText('ask user')).toBeTruthy();
    expect(screen.getByText('hidden')).toBeTruthy();
    expect(screen.getByText('draft')).toBeTruthy();
    expect(screen.getByText(/Discovered May 10, 2026/i)).toBeTruthy();
    expect(screen.getByText('2 input fields')).toBeTruthy();
    expect(screen.getByText('1 output field')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /sync tools/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /edit tool/i })).toBeNull();
    expect(screen.queryByLabelText(/provider status/i)).toBeNull();
    expect(screen.queryByLabelText(/MCP server status/i)).toBeNull();
    expect(screen.queryByLabelText(/endpoint status/i)).toBeNull();
    expect(screen.queryByLabelText(/tool status/i)).toBeNull();
  });

  it('shows compact status controls to pine_admin for provider, server, endpoint, and tool rows', async () => {
    mockFetch({
      canMutateRegistry: true,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpoints: [devEndpoint],
      tools: [checkoutTool],
    });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /checkout mcp/i }));
    expect(await screen.findByLabelText(/^Status$/i)).toBeTruthy();
    expect(screen.getByLabelText(/Status: Checkout MCP/i)).toBeTruthy();
    expect(screen.getByLabelText(/endpoint status for dev/i)).toBeTruthy();
    expect(screen.getByLabelText(/tool status for Create checkout/i)).toBeTruthy();
  });

  it('updates each registry object through status-only routes and refreshes registry data', async () => {
    const calls = mockFetch({
      canMutateRegistry: true,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpoints: [devEndpoint],
      tools: [checkoutTool],
    });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /checkout mcp/i }));
    fireEvent.change(await screen.findByLabelText(/^Status$/i), {
      target: { value: 'disabled' },
    });
    await waitFor(() => {
      expect(calls).toContain('PATCH http://localhost:4000/admin/providers/pinecommerce/status');
      expect(
        calls.filter((call) => call === 'GET http://localhost:4000/admin/registry/summary'),
      ).toHaveLength(2);
    });

    fireEvent.change(screen.getByLabelText(/Status: Checkout MCP/i), {
      target: { value: 'disabled' },
    });
    await waitFor(() => {
      expect(calls).toContain(
        'PATCH http://localhost:4000/admin/providers/pinecommerce/mcp-servers/checkout/status',
      );
      expect(
        calls.filter((call) => call === 'GET http://localhost:4000/admin/registry/summary'),
      ).toHaveLength(3);
    });

    fireEvent.change(screen.getByLabelText(/endpoint status for dev/i), {
      target: { value: 'disabled' },
    });
    await waitFor(() => {
      expect(calls).toContain(
        'PATCH http://localhost:4000/admin/providers/pinecommerce/mcp-servers/checkout/endpoints/dev/status',
      );
      expect(
        calls.filter((call) => call === 'GET http://localhost:4000/admin/registry/summary'),
      ).toHaveLength(4);
    });

    fireEvent.change(screen.getByLabelText(/tool status for Create checkout/i), {
      target: { value: 'active' },
    });
    await waitFor(() => {
      expect(calls).toContain(
        'PATCH http://localhost:4000/admin/tools/tool-checkout-create/status',
      );
      expect(
        calls.filter((call) => call === 'GET http://localhost:4000/admin/registry/summary'),
      ).toHaveLength(5);
    });
  });

  it.each([
    'Pine Connect could not validate that registry mutation request.',
    'Pine Connect could not find that MCP endpoint.',
    'Your Pine Connect account cannot mutate admin registry objects.',
  ])('renders safe status mutation failure "%s" without raw response details', async (message) => {
    mockFetch({
      canMutateRegistry: true,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpoints: [devEndpoint],
      tools: [checkoutTool],
      statusMutationFailure: {
        pathSuffix: '/admin/providers/pinecommerce/status',
        status: 400,
        message,
        token: 'raw-provider-token',
      },
    });

    render(<AdminRegistryOverview />);

    fireEvent.change(await screen.findByLabelText(/^Status$/i), {
      target: { value: 'disabled' },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(document.body.textContent).not.toContain('raw-provider-token');
  });

  it('lets pine_admin trigger tool discovery and refreshes registry data', async () => {
    const calls = mockFetch({
      canMutateRegistry: true,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpoints: [devEndpoint],
      tools: [checkoutTool],
    });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /checkout mcp/i }));
    fireEvent.click(await screen.findByRole('button', { name: /sync tools/i }));

    await waitFor(() => {
      expect(calls).toContain(
        'POST http://localhost:4000/admin/providers/pinecommerce/mcp-servers/checkout/tools/discover',
      );
      expect(
        calls.filter(
          (call) =>
            call ===
            'GET http://localhost:4000/admin/providers/pinecommerce/mcp-servers/checkout/tools',
        ).length,
      ).toBeGreaterThanOrEqual(2);
    });
  });

  it('renders safe discovery failures without raw provider details', async () => {
    mockFetch({
      canMutateRegistry: true,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpoints: [devEndpoint],
      tools: [checkoutTool],
      discoverFailure: {
        message: 'Provider MCP tool discovery failed.',
        token: 'raw-provider-token',
      },
    });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /checkout mcp/i }));
    fireEvent.click(await screen.findByRole('button', { name: /sync tools/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Provider MCP tool discovery failed.',
    );
    expect(document.body.textContent).not.toContain('raw-provider-token');
  });

  it('lets pine_admin edit reviewed tool metadata through the tool mutation route', async () => {
    const calls = mockFetch({
      canMutateRegistry: true,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpoints: [devEndpoint],
      tools: [checkoutTool],
    });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /checkout mcp/i }));
    fireEvent.click(await screen.findByRole('button', { name: /edit tool/i }));
    fireEvent.change(screen.getByLabelText(/tool display name/i), {
      target: { value: 'Create Checkout Session' },
    });
    fireEvent.change(screen.getByLabelText(/tool description/i), {
      target: { value: 'Creates a reviewed checkout session.' },
    });
    fireEvent.change(screen.getByLabelText(/risk level/i), { target: { value: 'high' } });
    fireEvent.change(screen.getByLabelText(/default permission/i), {
      target: { value: 'deny' },
    });
    fireEvent.change(screen.getByLabelText(/default visibility/i), {
      target: { value: 'visible' },
    });
    fireEvent.change(screen.getByLabelText(/^tool status$/i), { target: { value: 'active' } });
    fireEvent.click(screen.getByRole('button', { name: /update tool/i }));

    await waitFor(() => {
      expect(calls).toContain('PATCH http://localhost:4000/admin/tools/tool-checkout-create');
    });

    const patchCall = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.find((call) => {
      const input = call[0] as RequestInfo | URL;
      const init = call[1] as RequestInit | undefined;
      return (
        getRequestUrl(input) === 'http://localhost:4000/admin/tools/tool-checkout-create' &&
        init?.method === 'PATCH'
      );
    });
    const patchBody = (patchCall?.[1] as RequestInit | undefined)?.body;
    expect(typeof patchBody).toBe('string');
    expect(JSON.parse(patchBody as string)).toEqual({
      displayName: 'Create Checkout Session',
      description: 'Creates a reviewed checkout session.',
      riskLevel: 'high',
      defaultPermission: 'deny',
      defaultVisibility: 'visible',
      status: 'active',
    });
  });

  it('lets pine_admin create a provider through the admin mutation endpoint', async () => {
    const calls = mockFetch({ canMutateRegistry: true });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /new provider/i }));
    fireEvent.change(screen.getByLabelText(/provider slug/i), { target: { value: 'zomato' } });
    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Zomato' } });
    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: 'Food delivery.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create provider/i }));

    await waitFor(() => {
      expect(calls).toContain('POST http://localhost:4000/admin/providers');
    });
  });

  it('creates an MCP server under a provider and refreshes registry data', async () => {
    const calls = mockFetch({
      canMutateRegistry: true,
      providers: [
        {
          providerSlug: 'pinecommerce',
          providerDisplayName: 'Pine Commerce',
          description: 'Commerce provider registry row.',
          status: 'active',
          mcpServerCount: 0,
          activeMcpServerCount: 0,
          toolCount: 0,
          endpointEnvironmentCount: 0,
        },
      ],
      mcpServers: [],
    });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /add server/i }));
    fireEvent.change(screen.getByLabelText(/mcp server slug/i), {
      target: { value: 'checkout' },
    });
    fireEvent.change(screen.getByLabelText(/mcp server display name/i), {
      target: { value: 'Checkout MCP' },
    });
    fireEvent.change(screen.getByLabelText(/mcp server description/i), {
      target: { value: 'Checkout tools.' },
    });
    fireEvent.change(screen.getByLabelText(/category slug/i), {
      target: { value: 'commerce_ops' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create mcp server/i }));

    await waitFor(() => {
      expect(calls).toContain(
        'POST http://localhost:4000/admin/providers/pinecommerce/mcp-servers',
      );
      expect(
        calls.filter((call) => call === 'GET http://localhost:4000/admin/registry/summary'),
      ).toHaveLength(2);
      expect(
        calls.filter((call) => call === 'GET http://localhost:4000/admin/providers'),
      ).toHaveLength(2);
      expect(
        calls.filter(
          (call) => call === 'GET http://localhost:4000/admin/providers/pinecommerce/mcp-servers',
        ),
      ).toHaveLength(2);
    });
  });

  it('lets pine_admin create an endpoint through the admin endpoint mutation route', async () => {
    const calls = mockFetch({
      canMutateRegistry: true,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpoints: [],
    });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /checkout mcp/i }));
    fireEvent.click(await screen.findByRole('button', { name: /new endpoint/i }));
    fireEvent.change(screen.getByLabelText(/endpoint url/i), {
      target: { value: 'https://checkout.dev.pinecommerce.example/mcp?secret=write-only' },
    });
    fireEvent.change(screen.getByLabelText(/auth config ref/i), {
      target: { value: 'kms://pinecommerce/checkout/dev' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create endpoint/i }));

    await waitFor(() => {
      expect(calls).toContain(
        'POST http://localhost:4000/admin/providers/pinecommerce/mcp-servers/checkout/endpoints',
      );
    });
  });

  it('edits an endpoint through the environment-scoped endpoint mutation route', async () => {
    const calls = mockFetch({
      canMutateRegistry: true,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpoints: [devEndpoint],
    });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /checkout mcp/i }));
    fireEvent.click(await screen.findByRole('button', { name: /edit endpoint/i }));
    fireEvent.change(screen.getByLabelText(/endpoint url/i), {
      target: { value: 'https://checkout.dev.pinecommerce.example/mcp/v2' },
    });
    fireEvent.change(screen.getByLabelText(/transport/i), { target: { value: 'sse' } });
    fireEvent.click(screen.getByRole('button', { name: /update endpoint/i }));

    await waitFor(() => {
      expect(calls).toContain(
        'PATCH http://localhost:4000/admin/providers/pinecommerce/mcp-servers/checkout/endpoints/dev',
      );
    });
  });

  it('scrolls the active mutation form into view when opening nested edit controls', async () => {
    const scrollIntoView = vi.fn();
    const originalScrollIntoView = Reflect.get(Element.prototype, 'scrollIntoView');
    Element.prototype.scrollIntoView = scrollIntoView;
    mockFetch({
      canMutateRegistry: true,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpoints: [devEndpoint],
    });

    try {
      render(<AdminRegistryOverview activeSection="mcp-servers" />);

      fireEvent.click(await screen.findByRole('button', { name: /checkout mcp/i }));
      fireEvent.click(await screen.findByRole('button', { name: /edit endpoint/i }));

      await waitFor(() => {
        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
      });
    } finally {
      Element.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

  it('rejects unsafe endpoint URL and auth config fields in endpoint responses', async () => {
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(
        Response.json({
          endpoints: [
            {
              ...devEndpoint,
              endpointUrl: 'https://checkout.dev.pinecommerce.example/mcp?token=secret',
              authConfigRef: 'kms://secret/ref',
            },
          ],
        }),
      ),
    );

    await expect(listAdminMcpEndpoints('pinecommerce', 'checkout')).rejects.toBeInstanceOf(
      AdminApiError,
    );
  });

  it('rejects unsafe tool response fields and token-like schema values', async () => {
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(
        Response.json({
          tools: [
            {
              ...checkoutTool,
              endpointUrl: 'https://checkout.dev.pinecommerce.example/mcp?token=secret',
              inputSchema: {
                type: 'object',
                properties: {
                  apiKey: {
                    type: 'string',
                    default: 'FAKE_STRIPE_TEST_KEY_raw_provider_secret',
                  },
                },
              },
            },
          ],
        }),
      ),
    );

    await expect(listAdminMcpTools('pinecommerce', 'checkout')).rejects.toBeInstanceOf(
      AdminApiError,
    );
  });

  it('does not render token-like schema values from malformed tool responses', async () => {
    mockFetch({
      canMutateRegistry: false,
      providers: [pineCommerceProvider],
      mcpServers: [checkoutServer],
      endpoints: [devEndpoint],
      tools: [
        {
          ...checkoutTool,
          inputSchema: {
            type: 'object',
            properties: {
              authorization: {
                type: 'string',
                example: 'Bearer raw-provider-token',
              },
            },
          },
        },
      ],
    });

    render(<AdminRegistryOverview />);

    fireEvent.click(await screen.findByRole('button', { name: /checkout mcp/i }));
    expect(document.body.textContent).not.toContain('Bearer raw-provider-token');
    expect(document.body.textContent).not.toContain('authorization');
    expect(
      await screen.findByText('Pine Connect could not load tool data for this MCP server.'),
    ).toBeTruthy();
  });
});
