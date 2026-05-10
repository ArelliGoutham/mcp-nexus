'use client';

/* eslint-disable @next/next/no-html-link-for-pages */

import { useEffect, useState } from 'react';
import {
  getConnectionStatus,
  getConnectorApiErrorMessage,
  getConnectorCatalog,
  getSession,
  type ConnectorCatalogItem,
  type ConnectorCatalogResponse,
  type ConnectorConnectionStatusResponse,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import { UserPortalShell } from './user-portal-shell.js';

type ConnectedConnectorRow = {
  readonly connector: ConnectorCatalogItem;
  readonly status: ConnectorConnectionStatusResponse;
};

/**
 * Customer portal view for active connector connections owned by the current user.
 */
export function ConnectedConnectorsView() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [rows, setRows] = useState<readonly ConnectedConnectorRow[] | null>(null);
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

        void loadConnectedRows()
          .then((nextRows) => {
            if (!cancelled) setRows(nextRows);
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
      <UserPortalShell activeSection="connected" currentUser={session?.user}>
        <p className="muted">{errorMessage}</p>
      </UserPortalShell>
    );
  }

  if (session === null) {
    return (
      <UserPortalShell activeSection="connected">
        <p className="muted">Loading connected connectors</p>
      </UserPortalShell>
    );
  }

  if (!session.authenticated) {
    return (
      <UserPortalShell activeSection="connected">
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

  if (rows === null) {
    return (
      <UserPortalShell activeSection="connected" currentUser={session.user}>
        <p className="muted">Loading connected connectors</p>
      </UserPortalShell>
    );
  }

  return (
    <UserPortalShell activeSection="connected" currentUser={session.user}>
      <header className="workspace-header">
        <p className="eyebrow">Workspace</p>
        <h2>Connected connectors</h2>
        <p className="muted">Review active provider MCP connections for this Pine Connect user.</p>
      </header>
      {rows.length === 0 ? (
        <section className="pc-empty-state">
          <h3>No connected connectors yet</h3>
          <p className="muted">Browse the catalog and connect an approved MCP service.</p>
          <a className="auth-primary-action" href="/connectors">
            Browse connectors
          </a>
        </section>
      ) : (
        <section className="pc-connector-grid" aria-label="Connected connector list">
          {rows.map((row) => (
            <article
              className="pc-connector-card"
              key={`${row.connector.providerSlug}/${row.connector.mcpServerSlug}`}
            >
              <span className="pc-card-top pc-card-top-between">
                <span className="pc-card-top">
                  <span className="pc-entity-icon" aria-hidden="true">
                    {getConnectorInitials(row.connector.mcpServerDisplayName)}
                  </span>
                  <span>
                    <strong className="pc-entity-title">
                      {row.connector.mcpServerDisplayName}
                    </strong>
                    <span className="pc-card-description">
                      {row.connector.providerSlug} / {row.connector.mcpServerSlug}
                    </span>
                  </span>
                </span>
                <span className="pc-badge pc-badge-success">{row.status.status ?? 'active'}</span>
              </span>
              <span className="pc-card-description">
                {row.connector.description ?? 'No description available'}
              </span>
              <span className="pc-card-top" aria-label="Connected connector metadata">
                <span className="pc-badge pc-badge-success">
                  {row.connector.toolCount ?? 0} tool(s)
                </span>
                <span className="pc-badge pc-badge-accent">{row.connector.authType}</span>
                <span className="pc-badge pc-badge-warning">{row.connector.authBoundary}</span>
              </span>
              <span className="connector-actions">
                <a
                  className="auth-primary-action"
                  href={`/connectors/${row.connector.providerSlug}/${row.connector.mcpServerSlug}/permissions`}
                >
                  Manage {row.connector.mcpServerDisplayName} permissions
                </a>
                <a
                  className="auth-secondary-action"
                  href={`/connectors/${row.connector.providerSlug}/${row.connector.mcpServerSlug}`}
                >
                  Open {row.connector.mcpServerDisplayName}
                </a>
              </span>
            </article>
          ))}
        </section>
      )}
    </UserPortalShell>
  );
}

async function loadConnectedRows(): Promise<readonly ConnectedConnectorRow[]> {
  const catalog = await getConnectorCatalog();
  const connectors = flattenConnectors(catalog);
  const rows = await Promise.all(connectors.map(loadConnectedRow));

  return rows.filter((row): row is ConnectedConnectorRow => row !== null && row.status.connected);
}

async function loadConnectedRow(
  connector: ConnectorCatalogItem,
): Promise<ConnectedConnectorRow | null> {
  try {
    return {
      connector,
      status: await getConnectionStatus(connector.providerSlug, connector.mcpServerSlug),
    };
  } catch {
    return null;
  }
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
