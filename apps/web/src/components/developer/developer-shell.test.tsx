import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DeveloperShell } from './developer-shell.js';

describe('DeveloperShell', () => {
  afterEach(() => {
    cleanup();
  });

  it('uses concrete developer routes and keeps customer/admin boundaries explicit', () => {
    render(
      <DeveloperShell
        activeSection="overview"
        currentUser={{
          id: 'developer-1',
          email: 'developer@example.test',
          displayName: 'Developer User',
          roles: ['provider_developer', 'pine_admin'],
        }}
      >
        <p>Developer workspace</p>
      </DeveloperShell>,
    );

    const topNav = screen.getByRole('navigation', { name: 'Developer sections' });
    expect(within(topNav).getByRole('link', { name: 'Overview' }).getAttribute('href')).toBe(
      '/developer',
    );
    expect(within(topNav).getByRole('link', { name: 'Providers' }).getAttribute('href')).toBe(
      '/developer/providers',
    );
    expect(within(topNav).getByRole('link', { name: 'Submissions' }).getAttribute('href')).toBe(
      '/developer/submissions',
    );
    expect(within(topNav).getByRole('link', { name: 'Validation' }).getAttribute('href')).toBe(
      '/developer/validation',
    );
    expect(within(topNav).getByRole('link', { name: 'Analytics' }).getAttribute('href')).toBe(
      '/developer/analytics',
    );
    expect(within(topNav).getByRole('link', { name: 'Marketplace' }).getAttribute('href')).toBe(
      '/developer/marketplace',
    );
    expect(within(topNav).getByRole('link', { name: 'Account' }).getAttribute('href')).toBe(
      '/developer/account',
    );
    expect(topNav.textContent).not.toContain('#');

    const sidebar = screen.getByRole('navigation', { name: 'Developer workspace links' });
    expect(
      within(sidebar).getByRole('link', { name: 'Developer customer portal' }).getAttribute('href'),
    ).toBe('/connectors');
    expect(
      within(sidebar).getByRole('link', { name: 'Developer admin dashboard' }).getAttribute('href'),
    ).toBe('/admin');
  });

  it('does not show the admin dashboard boundary for non-admin developers', () => {
    render(
      <DeveloperShell
        currentUser={{
          id: 'developer-1',
          email: 'developer@example.test',
          displayName: 'Developer User',
          roles: ['provider_developer'],
        }}
      >
        <p>Developer workspace</p>
      </DeveloperShell>,
    );

    expect(screen.queryByRole('link', { name: 'Developer admin dashboard' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Developer customer portal' })).toBeTruthy();
  });
});
