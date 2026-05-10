import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminApiError, listAdminMcpEndpoints } from '../../lib/admin-api-client.js';
import { AdminRegistryOverview } from './admin-registry-overview.js';

const originalFetch = globalThis.fetch;

interface MockFetchOptions {
  readonly canMutateRegistry: boolean;
  readonly providers?: readonly unknown[];
  readonly mcpServers?: readonly unknown[];
  readonly endpoints?: readonly unknown[];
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
}: MockFetchOptions) {
  const calls: string[] = [];

  globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = getRequestUrl(input);
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url}`);

    if (url.endsWith('/admin/session')) {
      return Promise.resolve(Response.json({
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
      }));
    }

    if (url.endsWith('/admin/registry/summary')) {
      return Promise.resolve(Response.json({
        summary: {
          environment: 'local',
          providerCount: providers.length,
          mcpServerCount: mcpServers.length,
          endpointCount: 0,
          toolCount: 0,
          disabledObjectCount: 0,
        },
      }));
    }

    if (url.endsWith('/admin/providers') && method === 'POST') {
      return Promise.resolve(Response.json(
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
      ));
    }

    if (url.endsWith('/admin/providers')) {
      return Promise.resolve(Response.json({ providers }));
    }

    if (url.endsWith('/admin/providers/pinecommerce/mcp-servers') && method === 'POST') {
      return Promise.resolve(Response.json(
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
      ));
    }

    if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
      return Promise.resolve(Response.json({ mcpServers }));
    }

    if (
      url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints') &&
      method === 'POST'
    ) {
      return Promise.resolve(Response.json(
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
      ));
    }

    if (
      url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints/dev') &&
      method === 'PATCH'
    ) {
      return Promise.resolve(Response.json({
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
      }));
    }

    if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints')) {
      return Promise.resolve(Response.json({ endpoints }));
    }

    if (url.includes('/endpoints')) {
      return Promise.resolve(Response.json({ endpoints: [] }));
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

    expect(await screen.findByText('checkout.dev.pinecommerce.example')).toBeTruthy();
    expect(screen.getByText('/mcp')).toBeTruthy();
    expect(screen.getByText('dev')).toBeTruthy();
    expect(screen.getByText('streamable_http')).toBeTruthy();
    expect(screen.getByText('oauth2')).toBeTruthy();
    expect(screen.getByText('auth config')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /new endpoint/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /edit endpoint/i })).toBeNull();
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

    fireEvent.click(await screen.findByRole('button', { name: /new mcp server/i }));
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

  it('rejects unsafe endpoint URL and auth config fields in endpoint responses', async () => {
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(Response.json({
        endpoints: [
          {
            ...devEndpoint,
            endpointUrl: 'https://checkout.dev.pinecommerce.example/mcp?token=secret',
            authConfigRef: 'kms://secret/ref',
          },
        ],
      })),
    );

    await expect(listAdminMcpEndpoints('pinecommerce', 'checkout')).rejects.toBeInstanceOf(
      AdminApiError,
    );
  });
});
