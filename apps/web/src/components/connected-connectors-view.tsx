'use client';

/* eslint-disable @next/next/no-html-link-for-pages */

import { useEffect, useRef, useState } from 'react';
import {
  disconnectConnector,
  getConnectionStatus,
  getConnectorApiErrorMessage,
  getConnectorCatalog,
  getSession,
  type ConnectorCatalogItem,
  type ConnectorCatalogResponse,
  type ConnectorConnectionStatusResponse,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import {
  buildCustomerConnectionSummaries,
  groupCustomerConnectionSummaries,
  type CustomerConnectionSummary,
} from './customer/customer-portal-view-model.js';
import { UserPortalShell } from './user-portal-shell.js';

type ConnectedConnectorRow = {
  readonly connector: ConnectorCatalogItem;
  readonly status: ConnectorConnectionStatusResponse;
};

type MutationMessage = {
  readonly kind: 'error' | 'success';
  readonly text: string;
};

/**
 * Customer portal view for active connector connections owned by the current user.
 */
export function ConnectedConnectorsView() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [summaries, setSummaries] = useState<readonly CustomerConnectionSummary[]>([]);
  const [isLoadingConnections, setIsLoadingConnections] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mutationMessage, setMutationMessage] = useState<MutationMessage | null>(null);
  const [pendingConnectorKeys, setPendingConnectorKeys] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const pendingDisconnectKeysRef = useRef(new Set<string>());

  useEffect(() => {
    let cancelled = false;

    void getSession()
      .then((nextSession) => {
        if (cancelled) return;
        setSession(nextSession);
        if (!nextSession.authenticated) {
          return;
        }

        setSummaries([]);
        setIsLoadingConnections(true);
        void loadConnectedRows((nextRow) => {
          if (cancelled) return;
          const nextSummaries = buildVisibleConnectionSummaries([nextRow]);
          if (nextSummaries.length === 0) return;
          setSummaries((currentSummaries) => mergeConnectionSummaries(currentSummaries, nextSummaries));
        })
          .then(() => {
            if (!cancelled) setIsLoadingConnections(false);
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
          <h2>Connect MCP Nexus</h2>
        </header>
        <a className="auth-primary-action" href="/auth/pine-connect">
          Sign in or create account
        </a>
      </UserPortalShell>
    );
  }

  if (isLoadingConnections && summaries.length === 0) {
    return (
      <UserPortalShell activeSection="connected" currentUser={session.user}>
        <p className="muted">Loading connected connectors</p>
      </UserPortalShell>
    );
  }

  const groups = groupCustomerConnectionSummaries(summaries);
  const hasVisibleConnections =
    groups.active.length > 0 || groups.needsAction.length > 0 || groups.disconnected.length > 0;

  const handleDisconnect = (summary: CustomerConnectionSummary) => {
    const connectorKey = getSummaryKey(summary);
    if (pendingDisconnectKeysRef.current.has(connectorKey)) {
      return;
    }

    pendingDisconnectKeysRef.current.add(connectorKey);
    setPendingConnectorKeys((currentKeys) => new Set(currentKeys).add(connectorKey));
    setMutationMessage(null);
    void disconnectConnector(summary.providerSlug, summary.mcpServerSlug)
      .then(() => {
        setSummaries((currentSummaries) =>
          currentSummaries.filter(
            (currentSummary) =>
              currentSummary.providerSlug !== summary.providerSlug ||
              currentSummary.mcpServerSlug !== summary.mcpServerSlug,
          ),
        );
        setMutationMessage({ kind: 'success', text: `${summary.displayName} disconnected.` });
      })
      .catch((error: unknown) => {
        setMutationMessage({ kind: 'error', text: getConnectorApiErrorMessage(error) });
      })
      .finally(() => {
        pendingDisconnectKeysRef.current.delete(connectorKey);
        setPendingConnectorKeys((currentKeys) => {
          const nextKeys = new Set(currentKeys);
          nextKeys.delete(connectorKey);
          return nextKeys;
        });
      });
  };

  return (
    <UserPortalShell activeSection="connected" currentUser={session.user}>
      <header className="workspace-header">
        <p className="eyebrow">Workspace</p>
        <h2>Connected connectors</h2>
        <p className="muted">Review active connectors and reconnect anything that needs attention.</p>
      </header>
      {mutationMessage === null ? null : (
        <p
          aria-live={mutationMessage.kind === 'success' ? 'polite' : undefined}
          className="muted"
          role={mutationMessage.kind === 'success' ? 'status' : 'alert'}
        >
          {mutationMessage.text}
        </p>
      )}
      {!hasVisibleConnections ? (
        <section className="pc-empty-state">
          <h3>No connected connectors yet</h3>
          <p className="muted">Browse the catalog to connect an approved connector.</p>
          <a className="auth-primary-action" href="/connectors">
            Browse connectors
          </a>
        </section>
      ) : (
        <div className="pc-connected-sections">
          <ConnectionSection
            label="Active connectors"
            onDisconnect={handleDisconnect}
            pendingConnectorKeys={pendingConnectorKeys}
            summaries={groups.active}
          />
          <ConnectionSection
            label="Needs attention"
            onDisconnect={handleDisconnect}
            pendingConnectorKeys={pendingConnectorKeys}
            summaries={groups.needsAction}
          />
          <ConnectionSection
            label="Disconnected"
            onDisconnect={handleDisconnect}
            pendingConnectorKeys={pendingConnectorKeys}
            summaries={groups.disconnected}
          />
        </div>
      )}
    </UserPortalShell>
  );
}

async function loadConnectedRows(
  onRow: (row: ConnectedConnectorRow) => void,
): Promise<void> {
  const catalog = await getConnectorCatalog();
  const connectors = flattenConnectors(catalog);
  let nextConnectorIndex = 0;

  async function loadNextConnector(): Promise<void> {
    while (nextConnectorIndex < connectors.length) {
      const connector = connectors[nextConnectorIndex];
      nextConnectorIndex += 1;

      if (connector === undefined) continue;

      const row = await loadConnectedRow(connector);
      if (row !== null) {
        onRow(row);
      }
    }
  }

  const workerCount = Math.min(4, connectors.length);
  await Promise.all(Array.from({ length: workerCount }, () => loadNextConnector()));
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

function buildVisibleConnectionSummaries(
  rows: readonly ConnectedConnectorRow[],
): readonly CustomerConnectionSummary[] {
  return buildCustomerConnectionSummaries(rows);
}

function flattenConnectors(catalog: ConnectorCatalogResponse): readonly ConnectorCatalogItem[] {
  return catalog.categories.flatMap((category) =>
    category.providers.flatMap((provider) => provider.connectors),
  );
}

function ConnectionSection(props: {
  readonly label: string;
  readonly onDisconnect: (summary: CustomerConnectionSummary) => void;
  readonly pendingConnectorKeys: ReadonlySet<string>;
  readonly summaries: readonly CustomerConnectionSummary[];
}) {
  if (props.summaries.length === 0) {
    return null;
  }

  return (
    <section className="pc-connected-section" aria-label={props.label}>
      <div className="section-head">
        <h3>{props.label}</h3>
      </div>
      <ul className="pc-connected-list">
        {props.summaries.map((summary) => (
          <li
            className="pc-connected-row"
            key={`${summary.providerSlug}/${summary.mcpServerSlug}`}
          >
            <span className="pc-card-top">
              <span className="pc-entity-icon" aria-hidden="true">
                {summary.initials}
              </span>
              <span className="pc-card-copy">
                <strong className="pc-entity-title">{summary.displayName}</strong>
                <span className="pc-card-description">{summary.providerDisplayName}</span>
              </span>
            </span>
            <span className="pc-connected-metadata">
              <span className={getStatusBadgeClassName(summary.group)}>{summary.statusLabel}</span>
              {summary.connectedAtLabel === null ? null : (
                <span className="pc-badge">{summary.connectedAtLabel}</span>
              )}
              {summary.toolLabel === null ? null : (
                <span className="pc-badge">{summary.toolLabel}</span>
              )}
            </span>
            <span className="connector-actions">
              {summary.group === 'disconnected' ? null : (
                <a className="auth-primary-action" href={summary.permissionHref}>
                  Manage {summary.displayName} permissions
                </a>
              )}
              <a className="auth-secondary-action" href={summary.href}>
                Open {summary.displayName}
              </a>
              {summary.group === 'disconnected' ? (
                <a className="auth-secondary-action" href={summary.reconnectHref}>
                  Connect {summary.displayName}
                </a>
              ) : null}
              {summary.canReconnect ? (
                <a className="auth-secondary-action" href={summary.reconnectHref}>
                  Reconnect {summary.displayName}
                </a>
              ) : null}
              {summary.canDisconnect ? (
                <button
                  className="auth-secondary-action"
                  disabled={props.pendingConnectorKeys.has(getSummaryKey(summary))}
                  type="button"
                  onClick={() => props.onDisconnect(summary)}
                >
                  Disconnect {summary.displayName}
                </button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function getStatusBadgeClassName(group: CustomerConnectionSummary['group']): string {
  if (group === 'active') {
    return 'pc-badge pc-badge-success';
  }

  return group === 'needs_action' ? 'pc-badge pc-badge-warning' : 'pc-badge';
}

function getSummaryKey(summary: CustomerConnectionSummary): string {
  return `${summary.providerSlug}/${summary.mcpServerSlug}`;
}

function mergeConnectionSummaries(
  currentSummaries: readonly CustomerConnectionSummary[],
  nextSummaries: readonly CustomerConnectionSummary[],
): readonly CustomerConnectionSummary[] {
  const nextByKey = new Map(nextSummaries.map((summary) => [getSummaryKey(summary), summary]));
  const mergedSummaries = currentSummaries.map((summary) => {
    const key = getSummaryKey(summary);
    const nextSummary = nextByKey.get(key);
    if (nextSummary === undefined) {
      return summary;
    }

    nextByKey.delete(key);
    return nextSummary;
  });

  return [...mergedSummaries, ...nextByKey.values()];
}
