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
 * Customer account page for the current MCP Nexus browser session.
 */
export function AccountView() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isResettingLoginSession, setIsResettingLoginSession] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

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

  useEffect(() => {
    const storedTheme = window.localStorage.getItem('pine-connect-theme');
    const nextTheme = storedTheme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = nextTheme;
    setTheme(nextTheme);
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
          <h2>Connect MCP Nexus</h2>
        </header>
        <a className="auth-primary-action" href="/auth/pine-connect">
          <SignInActionIcon />
          <span>Sign in or create account</span>
        </a>
      </UserPortalShell>
    );
  }

  const user = session.user;
  const displayName = user?.displayName ?? user?.email ?? 'MCP Nexus user';
  const email = user?.email ?? 'Email unavailable';
  const authProvider =
    process.env.NEXT_PUBLIC_AUTH_MODE === 'dev' ? 'Local development' : 'Keycloak';
  const roles = user?.roles ?? [];

  function handleThemePreference(): void {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    window.localStorage.setItem('pine-connect-theme', nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    setTheme(nextTheme);
  }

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
        <section className="mn-account-grid" aria-label="Profile and security settings">
          <article className="mn-account-card">
            <p className="mn-eyebrow">Profile</p>
            <h3>Identity</h3>
            <dl>
              <div>
                <dt>Name</dt>
                <dd>{displayName}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{email}</dd>
              </div>
            </dl>
          </article>
          <article className="mn-account-card">
            <p className="mn-eyebrow">Workspace</p>
            <h3>Organization</h3>
            <p>Local MCP Nexus workspace</p>
            <div className="connector-actions">
              {roles.length === 0 ? (
                <span className="mn-chip">no roles</span>
              ) : (
                roles.map((role) => (
                  <span className="mn-chip" key={role}>
                    {role}
                  </span>
                ))
              )}
            </div>
          </article>
          <article className="mn-account-card">
            <p className="mn-eyebrow">Sign-in</p>
            <h3>Authentication provider</h3>
            <p>{authProvider}</p>
          </article>
          <article className="mn-account-card">
            <p className="mn-eyebrow">Session</p>
            <h3>Sessions</h3>
            <p>Browser session active</p>
          </article>
          <article className="mn-account-card" id="security">
            <p className="mn-eyebrow">Controls</p>
            <h3>Security</h3>
            <button
              className="mn-button mn-button-secondary"
              disabled={isResettingLoginSession}
              onClick={() => void handleResetLoginSession()}
              type="button"
            >
              {isResettingLoginSession ? 'Resetting login session' : 'Reset login session'}
            </button>
            <button
              className="mn-button mn-button-secondary"
              disabled={isLoggingOut}
              onClick={() => void handleLogout()}
              type="button"
            >
              {isLoggingOut ? 'Signing out' : 'Sign out'}
            </button>
          </article>
          <article className="mn-account-card">
            <p className="mn-eyebrow">Display</p>
            <h3>Preferences</h3>
            <button
              className="mn-button mn-button-secondary"
              onClick={handleThemePreference}
              type="button"
            >
              {theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
            </button>
          </article>
        </section>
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

function SignInActionIcon() {
  return (
    <svg aria-hidden="true" className="auth-action-icon" viewBox="0 0 24 24">
      <path d="M7 10V8a5 5 0 0 1 10 0v2h1a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h1Zm2 0h6V8a3 3 0 0 0-6 0v2Zm2 4v3h2v-3h-2Z" />
    </svg>
  );
}
