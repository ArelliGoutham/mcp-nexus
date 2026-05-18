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
});
