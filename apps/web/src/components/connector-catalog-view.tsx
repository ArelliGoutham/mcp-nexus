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
      <UserPortalShell>
        <p className="muted">Loading connectors</p>
      </UserPortalShell>
    );
  }

  if (catalog.categories.length === 0) {
    return (
      <UserPortalShell>
        <header className="workspace-header">
          <p className="eyebrow">User portal</p>
          <h2>Connectors</h2>
        </header>
        <p className="muted">No connectors are available in this environment.</p>
      </UserPortalShell>
    );
  }

  return (
    <UserPortalShell>
      <header className="workspace-header">
        <p className="eyebrow">User portal</p>
        <h2>Connectors</h2>
      </header>
      <div className="connector-groups">
        {catalog.categories.map((category) => (
          <section className="connector-section" key={category.categorySlug}>
            <h3>{category.categorySlug.replaceAll('_', ' ')}</h3>
            {category.providers.map((provider) => (
              <section className="provider-section" key={provider.providerSlug}>
                <h4>{provider.providerDisplayName}</h4>
                <div className="connector-list">
                  {provider.connectors.map((connector) => (
                    <a
                      className="connector-row"
                      href={`/connectors/${connector.providerSlug}/${connector.mcpServerSlug}`}
                      key={`${connector.providerSlug}/${connector.mcpServerSlug}`}
                    >
                      <strong>{connector.mcpServerDisplayName}</strong>
                      <span>{connector.description ?? 'No description available'}</span>
                      <small>
                        {connector.toolCount ?? 0} tool(s) - {connector.authType}
                      </small>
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
