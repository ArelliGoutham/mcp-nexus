import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { UserPortalShell } from '../user-portal-shell.js';

describe('UserPortalShell', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders marketplace navigation links in customer portal shell', () => {
    render(
      <UserPortalShell activeSection="marketplace">
        <p>Body</p>
      </UserPortalShell>,
    );

    expect(screen.getAllByRole('link', { name: /Marketplace/u })).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Marketplace' }).getAttribute('href')).toBe(
      '/marketplace',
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
});
