import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AdminShell } from './admin-shell.js';

describe('AdminShell', () => {
  afterEach(() => {
    cleanup();
  });

  it('uses distinct in-page admin navigation links and exposes account/customer navigation', () => {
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
      '/admin#registry',
    );
    expect(within(topNav).getByRole('link', { name: 'Providers' }).getAttribute('href')).toBe(
      '/admin#providers',
    );
    expect(within(topNav).getByRole('link', { name: 'MCP Servers' }).getAttribute('href')).toBe(
      '/admin#mcp-servers',
    );
    expect(within(topNav).getByRole('link', { name: 'Tool Policy' }).getAttribute('href')).toBe(
      '/admin#tool-policy',
    );

    const sidebar = screen.getByRole('navigation', { name: 'Admin management links' });
    expect(
      within(sidebar).getByRole('link', { name: 'Admin account' }).getAttribute('href'),
    ).toBe('/account');
    expect(
      within(sidebar).getByRole('link', { name: 'Customer portal' }).getAttribute('href'),
    ).toBe('/connectors');
  });
});
