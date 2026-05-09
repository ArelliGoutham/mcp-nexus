import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AdminDashboardView } from '../admin-dashboard-view.js';

describe('AdminDashboardView', () => {
  afterEach(() => cleanup());

  it('renders the registry management visual foundation', () => {
    const { container } = render(<AdminDashboardView />);

    expect(
      screen.getByRole('heading', {
        name: 'Register providers, discover tools, and govern MCP access',
      }),
    ).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Admin sections' })).toBeTruthy();
    expect(screen.getByText('Provider: Swiggy')).toBeTruthy();
    expect(screen.getByText('Food MCP')).toBeTruthy();
    expect(screen.getByText('Instamart MCP')).toBeTruthy();
    expect(container.querySelector('.pc-admin-shell')).toBeTruthy();
    expect(container.querySelector('.pc-admin-card')).toBeTruthy();

    const adminManagementLinks = screen.getByRole('navigation', {
      name: 'Admin management links',
    });
    expect(within(adminManagementLinks).getByRole('link', { name: 'Dashboard' })).toBeTruthy();
    expect(
      within(adminManagementLinks).getByRole('link', { name: 'Discovered tools 124' }),
    ).toBeTruthy();
  });
});
