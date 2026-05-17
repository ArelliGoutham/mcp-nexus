import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AdminShell } from './admin-shell.js';

describe('AdminShell', () => {
  afterEach(() => {
    cleanup();
  });

  it('uses distinct admin route navigation links and exposes account/customer navigation', () => {
    render(
      <AdminShell
        currentUser={{
          id: 'admin-1',
          email: 'local-admin@pineconnect.local',
          displayName: 'Local Admin',
          roles: ['pine_admin'],
        }}
        role="pine_admin"
      >
        <p>Admin workspace</p>
      </AdminShell>,
    );

    const topNav = screen.getByRole('navigation', { name: 'Admin sections' });
    expect(within(topNav).getByRole('link', { name: 'Registry' }).getAttribute('href')).toBe(
      '/admin',
    );
    expect(within(topNav).getByRole('link', { name: 'Providers' }).getAttribute('href')).toBe(
      '/admin/providers',
    );
    expect(within(topNav).getByRole('link', { name: 'MCP Servers' }).getAttribute('href')).toBe(
      '/admin/mcp-servers',
    );
    expect(within(topNav).getByRole('link', { name: 'Tool Policy' }).getAttribute('href')).toBe(
      '/admin/tool-policy',
    );
    expect(
      within(topNav).getByRole('link', { name: 'Organization Policy' }).getAttribute('href'),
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
    expect(within(sidebar).getByRole('link', { name: 'Dashboard' }).getAttribute('href')).toBe(
      '/admin',
    );
    expect(within(sidebar).getByRole('link', { name: 'Providers' }).getAttribute('href')).toBe(
      '/admin/providers',
    );
    expect(within(sidebar).getByRole('link', { name: 'MCP Servers' }).getAttribute('href')).toBe(
      '/admin/mcp-servers',
    );
    expect(
      within(sidebar).getByRole('link', { name: 'Organization Policy' }).getAttribute('href'),
    ).toBe('/admin/organization-policy');
    expect(within(sidebar).getByRole('link', { name: 'Commercial' }).getAttribute('href')).toBe(
      '/admin/commercial',
    );
    expect(
      within(sidebar).getByRole('link', { name: 'Admin account' }).getAttribute('href'),
    ).toBe('/account');
    expect(
      within(sidebar).getByRole('link', { name: 'Developer portal' }).getAttribute('href'),
    ).toBe('/developer');
    expect(
      within(sidebar).getByRole('link', { name: 'Customer portal' }).getAttribute('href'),
    ).toBe('/connectors');
  });
});
