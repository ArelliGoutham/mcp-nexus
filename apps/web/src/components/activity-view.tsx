'use client';

import { useEffect, useState } from 'react';
import {
  getConnectorApiErrorMessage,
  getSession,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import { UserPortalShell } from './user-portal-shell.js';

/**
 * Customer portal activity route for audit-safe connector activity status.
 */
export function ActivityView() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  if (errorMessage !== null) {
    return (
      <UserPortalShell activeSection="activity" currentUser={session?.user}>
        <p className="muted">{errorMessage}</p>
      </UserPortalShell>
    );
  }

  if (session === null) {
    return (
      <UserPortalShell activeSection="activity">
        <p className="muted">Loading activity</p>
      </UserPortalShell>
    );
  }

  if (!session.authenticated) {
    return (
      <UserPortalShell activeSection="activity">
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

  return (
    <UserPortalShell activeSection="activity" currentUser={session.user}>
      <header className="workspace-header">
        <p className="eyebrow">Audit status</p>
        <h2>Activity</h2>
        <p className="muted">
          Audit-backed activity timeline will show connector changes and tool access decisions after
          the read-side audit API is enabled.
        </p>
      </header>
      <section className="pc-account-panel" aria-label="Audit-backed activity timeline">
        <h3>Audit-backed activity timeline</h3>
        <p className="muted">
          Connection, permission, and runtime routing events are written by the API with request IDs
          and masked metadata. The customer read view is intentionally empty until the audit query
          API is exposed.
        </p>
        <div className="connector-actions">
          <a className="auth-primary-action" href="/connected">
            Connected connectors
          </a>
          <a className="auth-secondary-action" href="/permissions">
            Review permissions
          </a>
        </div>
      </section>
    </UserPortalShell>
  );
}
