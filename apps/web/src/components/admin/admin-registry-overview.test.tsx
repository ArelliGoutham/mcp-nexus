import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminRegistryOverview } from './admin-registry-overview.js';

describe('AdminRegistryOverview', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows the sign-in state when the admin session is unauthenticated', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 401,
          json: () =>
            Promise.resolve({
              error: 'authentication_required',
              message: 'Sign in to Pine Connect to access admin management.',
              token: 'raw-session-token',
            }),
        }),
      ),
    );

    render(<AdminRegistryOverview />);

    expect(await screen.findByRole('heading', { name: 'Admin sign-in required' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in to admin' }).getAttribute('href')).toBe(
      '/auth/pine-connect',
    );
    expect(document.body.textContent).not.toContain('raw-session-token');
    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/admin/session', {
      credentials: 'include',
    });
  });

  it('shows access denied for an authenticated end user', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 403,
          json: () =>
            Promise.resolve({
              error: 'insufficient_admin_role',
              message: 'Your Pine Connect account cannot access admin management.',
              cookie: 'pine_session=secret',
            }),
        }),
      ),
    );

    render(<AdminRegistryOverview />);

    expect(await screen.findByRole('heading', { name: 'Admin access denied' })).toBeTruthy();
    expect(
      screen.getByText('Your Pine Connect account cannot access admin management.'),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('pine_session=secret');
  });

  it('loads live admin registry summary, provider rows, and MCP server rows', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: {
                id: 'admin-1',
                email: 'readonly-admin@example.com',
                displayName: 'Readonly Admin',
                roles: ['pine_readonly_admin'],
              },
              adminAccess: {
                isAdmin: true,
                canReadRegistry: true,
                canMutateRegistry: false,
                canViewSecurity: false,
                role: 'pine_readonly_admin',
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              summary: {
                environment: 'local',
                providerCount: 1,
                mcpServerCount: 2,
                endpointCount: 3,
                toolCount: 8,
                disabledObjectCount: 2,
                authConfigRef: 'kms://hidden/provider-auth',
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              providers: [
                {
                  providerSlug: 'pinecommerce',
                  providerDisplayName: 'Pine Commerce',
                  description: 'Commerce provider registry row.',
                  status: 'active',
                  mcpServerCount: 2,
                  activeMcpServerCount: 1,
                  toolCount: 8,
                  endpointEnvironmentCount: 3,
                  token: 'provider-token',
                },
              ],
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              mcpServers: [
                {
                  providerSlug: 'pinecommerce',
                  mcpServerSlug: 'checkout',
                  mcpServerDisplayName: 'Checkout MCP',
                  description: 'Checkout and payment tools.',
                  categorySlug: 'commerce_ops',
                  authBoundary: 'mcp_server',
                  status: 'active',
                  endpointCount: 2,
                  activeEndpointCount: 1,
                  toolCount: 5,
                  highRiskToolCount: 2,
                  restrictedToolCount: 1,
                  endpointUrl: 'https://provider.example.com/mcp?token=secret',
                },
                {
                  providerSlug: 'pinecommerce',
                  mcpServerSlug: 'returns',
                  mcpServerDisplayName: 'Returns MCP',
                  description: null,
                  categorySlug: null,
                  authBoundary: 'provider',
                  status: 'disabled',
                  endpointCount: 1,
                  activeEndpointCount: 0,
                  toolCount: 3,
                  highRiskToolCount: 1,
                  restrictedToolCount: 2,
                  secret: 'server-secret',
                },
              ],
            }),
        }),
    );

    const { container } = render(<AdminRegistryOverview />);

    expect(await screen.findByRole('heading', { name: 'Registry overview' })).toBeTruthy();
    expect(container.querySelector('.pc-app-shell-full-bleed')).toBeTruthy();
    expect(screen.getByText('readonly-admin@example.com')).toBeTruthy();
    expect(screen.getByText('pine_readonly_admin')).toBeTruthy();
    expect(screen.getByText('Read-only')).toBeTruthy();
    expect(screen.queryByText('Register MCP server')).toBeNull();
    expect(screen.queryByText('Run discovery')).toBeNull();

    const summary = screen.getByRole('region', { name: 'Registry summary' });
    expect(summary.textContent).toContain('Providers');
    expect(summary.textContent).toContain('MCP servers');
    expect(summary.textContent).toContain('Endpoints');
    expect(summary.textContent).toContain('Tools');
    expect(summary.textContent).toContain('Disabled objects');
    expect(screen.getByText('local')).toBeTruthy();

    expect(screen.getByRole('heading', { name: 'Pine Commerce' })).toBeTruthy();
    expect(screen.getByText('2 MCP servers')).toBeTruthy();
    expect(screen.getByText('1 active')).toBeTruthy();
    expect(screen.getByText('8 tools')).toBeTruthy();
    expect(screen.getByText('3 endpoint environments')).toBeTruthy();

    expect(screen.getByRole('heading', { name: 'Checkout MCP' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Returns MCP' })).toBeTruthy();
    expect(screen.getByText('2 endpoints')).toBeTruthy();
    expect(screen.getByText('1 active endpoint')).toBeTruthy();
    expect(screen.getByText('2 high risk')).toBeTruthy();
    expect(screen.getByText('1 restricted')).toBeTruthy();

    expect(document.body.textContent).not.toContain('authConfigRef');
    expect(document.body.textContent).not.toContain('kms://hidden');
    expect(document.body.textContent).not.toContain('endpointUrl');
    expect(document.body.textContent).not.toContain('provider-token');
    expect(document.body.textContent).not.toContain('server-secret');
    expect(document.body.textContent).not.toContain('token=secret');

    await waitFor(() => {
      expect(fetch).toHaveBeenNthCalledWith(1, 'http://localhost:4000/admin/session', {
        credentials: 'include',
      });
      expect(fetch).toHaveBeenNthCalledWith(2, 'http://localhost:4000/admin/registry/summary', {
        credentials: 'include',
      });
      expect(fetch).toHaveBeenNthCalledWith(3, 'http://localhost:4000/admin/providers', {
        credentials: 'include',
      });
      expect(fetch).toHaveBeenNthCalledWith(
        4,
        'http://localhost:4000/admin/providers/pinecommerce/mcp-servers',
        { credentials: 'include' },
      );
    });
  });

  it('shows a safe error when an admin registry response has the wrong shape', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: { id: 'admin-1', email: 'admin@example.com', roles: ['pine_admin'] },
              adminAccess: {
                isAdmin: true,
                canReadRegistry: true,
                canMutateRegistry: true,
                canViewSecurity: true,
                role: 'pine_admin',
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              summary: {
                providerCount: 'postgres://secret-db',
                token: 'raw-token',
              },
            }),
        }),
    );

    render(<AdminRegistryOverview />);

    expect(
      await screen.findByText('Pine Connect could not load admin registry data. Please try again.'),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('postgres://secret-db');
    expect(document.body.textContent).not.toContain('raw-token');
  });
});
