import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { AdminSessionResponse } from '../../lib/admin-api-client.js';
import { AdminShell } from './admin-shell.js';

describe('AdminShell', () => {
  afterEach(() => {
    cleanup();
  });

  it('uses grouped compact admin route navigation links and exposes account/customer navigation', () => {
    render(
      <AdminShell
        currentUser={{
          id: 'admin-1',
          email: 'local-admin@pineconnect.local',
          displayName: 'Local Admin',
          roles: ['pine_admin'],
        }}
        adminAccess={adminAccess({ canReadCommercial: false })}
        environment="uat"
        organizationLabel="Acme Operations"
        role="pine_admin"
      >
        <p>Admin workspace</p>
      </AdminShell>,
    );

    const topNav = screen.getByRole('navigation', { name: 'Admin sections' });
    expect(within(topNav).getByRole('link', { name: 'Overview' }).getAttribute('href')).toBe(
      '/admin',
    );
    expect(within(topNav).getByRole('link', { name: 'Providers' }).getAttribute('href')).toBe(
      '/admin/providers',
    );
    expect(within(topNav).getByRole('link', { name: 'MCP' }).getAttribute('href')).toBe(
      '/admin/mcp-servers',
    );
    expect(within(topNav).getByRole('link', { name: 'Tools' }).getAttribute('href')).toBe(
      '/admin/tool-policy',
    );
    expect(
      within(topNav).getByRole('link', { name: 'Organizations' }).getAttribute('href'),
    ).toBe('/admin/organization-policy');
    expect(within(topNav).getByRole('link', { name: 'Commercial' }).getAttribute('href')).toBe(
      '/admin/commercial',
    );
    expect(within(topNav).getByRole('link', { name: 'Operations' }).getAttribute('href')).toBe(
      '/admin/operations',
    );
    expect(within(topNav).getByRole('link', { name: 'Audit' }).getAttribute('href')).toBe(
      '/admin/audit',
    );
    expect(topNav.textContent).not.toContain('#');

    const sidebar = screen.getByRole('navigation', { name: 'Admin management links' });
    expect(within(sidebar).getByText('Governance')).toBeTruthy();
    expect(within(sidebar).getByText('Registry')).toBeTruthy();
    expect(within(sidebar).getAllByText('Operations').length).toBeGreaterThan(0);
    expect(within(sidebar).getAllByText('Account').length).toBeGreaterThan(0);
    expect(within(sidebar).getByRole('link', { name: 'Overview' }).getAttribute('href')).toBe(
      '/admin',
    );
    expect(within(sidebar).getByRole('link', { name: 'Providers' }).getAttribute('href')).toBe(
      '/admin/providers',
    );
    expect(within(sidebar).getByRole('link', { name: 'MCP' }).getAttribute('href')).toBe(
      '/admin/mcp-servers',
    );
    expect(
      within(sidebar).getByRole('link', { name: 'Organizations' }).getAttribute('href'),
    ).toBe('/admin/organization-policy');
    expect(within(sidebar).getByRole('link', { name: /Commercial/u }).getAttribute('href')).toBe(
      '/admin/commercial',
    );
    expect(within(sidebar).getByText('Commercial access required')).toBeTruthy();
    expect(
      within(sidebar).getByRole('link', { name: 'Runtime Safety' }).getAttribute('href'),
    ).toBe('/admin/security');
    expect(
      within(sidebar).getByRole('link', { name: 'Admin account' }).getAttribute('href'),
    ).toBe('/account');
    expect(
      within(sidebar).getByRole('link', { name: 'Developer portal' }).getAttribute('href'),
    ).toBe('/developer');
    expect(
      within(sidebar).getByRole('link', { name: 'Customer portal' }).getAttribute('href'),
    ).toBe('/connectors');
    expect(screen.getByText('local-admin@pineconnect.local')).toBeTruthy();
    expect(screen.getByText('pine_admin')).toBeTruthy();
    expect(screen.getByText('Env: uat')).toBeTruthy();
    expect(screen.getByText('Org: Acme Operations')).toBeTruthy();
    expect(screen.getByText('Registry editor')).toBeTruthy();
    expect(screen.getByText('8 capabilities')).toBeTruthy();
  });

  it('renders MCP Nexus mobile navigation and profile actions for admin routes', () => {
    render(
      <AdminShell
        activeSection="audit"
        currentUser={{
          id: 'admin-1',
          email: 'local-admin@pineconnect.local',
          displayName: 'Local Admin',
          roles: ['pine_admin'],
        }}
        adminAccess={adminAccess()}
        role="pine_admin"
      >
        <p>Admin workspace</p>
      </AdminShell>,
    );

    const mobileNav = screen.getByRole('navigation', { name: 'Admin mobile navigation' });
    expect(
      within(mobileNav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Overview', 'Organizations', 'MCP', 'Operations', 'Audit']);
    expect(within(mobileNav).getByRole('link', { name: 'Overview' }).getAttribute('href')).toBe(
      '/admin',
    );
    expect(within(mobileNav).getByRole('link', { name: 'Audit' }).getAttribute('aria-current')).toBe(
      'page',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open profile menu for Local Admin' }));

    const profileMenu = screen.getByRole('menu', { name: 'Profile actions' });
    expect(within(profileMenu).getByRole('menuitem', { name: 'View profile' })).toHaveAttribute(
      'href',
      '/account',
    );
    expect(within(profileMenu).getByRole('menuitem', { name: 'Security' })).toHaveAttribute(
      'href',
      '/admin/security',
    );
    expect(within(profileMenu).getByRole('menuitem', { name: 'Customer portal' })).toHaveAttribute(
      'href',
      '/connectors',
    );
  });
});

function adminAccess(
  overrides: Partial<AdminSessionResponse['adminAccess']> = {},
): AdminSessionResponse['adminAccess'] {
  return {
    isAdmin: true,
    canReadRegistry: true,
    canMutateRegistry: true,
    canViewSecurity: true,
    canReadRuntimeSafety: true,
    canActivateRuntimeSafetyKillSwitch: false,
    canDeactivateRuntimeSafetyKillSwitch: false,
    canUpdateRuntimeSafetyPolicy: true,
    canReadOrganizationMarketplacePolicy: true,
    canMutateOrganizationMarketplacePolicy: true,
    canReadCommercial: true,
    canMutateCommercial: true,
    canGenerateCommercialReports: true,
    role: 'pine_admin',
    ...overrides,
  };
}
