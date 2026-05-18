import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { UserPortalShell } from '../user-portal-shell.js';

describe('UserPortalShell', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders marketplace in sidebar and mobile navigation without duplicating it in the top bar', () => {
    render(
      <UserPortalShell activeSection="marketplace">
        <p>Body</p>
      </UserPortalShell>,
    );

    expect(screen.getAllByRole('link', { name: /Marketplace/u })).toHaveLength(2);
    const topNav = screen.getByRole('navigation', { name: 'Customer sections' });
    expect(within(topNav).queryByRole('link', { name: 'Marketplace' })).toBeNull();
    expect(within(topNav).getByRole('link', { name: 'Activity' }).getAttribute('href')).toBe(
      '/activity',
    );
    expect(existsSync(join(process.cwd(), 'src/app/marketplace/page.tsx'))).toBe(true);
  });

  it('exposes the developer portal and admin dashboard below the customer account navigation', () => {
    render(
      <UserPortalShell
        activeSection="account"
        currentUser={{ email: 'local-admin@pineconnect.local', displayName: 'Local Admin' }}
      >
        <p>Customer workspace</p>
      </UserPortalShell>,
    );

    const developerLink = screen.getByLabelText('Workspace developer portal');
    expect(developerLink.getAttribute('href')).toBe('/developer');
    expect(developerLink.getAttribute('data-label')).toBe('Developer Portal');

    const adminLink = screen.getByLabelText('Workspace admin dashboard');
    expect(adminLink.getAttribute('href')).toBe('/admin');
    expect(adminLink.getAttribute('data-label')).toBe('Admin Dashboard');
  });

  it('renders MCP Nexus mobile navigation and profile actions for customer routes', () => {
    render(
      <UserPortalShell
        activeSection="permissions"
        currentUser={{ email: 'user@example.com', displayName: 'User Example' }}
      >
        <p>Customer workspace</p>
      </UserPortalShell>,
    );

    const mobileNav = screen.getByRole('navigation', { name: 'Customer mobile navigation' });
    expect(within(mobileNav).getByRole('link', { name: 'Connectors' }).getAttribute('href')).toBe(
      '/connectors',
    );
    expect(
      within(mobileNav).getByRole('link', { name: 'Permissions' }).getAttribute('aria-current'),
    ).toBe('page');

    fireEvent.click(screen.getByRole('button', { name: 'Open profile menu for User Example' }));

    const profileMenu = screen.getByRole('menu', { name: 'Profile actions' });
    expect(within(profileMenu).getByRole('menuitem', { name: 'View profile' })).toHaveAttribute(
      'href',
      '/account',
    );
    expect(within(profileMenu).getByRole('menuitem', { name: 'Security' })).toHaveAttribute(
      'href',
      '/account#security',
    );
    expect(within(profileMenu).getByRole('menuitem', { name: 'Switch to dark theme' })).toBeTruthy();
    expect(within(profileMenu).getByRole('menuitem', { name: 'Sign out' })).toHaveAttribute(
      'href',
      '/account',
    );
  });
});
