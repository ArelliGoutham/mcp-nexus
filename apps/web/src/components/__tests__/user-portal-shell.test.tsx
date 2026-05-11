import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { UserPortalShell } from '../user-portal-shell.js';

describe('UserPortalShell', () => {
  afterEach(() => {
    cleanup();
  });

  it('exposes the admin dashboard below the customer account navigation', () => {
    render(
      <UserPortalShell
        activeSection="account"
        currentUser={{ email: 'local-admin@pineconnect.local', displayName: 'Local Admin' }}
      >
        <p>Customer workspace</p>
      </UserPortalShell>,
    );

    const adminLink = screen.getByLabelText('Workspace admin dashboard');
    expect(adminLink.getAttribute('href')).toBe('/admin');
    expect(adminLink.getAttribute('data-label')).toBe('Admin Dashboard');
  });
});
