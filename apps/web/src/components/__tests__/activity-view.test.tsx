import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivityView } from '../activity-view.js';

describe('ActivityView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders an authenticated activity route with audit-safe product status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            authenticated: true,
            user: { email: 'user@example.com', roles: ['end_user'] },
          }),
      }),
    );

    render(<ActivityView />);

    expect(await screen.findByRole('heading', { name: 'Activity' })).toBeTruthy();
    expect(screen.getByText('Audit-backed activity timeline')).toBeTruthy();
    expect(document.body.textContent).not.toContain('access_token');
  });
});
