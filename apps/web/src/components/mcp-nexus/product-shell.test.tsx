import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { McpNexusProductShell, type McpNexusNavItem } from './product-shell.js';

const navigation: readonly McpNexusNavItem[] = [
  { id: 'connectors', label: 'Connectors', href: '/connectors' },
  { id: 'account', label: 'Account', href: '/account' },
];

describe('McpNexusProductShell', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('renders the MCP Nexus brand icon without the legacy PC mark', () => {
    const { container } = renderShell();

    expect(screen.getByRole('link', { name: 'MCP Nexus' })).toHaveAttribute('href', '/connectors');
    expect(container.querySelector('.mn-product-brand-icon')).toBeTruthy();
    expect(screen.queryByText('PC')).toBeNull();
  });

  it('renders profile actions with icon affordances and a visible theme switch control', () => {
    const { container } = renderShell();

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
    expect(container.querySelectorAll('.mn-profile-menu-icon').length).toBeGreaterThanOrEqual(3);
    expect(container.querySelector('.mn-theme-switch')).toBeTruthy();
  });
});

function renderShell() {
  return render(
    <McpNexusProductShell
      activeId="connectors"
      brandHref="/connectors"
      brandLabel="MCP Nexus"
      mobileNavigation={navigation}
      mobileNavigationLabel="Customer mobile navigation"
      navigation={navigation}
      profile={{
        displayName: 'User Example',
        email: 'user@example.test',
        securityHref: '/account#security',
        signOutHref: '/account',
      }}
      sidebarNavigation={navigation}
      sidebarNavigationLabel="Workspace"
      sidebarTitle="Workspace"
      topNavigationLabel="Customer sections"
      workspaceLabel="Connector workspace"
    >
      <p>Customer workspace</p>
    </McpNexusProductShell>,
  );
}
