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
          <h2>Connect MCP Nexus</h2>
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
  const connectorHref = `/connectors/${connector.providerSlug}/${connector.mcpServerSlug}`;
  const connectHref = `${connectorHref}/connect`;
  const permissionsHref = `${connectorHref}/permissions`;
  const visibleTools = detailResponse.tools;
  const previewTools = visibleTools.slice(0, 5);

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
        {!currentConnectionStatus.connected ? (
          <a className="auth-primary-action" href={connectHref}>
            Connect {connector.mcpServerDisplayName}
          </a>
        ) : null}
        <a className="auth-secondary-action" href={permissionsHref}>
          Review permissions
        </a>
        {currentConnectionStatus.connected ? (
          <button
            className="auth-secondary-action"
            type="button"
            aria-label={`Disconnect ${connector.mcpServerDisplayName}`}
            onClick={() => void handleDisconnect()}
          >
            Disconnect {connector.mcpServerDisplayName}
          </button>
        ) : null}
      </section>
      <section className="pc-connection-summary" aria-label="Connection summary">
        <div className="pc-status-card">
          <span>Connection</span>
          <strong>{connectionLabel}</strong>
        </div>
        <div className="pc-status-card">
          <span>Provider</span>
          <strong>{connector.providerDisplayName}</strong>
        </div>
        <div className="pc-status-card">
          <span>Tools visible</span>
          <strong>{formatToolCount(visibleTools.length)}</strong>
        </div>
      </section>
      <section className="pc-card-section" aria-label="Capability summary">
        <div className="section-head">
          <div>
            <h3>Capability summary</h3>
            <p>{getCapabilitySummary(visibleTools.length)}</p>
          </div>
          <a className="auth-secondary-action pc-action-fit" href={permissionsHref}>
            Open full permissions
          </a>
        </div>
      </section>
      <section className="pc-tool-list" aria-label="Tool preview">
        <div className="section-head">
          <div>
            <h3>Tool preview</h3>
            <p>Review the default behavior before an AI client uses these tools.</p>
          </div>
        </div>
        {previewTools.map((tool) => (
          <article className="pc-tool-row" key={tool.wireName}>
            <strong>{tool.displayName}</strong>
            <span>{tool.description ?? tool.name}</span>
            <small>{getRiskLabel(tool.riskLevel)}</small>
            <small>Default: {getPermissionLabel(tool.defaultPermission)}</small>
          </article>
        ))}
        {visibleTools.length > previewTools.length ? (
          <p className="muted">
            {visibleTools.length - previewTools.length} more tools are available in the full
            permissions review.
          </p>
        ) : null}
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

function formatToolCount(toolCount: number): string {
  return toolCount === 1 ? '1 tool' : `${toolCount} tools`;
}

function getCapabilitySummary(toolCount: number): string {
  if (toolCount === 0) {
    return 'No tools are currently visible for this connector.';
  }

  if (toolCount === 1) {
    return '1 visible tool can be reviewed and controlled from permissions.';
  }

  return `${toolCount} visible tools can be reviewed and controlled from permissions.`;
}

function getRiskLabel(riskLevel: string): string {
  const normalizedRisk = riskLevel.trim().toLowerCase();

  if (normalizedRisk === 'high') return 'High risk';
  if (normalizedRisk === 'medium') return 'Medium risk';
  if (normalizedRisk === 'low') return 'Low risk';

  return 'Risk not classified';
}

function getPermissionLabel(permission: string): string {
  const normalizedPermission = permission.trim().toLowerCase();

  if (normalizedPermission === 'allow') return 'Allowed';
  if (normalizedPermission === 'deny') return 'Denied';
  if (normalizedPermission === 'ask_user') return 'Ask first';
  if (normalizedPermission === 'ask') return 'Ask first';

  return 'Review required';
}
