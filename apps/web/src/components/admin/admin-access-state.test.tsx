import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AdminAccessState } from './admin-access-state.js';

describe('AdminAccessState', () => {
  afterEach(() => {
    cleanup();
  });

  it('keeps the requested admin route active while session state is loading', () => {
    render(<AdminAccessState activeSection="audit" kind="loading" />);

    const topNav = screen.getByRole('navigation', { name: 'Admin sections' });
    expect(within(topNav).getByRole('link', { name: 'Audit' }).className).toBe('active');
    expect(within(topNav).getByRole('link', { name: 'Registry' }).className).toBe('');
  });
});
