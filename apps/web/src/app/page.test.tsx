import { render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import HomePage from './page.js';

describe('HomePage', () => {
  it('renders the Pine Connect management shell', () => {
    render(createElement(HomePage));

    expect(screen.getByRole('heading', { name: 'Pine Connect' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Connectors' }).getAttribute('href')).toBe(
      '/connectors',
    );
    expect(screen.getByRole('link', { name: 'Connections' }).getAttribute('href')).toBe(
      '/connections',
    );
    expect(screen.getByRole('link', { name: 'Admin' }).getAttribute('href')).toBe('/admin');
    expect(screen.getByText('Auth')).toBeTruthy();
    expect(screen.getByText('Configured')).toBeTruthy();
  });
});
