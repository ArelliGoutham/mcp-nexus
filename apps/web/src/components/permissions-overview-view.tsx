'use client';

import { useEffect, useState } from 'react';
import {
  getConnectorApiErrorMessage,
  getConnectorCatalog,
  getSession,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import {
  buildCustomerPermissionOverviewSummaries,
  type CustomerPermissionOverviewSummary,
} from './customer/customer-portal-view-model.js';
import { UserPortalShell } from './user-portal-shell.js';

/**
 * Customer portal overview for connector-level permission management entry points.
 */
export function PermissionsOverviewView() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [connectors, setConnectors] = useState<
    readonly CustomerPermissionOverviewSummary[] | null
  >(null);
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
            if (!cancelled) setConnectors(buildCustomerPermissionOverviewSummaries(catalog));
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
          <h2>Connect MCP Nexus</h2>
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

  const connectorsWithTools = connectors.filter((connector) => connector.hasTools).length;

  return (
    <UserPortalShell activeSection="permissions" currentUser={session.user}>
      <header className="workspace-header">
        <p className="eyebrow">Tool access</p>
        <h2>Permissions</h2>
        <p className="muted">
          Permissions control which tools AI clients can use. Review a connector before an AI client
          relies on its tools.
        </p>
      </header>
      {connectors.length === 0 ? (
        <section className="pc-empty-state">
          <h3>No connectors available</h3>
          <p className="muted">
            Connectors with reviewable tools will appear here after they are enabled.
          </p>
        </section>
      ) : (
        <>
          <section className="pc-permission-summary-grid" aria-label="Permission summary">
            <PermissionSummaryCard
              label="Connectors with tools"
              value={formatConnectorCount(connectorsWithTools)}
            />
            <PermissionSummaryCard label="Allowed tools" value="Known after review" />
            <PermissionSummaryCard label="High-risk tools" value="Known after review" />
            <PermissionSummaryCard label="Denied tools" value="Known after review" />
            <PermissionSummaryCard label="Defaults in effect" value="Known after review" />
          </section>
          <section className="pc-permission-list" aria-label="Connector permission entry points">
            {connectors.map((connector) => (
              <article className="pc-permission-overview-row" key={connector.permissionHref}>
                <span className="pc-card-top">
                  <span className="pc-entity-icon" aria-hidden="true">
                    {connector.initials}
                  </span>
                  <span className="pc-card-copy">
                    <strong className="pc-entity-title">{connector.displayName}</strong>
                    <span className="pc-card-description">{connector.providerDisplayName}</span>
                  </span>
                </span>
                <span className="pc-permission-row-metadata">
                  {connector.toolLabel !== null ? (
                    <span className="pc-badge pc-badge-success">{connector.toolLabel}</span>
                  ) : null}
                  <span className="pc-badge pc-badge-accent">{connector.postureLabel}</span>
                  <span className="pc-badge">{connector.highRiskLabel}</span>
                  <span className="pc-badge">{connector.deniedLabel}</span>
                  <span className="pc-badge">{connector.defaultsLabel}</span>
                </span>
                <a className="auth-primary-action" href={connector.permissionHref}>
                  {connector.reviewActionLabel}
                </a>
              </article>
            ))}
          </section>
        </>
      )}
    </UserPortalShell>
  );
}

function PermissionSummaryCard(props: { readonly label: string; readonly value: string }) {
  return (
    <article className="pc-permission-summary-card">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
    </article>
  );
}

function formatConnectorCount(count: number): string {
  return count === 1 ? '1 connector' : `${count} connectors`;
}
