import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AdminAccessState } from './admin-access-state.js';

describe('AdminAccessState', () => {
  afterEach(() => {
    cleanup();
  });

  it('keeps the requested admin route active while session state is loading', () => {
    render(<AdminAccessState activeSection="audit" kind="loading" />);

    expect(screen.queryByRole('navigation', { name: 'Admin sections' })).toBeNull();

    const sidebar = screen.getByRole('navigation', { name: 'Admin management links' });
    expect(within(sidebar).getByRole('link', { name: 'Audit' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(sidebar).getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('renders denied states as actionable MCP Nexus access cards', () => {
    render(
      <AdminAccessState
        activeSection="audit"
        kind="denied"
        message="Your MCP Nexus account cannot access admin management."
      />,
    );

    const card = screen.getByRole('region', { name: 'Admin access denied' });
    expect(within(card).getByText('Your MCP Nexus account cannot access admin management.')).toBeTruthy();
    expect(within(card).getByText('Required access')).toBeTruthy();
    expect(within(card).getByRole('link', { name: 'Open customer portal' })).toHaveAttribute(
      'href',
      '/connectors',
    );
  });

  it('renders sign-in states with Keycloak credential ownership copy', () => {
    render(<AdminAccessState activeSection="registry" kind="sign-in" />);

    const card = screen.getByRole('region', { name: 'Admin sign-in required' });
    expect(
      within(card).getByText('Keycloak handles credentials, MFA, and session cookies.'),
    ).toBeTruthy();
    expect(within(card).getByRole('link', { name: 'Sign in to admin' })).toHaveAttribute(
      'href',
      '/auth/pine-connect',
    );
  });
});
