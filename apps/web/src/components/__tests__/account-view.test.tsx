import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountView } from '../account-view.js';

describe('AccountView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders authenticated account details without exposing session material', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            authenticated: true,
            user: {
              id: '11111111-1111-4111-8111-111111111111',
              email: 'user@example.com',
              displayName: 'User Example',
              roles: ['end_user'],
              sessionCookie: 'pine_connect_session=secret',
            },
          }),
      }),
    );

    render(<AccountView />);

    expect(await screen.findByRole('heading', { name: 'Account' })).toBeTruthy();
    const accountDetails = screen.getByLabelText('Account details');
    expect(within(accountDetails).getAllByText('user@example.com')).not.toHaveLength(0);
    expect(within(accountDetails).getAllByText('User Example')).not.toHaveLength(0);
    expect(within(accountDetails).getByText('end_user')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Identity' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Organization' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Authentication provider' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Sessions' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Security' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Preferences' })).toBeTruthy();
    expect(screen.getByText('Keycloak')).toBeTruthy();
    expect(screen.getByText('Browser session active')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Use dark theme' })).toBeTruthy();
    expect(document.body.textContent).not.toContain('pine_connect_session');
  });

  it('posts logout and returns the user to Pine Connect auth', async () => {
    const assign = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { assign },
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            authenticated: true,
            user: { email: 'user@example.com', displayName: 'User Example', roles: ['end_user'] },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ authenticated: false }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(<AccountView />);

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/auth/logout',
        expect.objectContaining({ method: 'POST', credentials: 'include' }),
      );
    });
    expect(assign).toHaveBeenCalledWith('/auth/pine-connect');
  });

  it('resets the Keycloak login session from the account page', async () => {
    const assign = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { assign },
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            authenticated: true,
            user: { email: 'user@example.com', displayName: 'User Example', roles: ['end_user'] },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            authenticated: false,
            keycloakLogoutUrl:
              'http://localhost:8080/realms/pine-connect/protocol/openid-connect/logout?client_id=pine-connect-web',
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(<AccountView />);

    fireEvent.click(await screen.findByRole('button', { name: 'Reset login session' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/auth/keycloak/logout',
        expect.objectContaining({ method: 'POST', credentials: 'include' }),
      );
    });
    expect(assign).toHaveBeenCalledWith(
      'http://localhost:8080/realms/pine-connect/protocol/openid-connect/logout?client_id=pine-connect-web',
    );
  });
});
