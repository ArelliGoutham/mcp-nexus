'use client';

import { useEffect, useState } from 'react';
import {
  getConnectorApiErrorMessage,
  getSession,
  logoutKeycloakSession,
  logoutSession,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import { UserPortalShell } from './user-portal-shell.js';

/**
 * Customer account page for the current Pine Connect browser session.
 */
export function AccountView() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isResettingLoginSession, setIsResettingLoginSession] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void getSession()
      .then((nextSession) => {
        if (!cancelled) setSession(nextSession);
      })
      .catch((error: unknown) => {
        if (!cancelled) setErrorMessage(getConnectorApiErrorMessage(error));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout(): Promise<void> {
    setIsLoggingOut(true);
    setErrorMessage(null);

    try {
      await logoutSession();
      window.location.assign('/auth/pine-connect');
    } catch (error) {
      setIsLoggingOut(false);
      setErrorMessage(getConnectorApiErrorMessage(error));
    }
  }

  async function handleResetLoginSession(): Promise<void> {
    setIsResettingLoginSession(true);
    setErrorMessage(null);

    try {
      const result = await logoutKeycloakSession();
      window.location.assign(result.keycloakLogoutUrl);
    } catch (error) {
      setIsResettingLoginSession(false);
      setErrorMessage(getConnectorApiErrorMessage(error));
    }
  }

  if (errorMessage !== null) {
    return (
      <UserPortalShell activeSection="account" currentUser={session?.user}>
        <p className="muted">{errorMessage}</p>
      </UserPortalShell>
    );
  }

  if (session === null) {
    return (
      <UserPortalShell activeSection="account">
        <p className="muted">Loading account</p>
      </UserPortalShell>
    );
  }

  if (!session.authenticated) {
    return (
      <UserPortalShell activeSection="account">
        <header className="workspace-header">
          <p className="eyebrow">Account</p>
          <h2>Connect Pine Connect</h2>
        </header>
        <a className="auth-primary-action" href="/auth/pine-connect">
          Sign in or create account
        </a>
      </UserPortalShell>
    );
  }

  const user = session.user;
  const displayName = user?.displayName ?? user?.email ?? 'Pine Connect user';
  const email = user?.email ?? 'Email unavailable';

  return (
    <UserPortalShell activeSection="account" currentUser={user}>
      <header className="workspace-header">
        <p className="eyebrow">Account</p>
        <h2>Account</h2>
      </header>
      <section className="pc-account-panel" aria-label="Account details">
        <div className="pc-account-identity">
          <span className="pc-entity-icon" aria-hidden="true">
            {getInitials(displayName)}
          </span>
          <div>
            <strong>{displayName}</strong>
            <span>{email}</span>
          </div>
        </div>
        <section className="pc-account-roles" aria-label="Roles">
          <span>Roles</span>
          <div className="connector-actions">
            {(user?.roles ?? []).map((role) => (
              <span className="pc-badge" key={role}>
                {role}
              </span>
            ))}
          </div>
        </section>
        <button
          className="auth-secondary-action"
          disabled={isLoggingOut}
          onClick={() => void handleLogout()}
          type="button"
        >
          {isLoggingOut ? 'Signing out' : 'Sign out'}
        </button>
        <button
          className="auth-secondary-action"
          disabled={isResettingLoginSession}
          onClick={() => void handleResetLoginSession()}
          type="button"
        >
          {isResettingLoginSession ? 'Resetting login session' : 'Reset login session'}
        </button>
      </section>
    </UserPortalShell>
  );
}

function getInitials(label: string): string {
  return label
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
