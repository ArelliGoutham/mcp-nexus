'use client';

import { useEffect, useState } from 'react';
import {
  disconnectConnector,
  getConnectorApiErrorMessage,
  getConnectionStatus,
  getConnectorDetails,
  getSession,
  type ConnectorConnectionStatusResponse,
  type ConnectorDetailResponse,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import { UserPortalShell } from './user-portal-shell.js';

export function ConnectorDetailView(props: {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}) {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [details, setDetails] = useState<ConnectorDetailResponse | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectorConnectionStatusResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void getSession()
      .then((nextSession) => {
        if (cancelled) return;
        setSession(nextSession);
        if (nextSession.authenticated) {
          void getConnectorDetails(props.providerSlug, props.mcpServerSlug)
            .then(async (nextDetails) => {
              const nextConnectionStatus = await getConnectionStatus(
                props.providerSlug,
                props.mcpServerSlug,
              );
              if (cancelled) return;
              setDetails(nextDetails);
              setConnectionStatus(nextConnectionStatus);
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
  }, [props.providerSlug, props.mcpServerSlug]);

  if (errorMessage !== null) {
    return (
      <UserPortalShell currentUser={session?.user}>
        <p className="muted">{errorMessage}</p>
      </UserPortalShell>
    );
  }

  if (
    session === null ||
    (session.authenticated && (details === null || connectionStatus === null))
  ) {
    return (
      <UserPortalShell currentUser={session?.user}>
        <p className="muted">Loading connector</p>
      </UserPortalShell>
    );
  }

  if (!session.authenticated) {
    return (
      <UserPortalShell currentUser={session.user}>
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

  const detailResponse = details;
  const currentConnectionStatus = connectionStatus;
  if (detailResponse === null || currentConnectionStatus === null) {
    return (
      <UserPortalShell currentUser={session.user}>
        <p className="muted">{getConnectorApiErrorMessage(null)}</p>
      </UserPortalShell>
    );
  }

  const connector = detailResponse.connector;
  const connectionLabel = getConnectionStatusLabel(currentConnectionStatus);

  async function handleDisconnect(): Promise<void> {
    setErrorMessage(null);
    try {
      setConnectionStatus(await disconnectConnector(props.providerSlug, props.mcpServerSlug));
    } catch (error) {
      setErrorMessage(getConnectorApiErrorMessage(error));
    }
  }

  return (
    <UserPortalShell currentUser={session.user}>
      <header className="pc-detail-hero">
        <p className="eyebrow">{connector.providerDisplayName}</p>
        <h2>{connector.mcpServerDisplayName}</h2>
        <p>{connector.description ?? 'No description available'}</p>
      </header>
      <section className="connector-actions" aria-label="Connector actions">
        <a
          className="auth-primary-action"
          href={`/connectors/${connector.providerSlug}/${connector.mcpServerSlug}/connect`}
        >
          Connect
        </a>
        <a
          className="auth-secondary-action"
          href={`/connectors/${connector.providerSlug}/${connector.mcpServerSlug}/permissions`}
        >
          Permissions
        </a>
        {currentConnectionStatus.connected ? (
          <button
            className="auth-secondary-action"
            type="button"
            onClick={() => void handleDisconnect()}
          >
            Disconnect
          </button>
        ) : null}
      </section>
      <section className="pc-status-grid" aria-label="Connector metadata">
        <div className="pc-status-card">
          <span>Connection</span>
          <strong>{connectionLabel}</strong>
        </div>
        <div className="pc-status-card">
          <span>Auth boundary</span>
          <strong>{connector.authBoundary}</strong>
        </div>
        <div className="pc-status-card">
          <span>Auth type</span>
          <strong>{connector.authType}</strong>
        </div>
        <div className="pc-status-card">
          <span>Transport</span>
          <strong>{connector.transport}</strong>
        </div>
      </section>
      <section className="pc-tool-list" aria-label="Visible tools">
        <h3>Visible tools</h3>
        {detailResponse.tools.map((tool) => (
          <article className="pc-tool-row" key={tool.wireName}>
            <strong>{tool.displayName}</strong>
            <span>{tool.description ?? tool.name}</span>
            <small>
              {tool.riskLevel} - {tool.defaultPermission}
            </small>
          </article>
        ))}
      </section>
    </UserPortalShell>
  );
}

function getConnectionStatusLabel(status: ConnectorConnectionStatusResponse): string {
  if (status.connected && status.status === 'active') {
    return 'Connected';
  }

  if (status.status !== undefined) {
    return 'Reconnect required';
  }

  return 'Not connected';
}
