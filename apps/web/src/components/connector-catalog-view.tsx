'use client';

import { useEffect, useState } from 'react';
import {
  getConnectorApiErrorMessage,
  getConnectorCatalog,
  getSession,
  type ConnectorCatalogResponse,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import { UserPortalShell } from './user-portal-shell.js';

export function ConnectorCatalogView() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [catalog, setCatalog] = useState<ConnectorCatalogResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void getSession()
      .then((nextSession) => {
        if (cancelled) return;
        setSession(nextSession);
        if (nextSession.authenticated) {
          void getConnectorCatalog()
            .then((nextCatalog) => {
              if (!cancelled) setCatalog(nextCatalog);
            })
            .catch((error: unknown) => {
              if (!cancelled) setErrorMessage(getConnectorApiErrorMessage(error));
            });
        }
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
      <UserPortalShell>
        <p className="muted">{errorMessage}</p>
      </UserPortalShell>
    );
  }

  if (session === null) {
    return (
      <UserPortalShell>
        <p className="muted">Loading connectors</p>
      </UserPortalShell>
    );
  }

  if (!session.authenticated) {
    return (
      <UserPortalShell>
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

  if (catalog === null) {
    return (
      <UserPortalShell currentUser={session.user}>
        <p className="muted">Loading connectors</p>
      </UserPortalShell>
    );
  }

  if (catalog.categories.length === 0) {
    return (
      <UserPortalShell currentUser={session.user}>
        <header className="workspace-header">
          <p className="eyebrow">User portal</p>
          <h2>Connectors</h2>
        </header>
        <p className="muted">No connectors are available in this environment.</p>
      </UserPortalShell>
    );
  }

  const providerCount = catalog.categories.reduce(
    (total, category) => total + category.providers.length,
    0,
  );
  const connectorCount = catalog.categories.reduce(
    (total, category) =>
      total +
      category.providers.reduce(
        (providerTotal, provider) => providerTotal + provider.connectors.length,
        0,
      ),
    0,
  );

  return (
    <UserPortalShell currentUser={session.user}>
      <header className="pc-hero-panel">
        <p className="eyebrow">User portal</p>
        <h2>Connect approved MCP services to your AI client</h2>
        <p>
          Browse the services your organization has approved, then connect them to keep tool access
          visible, permissioned, and under your control.
        </p>
        <div className="connector-actions" aria-label="Catalog actions">
          <a className="auth-primary-action" href="#connector-catalog">
            Browse connectors
          </a>
          <a className="auth-secondary-action" href="/account">
            Account settings
          </a>
        </div>
      </header>
      <section className="pc-stat-grid" aria-label="Catalog summary">
        <div className="pc-stat-card">
          <span>Categories</span>
          <strong>{catalog.categories.length}</strong>
        </div>
        <div className="pc-stat-card">
          <span>Providers</span>
          <strong>{providerCount}</strong>
        </div>
        <div className="pc-stat-card">
          <span>Connectors</span>
          <strong>{connectorCount}</strong>
        </div>
        <div className="pc-stat-card">
          <span>Audit status</span>
          <strong>Enabled</strong>
        </div>
      </section>
      <div className="connector-groups" id="connector-catalog">
        <header className="section-head">
          <div>
            <h3>Commerce connectors</h3>
            <p>Connect services by provider and MCP server.</p>
          </div>
          <a className="ghost-btn" href="#connector-catalog">
            View all
          </a>
        </header>
        {catalog.categories.map((category) => (
          <section className="connector-section" key={category.categorySlug}>
            <h4>{category.categorySlug.replaceAll('_', ' ')}</h4>
            {category.providers.map((provider) => (
              <section className="provider-section" key={provider.providerSlug}>
                <h5>{provider.providerDisplayName}</h5>
                <div className="pc-connector-grid">
                  {provider.connectors.map((connector) => (
                    <a
                      className="pc-connector-card"
                      href={`/connectors/${connector.providerSlug}/${connector.mcpServerSlug}`}
                      key={`${connector.providerSlug}/${connector.mcpServerSlug}`}
                    >
                      <span className="pc-card-top pc-card-top-between">
                        <span className="pc-card-top">
                          <span className="pc-entity-icon" aria-hidden="true">
                            {getConnectorInitials(connector.mcpServerDisplayName)}
                          </span>
                          <span>
                            <strong className="pc-entity-title">
                              {connector.mcpServerDisplayName}
                            </strong>
                            <span className="pc-card-description">
                              {connector.providerSlug} / {connector.mcpServerSlug}
                            </span>
                          </span>
                        </span>
                        <span className="pc-badge">Available</span>
                      </span>
                      <span className="pc-card-description">
                        {connector.description ?? 'No description available'}
                      </span>
                      <span className="pc-card-top" aria-label="Connector metadata">
                        <span className="pc-badge pc-badge-success">
                          {connector.toolCount ?? 0} tool(s)
                        </span>
                        <span className="pc-badge pc-badge-accent">{connector.authType}</span>
                        <span className="pc-badge pc-badge-warning">
                          {connector.transport} / {connector.authBoundary}
                        </span>
                      </span>
                      <span className="connector-actions">
                        <span className="auth-primary-action">View connector</span>
                        <span className="auth-secondary-action">Permissions</span>
                      </span>
                    </a>
                  ))}
                </div>
              </section>
            ))}
          </section>
        ))}
      </div>
    </UserPortalShell>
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
