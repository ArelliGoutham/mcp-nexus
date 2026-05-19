'use client';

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
import {
  buildCustomerConnectorSummaries,
  filterCustomerConnectorSummaries,
  getConnectorKey,
} from './customer/customer-portal-view-model.js';
import { McpNexusAccessStateCard } from './mcp-nexus/access-state-card.js';
import { UserPortalShell } from './user-portal-shell.js';

export function ConnectorCatalogView() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [catalog, setCatalog] = useState<ConnectorCatalogResponse | null>(null);
  const [connectionStatuses, setConnectionStatuses] = useState<
    ReadonlyMap<string, ConnectorConnectionStatusResponse>
  >(new Map());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');

  useEffect(() => {
    let cancelled = false;

    void getSession()
      .then((nextSession) => {
        if (cancelled) return;
        setSession(nextSession);
        if (nextSession.authenticated) {
          void getConnectorCatalog()
            .then((nextCatalog) => {
              if (!cancelled) {
                setConnectionStatuses(new Map());
                setCatalog(nextCatalog);
                void loadConnectionStatuses(
                  nextCatalog,
                  (key, status) => {
                    if (cancelled) return;
                    setConnectionStatuses((previousStatuses) => {
                      const nextStatuses = new Map(previousStatuses);
                      nextStatuses.set(key, status);
                      return nextStatuses;
                    });
                  },
                  () => cancelled,
                );
              }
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
    if (isAccessDeniedMessage(errorMessage)) {
      return (
        <UserPortalShell>
          <McpNexusAccessStateCard
            actions={[
              { href: '/account', label: 'Switch account', variant: 'primary' },
              { href: '/developer', label: 'Developer portal' },
            ]}
            details={[
              { label: 'Required access', value: 'End-user connector portal access' },
              { label: 'Current surface', value: 'Connector catalog' },
            ]}
            eyebrow="User portal"
            message={errorMessage}
            title="Customer portal access denied"
          />
        </UserPortalShell>
      );
    }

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
        <McpNexusAccessStateCard
          actions={[
            { href: '/auth/pine-connect', label: 'Sign in or create account', variant: 'primary' },
          ]}
          description="Sign in before reviewing connector access, permissions, and approved MCP services."
          eyebrow="Account"
          keycloakCredentialNote
          title="Connect MCP Nexus"
          tone="sign-in"
        />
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
          <h2>Connect approved MCP services</h2>
        </header>
        <p className="muted">No connectors are available in this environment.</p>
      </UserPortalShell>
    );
  }

  const summaries = buildCustomerConnectorSummaries(catalog, connectionStatuses);
  const categoryLabels = Array.from(new Set(summaries.map((summary) => summary.categoryLabel)));
  const filteredSummaries = filterCustomerConnectorSummaries(
    summaries,
    searchQuery,
    activeCategory,
  );
  const availableCount = summaries.filter((summary) => summary.status === 'available').length;
  const connectedCount = summaries.filter((summary) => summary.status === 'connected').length;
  const reviewCount = summaries.filter((summary) => summary.status === 'needs_review').length;

  return (
    <UserPortalShell currentUser={session.user}>
      <header className="pc-catalog-hero">
        <p className="eyebrow">User portal</p>
        <h2>Connect approved MCP services</h2>
        <p>
          Browse the connectors your organization has approved, then connect or review permissions
          before AI clients can use their tools.
        </p>
        <div className="pc-catalog-hero-actions" aria-label="Catalog actions">
          <a className="mn-button mn-button-primary" href="#connector-catalog">
            Browse connectors
          </a>
          <a className="mn-button mn-button-secondary" href="/connected">
            Review connected connectors
          </a>
        </div>
      </header>
      <section className="pc-catalog-summary" aria-label="Catalog summary">
        <SummaryCard label="Available connectors" value={availableCount} />
        <SummaryCard label="Connected connectors" value={connectedCount} />
        <SummaryCard label="Permissions needing review" value={reviewCount} />
      </section>
      <section className="pc-catalog-panel" id="connector-catalog">
        <header className="pc-catalog-panel-head">
          <div>
            <h3>Commerce connectors</h3>
            <p>Search by connector, provider, category, or description.</p>
          </div>
        </header>
        <div className="pc-catalog-controls">
          <label className="pc-catalog-search">
            <span>Search connectors</span>
            <input
              aria-label="Search connectors"
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search connectors"
              type="search"
              value={searchQuery}
            />
          </label>
          <div className="pc-catalog-filters" aria-label="Connector categories">
            {['All', ...categoryLabels].map((categoryLabel) => (
              <button
                aria-pressed={activeCategory === categoryLabel}
                className="pc-catalog-filter"
                key={categoryLabel}
                onClick={() => setActiveCategory(categoryLabel)}
                type="button"
              >
                {categoryLabel}
              </button>
            ))}
          </div>
        </div>
        {filteredSummaries.length === 0 ? (
          <p className="pc-catalog-empty">No connectors match your search.</p>
        ) : (
          <ul className="pc-catalog-list">
            {filteredSummaries.map((summary) => (
              <li key={summary.href}>
                <article
                  aria-label={`${summary.displayName} by ${summary.providerDisplayName}`}
                  className="pc-catalog-row"
                  role="article"
                >
                  <div className="pc-catalog-row-main">
                    <span className="pc-entity-icon" aria-hidden="true">
                      {summary.initials}
                    </span>
                    <div className="pc-catalog-row-copy">
                      <div className="pc-catalog-row-title">
                        <h4>
                          <a href={summary.href}>{summary.displayName}</a>
                        </h4>
                        <span>{summary.providerDisplayName}</span>
                      </div>
                      <p>{summary.description}</p>
                      <div className="pc-catalog-metadata" aria-label="Connector metadata">
                        <span className="pc-badge">{summary.categoryLabel}</span>
                        {summary.toolLabel === null ? null : (
                          <span className="pc-badge">{summary.toolLabel}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="pc-catalog-row-action">
                    <span className={`pc-catalog-status pc-catalog-status-${summary.status}`}>
                      {summary.statusLabel}
                    </span>
                    <a className="mn-button mn-button-primary" href={summary.primaryActionHref}>
                      {summary.primaryActionLabel}
                    </a>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
      </section>
    </UserPortalShell>
  );
}

function SummaryCard({ label, value }: { readonly label: string; readonly value: number }) {
  return (
    <div className="pc-catalog-summary-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function isAccessDeniedMessage(message: string): boolean {
  const normalizedMessage = message.toLowerCase();
  return (
    normalizedMessage.includes('cannot access') ||
    normalizedMessage.includes('does not allow') ||
    normalizedMessage.includes('access denied')
  );
}

async function loadConnectionStatuses(
  catalog: ConnectorCatalogResponse,
  onStatus: (key: string, status: ConnectorConnectionStatusResponse) => void,
  isCancelled: () => boolean,
): Promise<void> {
  const connectors = getCatalogConnectors(catalog);
  let nextIndex = 0;

  async function loadNextStatus(): Promise<void> {
    while (!isCancelled() && nextIndex < connectors.length) {
      const connector = connectors[nextIndex];
      nextIndex += 1;

      if (connector === undefined) {
        return;
      }

      const status = await getConnectionStatus(
        connector.providerSlug,
        connector.mcpServerSlug,
      ).catch(() => null);

      if (status !== null && !isCancelled()) {
        onStatus(getConnectorKey(connector.providerSlug, connector.mcpServerSlug), status);
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(4, connectors.length) }, async () => loadNextStatus()),
  );
}

function getCatalogConnectors(catalog: ConnectorCatalogResponse): readonly ConnectorCatalogItem[] {
  return catalog.categories.flatMap((category) =>
    category.providers.flatMap((provider) => provider.connectors),
  );
}
