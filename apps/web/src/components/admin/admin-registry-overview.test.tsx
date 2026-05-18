import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listAdminMarketplaceListingBadges } from '../../lib/admin-api-client.js';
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

    expect(await screen.findByRole('heading', { name: 'Governance overview' })).toBeTruthy();
    expect(container.querySelector('.mn-product-shell-admin')).toBeTruthy();
    expect(screen.getByText('readonly-admin@example.com')).toBeTruthy();
    expect(screen.getByText('pine_readonly_admin')).toBeTruthy();
    expect(screen.getByText('Read-only')).toBeTruthy();
    expect(screen.queryByText('Register MCP server')).toBeNull();
    expect(screen.queryByText('Run discovery')).toBeNull();

    const summary = screen.getByRole('region', { name: 'Governance summary' });
    expect(summary.textContent).toContain('Providers');
    expect(summary.textContent).toContain('MCP servers');
    expect(summary.textContent).toContain('Endpoints');
    expect(summary.textContent).toContain('Tools');
    expect(summary.textContent).toContain('Disabled objects');
    expect(screen.getByText('local')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Policy posture' })).toBeTruthy();
    expect(screen.getByText('Organization policy role-limited')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Approval queue' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Connector posture' })).toBeTruthy();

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

  it('shows operations summary and masked audit events for security admins', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(adminSessionResponse({ canViewSecurity: true }))
        .mockResolvedValueOnce(adminRegistrySummaryResponse())
        .mockResolvedValueOnce(adminProvidersResponse())
        .mockResolvedValueOnce(adminMcpServersResponse())
        .mockResolvedValueOnce(adminMcpEndpointsResponse())
        .mockResolvedValueOnce(adminMcpToolsResponse())
        .mockResolvedValueOnce(adminOperationsSummaryResponse())
        .mockResolvedValueOnce(adminAuditEventsResponse()),
    );

    render(<AdminRegistryOverview />);

    expect(await screen.findByRole('heading', { name: 'Operations summary' })).toBeTruthy();
    expect(
      screen.getByRole('region', { name: 'Provider operations summary' }).textContent,
    ).toContain('Pine Commerce');
    expect(screen.getByText('degraded')).toBeTruthy();
    expect(screen.getAllByText('runtime.tool_call_denied').length).toBeGreaterThan(0);
    expect(screen.getAllByText('policy_denied').length).toBeGreaterThan(0);
    expect(
      within(screen.getByRole('navigation', { name: 'Admin management links' })).getByRole('link', {
        name: 'Operations',
      }),
    ).toBeTruthy();

    const auditLog = screen.getByRole('region', { name: 'Masked audit log' });
    expect(auditLog.textContent).toContain('runtime.tool_call_denied');
    expect(auditLog.textContent).toContain('user_abc123def456');
    expect(auditLog.textContent).toContain('[redacted]');
    expect(auditLog.textContent).not.toContain('raw-token');
    expect(auditLog.textContent).not.toContain('endpointUrl');
    expect(document.body.textContent).not.toContain('https://provider.example.com');

    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/admin/operations/summary', {
      credentials: 'include',
    });
    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/admin/audit-events?limit=25', {
      credentials: 'include',
    });
  });

  it('renders only operations content on the operations admin page', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(adminSessionResponse({ canViewSecurity: true }))
      .mockResolvedValueOnce(adminOperationsSummaryResponse());
    vi.stubGlobal(
      'fetch',
      fetchMock,
    );

    render(<AdminRegistryOverview activeSection="operations" />);

    expect(await screen.findByRole('heading', { name: 'Operations summary' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Provider operations summary' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Governance overview' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Checkout MCP' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Masked audit log' })).toBeNull();
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/registry/summary');
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/providers');
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/audit-events');
  });

  it('renders organization policy templates and current policy with mutations disabled for readonly admins', async () => {
    const organizationId = '44444444-4444-4444-8444-444444444444';
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

      if (url.endsWith('/admin/session')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: {
                id: 'admin-1',
                email: 'readonly-org-admin@example.com',
                displayName: 'Readonly Org Admin',
                roles: ['pine_readonly_admin'],
              },
              adminAccess: {
                isAdmin: true,
                canReadRegistry: true,
                canMutateRegistry: false,
                canViewSecurity: false,
                canReadOrganizationMarketplacePolicy: true,
                canMutateOrganizationMarketplacePolicy: false,
                role: 'pine_readonly_admin',
              },
            }),
        });
      }
      if (url.endsWith('/admin/registry/summary')) {
        return Promise.resolve(adminRegistrySummaryResponse());
      }
      if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
      if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
        return Promise.resolve(adminMcpServersResponse());
      }
      if (url.includes('/endpoints')) return Promise.resolve(adminMcpEndpointsResponse());
      if (url.includes('/tools')) return Promise.resolve(adminMcpToolsResponse());
      if (url.endsWith('/admin/operations/summary')) return Promise.resolve(adminOperationsSummaryResponse());
      if (url.endsWith('/admin/provider-submissions'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ submissions: [] }) });
      if (url.endsWith('/admin/mcp-server-submissions'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ submissions: [] }) });
      if (url.endsWith('/admin/reviews'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ reviews: [] }) });
      if (url.endsWith('/admin/marketplace-listings'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ listings: [] }) });
      if (url.endsWith('/admin/organizations/marketplace-policy/templates')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              templates: [
                {
                  key: 'balanced_marketplace',
                  name: 'Balanced marketplace',
                  summary: 'Allow approved marketplace entries while blocking restricted runtime risk.',
                  status: 'active',
                  defaultListingAvailability: 'allow',
                  blockedRiskClasses: ['restricted'],
                },
                {
                  key: 'low_risk_only',
                  name: 'Low risk only',
                  summary: 'Only allow marketplace entries and tools classified as low risk.',
                  status: 'active',
                  defaultListingAvailability: 'block',
                  allowedRiskClasses: ['low'],
                },
              ],
            }),
        });
      }
      if (url.endsWith(`/admin/organizations/${organizationId}/marketplace-policy`)) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              organization: {
                id: organizationId,
                slug: 'acme-quick-commerce',
                displayName: 'Acme Quick Commerce',
                status: 'active',
              },
              environment: 'local',
              policy: {
                id: 'policy-1',
                organizationId,
                environment: 'local',
                status: 'active',
                templateKey: 'balanced_marketplace',
                defaultListingAvailability: 'allow',
                allowedCategorySlugs: [],
                blockedCategorySlugs: [],
                allowedProviderSlugs: [],
                blockedProviderSlugs: [],
                allowedMcpServerRefs: [],
                blockedMcpServerRefs: [],
                allowedRiskClasses: [],
                blockedRiskClasses: ['restricted'],
                safeSummary: 'Balanced organization policy.',
                createdAt: '2026-05-16T00:00:00.000Z',
                updatedAt: '2026-05-16T00:00:00.000Z',
              },
            }),
        });
      }

      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AdminRegistryOverview activeSection="organization-policy" />);

    expect(await screen.findByRole('heading', { name: 'Organizations and policies' })).toBeTruthy();
    expect(screen.getByText('Balanced marketplace')).toBeTruthy();
    expect(screen.getByText('Low risk only')).toBeTruthy();
    expect(
      screen.getByText('Read-only admins can inspect policies but cannot mutate organization rules.'),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Organization ID'), {
      target: { value: organizationId },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Load organization policy' }));

    expect(await screen.findByRole('heading', { name: 'Acme Quick Commerce' })).toBeTruthy();
    expect(screen.getByText('Balanced organization policy.')).toBeTruthy();
    expect(screen.getByText('Env: local')).toBeTruthy();
    expect(screen.getByText('Org: Acme Quick Commerce')).toBeTruthy();
    expect(screen.getByText('Template balanced marketplace')).toBeTruthy();
    expect(screen.getByText('Blocked risk: restricted')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Apply Balanced marketplace to organization' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save organization policy' })).toBeDisabled();
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/apply-template');
  });

  it('includes marketplace listing review groups in the governance approval queue', async () => {
    const marketplaceListings = [
      adminMarketplaceListingFixture(),
      adminMarketplaceListingFixture({
        id: 'listing-changes',
        status: 'changes_requested',
        title: 'Changes Food Ordering',
      }),
      adminMarketplaceListingFixture({
        id: 'listing-published',
        status: 'published',
        title: 'Published Food Ordering',
      }),
    ];
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

      if (url.endsWith('/admin/session')) {
        return Promise.resolve(adminSessionResponse({ canViewSecurity: true }));
      }
      if (url.endsWith('/admin/registry/summary')) return Promise.resolve(adminRegistrySummaryResponse());
      if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
      if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
        return Promise.resolve(adminMcpServersResponse());
      }
      if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints')) {
        return Promise.resolve(adminMcpEndpointsResponse());
      }
      if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/tools')) {
        return Promise.resolve(adminMcpToolsResponse());
      }
      if (url.endsWith('/admin/operations/summary')) {
        return Promise.resolve(adminOperationsSummaryResponse());
      }
      if (url.endsWith('/admin/audit-events?limit=25')) {
        return Promise.resolve(adminAuditEventsResponse());
      }
      if (url.endsWith('/admin/provider-submissions')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ submissions: [] }) });
      }
      if (url.endsWith('/admin/mcp-server-submissions')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ submissions: [] }) });
      }
      if (url.endsWith('/admin/reviews')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ reviews: [] }) });
      }
      if (url.endsWith('/admin/marketplace-listings')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ listings: marketplaceListings }),
        });
      }

      return Promise.resolve(Response.json({}, { status: 404 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AdminRegistryOverview />);

    const queue = await screen.findByRole('region', { name: 'Approval queue' });
    expect(within(queue).getByText('Marketplace listing reviews')).toBeTruthy();
    expect(within(queue).getByText('3')).toBeTruthy();
    expect(within(queue).getByText('Submitted: 1')).toBeTruthy();
    expect(within(queue).getByText('Changes requested: 1')).toBeTruthy();
    expect(within(queue).getByText('Published: 1')).toBeTruthy();
    expect(within(queue).getByText('2 pending')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Marketplace listing review queue' })).toBeNull();
  });

  it('loads organization policy for organization admins without requiring registry access', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

      if (url.endsWith('/admin/session')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: {
                id: 'org-admin-1',
                email: 'org-admin@example.com',
                displayName: 'Org Admin',
                roles: ['organization_admin'],
              },
              adminAccess: {
                isAdmin: true,
                canReadRegistry: false,
                canMutateRegistry: false,
                canViewSecurity: false,
                canReadOrganizationMarketplacePolicy: true,
                canMutateOrganizationMarketplacePolicy: true,
                role: 'organization_admin',
              },
            }),
        });
      }

      if (url.endsWith('/admin/organizations/marketplace-policy/templates')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              templates: [
                {
                  key: 'balanced_marketplace',
                  name: 'Balanced marketplace',
                  summary: 'Allow approved marketplace entries while blocking restricted runtime risk.',
                  status: 'active',
                  defaultListingAvailability: 'allow',
                  blockedRiskClasses: ['restricted'],
                },
              ],
            }),
        });
      }

      return Promise.resolve({ ok: false, status: 403, json: () => Promise.resolve({}) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AdminRegistryOverview activeSection="organization-policy" />);

    expect(await screen.findByRole('heading', { name: 'Organizations and policies' })).toBeTruthy();
    expect(screen.getByText('Balanced marketplace')).toBeTruthy();
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/registry/summary');
  });

  it('ignores stale organization policy loads after a newer organization is requested', async () => {
    const firstOrganizationId = '11111111-1111-4111-8111-111111111111';
    const secondOrganizationId = '22222222-2222-4222-8222-222222222222';
    let resolveFirstPolicy: (response: unknown) => void = () => undefined;
    const organizationPolicyResponse = (organizationId: string, displayName: string) => ({
      organization: {
        id: organizationId,
        slug: displayName.toLowerCase().replaceAll(' ', '-'),
        displayName,
        status: 'active',
      },
      environment: 'local',
      policy: {
        id: `policy-${organizationId.slice(0, 8)}`,
        organizationId,
        environment: 'local',
        status: 'active',
        templateKey: 'balanced_marketplace',
        defaultListingAvailability: 'allow',
        allowedCategorySlugs: [],
        blockedCategorySlugs: [],
        allowedProviderSlugs: [],
        blockedProviderSlugs: [],
        allowedMcpServerRefs: [],
        blockedMcpServerRefs: [],
        allowedRiskClasses: [],
        blockedRiskClasses: ['restricted'],
        safeSummary: `${displayName} policy.`,
        createdAt: '2026-05-16T00:00:00.000Z',
        updatedAt: '2026-05-16T00:00:00.000Z',
      },
    });
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

      if (url.endsWith('/admin/session')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: {
                id: 'org-admin-1',
                email: 'org-admin@example.com',
                displayName: 'Org Admin',
                roles: ['organization_admin'],
              },
              adminAccess: {
                isAdmin: true,
                canReadRegistry: false,
                canMutateRegistry: false,
                canViewSecurity: false,
                canReadOrganizationMarketplacePolicy: true,
                canMutateOrganizationMarketplacePolicy: true,
                role: 'organization_admin',
              },
            }),
        });
      }

      if (url.endsWith('/admin/organizations/marketplace-policy/templates')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ templates: [] }) });
      }

      if (url.endsWith(`/admin/organizations/${firstOrganizationId}/marketplace-policy`)) {
        return new Promise((resolve) => {
          resolveFirstPolicy = resolve;
        });
      }

      if (url.endsWith(`/admin/organizations/${secondOrganizationId}/marketplace-policy`)) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve(organizationPolicyResponse(secondOrganizationId, 'Second Organization')),
        });
      }

      return Promise.resolve({ ok: false, status: 403, json: () => Promise.resolve({}) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AdminRegistryOverview activeSection="organization-policy" />);

    const organizationInput = await screen.findByLabelText('Organization ID');
    const form = organizationInput.closest('form');
    if (form === null) {
      throw new Error('Expected organization policy form to render');
    }

    fireEvent.change(organizationInput, { target: { value: firstOrganizationId } });
    fireEvent.submit(form);
    fireEvent.change(organizationInput, { target: { value: secondOrganizationId } });
    fireEvent.submit(form);

    expect(await screen.findByRole('heading', { name: 'Second Organization' })).toBeTruthy();
    resolveFirstPolicy({
      ok: true,
      json: () =>
        Promise.resolve(organizationPolicyResponse(firstOrganizationId, 'First Organization')),
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Second Organization' })).toBeTruthy();
      expect(screen.queryByRole('heading', { name: 'First Organization' })).toBeNull();
    });
  });

  it('saves edited organization policy rules for mutating organization admins', async () => {
    const organizationId = '44444444-4444-4444-8444-444444444444';
    const policyResponse = {
      organization: {
        id: organizationId,
        slug: 'acme-quick-commerce',
        displayName: 'Acme Quick Commerce',
        status: 'active',
      },
      environment: 'local',
      policy: {
        id: 'policy-1',
        organizationId,
        environment: 'local',
        status: 'active',
        templateKey: 'balanced_marketplace',
        defaultListingAvailability: 'allow',
        allowedCategorySlugs: [],
        blockedCategorySlugs: [],
        allowedProviderSlugs: [],
        blockedProviderSlugs: [],
        allowedMcpServerRefs: [],
        blockedMcpServerRefs: [],
        allowedRiskClasses: [],
        blockedRiskClasses: ['restricted'],
        safeSummary: 'Balanced organization policy.',
        createdAt: '2026-05-16T00:00:00.000Z',
        updatedAt: '2026-05-16T00:00:00.000Z',
      },
    };
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

      if (url.endsWith('/admin/session')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: {
                id: 'org-admin-1',
                email: 'org-admin@example.com',
                displayName: 'Org Admin',
                roles: ['organization_admin'],
              },
              adminAccess: {
                isAdmin: true,
                canReadRegistry: false,
                canMutateRegistry: false,
                canViewSecurity: false,
                canReadOrganizationMarketplacePolicy: true,
                canMutateOrganizationMarketplacePolicy: true,
                role: 'organization_admin',
              },
            }),
        });
      }

      if (url.endsWith('/admin/organizations/marketplace-policy/templates')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ templates: [] }) });
      }

      if (url.endsWith(`/admin/organizations/${organizationId}/marketplace-policy`)) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve(
              init?.method === 'PUT'
                ? {
                    ...policyResponse,
                    policy: {
                      ...policyResponse.policy,
                      blockedRiskClasses: ['high', 'restricted'],
                      safeSummary: 'High and restricted tools blocked.',
                    },
                    updateSummary: { status: 'updated' },
                  }
                : policyResponse,
            ),
        });
      }

      return Promise.resolve({ ok: false, status: 403, json: () => Promise.resolve({}) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AdminRegistryOverview activeSection="organization-policy" />);

    fireEvent.change(await screen.findByLabelText('Organization ID'), {
      target: { value: organizationId },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Load organization policy' }));

    expect(await screen.findByRole('heading', { name: 'Acme Quick Commerce' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Blocked risk classes'), {
      target: { value: 'high\nrestricted' },
    });
    fireEvent.change(screen.getByLabelText('Policy summary'), {
      target: { value: 'High and restricted tools blocked.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save organization policy' }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true);
    });
    const putCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
    const body = putCall?.[1]?.body;
    if (typeof body !== 'string') {
      throw new Error('Expected organization policy update body to be a string');
    }

    expect(JSON.parse(body)).toMatchObject({
      defaultListingAvailability: 'allow',
      blockedRiskClasses: ['high', 'restricted'],
      safeSummary: 'High and restricted tools blocked.',
    });
  });

  it('renders marketplace listing review actions and keeps sensitive details hidden', async () => {
    const documentationUrl =
      'https://docs.swiggy.example/food/marketplace/listing/review/safe/path/that/is-intentionally-long-enough-to-wrap-without-growing-the-card';
    const logoAssetRef =
      'asset://logos/swiggy-food/marketplace/listing/review/safe/asset/reference/that-is-intentionally-long-enough-to-wrap';
    const unsafeDocumentationUrl = 'https://mcp.swiggy.example/in';
    const unsafeSupportUrl =
      'https://docs.swiggy.example/food?authConfigRef=mcp-auth-config:checkout';
    const unsafeTermsUrl =
      'https://docs.swiggy.example/food?auth%255Fconfig%255Fref=mcp-auth-config:checkout';
    const unsafeLogoAssetRef = 'asset://logos/swiggy-food?api_key=ui-raw-key';
    const unsafeScreenshotAssetRef = 'asset://screenshots/provider-secret';
    const marketplaceListings = [
      adminMarketplaceListingFixture({
        documentationUrl,
        logoAssetRef,
      }),
      adminMarketplaceListingFixture({
        id: 'listing-approved',
        status: 'approved',
        title: 'Approved Food Ordering',
      }),
      adminMarketplaceListingFixture({
        id: 'listing-unpublished',
        status: 'unpublished',
        title: 'Unpublished Food Ordering',
      }),
      adminMarketplaceListingFixture({
        id: 'listing-draft',
        status: 'draft',
        title: 'Draft Food Ordering',
      }),
      adminMarketplaceListingFixture({
        id: 'listing-changes',
        status: 'changes_requested',
        title: 'Changes Food Ordering',
      }),
      adminMarketplaceListingFixture({
        id: 'listing-rejected',
        status: 'rejected',
        title: 'Rejected Food Ordering',
        documentationUrl: unsafeDocumentationUrl,
        supportUrl: unsafeSupportUrl,
        termsUrl: unsafeTermsUrl,
        logoAssetRef: unsafeLogoAssetRef,
        screenshotAssetRefs: ['asset://screenshots/safe-rejected', unsafeScreenshotAssetRef],
      }),
    ];
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/admin/session')) {
        return Promise.resolve(
          adminSessionResponse({ canViewSecurity: false, canMutateRegistry: true }),
        );
      }
      if (url.endsWith('/admin/registry/summary'))
        return Promise.resolve(adminRegistrySummaryResponse());
      if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
      if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
        return Promise.resolve(adminMcpServersResponse());
      }
      if (url.includes('/endpoints')) return Promise.resolve(adminMcpEndpointsResponse());
      if (url.includes('/tools')) return Promise.resolve(adminMcpToolsResponse());
      if (url.endsWith('/admin/operations/summary'))
        return Promise.resolve(adminOperationsSummaryResponse());
      if (url.endsWith('/admin/provider-submissions'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ submissions: [] }) });
      if (url.endsWith('/admin/mcp-server-submissions'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ submissions: [] }) });
      if (url.endsWith('/admin/reviews'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ reviews: [] }) });
      if (url.endsWith('/admin/marketplace-listings')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ listings: marketplaceListings }),
        });
      }
      if (url.endsWith('/admin/marketplace/listings/listing-1/badges') && init?.method === undefined) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              badges: [
                {
                  id: 'badge-1',
                  listingId: 'listing-1',
                  badgeKey: 'security_reviewed',
                  label: 'Security reviewed',
                  environment: 'prod',
                  evidenceSummary: 'Pine security reviewed production listing evidence.',
                  status: 'active',
                  grantedByUserId: 'admin-1',
                  revokedByUserId: null,
                  grantedAt: '2026-05-16T00:00:00.000Z',
                  revokedAt: null,
                  updatedAt: '2026-05-16T00:00:00.000Z',
                  rawEvidence: 'https://internal.example.test/mcp?token=raw',
                  reviewerNotes: 'internal note with secret',
                },
              ],
              catalog: [
                {
                  key: 'identity_verified',
                  label: 'Identity verified',
                  description: 'Pine verified the provider identity for the scoped environment.',
                  sensitivity: 'standard',
                  eligibleListingStatuses: ['approved', 'published'],
                  allowedEnvironments: ['local', 'dev', 'uat', 'prod'],
                },
                {
                  key: 'security_reviewed',
                  label: 'Security reviewed',
                  description: 'Pine security reviewed the listing for the scoped environment.',
                  sensitivity: 'security_sensitive',
                  eligibleListingStatuses: ['published'],
                  allowedEnvironments: ['local', 'dev', 'uat', 'prod'],
                },
              ],
            }),
        });
      }
      if (url.includes('/admin/marketplace/listings/') && url.endsWith('/badges') && init?.method === undefined) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              badges: [],
              catalog: [
                {
                  key: 'identity_verified',
                  label: 'Identity verified',
                  description: 'Pine verified the provider identity for the scoped environment.',
                  sensitivity: 'standard',
                  eligibleListingStatuses: ['approved', 'published'],
                  allowedEnvironments: ['local', 'dev', 'uat', 'prod'],
                },
              ],
            }),
        });
      }
      if (url.endsWith('/admin/marketplace-listings/listing-1') && init?.method === undefined) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              listing: adminMarketplaceListingFixture({
                documentationUrl,
                logoAssetRef,
              }),
              publishEligibility: {
                listingId: 'listing-1',
                eligible: true,
                reasons: [],
                requiresSecurityAdmin: true,
                activeEndpointEnvironments: ['prod'],
              },
            }),
        });
      }
      if (url.includes('/admin/marketplace-listings/listing-') && init?.method === undefined) {
        const listingId = url.split('/').at(-1) ?? '';
        const listing =
          marketplaceListings.find((marketplaceListing) => marketplaceListing.id === listingId) ??
          adminMarketplaceListingFixture({ id: listingId });
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              listing,
              publishEligibility: null,
            }),
        });
      }
      if (url.endsWith('/admin/marketplace-listings/listing-1/review')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              listing: { ...adminMarketplaceListingFixture(), status: 'approved' },
            }),
        });
      }
      if (url.endsWith('/admin/marketplace-listings/listing-1/publish')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              listing: { ...adminMarketplaceListingFixture(), status: 'published' },
            }),
        });
      }
      if (url.endsWith('/admin/marketplace-listings/listing-1/unpublish')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              listing: { ...adminMarketplaceListingFixture(), status: 'unpublished' },
            }),
        });
      }

      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AdminRegistryOverview activeSection="marketplace" />);

    expect(await screen.findByRole('heading', { name: 'Marketplace listings' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Submitted (1)' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Approved (1)' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Unpublished (1)' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Draft (1)' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Changes requested (1)' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Rejected (1)' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Approved \/ unpublished/u })).toBeNull();
    expect(screen.queryByRole('heading', { name: /Remaining statuses/u })).toBeNull();
    const submittedGroup = screen.getByRole('region', { name: 'Submitted marketplace listings' });
    expect(
      within(submittedGroup).getByRole('heading', { name: 'Swiggy Food Ordering' }),
    ).toBeTruthy();
    expect(within(submittedGroup).getByText('swiggy / swiggy-food')).toBeTruthy();
    expect(within(submittedGroup).getByText('Safe marketplace listing copy.')).toBeTruthy();
    const documentationLink = within(submittedGroup).getByRole('link', { name: documentationUrl });
    expect(documentationLink.getAttribute('href')).toBe(documentationUrl);
    expect(documentationLink.className).toContain('pc-admin-safe-value');
    expect(
      within(submittedGroup).getByRole('link', { name: 'https://support.swiggy.example/food' }),
    ).toBeTruthy();
    expect(
      within(submittedGroup).getByRole('link', { name: 'https://swiggy.example/terms' }),
    ).toBeTruthy();
    expect(
      within(submittedGroup).getByRole('link', { name: 'https://swiggy.example/privacy' }),
    ).toBeTruthy();
    expect(within(submittedGroup).getByText(logoAssetRef).className).toContain(
      'pc-admin-safe-value',
    );
    expect(within(submittedGroup).getByText('asset://screenshots/order-flow')).toBeTruthy();
    expect(within(submittedGroup).getByText('asset://screenshots/status')).toBeTruthy();
    expect(within(submittedGroup).getByText('Security admin required')).toBeTruthy();
    expect(within(submittedGroup).getByText('Security reviewed (prod)')).toBeTruthy();
    expect(within(submittedGroup).getByText('Security-sensitive')).toBeTruthy();
    expect(within(submittedGroup).getByRole('button', { name: 'Grant Identity verified to Swiggy Food Ordering' })).toBeTruthy();
    expect(
      within(submittedGroup).queryByRole('button', {
        name: 'Revoke Security reviewed from Swiggy Food Ordering',
      }),
    ).toBeNull();
    expect(
      within(submittedGroup).getByRole('button', { name: 'Approve Swiggy Food Ordering' }),
    ).toBeTruthy();
    expect(
      within(submittedGroup).getByRole('button', {
        name: 'Request changes for Swiggy Food Ordering',
      }),
    ).toBeTruthy();
    expect(
      within(submittedGroup).getByRole('button', { name: 'Reject Swiggy Food Ordering' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Publish Swiggy Food Ordering' })).toBeNull();
    expect(screen.queryByText('internal note with secret')).toBeNull();
    expect(document.body.textContent).not.toContain('endpointUrl');
    expect(document.body.textContent).not.toContain('authConfigRef');
    expect(document.body.textContent).not.toContain('raw-token');
    expect(document.body.textContent).not.toContain(unsafeDocumentationUrl);
    expect(document.body.textContent).not.toContain(unsafeSupportUrl);
    expect(document.body.textContent).not.toContain(unsafeTermsUrl);
    expect(document.body.textContent).not.toContain('authConfigRef');
    expect(document.body.textContent).not.toContain('auth%255Fconfig%255Fref');
    expect(document.body.textContent).not.toContain('mcp-auth-config:checkout');
    expect(document.body.textContent).not.toContain(unsafeLogoAssetRef);
    expect(document.body.textContent).not.toContain(unsafeScreenshotAssetRef);
    expect(document.body.textContent).not.toContain('ui-raw-token');
    expect(document.body.textContent).not.toContain('ui-raw-session');
    expect(document.body.textContent).not.toContain('ui-raw-key');
    expect(document.body.textContent).not.toContain('internal note with secret');
    expect(document.body.textContent).not.toContain('raw validation body with secret');
    expect(document.body.textContent).not.toContain('rawEvidence');
    expect(document.body.textContent).not.toContain('reviewerNotes');
    expect(document.body.textContent).not.toContain('internal.example.test');

    fireEvent.click(screen.getByRole('button', { name: 'Approve Swiggy Food Ordering' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/admin/marketplace-listings/listing-1/review',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            decision: 'approve',
            summary: 'Approved for marketplace publication.',
          }),
          credentials: 'include',
        },
      );
    });
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/registry/summary');
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/providers');
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/operations/summary');
  });

  it('admin badge client rejects unsafe evidence summaries', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              badges: [
                {
                  id: 'badge-unsafe',
                  listingId: 'listing-1',
                  badgeKey: 'identity_verified',
                  label: 'Identity verified',
                  environment: 'local',
                  evidenceSummary:
                    'Raw provider response at https://internal.example.test/mcp?token=raw',
                  status: 'active',
                  grantedByUserId: 'admin-1',
                  revokedByUserId: null,
                  grantedAt: '2026-05-16T00:00:00.000Z',
                  revokedAt: null,
                  updatedAt: '2026-05-16T00:00:00.000Z',
                },
              ],
              catalog: [
                {
                  key: 'identity_verified',
                  label: 'Identity verified',
                  description: 'Pine verified the provider identity for the scoped environment.',
                  sensitivity: 'standard',
                  eligibleListingStatuses: ['approved', 'published'],
                  allowedEnvironments: ['local', 'dev', 'uat', 'prod'],
                },
              ],
            }),
        }),
      ),
    );

    await expect(listAdminMarketplaceListingBadges('listing-1')).rejects.toMatchObject({
      userMessage: 'Pine Connect could not load admin registry data. Please try again.',
    });
  });

  it('aborts admin badge mutations when prompts are canceled or blank', async () => {
    const marketplaceListing = adminMarketplaceListingFixture({
      status: 'published',
      targetEnvironments: ['dev', 'uat'],
      title: 'Scoped Food Ordering',
    });
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method ?? 'GET';

      if (url.endsWith('/admin/session')) {
        return Promise.resolve(
          adminSessionResponse({ canViewSecurity: false, canMutateRegistry: true }),
        );
      }
      if (url.endsWith('/admin/registry/summary'))
        return Promise.resolve(adminRegistrySummaryResponse());
      if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
      if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
        return Promise.resolve(adminMcpServersResponse());
      }
      if (url.includes('/endpoints')) return Promise.resolve(adminMcpEndpointsResponse());
      if (url.includes('/tools')) return Promise.resolve(adminMcpToolsResponse());
      if (url.endsWith('/admin/operations/summary'))
        return Promise.resolve(adminOperationsSummaryResponse());
      if (url.endsWith('/admin/provider-submissions'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ submissions: [] }) });
      if (url.endsWith('/admin/mcp-server-submissions'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ submissions: [] }) });
      if (url.endsWith('/admin/reviews'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ reviews: [] }) });
      if (url.endsWith('/admin/marketplace-listings')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ listings: [marketplaceListing] }),
        });
      }
      if (url.endsWith('/admin/marketplace-listings/listing-1') && method === 'GET') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              listing: marketplaceListing,
              publishEligibility: {
                listingId: 'listing-1',
                eligible: true,
                reasons: [],
                requiresSecurityAdmin: false,
                activeEndpointEnvironments: ['dev', 'uat'],
              },
            }),
        });
      }
      if (url.endsWith('/admin/marketplace/listings/listing-1/badges') && method === 'GET') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              badges: [
                {
                  id: 'badge-1',
                  listingId: 'listing-1',
                  badgeKey: 'identity_verified',
                  label: 'Identity verified',
                  environment: 'dev',
                  evidenceSummary: 'Provider identity verified for development.',
                  status: 'active',
                  grantedByUserId: 'admin-1',
                  revokedByUserId: null,
                  grantedAt: '2026-05-16T00:00:00.000Z',
                  revokedAt: null,
                  updatedAt: '2026-05-16T00:00:00.000Z',
                },
              ],
              catalog: [
                {
                  key: 'identity_verified',
                  label: 'Identity verified',
                  description: 'Pine verified the provider identity for the scoped environment.',
                  sensitivity: 'standard',
                  eligibleListingStatuses: ['approved', 'published'],
                  allowedEnvironments: ['dev', 'uat'],
                },
              ],
            }),
        });
      }

      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
    vi.stubGlobal('fetch', fetchMock);
    const promptSpy = vi.spyOn(window, 'prompt');

    render(<AdminRegistryOverview activeSection="marketplace" />);

    const group = await screen.findByRole('region', { name: 'Published marketplace listings' });
    promptSpy.mockReturnValueOnce(null);
    fireEvent.click(
      within(group).getByRole('button', { name: 'Grant Identity verified to Scoped Food Ordering' }),
    );

    await waitFor(() => {
      expect(fetchMock).not.toHaveBeenCalledWith(
        'http://localhost:4000/admin/marketplace/listings/listing-1/badges',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    promptSpy.mockReturnValueOnce('');
    fireEvent.click(
      within(group).getByRole('button', { name: 'Revoke Identity verified from Scoped Food Ordering' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Marketplace badge mutation cancelled.',
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      'http://localhost:4000/admin/marketplace/listings/listing-1/badges/badge-1/revoke',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('prompts for and validates badge grant environment from eligible listing scopes', async () => {
    const marketplaceListing = adminMarketplaceListingFixture({
      status: 'published',
      targetEnvironments: ['dev', 'uat'],
      title: 'Scoped Food Ordering',
    });
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method ?? 'GET';

      if (url.endsWith('/admin/session')) {
        return Promise.resolve(
          adminSessionResponse({ canViewSecurity: false, canMutateRegistry: true }),
        );
      }
      if (url.endsWith('/admin/registry/summary'))
        return Promise.resolve(adminRegistrySummaryResponse());
      if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
      if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
        return Promise.resolve(adminMcpServersResponse());
      }
      if (url.includes('/endpoints')) return Promise.resolve(adminMcpEndpointsResponse());
      if (url.includes('/tools')) return Promise.resolve(adminMcpToolsResponse());
      if (url.endsWith('/admin/operations/summary'))
        return Promise.resolve(adminOperationsSummaryResponse());
      if (url.endsWith('/admin/provider-submissions'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ submissions: [] }) });
      if (url.endsWith('/admin/mcp-server-submissions'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ submissions: [] }) });
      if (url.endsWith('/admin/reviews'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ reviews: [] }) });
      if (url.endsWith('/admin/marketplace-listings')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ listings: [marketplaceListing] }),
        });
      }
      if (url.endsWith('/admin/marketplace-listings/listing-1') && method === 'GET') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              listing: marketplaceListing,
              publishEligibility: {
                listingId: 'listing-1',
                eligible: true,
                reasons: [],
                requiresSecurityAdmin: false,
                activeEndpointEnvironments: ['dev', 'uat'],
              },
            }),
        });
      }
      if (url.endsWith('/admin/marketplace/listings/listing-1/badges') && method === 'GET') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              badges: [],
              catalog: [
                {
                  key: 'identity_verified',
                  label: 'Identity verified',
                  description: 'Pine verified the provider identity for the scoped environment.',
                  sensitivity: 'standard',
                  eligibleListingStatuses: ['approved', 'published'],
                  allowedEnvironments: ['dev', 'uat'],
                },
              ],
            }),
        });
      }
      if (url.endsWith('/admin/marketplace/listings/listing-1/badges') && method === 'POST') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              badge: {
                id: 'badge-uat',
                listingId: 'listing-1',
                badgeKey: 'identity_verified',
                label: 'Identity verified',
                environment: 'uat',
                evidenceSummary: 'Provider identity verified for UAT.',
                status: 'active',
                grantedByUserId: 'admin-1',
                revokedByUserId: null,
                grantedAt: '2026-05-16T00:00:00.000Z',
                revokedAt: null,
                updatedAt: '2026-05-16T00:00:00.000Z',
              },
            }),
        });
      }

      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(window, 'prompt')
      .mockReturnValueOnce('Provider identity verified for UAT.')
      .mockReturnValueOnce('uat');

    render(<AdminRegistryOverview activeSection="marketplace" />);

    const group = await screen.findByRole('region', { name: 'Published marketplace listings' });
    fireEvent.click(
      within(group).getByRole('button', { name: 'Grant Identity verified to Scoped Food Ordering' }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/admin/marketplace/listings/listing-1/badges',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            badgeKey: 'identity_verified',
            environment: 'uat',
            evidenceSummary: 'Provider identity verified for UAT.',
          }),
        }),
      );
    });
  });

  it('lets security admins publish eligible security-required listings without review or unpublish controls', async () => {
    const marketplaceListings = [
      adminMarketplaceListingFixture({
        id: 'listing-submitted',
        status: 'submitted',
        title: 'Submitted Food Ordering',
      }),
      adminMarketplaceListingFixture({
        id: 'listing-approved',
        status: 'approved',
        title: 'Approved Food Ordering',
      }),
      adminMarketplaceListingFixture({
        id: 'listing-published',
        status: 'published',
        title: 'Published Food Ordering',
      }),
    ];
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method ?? 'GET';

      if (url.endsWith('/admin/session')) {
        return Promise.resolve(
          adminSessionResponse({ canViewSecurity: true, canMutateRegistry: false }),
        );
      }
      if (url.endsWith('/admin/registry/summary'))
        return Promise.resolve(adminRegistrySummaryResponse());
      if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
      if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
        return Promise.resolve(adminMcpServersResponse());
      }
      if (url.includes('/endpoints')) return Promise.resolve(adminMcpEndpointsResponse());
      if (url.includes('/tools')) return Promise.resolve(adminMcpToolsResponse());
      if (url.endsWith('/admin/operations/summary'))
        return Promise.resolve(adminOperationsSummaryResponse());
      if (url.endsWith('/admin/audit-events?limit=25'))
        return Promise.resolve(adminAuditEventsResponse());
      if (url.endsWith('/admin/provider-submissions'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ submissions: [] }) });
      if (url.endsWith('/admin/mcp-server-submissions'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ submissions: [] }) });
      if (url.endsWith('/admin/reviews'))
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ reviews: [] }) });
      if (url.endsWith('/admin/marketplace-listings')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ listings: marketplaceListings }),
        });
      }
      if (url.endsWith('/admin/marketplace-listings/listing-approved') && method === 'GET') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              listing: marketplaceListings[1],
              publishEligibility: {
                listingId: 'listing-approved',
                eligible: true,
                reasons: [],
                requiresSecurityAdmin: true,
                activeEndpointEnvironments: ['prod'],
              },
            }),
        });
      }
      if (url.includes('/admin/marketplace-listings/listing-') && method === 'GET') {
        const listingId = url.split('/').at(-1) ?? '';
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              listing:
                marketplaceListings.find(
                  (marketplaceListing) => marketplaceListing.id === listingId,
                ) ?? adminMarketplaceListingFixture({ id: listingId }),
              publishEligibility: null,
            }),
        });
      }
      if (url.endsWith('/admin/marketplace-listings/listing-approved/publish')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              listing: { ...marketplaceListings[1], status: 'published' },
            }),
        });
      }

      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AdminRegistryOverview activeSection="marketplace" />);

    const submittedGroup = await screen.findByRole('region', {
      name: 'Submitted marketplace listings',
    });
    expect(
      within(submittedGroup).queryByRole('button', { name: 'Approve Submitted Food Ordering' }),
    ).toBeNull();
    expect(
      within(submittedGroup).queryByRole('button', {
        name: 'Request changes for Submitted Food Ordering',
      }),
    ).toBeNull();
    expect(
      within(submittedGroup).queryByRole('button', { name: 'Reject Submitted Food Ordering' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Unpublish Published Food Ordering' }),
    ).toBeNull();

    const publishButton = screen.getByRole('button', { name: 'Publish Approved Food Ordering' });
    expect(publishButton).not.toHaveAttribute('disabled');

    fireEvent.click(publishButton);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/admin/marketplace-listings/listing-approved/publish',
        {
          method: 'POST',
          credentials: 'include',
        },
      );
    });
  });

  it('renders only MCP server management content on the MCP servers admin page', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(adminSessionResponse({ canViewSecurity: true }))
      .mockResolvedValueOnce(adminProvidersResponse())
      .mockResolvedValueOnce(adminMcpServersResponse())
      .mockResolvedValueOnce(adminMcpEndpointsResponse());
    vi.stubGlobal(
      'fetch',
      fetchMock,
    );

    render(<AdminRegistryOverview activeSection="mcp-servers" />);

    expect(await screen.findByRole('heading', { name: 'MCP servers' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Checkout MCP' })).toBeTruthy();
    expect(screen.getByText('Endpoint environments')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Governance overview' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Operations summary' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Masked audit log' })).toBeNull();
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/registry/summary');
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/tools');
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/operations/summary');
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/audit-events');
  });

  it('renders only audit content on the audit admin page', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(adminSessionResponse({ canViewSecurity: true }))
      .mockResolvedValueOnce(adminAuditEventsResponse());
    vi.stubGlobal(
      'fetch',
      fetchMock,
    );

    render(<AdminRegistryOverview activeSection="audit" />);

    expect(await screen.findByRole('region', { name: 'Masked audit log' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Audit events' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Governance overview' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Operations summary' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Checkout MCP' })).toBeNull();
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/registry/summary');
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/providers');
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/operations/summary');
  });

  it('loads commercial profiles and generated report previews with only safety flags and aggregates', async () => {
    const providerId = '22222222-2222-4222-8222-222222222222';
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method ?? 'GET';

      if (url.endsWith('/admin/session')) {
        return Promise.resolve(
          adminSessionResponse({
            canViewSecurity: false,
            canReadCommercial: true,
            canMutateCommercial: true,
            canGenerateCommercialReports: true,
            roles: ['pine_admin', 'pine_commercial_operator'],
          }),
        );
      }
      if (url.endsWith('/admin/registry/summary')) return Promise.resolve(adminRegistrySummaryResponse());
      if (url.endsWith('/admin/commercial/profiles?environment=local')) {
        return Promise.resolve(adminCommercialProfilesResponse());
      }
      if (
        url.endsWith(`/admin/commercial/providers/${providerId}/usage-reports`) &&
        method === 'POST'
      ) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ report: adminCommercialReportFixture() }),
        });
      }

      return Promise.resolve(Response.json({}, { status: 404 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AdminRegistryOverview activeSection="commercial" />);

    expect(await screen.findByRole('heading', { name: 'Commercial readiness' })).toBeTruthy();
    const workspace = screen.getByRole('region', { name: 'Commercial readiness workspace' });
    expect(within(workspace).getByText('growth')).toBeTruthy();
    expect(within(workspace).getByText('active')).toBeTruthy();
    expect(within(workspace).getByText('acct.swiggy.local')).toBeTruthy();
    expect(
      within(workspace).getByText('Aggregate reporting enabled for commercial operations.', {
        selector: 'p',
      }),
    ).toBeTruthy();

    fireEvent.change(within(workspace).getByLabelText('Report provider ID'), {
      target: { value: providerId },
    });
    fireEvent.change(within(workspace).getByLabelText('Report period start'), {
      target: { value: '2026-05-01T00:00:00.000Z' },
    });
    fireEvent.change(within(workspace).getByLabelText('Report period end'), {
      target: { value: '2026-05-16T00:00:00.000Z' },
    });
    fireEvent.click(within(workspace).getByRole('button', { name: 'Generate usage report' }));

    const preview = await screen.findByRole('region', { name: 'Usage report preview' });
    expect(within(preview).getByRole('heading', { name: 'Usage report preview' })).toBeTruthy();
    expect(within(preview).getByText('Swiggy')).toBeTruthy();
    expect(within(preview).getByText('swiggy')).toBeTruthy();
    expect(within(preview).getByText('User-level data: No')).toBeTruthy();
    expect(within(preview).getByText('Raw payloads: No')).toBeTruthy();
    expect(within(preview).getByText('Secrets: No')).toBeTruthy();
    expect(within(preview).getByText('Payment credentials: No')).toBeTruthy();
    expect(within(preview).getByText('Tool calls: 42')).toBeTruthy();
    expect(within(preview).getByText('Allowed: 40')).toBeTruthy();
    expect(within(preview).getByText('Denied: 2')).toBeTruthy();
    expect(within(preview).getByText('Retention: 30 days')).toBeTruthy();
    expect(within(preview).getByText('Bucket: day')).toBeTruthy();
    expect(within(preview).getByText('permission_denied: 2')).toBeTruthy();
    expect(document.body.textContent).not.toContain(providerId);
    expect(document.body.textContent).not.toContain('provider_abc123def456');
    expect(document.body.textContent).not.toContain('generatedByUserId');
    expect(document.body.textContent).not.toContain('rawAuditEvents');
    expect(document.body.textContent).not.toContain('raw-token');
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/providers');
  });

  it('saves the loaded commercial profile without requiring a field edit first', async () => {
    const providerId = '22222222-2222-4222-8222-222222222222';
    const upsertCalls: unknown[] = [];
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method ?? 'GET';

      if (url.endsWith('/admin/session')) {
        return Promise.resolve(
          adminSessionResponse({
            canViewSecurity: false,
            canReadCommercial: true,
            canMutateCommercial: true,
            canGenerateCommercialReports: false,
            roles: ['pine_admin', 'pine_commercial_operator'],
          }),
        );
      }
      if (url.endsWith('/admin/registry/summary')) return Promise.resolve(adminRegistrySummaryResponse());
      if (url.endsWith('/admin/commercial/profiles?environment=local')) {
        return Promise.resolve(adminCommercialProfilesResponse());
      }
      if (url.endsWith(`/admin/commercial/providers/${providerId}/profile`) && method === 'PUT') {
        upsertCalls.push(init?.body);
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              profile: adminCommercialProfilesResponsePayload().profiles[0],
            }),
        });
      }

      return Promise.resolve(Response.json({}, { status: 404 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AdminRegistryOverview activeSection="commercial" />);

    const workspace = await screen.findByRole('region', {
      name: 'Commercial readiness workspace',
    });
    fireEvent.click(within(workspace).getByRole('button', { name: 'Save commercial profile' }));

    await waitFor(() => expect(upsertCalls).toHaveLength(1));
    expect(JSON.parse(String(upsertCalls[0]))).toMatchObject({
      environment: 'local',
      planKey: 'growth',
      commercialStatus: 'active',
      billingAccountRef: 'acct.swiggy.local',
      billingContactRef: 'contact.ops.local',
      effectiveFrom: '2026-05-01T00:00:00.000Z',
      effectiveUntil: null,
      safeNotes: 'Aggregate reporting enabled for commercial operations.',
    });
  });

  it('lets read-only admins view safe commercial state without mutation controls', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

      if (url.endsWith('/admin/session')) {
        return Promise.resolve(
          adminSessionResponse({
            canViewSecurity: false,
            canReadCommercial: true,
            canMutateCommercial: false,
            canGenerateCommercialReports: false,
          }),
        );
      }
      if (url.endsWith('/admin/registry/summary')) return Promise.resolve(adminRegistrySummaryResponse());
      if (url.endsWith('/admin/commercial/profiles?environment=local')) {
        return Promise.resolve(adminCommercialProfilesResponse());
      }

      return Promise.resolve(Response.json({}, { status: 404 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AdminRegistryOverview activeSection="commercial" />);

    const workspace = await screen.findByRole('region', {
      name: 'Commercial readiness workspace',
    });
    expect(within(workspace).getByText('Read-only commercial view')).toBeTruthy();
    expect(within(workspace).getByText('growth')).toBeTruthy();
    expect(within(workspace).getByText('acct.swiggy.local')).toBeTruthy();
    expect(within(workspace).queryByRole('button', { name: 'Save commercial profile' })).toBeNull();
    expect(within(workspace).queryByRole('button', { name: 'Generate usage report' })).toBeNull();
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/usage-reports');
  });

  it('shows a denied commercial state for non-commercial operators without mutation controls', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

      if (url.endsWith('/admin/session')) {
        return Promise.resolve(
          adminSessionResponse({
            canViewSecurity: false,
            canReadRegistry: false,
            canReadCommercial: false,
            canMutateCommercial: false,
            canGenerateCommercialReports: false,
            roles: ['organization_admin'],
          }),
        );
      }

      return Promise.resolve(Response.json({}, { status: 404 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AdminRegistryOverview activeSection="commercial" />);

    const workspace = await screen.findByRole('region', {
      name: 'Commercial readiness workspace',
    });
    expect(within(workspace).getByText('Commercial access required')).toBeTruthy();
    expect(within(workspace).queryByRole('button', { name: 'Save commercial profile' })).toBeNull();
    expect(within(workspace).queryByRole('button', { name: 'Generate usage report' })).toBeNull();
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('/admin/commercial/profiles');
  });

  it('renders provider submission review queue and approve controls for mutable admins', async () => {
    const reviewCalls: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const method = init?.method ?? 'GET';

        if (url.endsWith('/admin/session')) {
          return Promise.resolve(
            adminSessionResponse({ canViewSecurity: true, canMutateRegistry: true }),
          );
        }
        if (url.endsWith('/admin/registry/summary'))
          return Promise.resolve(adminRegistrySummaryResponse());
        if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
          return Promise.resolve(adminMcpServersResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints')) {
          return Promise.resolve(adminMcpEndpointsResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/tools')) {
          return Promise.resolve(adminMcpToolsResponse());
        }
        if (url.endsWith('/admin/operations/summary')) {
          return Promise.resolve(adminOperationsSummaryResponse());
        }
        if (url.endsWith('/admin/audit-events?limit=25')) {
          return Promise.resolve(adminAuditEventsResponse());
        }
        if (url.endsWith('/admin/provider-submissions') && method === 'GET') {
          return Promise.resolve(adminProviderSubmissionsResponse());
        }
        if (url.endsWith('/admin/provider-submissions/submission-1/review') && method === 'POST') {
          const body = typeof init?.body === 'string' ? init.body : '{}';
          reviewCalls.push(JSON.parse(body));
          return Promise.resolve(
            Response.json({
              submission: {
                ...providerSubmissionFixture(),
                status: 'approved',
                reviewedByUserId: 'admin-1',
                reviewedAt: '2026-05-14T08:03:00.000Z',
              },
            }),
          );
        }

        return Promise.resolve(Response.json({}, { status: 404 }));
      }),
    );

    render(<AdminRegistryOverview />);

    const queue = await screen.findByRole('region', { name: 'Provider submission review queue' });
    expect(within(queue).getByRole('heading', { name: 'Provider submissions' })).toBeTruthy();
    expect(within(queue).getByRole('heading', { name: 'Swiggy' })).toBeTruthy();
    expect(within(queue).getByText('submitted')).toBeTruthy();
    fireEvent.click(within(queue).getByRole('button', { name: 'Approve submission' }));

    await waitFor(() =>
      expect(reviewCalls).toContainEqual({ decision: 'approve', reviewComment: null }),
    );
    expect(document.body.textContent).not.toContain('provider-secret');
  });

  it('renders MCP server submission review queue and approve controls for mutable admins', async () => {
    const reviewCalls: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const method = init?.method ?? 'GET';

        if (url.endsWith('/admin/session')) {
          return Promise.resolve(
            adminSessionResponse({ canViewSecurity: true, canMutateRegistry: true }),
          );
        }
        if (url.endsWith('/admin/registry/summary'))
          return Promise.resolve(adminRegistrySummaryResponse());
        if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
          return Promise.resolve(adminMcpServersResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints')) {
          return Promise.resolve(adminMcpEndpointsResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/tools')) {
          return Promise.resolve(adminMcpToolsResponse());
        }
        if (url.endsWith('/admin/operations/summary')) {
          return Promise.resolve(adminOperationsSummaryResponse());
        }
        if (url.endsWith('/admin/audit-events?limit=25')) {
          return Promise.resolve(adminAuditEventsResponse());
        }
        if (url.endsWith('/admin/provider-submissions') && method === 'GET') {
          return Promise.resolve(adminProviderSubmissionsResponse());
        }
        if (url.endsWith('/admin/mcp-server-submissions') && method === 'GET') {
          return Promise.resolve(adminMcpServerSubmissionsResponse());
        }
        if (url.endsWith('/admin/mcp-server-submissions/mcp-submission-1/validation-runs')) {
          return Promise.resolve(adminMcpEndpointValidationRunsResponse({ status: 'passed' }));
        }
        if (
          url.endsWith('/admin/mcp-server-submissions/mcp-submission-1/review') &&
          method === 'POST'
        ) {
          const body = typeof init?.body === 'string' ? init.body : '{}';
          reviewCalls.push(JSON.parse(body));
          return Promise.resolve(
            Response.json({
              submission: {
                ...mcpServerSubmissionFixture(),
                status: 'approved',
                reviewedByUserId: 'admin-1',
                reviewedAt: '2026-05-14T08:07:00.000Z',
              },
            }),
          );
        }

        return Promise.resolve(Response.json({}, { status: 404 }));
      }),
    );

    render(<AdminRegistryOverview />);

    const queue = await screen.findByRole('region', {
      name: 'MCP server submission review queue',
    });
    expect(within(queue).getByRole('heading', { name: 'MCP server submissions' })).toBeTruthy();
    expect(within(queue).getByRole('heading', { name: 'Swiggy Instamart MCP' })).toBeTruthy();
    expect(within(queue).getByText('local')).toBeTruthy();
    expect(within(queue).getByText('mcp.swiggy.example')).toBeTruthy();
    expect(within(queue).getByText('/in')).toBeTruthy();
    expect(within(queue).getByText('auth config masked')).toBeTruthy();
    expect(within(queue).getByText('auth metadata masked')).toBeTruthy();
    expect(within(queue).getByText('secret present')).toBeTruthy();

    fireEvent.click(within(queue).getByRole('button', { name: 'Approve MCP server submission' }));

    await waitFor(() =>
      expect(reviewCalls).toContainEqual({ decision: 'approve', reviewComment: null }),
    );
    expect(document.body.textContent).not.toContain('https://mcp.swiggy.example/in?token=raw');
    expect(document.body.textContent).not.toContain('provider-auth-config:swiggy');
    expect(document.body.textContent).not.toContain('raw-mcp-secret');
    expect(document.body.textContent).not.toContain('clientSecret');
  });

  it('renders unified submission review queue detail and applies Pine admin decisions', async () => {
    const decisionCalls: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const method = init?.method ?? 'GET';

        if (url.endsWith('/admin/session')) {
          return Promise.resolve(
            adminSessionResponse({ canViewSecurity: true, canMutateRegistry: true }),
          );
        }
        if (url.endsWith('/admin/registry/summary'))
          return Promise.resolve(adminRegistrySummaryResponse());
        if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
          return Promise.resolve(adminMcpServersResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints')) {
          return Promise.resolve(adminMcpEndpointsResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/tools')) {
          return Promise.resolve(adminMcpToolsResponse());
        }
        if (url.endsWith('/admin/operations/summary')) {
          return Promise.resolve(adminOperationsSummaryResponse());
        }
        if (url.endsWith('/admin/audit-events?limit=25')) {
          return Promise.resolve(adminAuditEventsResponse());
        }
        if (url.endsWith('/admin/provider-submissions') && method === 'GET') {
          return Promise.resolve(adminProviderSubmissionsResponse());
        }
        if (url.endsWith('/admin/mcp-server-submissions') && method === 'GET') {
          return Promise.resolve(adminMcpServerSubmissionsResponse());
        }
        if (url.endsWith('/admin/mcp-server-submissions/mcp-submission-1/validation-runs')) {
          return Promise.resolve(adminMcpEndpointValidationRunsResponse({ status: 'passed' }));
        }
        if (url.endsWith('/admin/mcp-server-submissions/mcp-submission-1/tool-previews')) {
          return Promise.resolve(adminMcpToolPreviewRunsResponse());
        }
        if (url.endsWith('/admin/reviews')) {
          return Promise.resolve(adminSubmissionReviewsResponse());
        }
        if (
          url.endsWith('/admin/reviews/provider_submission/11111111-1111-4111-8111-111111111111')
        ) {
          return Promise.resolve(adminSubmissionReviewDetailResponse('provider_submission'));
        }
        if (
          url.endsWith('/admin/reviews/mcp_server_submission/22222222-2222-4222-8222-222222222222')
        ) {
          return Promise.resolve(adminSubmissionReviewDetailResponse('mcp_server_submission'));
        }
        if (
          url.endsWith(
            '/admin/reviews/mcp_server_submission/22222222-2222-4222-8222-222222222222/decision',
          ) &&
          method === 'POST'
        ) {
          const body = typeof init?.body === 'string' ? init.body : '{}';
          decisionCalls.push(JSON.parse(body));
          return Promise.resolve(adminSubmissionReviewDecisionResponse());
        }

        return Promise.resolve(Response.json({}, { status: 404 }));
      }),
    );

    render(<AdminRegistryOverview />);

    const queue = await screen.findByRole('region', { name: 'Unified submission review queue' });
    expect(within(queue).getByRole('heading', { name: 'Submission review workflow' })).toBeTruthy();
    expect(within(queue).getByRole('heading', { name: 'Swiggy provider profile' })).toBeTruthy();
    expect(within(queue).getByRole('heading', { name: 'Swiggy Instamart MCP' })).toBeTruthy();
    expect(within(queue).getByText('Validation: passed')).toBeTruthy();
    expect(within(queue).getByText('Tool preview: completed')).toBeTruthy();
    expect(within(queue).getByText('Security review required for high-risk tools.')).toBeTruthy();
    expect(within(queue).getAllByText('developer_visible').length).toBeGreaterThan(0);
    expect(
      within(queue).getAllByText('Please provide production evidence.').length,
    ).toBeGreaterThan(0);
    expect(within(queue).getAllByText('safeTicket: PC-123').length).toBeGreaterThan(0);

    fireEvent.click(
      within(queue).getByRole('button', { name: 'Approve Swiggy Instamart MCP review' }),
    );

    await waitFor(() =>
      expect(decisionCalls).toContainEqual({
        decision: 'approve',
        message: 'Approved by Pine admin.',
      }),
    );
    expect(document.body.textContent).not.toContain('https://provider.example.test');
    expect(document.body.textContent).not.toContain('raw-auth-ref');
    expect(document.body.textContent).not.toContain('providerResponseBody');
    expect(document.body.textContent).not.toContain('raw-secret');
  });

  it('renders unified review queue as read-only without mutation controls', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const method = init?.method ?? 'GET';

        if (url.endsWith('/admin/session')) {
          return Promise.resolve(adminSessionResponse({ canViewSecurity: true }));
        }
        if (url.endsWith('/admin/registry/summary'))
          return Promise.resolve(adminRegistrySummaryResponse());
        if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
          return Promise.resolve(adminMcpServersResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints')) {
          return Promise.resolve(adminMcpEndpointsResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/tools')) {
          return Promise.resolve(adminMcpToolsResponse());
        }
        if (url.endsWith('/admin/operations/summary')) {
          return Promise.resolve(adminOperationsSummaryResponse());
        }
        if (url.endsWith('/admin/audit-events?limit=25')) {
          return Promise.resolve(adminAuditEventsResponse());
        }
        if (url.endsWith('/admin/provider-submissions') && method === 'GET') {
          return Promise.resolve(adminProviderSubmissionsResponse());
        }
        if (url.endsWith('/admin/mcp-server-submissions') && method === 'GET') {
          return Promise.resolve(adminMcpServerSubmissionsResponse());
        }
        if (url.endsWith('/admin/reviews')) {
          return Promise.resolve(adminSubmissionReviewsResponse());
        }
        if (
          url.endsWith('/admin/reviews/provider_submission/11111111-1111-4111-8111-111111111111')
        ) {
          return Promise.resolve(adminSubmissionReviewDetailResponse('provider_submission'));
        }
        if (
          url.endsWith('/admin/reviews/mcp_server_submission/22222222-2222-4222-8222-222222222222')
        ) {
          return Promise.resolve(adminSubmissionReviewDetailResponse('mcp_server_submission'));
        }

        return Promise.resolve(Response.json({}, { status: 404 }));
      }),
    );

    render(<AdminRegistryOverview />);

    const queue = await screen.findByRole('region', { name: 'Unified submission review queue' });
    expect(
      within(queue).getByText(
        'Read-only admins can review workflow status but cannot change decisions.',
      ),
    ).toBeTruthy();
    expect(within(queue).queryByRole('button', { name: /Approve .* review/u })).toBeNull();
    expect(within(queue).queryByRole('button', { name: /Add internal comment/u })).toBeNull();
    expect(document.body.textContent).not.toContain('raw-secret');
  });

  it('renders MCP tool preview evidence and imports preview runs only for mutable admins', async () => {
    const importCalls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const method = init?.method ?? 'GET';

        if (url.endsWith('/admin/session')) {
          return Promise.resolve(
            adminSessionResponse({ canViewSecurity: true, canMutateRegistry: true }),
          );
        }
        if (url.endsWith('/admin/registry/summary'))
          return Promise.resolve(adminRegistrySummaryResponse());
        if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
          return Promise.resolve(adminMcpServersResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints')) {
          return Promise.resolve(adminMcpEndpointsResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/tools')) {
          return Promise.resolve(adminMcpToolsResponse());
        }
        if (url.endsWith('/admin/operations/summary')) {
          return Promise.resolve(adminOperationsSummaryResponse());
        }
        if (url.endsWith('/admin/audit-events?limit=25')) {
          return Promise.resolve(adminAuditEventsResponse());
        }
        if (url.endsWith('/admin/provider-submissions') && method === 'GET') {
          return Promise.resolve(adminProviderSubmissionsResponse());
        }
        if (url.endsWith('/admin/mcp-server-submissions') && method === 'GET') {
          return Promise.resolve(adminMcpServerSubmissionsResponse());
        }
        if (url.endsWith('/admin/mcp-server-submissions/mcp-submission-1/validation-runs')) {
          return Promise.resolve(adminMcpEndpointValidationRunsResponse({ status: 'passed' }));
        }
        if (url.endsWith('/admin/mcp-server-submissions/mcp-submission-1/tool-previews')) {
          return Promise.resolve(adminMcpToolPreviewRunsResponse());
        }
        if (url.endsWith('/admin/tool-preview-runs/preview-run-1/import') && method === 'POST') {
          importCalls.push(url);
          return Promise.resolve(adminMcpToolPreviewImportResponse());
        }

        return Promise.resolve(Response.json({}, { status: 404 }));
      }),
    );

    render(<AdminRegistryOverview />);

    const queue = await screen.findByRole('region', {
      name: 'MCP server submission review queue',
    });
    const previewRegion = within(queue).getByRole('region', {
      name: 'Swiggy Instamart MCP tool preview evidence',
    });
    expect(within(previewRegion).getByText('Tool preview evidence')).toBeTruthy();
    expect(within(previewRegion).getByRole('heading', { name: 'Create order' })).toBeTruthy();
    expect(within(previewRegion).getByText('create_order')).toBeTruthy();
    expect(within(previewRegion).getByText('swiggy__create_order')).toBeTruthy();
    expect(within(previewRegion).getByText('sha256:abc123')).toBeTruthy();
    expect(within(previewRegion).getByText('clean')).toBeTruthy();
    expect(within(previewRegion).getByText('examples removed')).toBeTruthy();
    expect(within(previewRegion).getByText('Advisory suggestion')).toBeTruthy();
    expect(within(previewRegion).getByText('Place order')).toBeTruthy();
    expect(within(previewRegion).getByText('high risk suggestion')).toBeTruthy();
    expect(within(previewRegion).getByText('ask user default permission')).toBeTruthy();
    expect(within(previewRegion).getByText('Imported into tool review')).toBeTruthy();
    expect(
      within(previewRegion).getByText(
        'Preview suggestions are advisory; import creates admin review records without enabling runtime tools.',
      ),
    ).toBeTruthy();

    fireEvent.click(
      within(previewRegion).getByRole('button', { name: 'Import preview into tool review' }),
    );

    await waitFor(() =>
      expect(importCalls).toContain(
        'http://localhost:4000/admin/tool-preview-runs/preview-run-1/import',
      ),
    );
    expect(screen.getByText('Tool preview imported into admin review.')).toBeTruthy();
    expect(
      within(queue).getByRole('button', { name: 'Approve MCP server submission' }),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('https://mcp.swiggy.example/in?token=raw');
    expect(document.body.textContent).not.toContain('provider-auth-config:swiggy');
    expect(document.body.textContent).not.toContain('raw provider body');
    expect(document.body.textContent).not.toContain('raw-client-secret');
  });

  it('hides MCP tool preview import controls for read-only admins', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const method = init?.method ?? 'GET';

        if (url.endsWith('/admin/session')) {
          return Promise.resolve(adminSessionResponse({ canViewSecurity: true }));
        }
        if (url.endsWith('/admin/registry/summary'))
          return Promise.resolve(adminRegistrySummaryResponse());
        if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
          return Promise.resolve(adminMcpServersResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints')) {
          return Promise.resolve(adminMcpEndpointsResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/tools')) {
          return Promise.resolve(adminMcpToolsResponse());
        }
        if (url.endsWith('/admin/operations/summary')) {
          return Promise.resolve(adminOperationsSummaryResponse());
        }
        if (url.endsWith('/admin/audit-events?limit=25')) {
          return Promise.resolve(adminAuditEventsResponse());
        }
        if (url.endsWith('/admin/provider-submissions') && method === 'GET') {
          return Promise.resolve(adminProviderSubmissionsResponse());
        }
        if (url.endsWith('/admin/mcp-server-submissions') && method === 'GET') {
          return Promise.resolve(adminMcpServerSubmissionsResponse());
        }
        if (url.endsWith('/admin/mcp-server-submissions/mcp-submission-1/validation-runs')) {
          return Promise.resolve(adminMcpEndpointValidationRunsResponse({ status: 'passed' }));
        }
        if (url.endsWith('/admin/mcp-server-submissions/mcp-submission-1/tool-previews')) {
          return Promise.resolve(adminMcpToolPreviewRunsResponse());
        }

        return Promise.resolve(Response.json({}, { status: 404 }));
      }),
    );

    render(<AdminRegistryOverview />);

    const queue = await screen.findByRole('region', {
      name: 'MCP server submission review queue',
    });
    const previewRegion = within(queue).getByRole('region', {
      name: 'Swiggy Instamart MCP tool preview evidence',
    });
    expect(within(previewRegion).getByRole('heading', { name: 'Create order' })).toBeTruthy();
    expect(
      within(previewRegion).queryByRole('button', { name: 'Import preview into tool review' }),
    ).toBeNull();
    expect(
      within(previewRegion).getByText(
        'Read-only admins can review preview evidence but cannot import it.',
      ),
    ).toBeTruthy();
  });

  it('renders MCP endpoint validation evidence and blocks approval when validation failed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const method = init?.method ?? 'GET';

        if (url.endsWith('/admin/session')) {
          return Promise.resolve(
            adminSessionResponse({ canViewSecurity: false, canMutateRegistry: true }),
          );
        }
        if (url.endsWith('/admin/registry/summary'))
          return Promise.resolve(adminRegistrySummaryResponse());
        if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
          return Promise.resolve(adminMcpServersResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints')) {
          return Promise.resolve(adminMcpEndpointsResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/tools')) {
          return Promise.resolve(adminMcpToolsResponse());
        }
        if (url.endsWith('/admin/operations/summary')) {
          return Promise.resolve(adminOperationsSummaryResponse());
        }
        if (url.endsWith('/admin/provider-submissions') && method === 'GET') {
          return Promise.resolve(adminProviderSubmissionsResponse());
        }
        if (url.endsWith('/admin/mcp-server-submissions') && method === 'GET') {
          return Promise.resolve(adminMcpServerSubmissionsResponse());
        }
        if (url.endsWith('/admin/mcp-server-submissions/mcp-submission-1/validation-runs')) {
          return Promise.resolve(adminMcpEndpointValidationRunsResponse({ status: 'failed' }));
        }

        return Promise.resolve(Response.json({}, { status: 404 }));
      }),
    );

    render(<AdminRegistryOverview />);

    const queue = await screen.findByRole('region', {
      name: 'MCP server submission review queue',
    });
    expect(within(queue).getByText('Validation evidence')).toBeTruthy();
    expect(within(queue).getAllByText('failed').length).toBeGreaterThanOrEqual(1);
    expect(
      within(queue).getAllByText('Provider OAuth metadata is unreachable.').length,
    ).toBeGreaterThanOrEqual(1);
    expect(within(queue).getByText('oauth_metadata')).toBeTruthy();
    expect(within(queue).getByText('Validation must pass before approval.')).toBeTruthy();
    expect(
      within(queue).getByRole('button', { name: 'Approve MCP server submission' }),
    ).toBeDisabled();
    expect(within(queue).queryByLabelText('Validation override reason')).toBeNull();
    expect(document.body.textContent).not.toContain('https://mcp.swiggy.example/in?token=raw');
    expect(document.body.textContent).not.toContain('provider-auth-config:swiggy');
    expect(document.body.textContent).not.toContain('raw provider body');
  });

  it('lets security-visible admins approve with an explicit validation override reason', async () => {
    const reviewCalls: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const method = init?.method ?? 'GET';

        if (url.endsWith('/admin/session')) {
          return Promise.resolve(
            adminSessionResponse({ canViewSecurity: true, canMutateRegistry: true }),
          );
        }
        if (url.endsWith('/admin/registry/summary'))
          return Promise.resolve(adminRegistrySummaryResponse());
        if (url.endsWith('/admin/providers')) return Promise.resolve(adminProvidersResponse());
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers')) {
          return Promise.resolve(adminMcpServersResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/endpoints')) {
          return Promise.resolve(adminMcpEndpointsResponse());
        }
        if (url.endsWith('/admin/providers/pinecommerce/mcp-servers/checkout/tools')) {
          return Promise.resolve(adminMcpToolsResponse());
        }
        if (url.endsWith('/admin/operations/summary')) {
          return Promise.resolve(adminOperationsSummaryResponse());
        }
        if (url.endsWith('/admin/audit-events?limit=25')) {
          return Promise.resolve(adminAuditEventsResponse());
        }
        if (url.endsWith('/admin/provider-submissions') && method === 'GET') {
          return Promise.resolve(adminProviderSubmissionsResponse());
        }
        if (url.endsWith('/admin/mcp-server-submissions') && method === 'GET') {
          return Promise.resolve(adminMcpServerSubmissionsResponse());
        }
        if (url.endsWith('/admin/mcp-server-submissions/mcp-submission-1/validation-runs')) {
          return Promise.resolve(adminMcpEndpointValidationRunsResponse({ status: 'failed' }));
        }
        if (
          url.endsWith('/admin/mcp-server-submissions/mcp-submission-1/review') &&
          method === 'POST'
        ) {
          const body = typeof init?.body === 'string' ? init.body : '{}';
          reviewCalls.push(JSON.parse(body));
          return Promise.resolve(
            Response.json({
              submission: {
                ...mcpServerSubmissionFixture(),
                status: 'approved',
                reviewedByUserId: 'admin-1',
                reviewedAt: '2026-05-14T08:07:00.000Z',
              },
            }),
          );
        }

        return Promise.resolve(Response.json({}, { status: 404 }));
      }),
    );

    render(<AdminRegistryOverview />);

    const queue = await screen.findByRole('region', {
      name: 'MCP server submission review queue',
    });
    const overrideInput = within(queue).getByLabelText('Validation override reason');
    fireEvent.change(overrideInput, {
      target: { value: 'Security admin reviewed provider evidence ticket PC-123.' },
    });
    fireEvent.click(within(queue).getByRole('button', { name: 'Approve MCP server submission' }));

    await waitFor(() =>
      expect(reviewCalls).toContainEqual({
        decision: 'approve',
        reviewComment: null,
        validationOverrideReason: 'Security admin reviewed provider evidence ticket PC-123.',
      }),
    );
  });

  it('hides provider submission review controls for read-only admins', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(adminSessionResponse({ canViewSecurity: true }))
        .mockResolvedValueOnce(adminRegistrySummaryResponse())
        .mockResolvedValueOnce(adminProvidersResponse())
        .mockResolvedValueOnce(adminMcpServersResponse())
        .mockResolvedValueOnce(adminMcpEndpointsResponse())
        .mockResolvedValueOnce(adminMcpToolsResponse())
        .mockResolvedValueOnce(adminOperationsSummaryResponse())
        .mockResolvedValueOnce(adminAuditEventsResponse())
        .mockResolvedValueOnce(adminProviderSubmissionsResponse()),
    );

    render(<AdminRegistryOverview />);

    const queue = await screen.findByRole('region', { name: 'Provider submission review queue' });
    expect(within(queue).getByRole('heading', { name: 'Swiggy' })).toBeTruthy();
    expect(within(queue).queryByRole('button', { name: 'Approve submission' })).toBeNull();
    expect(
      within(queue).getByText(
        'Read-only admins can review provider submissions but cannot apply decisions.',
      ),
    ).toBeTruthy();
  });

  it('hides MCP server submission review controls for read-only admins', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(adminSessionResponse({ canViewSecurity: true }))
        .mockResolvedValueOnce(adminRegistrySummaryResponse())
        .mockResolvedValueOnce(adminProvidersResponse())
        .mockResolvedValueOnce(adminMcpServersResponse())
        .mockResolvedValueOnce(adminMcpEndpointsResponse())
        .mockResolvedValueOnce(adminMcpToolsResponse())
        .mockResolvedValueOnce(adminOperationsSummaryResponse())
        .mockResolvedValueOnce(adminAuditEventsResponse())
        .mockResolvedValueOnce(adminProviderSubmissionsResponse())
        .mockResolvedValueOnce(adminMcpServerSubmissionsResponse()),
    );

    render(<AdminRegistryOverview />);

    const queue = await screen.findByRole('region', {
      name: 'MCP server submission review queue',
    });
    expect(within(queue).getByRole('heading', { name: 'Swiggy Instamart MCP' })).toBeTruthy();
    expect(
      within(queue).queryByRole('button', { name: 'Approve MCP server submission' }),
    ).toBeNull();
    expect(
      within(queue).getByText(
        'Read-only admins can review MCP server submissions but cannot apply decisions.',
      ),
    ).toBeTruthy();
  });

  it('shows operations summary and an explicit no-access audit state for read-only admins', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(adminSessionResponse({ canViewSecurity: false }))
        .mockResolvedValueOnce(adminRegistrySummaryResponse())
        .mockResolvedValueOnce(adminProvidersResponse())
        .mockResolvedValueOnce(adminMcpServersResponse())
        .mockResolvedValueOnce(adminMcpEndpointsResponse())
        .mockResolvedValueOnce(adminMcpToolsResponse())
        .mockResolvedValueOnce(adminOperationsSummaryResponse()),
    );

    render(<AdminRegistryOverview />);

    expect(await screen.findByRole('heading', { name: 'Operations summary' })).toBeTruthy();
    expect(screen.getAllByText('Security audit access required').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Pine Commerce').length).toBeGreaterThan(0);
    expect(screen.queryByRole('region', { name: 'Masked audit log' })).toBeNull();
    expect(fetch).not.toHaveBeenCalledWith(
      'http://localhost:4000/admin/audit-events?limit=25',
      expect.anything(),
    );
  });

  it('rejects unmasked unsafe audit metadata without rendering raw values', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(adminSessionResponse({ canViewSecurity: true }))
        .mockResolvedValueOnce(adminRegistrySummaryResponse())
        .mockResolvedValueOnce(adminProvidersResponse())
        .mockResolvedValueOnce(adminMcpServersResponse())
        .mockResolvedValueOnce(adminMcpEndpointsResponse())
        .mockResolvedValueOnce(adminMcpToolsResponse())
        .mockResolvedValueOnce(adminOperationsSummaryResponse())
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              events: [
                {
                  id: 'event_abc123def456',
                  eventType: 'runtime.tool_call_denied',
                  actorUserId: 'user_abc123def456',
                  targetType: 'provider',
                  targetId: 'target_abc123def456',
                  requestId: 'request-1',
                  environment: 'local',
                  decision: 'deny',
                  reason: 'policy_denied',
                  metadata: {
                    token: 'raw-token',
                    provider: 'pinecommerce',
                  },
                  createdAt: '2026-05-10T12:00:00.000Z',
                },
              ],
              limit: 25,
            }),
        }),
    );

    render(<AdminRegistryOverview />);

    expect(
      await screen.findByText(
        'Pine Connect could not load masked audit events. Try again shortly.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Masked audit log' })).toBeNull();
    expect(document.body.textContent).not.toContain('raw-token');
    expect(document.body.textContent).not.toContain('token');
  });

  it('rejects unmasked unsafe audit reasons without rendering raw values', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(adminSessionResponse({ canViewSecurity: true }))
        .mockResolvedValueOnce(adminRegistrySummaryResponse())
        .mockResolvedValueOnce(adminProvidersResponse())
        .mockResolvedValueOnce(adminMcpServersResponse())
        .mockResolvedValueOnce(adminMcpEndpointsResponse())
        .mockResolvedValueOnce(adminMcpToolsResponse())
        .mockResolvedValueOnce(adminOperationsSummaryResponse())
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              events: [
                {
                  id: 'event_abc123def456',
                  eventType: 'runtime.tool_call_denied',
                  actorUserId: 'user_abc123def456',
                  targetType: 'provider',
                  targetId: 'target_abc123def456',
                  requestId: 'request-1',
                  environment: 'local',
                  decision: 'deny',
                  reason: 'provider failed at https://mcp.example.test/secret?token=raw-token',
                  metadata: {
                    provider: 'pinecommerce',
                  },
                  createdAt: '2026-05-10T12:00:00.000Z',
                },
              ],
              limit: 25,
            }),
        }),
    );

    render(<AdminRegistryOverview />);

    expect(
      await screen.findByText(
        'Pine Connect could not load masked audit events. Try again shortly.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Masked audit log' })).toBeNull();
    expect(document.body.textContent).not.toContain('mcp.example.test');
    expect(document.body.textContent).not.toContain('raw-token');
  });

  it('shows safe operations errors without raw provider details', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(adminSessionResponse({ canViewSecurity: true }))
        .mockResolvedValueOnce(adminRegistrySummaryResponse())
        .mockResolvedValueOnce(adminProvidersResponse())
        .mockResolvedValueOnce(adminMcpServersResponse())
        .mockResolvedValueOnce(adminMcpEndpointsResponse())
        .mockResolvedValueOnce(adminMcpToolsResponse())
        .mockResolvedValueOnce({
          ok: false,
          status: 503,
          json: () =>
            Promise.resolve({
              error: 'admin_operations_summary_unavailable',
              message: 'Pine Connect could not load operations summary. Try again shortly.',
              endpointUrl: 'https://provider.example.com/mcp?token=raw-token',
            }),
        })
        .mockResolvedValueOnce(adminAuditEventsResponse()),
    );

    render(<AdminRegistryOverview />);

    expect(
      await screen.findByText('Pine Connect could not load operations summary. Try again shortly.'),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Governance overview' })).toBeTruthy();
    expect(document.body.textContent).not.toContain('https://provider.example.com');
    expect(document.body.textContent).not.toContain('raw-token');
  });
});

function adminSessionResponse({
  canViewSecurity,
  canReadRegistry = true,
  canMutateRegistry = false,
  canReadCommercial,
  canMutateCommercial,
  canGenerateCommercialReports,
  roles,
}: {
  readonly canViewSecurity: boolean;
  readonly canReadRegistry?: boolean;
  readonly canMutateRegistry?: boolean;
  readonly canReadCommercial?: boolean;
  readonly canMutateCommercial?: boolean;
  readonly canGenerateCommercialReports?: boolean;
  readonly roles?: readonly string[];
}) {
  const resolvedRoles =
    roles ??
    (canMutateRegistry
      ? ['pine_admin']
      : canViewSecurity
        ? ['pine_security_admin']
        : ['pine_readonly_admin']);
  const role = resolvedRoles.includes('pine_admin')
    ? 'pine_admin'
    : resolvedRoles.includes('pine_security_admin')
      ? 'pine_security_admin'
      : resolvedRoles.includes('pine_commercial_operator')
        ? 'pine_commercial_operator'
        : resolvedRoles.includes('organization_admin')
          ? 'organization_admin'
          : 'pine_readonly_admin';
  const resolvedCanReadCommercial =
    canReadCommercial ??
    (resolvedRoles.includes('pine_admin') ||
      resolvedRoles.includes('pine_readonly_admin') ||
      resolvedRoles.includes('pine_commercial_operator'));
  const resolvedCanMutateCommercial =
    canMutateCommercial ?? resolvedRoles.includes('pine_commercial_operator');
  const resolvedCanGenerateCommercialReports =
    canGenerateCommercialReports ?? resolvedRoles.includes('pine_commercial_operator');

  return {
    ok: true,
    json: () =>
      Promise.resolve({
        authenticated: true,
        user: {
          id: 'admin-1',
          email: 'admin@example.com',
          displayName: 'Admin User',
          roles: resolvedRoles,
        },
        adminAccess: {
          isAdmin: true,
          canReadRegistry,
          canMutateRegistry,
          canViewSecurity,
          canReadCommercial: resolvedCanReadCommercial,
          canMutateCommercial: resolvedCanMutateCommercial,
          canGenerateCommercialReports: resolvedCanGenerateCommercialReports,
          role,
        },
      }),
  };
}

function adminRegistrySummaryResponse() {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        summary: {
          environment: 'local',
          providerCount: 1,
          mcpServerCount: 1,
          endpointCount: 1,
          toolCount: 1,
          disabledObjectCount: 0,
        },
      }),
  };
}

function adminCommercialProfilesResponse() {
  const payload = adminCommercialProfilesResponsePayload();

  return {
    ok: true,
    json: () => Promise.resolve(payload),
  };
}

function adminCommercialProfilesResponsePayload() {
  return {
    profiles: [
      {
        id: '44444444-4444-4444-8444-444444444444',
        providerId: '22222222-2222-4222-8222-222222222222',
        environment: 'local',
        planKey: 'growth',
        commercialStatus: 'active',
        billingAccountRef: 'acct.swiggy.local',
        billingContactRef: 'contact.ops.local',
        effectiveFrom: '2026-05-01T00:00:00.000Z',
        effectiveUntil: null,
        safeNotes: 'Aggregate reporting enabled for commercial operations.',
        createdAt: '2026-05-17T00:00:00.000Z',
        updatedAt: '2026-05-17T00:00:00.000Z',
      },
    ],
  };
}

function adminCommercialReportFixture() {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    providerId: '22222222-2222-4222-8222-222222222222',
    environment: 'local',
    periodStart: '2026-05-01T00:00:00.000Z',
    periodEnd: '2026-05-16T00:00:00.000Z',
    reportKind: 'provider_usage_summary',
    format: 'json',
    generatedAt: '2026-05-16T00:00:00.000Z',
    createdAt: '2026-05-16T00:00:00.000Z',
    artifact: {
      containsUserLevelData: false,
      containsRawPayloads: false,
      containsSecrets: false,
      containsPaymentCredentials: false,
      provider: {
        id: 'provider_abc123def456',
        slug: 'swiggy',
        displayName: 'Swiggy',
      },
      environment: 'local',
      generatedAt: '2026-05-16T00:00:00.000Z',
      window: {
        from: '2026-05-01T00:00:00.000Z',
        to: '2026-05-16T00:00:00.000Z',
        bucket: 'day',
        retentionDays: 30,
      },
      privacy: {
        smallCountThreshold: 5,
        suppressed: false,
      },
      freshness: {
        lastEventAt: '2026-05-15T12:00:00.000Z',
        stalenessSeconds: 43200,
      },
      totals: {
        toolCallCount: 42,
        allowedCount: 40,
        deniedCount: 2,
        errorCount: 0,
        confirmationRequiredCount: 0,
        reconnectRequiredCount: 0,
        listingViewCount: 9,
        connectStartCount: 3,
        validationPassCount: 6,
        validationFailCount: 0,
      },
      latencyBands: {
        under250Ms: 20,
        under1000Ms: 22,
        under5000Ms: 0,
        over5000Ms: 0,
        unknown: 0,
      },
      denialReasons: [
        {
          category: 'permission_denied',
          count: 2,
          suppressed: false,
        },
      ],
      buckets: [
        {
          start: '2026-05-15T00:00:00.000Z',
          end: '2026-05-16T00:00:00.000Z',
          toolCallCount: 42,
          allowedCount: 40,
          deniedCount: 2,
          errorCount: 0,
          confirmationRequiredCount: 0,
          reconnectRequiredCount: 0,
          listingViewCount: 9,
          connectStartCount: 3,
          suppressed: false,
        },
      ],
      validationHealth: {
        latestStatus: 'passed',
        passedCount: 6,
        failedCount: 0,
        suppressed: false,
        lastRunAt: '2026-05-15T12:00:00.000Z',
      },
    },
  };
}

function adminProvidersResponse() {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        providers: [
          {
            providerSlug: 'pinecommerce',
            providerDisplayName: 'Pine Commerce',
            description: 'Commerce provider registry row.',
            status: 'active',
            mcpServerCount: 1,
            activeMcpServerCount: 1,
            toolCount: 1,
            endpointEnvironmentCount: 1,
          },
        ],
      }),
  };
}

function adminMcpServersResponse() {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        mcpServers: [
          {
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'checkout',
            mcpServerDisplayName: 'Checkout MCP',
            description: 'Checkout tools.',
            categorySlug: 'commerce_ops',
            authBoundary: 'mcp_server',
            status: 'active',
            endpointCount: 1,
            activeEndpointCount: 1,
            toolCount: 1,
            highRiskToolCount: 0,
            restrictedToolCount: 0,
          },
        ],
      }),
  };
}

function adminMcpEndpointsResponse() {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        endpoints: [
          {
            id: 'endpoint-1',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'checkout',
            environment: 'local',
            endpointHost: 'provider.example.com',
            endpointPath: '/mcp',
            transport: 'streamable_http',
            authType: 'oauth2',
            hasAuthConfigRef: true,
            status: 'active',
          },
        ],
      }),
  };
}

function adminMcpToolsResponse() {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        tools: [
          {
            id: 'tool-1',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'checkout',
            name: 'create_order',
            wireName: 'create_order',
            displayName: 'Create order',
            description: 'Create an order.',
            inputSchema: { type: 'object', properties: { orderId: { type: 'string' } } },
            outputSchema: { type: 'object', properties: {} },
            requiredScopes: ['orders.write'],
            riskLevel: 'medium',
            defaultPermission: 'ask_user',
            defaultVisibility: 'visible',
            status: 'active',
            discoveredAt: '2026-05-10T12:00:00.000Z',
          },
        ],
      }),
  };
}

function adminOperationsSummaryResponse() {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        environment: 'local',
        generatedAt: '2026-05-10T12:05:00.000Z',
        totals: {
          providerCount: 1,
          mcpServerCount: 1,
          endpointCount: 1,
          toolCount: 1,
          healthyProviderCount: 0,
          degradedProviderCount: 1,
          unavailableProviderCount: 0,
        },
        providers: [
          {
            providerId: 'provider_abc123def456',
            providerSlug: 'pinecommerce',
            displayName: 'Pine Commerce',
            environment: 'local',
            status: 'degraded',
            enabled: true,
            mcpServerCount: 1,
            endpointCount: 1,
            toolCount: 1,
            recentDenyCount: 1,
            recentErrorCount: 0,
            lastSignal: {
              eventType: 'runtime.tool_call_denied',
              decision: 'deny',
              reason: 'policy_denied',
              createdAt: '2026-05-10T12:00:00.000Z',
            },
          },
        ],
      }),
  };
}

function adminAuditEventsResponse() {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        events: [
          {
            id: 'event_abc123def456',
            eventType: 'runtime.tool_call_denied',
            actorUserId: 'user_abc123def456',
            targetType: 'provider',
            targetId: 'target_abc123def456',
            requestId: 'request-1',
            environment: 'local',
            decision: 'deny',
            reason: 'policy_denied',
            metadata: {
              providerSlug: 'pinecommerce',
              redacted_1: '[redacted]',
              nested: {
                redacted_0: '[redacted]',
              },
            },
            createdAt: '2026-05-10T12:00:00.000Z',
          },
        ],
        limit: 25,
      }),
  };
}

function adminProviderSubmissionsResponse() {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        submissions: [providerSubmissionFixture()],
      }),
  };
}

function adminSubmissionReviewsResponse() {
  return Response.json({
    reviews: [
      {
        resourceType: 'provider_submission',
        resourceId: '11111111-1111-4111-8111-111111111111',
        providerId: 'provider-1',
        providerSlug: 'swiggy',
        title: 'Swiggy provider profile',
        status: 'submitted',
        riskSummary: 'ready',
        validationStatus: 'not_required',
        toolPreviewStatus: 'not_required',
        securityReviewStatus: 'passed',
        lastActivityAt: '2026-05-15T08:00:00.000Z',
        endpointUrl: 'https://provider.example.test/mcp?token=raw',
      },
      {
        resourceType: 'mcp_server_submission',
        resourceId: '22222222-2222-4222-8222-222222222222',
        providerId: 'provider-1',
        providerSlug: 'swiggy',
        title: 'Swiggy Instamart MCP',
        status: 'submitted',
        riskSummary: 'production gate required',
        validationStatus: 'passed',
        toolPreviewStatus: 'completed',
        securityReviewStatus: 'required',
        lastActivityAt: '2026-05-15T08:01:00.000Z',
        authConfigRef: 'raw-auth-ref',
      },
    ],
  });
}

function adminSubmissionReviewDetailResponse(
  resourceType: 'provider_submission' | 'mcp_server_submission',
) {
  const resourceId =
    resourceType === 'provider_submission'
      ? '11111111-1111-4111-8111-111111111111'
      : '22222222-2222-4222-8222-222222222222';
  const title =
    resourceType === 'provider_submission' ? 'Swiggy provider profile' : 'Swiggy Instamart MCP';

  return Response.json({
    review: {
      item: {
        resourceType,
        resourceId,
        providerId: 'provider-1',
        providerSlug: 'swiggy',
        title,
        status: 'submitted',
        riskSummary: resourceType === 'provider_submission' ? 'ready' : 'production gate required',
        validationStatus: resourceType === 'provider_submission' ? 'not_required' : 'passed',
        toolPreviewStatus: resourceType === 'provider_submission' ? 'not_required' : 'completed',
        securityReviewStatus: resourceType === 'provider_submission' ? 'passed' : 'required',
        lastActivityAt: '2026-05-15T08:01:00.000Z',
        endpointUrl: 'https://provider.example.test/mcp?token=raw',
      },
      checklist: {
        id: `checklist-${resourceType}`,
        resourceType,
        resourceId,
        providerId: 'provider-1',
        securityReviewStatus: resourceType === 'provider_submission' ? 'passed' : 'required',
        validationReviewStatus: resourceType === 'provider_submission' ? 'not_required' : 'passed',
        toolPreviewReviewStatus:
          resourceType === 'provider_submission' ? 'not_required' : 'required',
        riskReviewStatus: resourceType === 'provider_submission' ? 'not_required' : 'required',
        productionGateStatus: resourceType === 'provider_submission' ? 'passed' : 'required',
        safeSummary:
          resourceType === 'provider_submission'
            ? 'Provider profile reviewed.'
            : 'Security review required for high-risk tools.',
        updatedByUserId: 'admin-1',
        createdAt: '2026-05-15T08:00:00.000Z',
        updatedAt: '2026-05-15T08:01:00.000Z',
        authConfigRef: 'raw-auth-ref',
      },
      validationSummary: {
        status: resourceType === 'provider_submission' ? 'not_required' : 'passed',
      },
      toolPreviewSummary: {
        status: resourceType === 'provider_submission' ? 'not_required' : 'completed',
      },
      events: [
        {
          id: `event-${resourceType}`,
          resourceType,
          resourceId,
          providerId: 'provider-1',
          actorUserId: 'admin-1',
          eventType: 'admin.review_comment_added',
          decision: 'none',
          visibility: 'developer_visible',
          safeMessage: 'Please provide production evidence.',
          safeReasonCode: 'developer_feedback',
          metadata: {
            safeTicket: 'PC-123',
            endpointUrl: 'https://provider.example.test/mcp?token=raw',
            providerResponseBody: '{"token":"raw"}',
          },
          requestId: 'request-1',
          createdAt: '2026-05-15T08:02:00.000Z',
          authMetadata: { clientSecret: 'raw-secret' },
        },
      ],
    },
  });
}

function adminSubmissionReviewDecisionResponse() {
  return Response.json({
    submission: {
      id: '22222222-2222-4222-8222-222222222222',
      status: 'approved',
      reviewComment: 'Approved by Pine admin.',
      endpointUrl: 'https://provider.example.test/mcp?token=raw',
    },
    event: {
      id: 'event-decision',
      resourceType: 'mcp_server_submission',
      resourceId: '22222222-2222-4222-8222-222222222222',
      providerId: 'provider-1',
      actorUserId: 'admin-1',
      eventType: 'admin.review_decision_applied',
      decision: 'allow',
      visibility: 'developer_visible',
      safeMessage: 'Approved by Pine admin.',
      safeReasonCode: 'approved',
      metadata: { decision: 'approve', providerResponseBody: '{"token":"raw"}' },
      requestId: 'request-decision',
      createdAt: '2026-05-15T08:05:00.000Z',
    },
  });
}

function providerSubmissionFixture() {
  return {
    id: 'submission-1',
    providerId: 'provider-1',
    createdByUserId: 'developer-1',
    updatedByUserId: 'developer-1',
    submittedByUserId: 'developer-1',
    reviewedByUserId: null,
    status: 'submitted',
    providerSlug: 'swiggy',
    providerDisplayName: 'Swiggy',
    description: 'Quick commerce provider profile.',
    supportEmail: 'support@swiggy.example',
    supportUrl: null,
    businessWebsiteUrl: 'https://swiggy.example',
    documentationUrl: null,
    categorySlug: 'quick-commerce',
    businessMetadata: { operatingCountries: ['IN'] },
    reviewComment: null,
    createdAt: '2026-05-14T08:00:00.000Z',
    updatedAt: '2026-05-14T08:01:00.000Z',
    submittedAt: '2026-05-14T08:02:00.000Z',
    reviewedAt: null,
    refreshToken: 'provider-secret',
  };
}

function adminMcpServerSubmissionsResponse() {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        submissions: [mcpServerSubmissionFixture()],
      }),
  };
}

function adminMcpEndpointValidationRunsResponse({
  status,
}: {
  readonly status: 'passed' | 'failed' | 'blocked';
}) {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        validationRuns: [
          {
            id: 'validation-run-1',
            serverSubmissionId: 'mcp-submission-1',
            endpointSubmissionId: 'endpoint-submission-1',
            providerId: 'provider-1',
            requestedByUserId: 'developer-1',
            requestId: 'request-1',
            queueJobId: 'queue-job-1',
            status,
            environment: 'local',
            transport: 'streamable_http',
            authType: 'oauth2',
            endpointHost: 'mcp.swiggy.example',
            endpointPath: '/in',
            safeSummary:
              status === 'passed'
                ? 'Endpoint validation passed.'
                : 'OAuth metadata could not be reached.',
            safeFailureCode: status === 'passed' ? null : 'oauth_metadata_unreachable',
            safeFailureMessage:
              status === 'passed' ? null : 'Provider OAuth metadata is unreachable.',
            attemptCount: 1,
            durationMs: 120,
            startedAt: '2026-05-14T08:01:00.000Z',
            completedAt: '2026-05-14T08:01:02.000Z',
            createdAt: '2026-05-14T08:00:00.000Z',
            updatedAt: '2026-05-14T08:01:02.000Z',
            checks: [
              {
                id: 'check-1',
                validationRunId: 'validation-run-1',
                checkType: 'oauth_metadata',
                status: status === 'passed' ? 'passed' : 'failed',
                safeCode: status === 'passed' ? null : 'oauth_metadata_unreachable',
                safeMessage:
                  status === 'passed'
                    ? 'OAuth metadata is reachable.'
                    : 'Provider OAuth metadata is unreachable.',
                httpStatus: status === 'passed' ? 200 : 503,
                retryable: status !== 'passed',
                durationMs: 119,
                safeMetadata: {
                  metadataReachable: status === 'passed',
                  providerResponse: 'raw provider body',
                },
                createdAt: '2026-05-14T08:00:00.000Z',
                updatedAt: '2026-05-14T08:01:02.000Z',
                endpointUrl: 'https://mcp.swiggy.example/in?token=raw',
              },
            ],
            endpointUrl: 'https://mcp.swiggy.example/in?token=raw',
            authConfigRef: 'provider-auth-config:swiggy',
          },
        ],
      }),
  };
}

function adminMcpToolPreviewRunsResponse() {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        previewRuns: [
          {
            id: 'preview-run-1',
            serverSubmissionId: 'mcp-submission-1',
            endpointSubmissionId: 'endpoint-submission-1',
            validationRunId: 'validation-run-1',
            providerId: 'provider-1',
            requestedByUserId: 'developer-1',
            requestId: 'request-1',
            status: 'completed',
            environment: 'local',
            safeFailureCode: null,
            safeFailureMessage: null,
            toolCount: 1,
            createdAt: '2026-05-14T08:00:00.000Z',
            updatedAt: '2026-05-14T08:01:00.000Z',
            completedAt: '2026-05-14T08:01:00.000Z',
            importedAt: null,
            importedByUserId: null,
            items: [mcpToolPreviewItemFixture()],
          },
          {
            id: 'preview-run-2',
            serverSubmissionId: 'mcp-submission-1',
            endpointSubmissionId: 'endpoint-submission-1',
            validationRunId: 'validation-run-1',
            providerId: 'provider-1',
            requestedByUserId: 'developer-1',
            requestId: 'request-2',
            status: 'completed',
            environment: 'local',
            safeFailureCode: null,
            safeFailureMessage: null,
            toolCount: 0,
            createdAt: '2026-05-14T07:00:00.000Z',
            updatedAt: '2026-05-14T07:02:00.000Z',
            completedAt: '2026-05-14T07:02:00.000Z',
            importedAt: '2026-05-14T07:03:00.000Z',
            importedByUserId: 'admin-1',
            items: [],
          },
        ],
        endpointUrl: 'https://mcp.swiggy.example/in?token=raw',
        authConfigRef: 'provider-auth-config:swiggy',
        providerResponseBody: 'raw provider body',
      }),
  };
}

function adminMcpToolPreviewImportResponse() {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        previewRun: {
          id: 'preview-run-1',
          serverSubmissionId: 'mcp-submission-1',
          endpointSubmissionId: 'endpoint-submission-1',
          validationRunId: 'validation-run-1',
          providerId: 'provider-1',
          requestedByUserId: 'developer-1',
          requestId: 'request-1',
          status: 'completed',
          environment: 'local',
          safeFailureCode: null,
          safeFailureMessage: null,
          toolCount: 1,
          createdAt: '2026-05-14T08:00:00.000Z',
          updatedAt: '2026-05-14T08:02:00.000Z',
          completedAt: '2026-05-14T08:01:00.000Z',
          importedAt: '2026-05-14T08:02:00.000Z',
          importedByUserId: 'admin-1',
          items: [mcpToolPreviewItemFixture()],
        },
        tools: [
          {
            id: 'tool-1',
            providerSlug: 'swiggy',
            mcpServerSlug: 'instamart',
            name: 'create_order',
            wireName: 'swiggy__create_order',
            displayName: 'Place order',
            description: 'Place an ecommerce order.',
            inputSchema: { type: 'object', properties: { cartId: { type: 'string' } } },
            outputSchema: { type: 'object', properties: {} },
            requiredScopes: [],
            riskLevel: 'medium',
            defaultPermission: 'ask_user',
            defaultVisibility: 'hidden',
            status: 'draft',
            discoveredAt: '2026-05-14T08:02:00.000Z',
          },
        ],
      }),
  };
}

function mcpToolPreviewItemFixture() {
  return {
    id: 'preview-item-1',
    previewRunId: 'preview-run-1',
    nativeName: 'create_order',
    wireName: 'swiggy__create_order',
    displayName: 'Create order',
    description: 'Create an order.',
    inputSchema: { type: 'object', properties: { cartId: { type: 'string' } } },
    outputSchema: { type: 'object', properties: {} },
    schemaFingerprint: 'sha256:abc123',
    maskingStatus: 'clean',
    safeWarnings: ['examples removed'],
    createdAt: '2026-05-14T08:00:00.000Z',
    updatedAt: '2026-05-14T08:00:00.000Z',
    suggestion: {
      id: 'suggestion-1',
      previewItemId: 'preview-item-1',
      suggestedDisplayName: 'Place order',
      suggestedDescription: 'Place an ecommerce order.',
      suggestedCategorySlug: 'commerce',
      suggestedRiskLevel: 'high',
      suggestedDefaultPermission: 'ask_user',
      developerNotes: null,
      updatedByUserId: 'developer-1',
      createdAt: '2026-05-14T08:00:00.000Z',
      updatedAt: '2026-05-14T08:01:00.000Z',
    },
    endpointUrl: 'https://mcp.swiggy.example/in?token=raw',
    authConfigRef: 'provider-auth-config:swiggy',
    authMetadata: { clientSecret: 'raw-client-secret' },
  };
}

function adminMarketplaceListingFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: 'listing-1',
    providerId: 'provider-1',
    providerSlug: 'swiggy',
    providerDisplayName: 'Swiggy',
    mcpServerId: 'mcp-server-1',
    mcpServerSlug: 'swiggy-food',
    mcpServerDisplayName: 'Swiggy Food',
    status: 'submitted',
    title: 'Swiggy Food Ordering',
    slug: 'swiggy-food-ordering',
    shortDescription: 'Order food from Swiggy.',
    longDescription: 'Safe marketplace listing copy.',
    categorySlugs: ['food'],
    tags: ['orders'],
    targetEnvironments: ['prod'],
    documentationUrl: 'https://docs.swiggy.example/food',
    supportUrl: 'https://support.swiggy.example/food',
    termsUrl: 'https://swiggy.example/terms',
    privacyUrl: 'https://swiggy.example/privacy',
    logoAssetRef: 'asset://logos/swiggy-food',
    screenshotAssetRefs: ['asset://screenshots/order-flow', 'asset://screenshots/status'],
    securityReviewRequired: true,
    createdByUserId: 'developer-1',
    updatedByUserId: null,
    submittedByUserId: 'developer-1',
    reviewedByUserId: null,
    publishedByUserId: null,
    unpublishedByUserId: null,
    reviewSummary: 'Looks ready for publication.',
    changeRequestSummary: null,
    createdAt: '2026-05-16T08:00:00.000Z',
    updatedAt: '2026-05-16T08:00:00.000Z',
    submittedAt: '2026-05-16T08:01:00.000Z',
    reviewedAt: null,
    publishedAt: null,
    unpublishedAt: null,
    endpointUrl: 'https://mcp.swiggy.example/in?token=raw-token',
    authConfigRef: 'provider-auth-config:swiggy',
    rawReviewNotes: 'internal note with secret',
    rawValidationBody: 'raw validation body with secret',
    ...overrides,
  };
}

function mcpServerSubmissionFixture() {
  return {
    id: 'mcp-submission-1',
    providerId: 'provider-1',
    mcpServerId: null,
    createdByUserId: 'developer-1',
    updatedByUserId: 'developer-1',
    submittedByUserId: 'developer-1',
    reviewedByUserId: null,
    status: 'submitted',
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    mcpServerDisplayName: 'Swiggy Instamart MCP',
    description: 'Quick commerce MCP tools.',
    categorySlug: 'quick-commerce',
    authBoundary: 'provider',
    reviewComment: null,
    endpoints: [
      {
        id: 'endpoint-submission-1',
        environment: 'local',
        endpointHost: 'mcp.swiggy.example',
        endpointPath: '/in',
        transport: 'streamable_http',
        authType: 'oauth2',
        authBoundary: 'provider',
        hasAuthConfigRef: true,
        hasAuthSecret: true,
        hasAuthMetadata: true,
        status: 'draft',
        endpointUrl: 'https://mcp.swiggy.example/in?token=raw',
        authConfigRef: 'provider-auth-config:swiggy',
        authSecret: 'raw-mcp-secret',
        authMetadata: { clientSecret: 'raw-client-secret' },
        createdAt: '2026-05-14T08:04:30.000Z',
        updatedAt: '2026-05-14T08:05:30.000Z',
      },
    ],
    createdAt: '2026-05-14T08:04:00.000Z',
    updatedAt: '2026-05-14T08:05:00.000Z',
    submittedAt: '2026-05-14T08:06:00.000Z',
    reviewedAt: null,
  };
}
