'use client';

import { useEffect, useState } from 'react';
import {
  getConnectorApiErrorMessage,
  getConnectorCatalog,
  getSession,
  type ConnectorCatalogItem,
  type ConnectorCatalogResponse,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import { UserPortalShell } from './user-portal-shell.js';

/**
 * Customer portal overview for connector-level permission management entry points.
 */
export function PermissionsOverviewView() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [connectors, setConnectors] = useState<readonly ConnectorCatalogItem[] | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void getSession()
      .then((nextSession) => {
        if (cancelled) return;
        setSession(nextSession);
        if (!nextSession.authenticated) {
          return;
        }

        void getConnectorCatalog()
          .then((catalog) => {
            if (!cancelled) setConnectors(flattenConnectors(catalog));
          })
          .catch((error: unknown) => {
            if (!cancelled) setErrorMessage(getConnectorApiErrorMessage(error));
          });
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
      <UserPortalShell activeSection="permissions" currentUser={session?.user}>
        <p className="muted">{errorMessage}</p>
      </UserPortalShell>
    );
  }

  if (session === null) {
    return (
      <UserPortalShell activeSection="permissions">
        <p className="muted">Loading permissions</p>
      </UserPortalShell>
    );
  }

  if (!session.authenticated) {
    return (
      <UserPortalShell activeSection="permissions">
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

  if (connectors === null) {
    return (
      <UserPortalShell activeSection="permissions" currentUser={session.user}>
        <p className="muted">Loading permissions</p>
      </UserPortalShell>
    );
  }

  return (
    <UserPortalShell activeSection="permissions" currentUser={session.user}>
      <header className="workspace-header">
        <p className="eyebrow">Tool access</p>
        <h2>Permissions</h2>
        <p className="muted">
          Choose a connector to review visible tools, defaults, and your explicit allow or deny
          decisions.
        </p>
      </header>
      {connectors.length === 0 ? (
        <section className="pc-empty-state">
          <h3>No connectors available</h3>
          <p className="muted">Registry connectors will appear here after they are enabled.</p>
        </section>
      ) : (
        <section className="pc-connector-grid" aria-label="Connector permission entry points">
          {connectors.map((connector) => (
            <article
              className="pc-connector-card"
              key={`${connector.providerSlug}/${connector.mcpServerSlug}`}
            >
              <span className="pc-card-top pc-card-top-between">
                <span className="pc-card-top">
                  <span className="pc-entity-icon" aria-hidden="true">
                    {getConnectorInitials(connector.mcpServerDisplayName)}
                  </span>
                  <span>
                    <strong className="pc-entity-title">{connector.mcpServerDisplayName}</strong>
                    <span className="pc-card-description">
                      {connector.providerSlug} / {connector.mcpServerSlug}
                    </span>
                  </span>
                </span>
                <span className="pc-badge">{connector.authType}</span>
              </span>
              <span className="pc-card-description">
                {connector.description ?? 'No description available'}
              </span>
              <span className="pc-card-top" aria-label="Permission connector metadata">
                <span className="pc-badge pc-badge-success">
                  {connector.toolCount ?? 0} tool(s)
                </span>
                <span className="pc-badge pc-badge-warning">{connector.authBoundary}</span>
                <span className="pc-badge pc-badge-accent">{connector.transport}</span>
              </span>
              <span className="connector-actions">
                <a
                  className="auth-primary-action"
                  href={`/connectors/${connector.providerSlug}/${connector.mcpServerSlug}/permissions`}
                >
                  Manage {connector.mcpServerDisplayName} permissions
                </a>
                <a
                  className="auth-secondary-action"
                  href={`/connectors/${connector.providerSlug}/${connector.mcpServerSlug}`}
                >
                  View {connector.mcpServerDisplayName} connector
                </a>
              </span>
            </article>
          ))}
        </section>
      )}
    </UserPortalShell>
  );
}

function flattenConnectors(catalog: ConnectorCatalogResponse): readonly ConnectorCatalogItem[] {
  return catalog.categories.flatMap((category) =>
    category.providers.flatMap((provider) => provider.connectors),
  );
}

function getConnectorInitials(displayName: string): string {
  return displayName
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
