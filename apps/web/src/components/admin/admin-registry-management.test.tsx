import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminRegistryOverview } from './admin-registry-overview.js';

const originalFetch = globalThis.fetch;

interface MockFetchOptions {
  readonly canMutateRegistry: boolean;
  readonly providers?: readonly unknown[];
  readonly mcpServers?: readonly unknown[];
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

function mockFetch({ canMutateRegistry, providers = [], mcpServers = [] }: MockFetchOptions) {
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
  it('hides mutation controls when the admin cannot mutate the registry', async () => {
    mockFetch({ canMutateRegistry: false });

    render(<AdminRegistryOverview />);

    expect(await screen.findByText('Read-only')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /new provider/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /edit provider/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /new mcp server/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /edit mcp server/i })).toBeNull();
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
});
