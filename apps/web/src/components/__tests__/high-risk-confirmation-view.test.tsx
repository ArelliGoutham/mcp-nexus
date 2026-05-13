import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { act } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HighRiskConfirmationView } from '../high-risk-confirmation-view.js';

describe('HighRiskConfirmationView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('renders pending target metadata and decision controls without raw secret fields', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            session: pendingSession(),
            rawArguments: { cardNumber: '4111111111111111' },
            providerToken: 'provider-token-value',
            authCode: 'authorization-code-value',
            sessionCookie: 'session-cookie-value',
            tokenHash: 'token-hash-value',
            unknownSecret: 'unknown-response-field',
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(<HighRiskConfirmationView sessionId="confirmation-session-1" />);

    expect(await screen.findByText('swiggy')).toBeTruthy();
    expect(screen.getByText('instamart')).toBeTruthy();
    expect(screen.getByText('swiggy.checkout')).toBeTruthy();
    expect(screen.getByText('high')).toBeTruthy();
    expect(screen.getByText('digest:abc123')).toBeTruthy();
    expect(screen.getByText('2026-05-13T12:05:00.000Z')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Approve request' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Deny request' })).toBeTruthy();
    expect(document.body.textContent).not.toContain('4111111111111111');
    expect(document.body.textContent).not.toContain('provider-token-value');
    expect(document.body.textContent).not.toContain('authorization-code-value');
    expect(document.body.textContent).not.toContain('session-cookie-value');
    expect(document.body.textContent).not.toContain('token-hash-value');
    expect(document.body.textContent).not.toContain('unknown-response-field');
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/confirmations/confirmation-session-1',
        expect.objectContaining({ credentials: 'include' }),
      );
    });
  });

  it('approves and displays the one-time retry token without storing it in localStorage', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ session: pendingSession() }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            confirmationToken: 'one-time-retry-token',
            session: { ...pendingSession(), status: 'approved' },
            tokenHash: 'token-hash-value',
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(<HighRiskConfirmationView sessionId="confirmation-session-1" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Approve request' }));

    expect(await screen.findByText('one-time-retry-token')).toBeTruthy();
    expect(screen.getByText(/Use this token once/u)).toBeTruthy();
    expect(setItem).not.toHaveBeenCalled();
    expect(localStorage.getItem('confirmationToken')).toBeNull();
    expect(document.body.textContent).not.toContain('token-hash-value');
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/confirmations/confirmation-session-1/approve',
        expect.objectContaining({ method: 'POST', credentials: 'include' }),
      );
    });
  });

  it.each([
    ['denied', 'That confirmation request was denied. Retry the tool call only if you intended to deny it.'],
    ['expired', 'That confirmation request expired. Start the tool call again to create a new confirmation.'],
    ['consumed', 'That confirmation token was already used. Start the tool call again if another retry is needed.'],
    ['approved', 'That confirmation request was already approved. Use the token from the original approval response.'],
  ])('renders a safe message for %s sessions', async (status, message) => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ session: { ...pendingSession(), status } }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(<HighRiskConfirmationView sessionId={`confirmation-session-${status}`} />);

    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Approve request' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Deny request' })).toBeNull();
  });

  it('denies and renders a safe denied state', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ session: pendingSession() }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            session: { ...pendingSession(), status: 'denied' },
            rawArguments: { secret: 'raw-argument-secret' },
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(<HighRiskConfirmationView sessionId="confirmation-session-1" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Deny request' }));

    expect(
      await screen.findByText(
        'That confirmation request was denied. Retry the tool call only if you intended to deny it.',
      ),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('raw-argument-secret');
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/confirmations/confirmation-session-1/deny',
        expect.objectContaining({ method: 'POST', credentials: 'include' }),
      );
    });
  });

  it('renders sign-in link when the browser session is unauthenticated', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ authenticated: false }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<HighRiskConfirmationView sessionId="confirmation-session-1" />);

    const link = await screen.findByRole('link', { name: 'Sign in or create account' });
    expect(link.getAttribute('href')).toBe('/auth/pine-connect');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('clears previous confirmation details and retry token when navigating to another session', async () => {
    let resolveSecondSession: ((response: unknown) => void) | undefined;
    const secondSessionResponse = new Promise((resolve) => {
      resolveSecondSession = resolve;
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ session: pendingSession() }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            confirmationToken: 'first-session-retry-token',
            session: { ...pendingSession(), status: 'approved' },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => secondSessionResponse,
      });
    vi.stubGlobal('fetch', fetchMock);

    const { rerender } = render(<HighRiskConfirmationView sessionId="confirmation-session-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Approve request' }));
    expect(await screen.findByText('first-session-retry-token')).toBeTruthy();

    rerender(<HighRiskConfirmationView sessionId="confirmation-session-2" />);

    expect(screen.queryByText('first-session-retry-token')).toBeNull();
    expect(screen.queryByText('swiggy.checkout')).toBeNull();
    expect(screen.getByText('Loading confirmation details')).toBeTruthy();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:4000/confirmations/confirmation-session-2',
        expect.objectContaining({ credentials: 'include' }),
      );
    });

    resolveSecondSession?.({
      session: {
        ...pendingSession(),
        sessionId: 'confirmation-session-2',
        providerSlug: 'zomato',
        mcpServerSlug: 'dining',
        toolWireName: 'zomato.reserve',
        intentDigest: 'digest:def456',
      },
    });

    expect(await screen.findByText('zomato')).toBeTruthy();
    expect(screen.getByText('zomato.reserve')).toBeTruthy();
    expect(document.body.textContent).not.toContain('first-session-retry-token');
  });

  it('ignores an old approval response that resolves after navigating to another session', async () => {
    let resolveFirstApproval: ((response: unknown) => void) | undefined;
    const firstApprovalResponse = new Promise((resolve) => {
      resolveFirstApproval = resolve;
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ session: pendingSession() }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => firstApprovalResponse,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            session: {
              ...pendingSession(),
              sessionId: 'confirmation-session-2',
              providerSlug: 'zomato',
              mcpServerSlug: 'dining',
              toolWireName: 'zomato.reserve',
              intentDigest: 'digest:def456',
            },
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const { rerender } = render(<HighRiskConfirmationView sessionId="confirmation-session-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Approve request' }));
    rerender(<HighRiskConfirmationView sessionId="confirmation-session-2" />);

    expect(await screen.findByText('zomato')).toBeTruthy();
    expect(screen.getByText('zomato.reserve')).toBeTruthy();

    resolveFirstApproval?.({
      confirmationToken: 'late-first-session-token',
      session: { ...pendingSession(), status: 'approved' },
    });

    await waitFor(() => {
      expect(document.body.textContent).not.toContain('late-first-session-token');
    });
    expect(screen.getByText('zomato.reserve')).toBeTruthy();
    expect(screen.queryByText('swiggy.checkout')).toBeNull();
  });

  it('does not synchronously render a previous session token during session navigation', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    let root: Root | undefined;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ session: pendingSession() }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            confirmationToken: 'already-approved-session-token',
            session: { ...pendingSession(), status: 'approved' },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
      });
    vi.stubGlobal('fetch', fetchMock);

    act(() => {
      root = createRoot(container);
      root.render(<HighRiskConfirmationView sessionId="confirmation-session-1" />);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Approve request' }));
    expect(await screen.findByText('already-approved-session-token')).toBeTruthy();

    flushSync(() => {
      root?.render(<HighRiskConfirmationView sessionId="confirmation-session-2" />);
    });

    expect(container.textContent).not.toContain('already-approved-session-token');
    expect(container.textContent).not.toContain('swiggy.checkout');

    act(() => {
      root?.unmount();
    });
  });
});

function pendingSession() {
  return {
    sessionId: 'confirmation-session-1',
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    toolWireName: 'swiggy.checkout',
    riskLevel: 'high',
    intentDigest: 'digest:abc123',
    createdAt: '2026-05-13T12:00:00.000Z',
    expiresAt: '2026-05-13T12:05:00.000Z',
    status: 'pending',
  };
}
