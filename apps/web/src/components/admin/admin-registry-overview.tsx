'use client';

import { useEffect, useState } from 'react';
import {
  AdminApiError,
  getAdminApiErrorMessage,
  getAdminRegistrySummary,
  getAdminSession,
  listAdminMcpServers,
  listAdminProviders,
  type AdminMcpServerSummary,
  type AdminProviderSummary,
  type AdminRegistrySummary,
  type AdminSessionResponse,
} from '../../lib/admin-api-client.js';
import { AdminAccessState } from './admin-access-state.js';
import { AdminShell } from './admin-shell.js';

interface LoadedAdminRegistry {
  readonly session: AdminSessionResponse;
  readonly summary: AdminRegistrySummary;
  readonly providers: readonly AdminProviderSummary[];
  readonly mcpServersByProvider: ReadonlyMap<string, readonly AdminMcpServerSummary[]>;
}

/** Loads and renders the read-only admin registry overview from live admin APIs. */
export function AdminRegistryOverview() {
  const [registry, setRegistry] = useState<LoadedAdminRegistry | null>(null);
  const [accessState, setAccessState] = useState<{
    readonly kind: 'loading' | 'sign-in' | 'denied' | 'error';
    readonly message?: string;
  }>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;

    async function loadRegistry() {
      try {
        const session = await getAdminSession();
        const summaryResponse = await getAdminRegistrySummary();
        const providersResponse = await listAdminProviders();
        const serverEntries = await Promise.all(
          providersResponse.providers.map(async (provider) => {
            const servers = await listAdminMcpServers(provider.providerSlug);
            return [provider.providerSlug, servers.mcpServers] as const;
          }),
        );

        if (!cancelled) {
          setRegistry({
            session,
            summary: summaryResponse.summary,
            providers: providersResponse.providers,
            mcpServersByProvider: new Map(serverEntries),
          });
        }
      } catch (error: unknown) {
        if (cancelled) return;

        if (error instanceof AdminApiError && error.kind === 'auth_required') {
          setAccessState({ kind: 'sign-in' });
          return;
        }

        if (error instanceof AdminApiError && error.kind === 'access_denied') {
          setAccessState({ kind: 'denied', message: error.userMessage });
          return;
        }

        setAccessState({ kind: 'error', message: getAdminApiErrorMessage(error) });
      }
    }

    void loadRegistry();

    return () => {
      cancelled = true;
    };
  }, []);

  if (registry === null) {
    return <AdminAccessState kind={accessState.kind} message={accessState.message} />;
  }

  const capability = registry.session.adminAccess.canMutateRegistry ? 'Registry editor' : 'Read-only';

  return (
    <AdminShell currentUser={registry.session.user} role={registry.session.adminAccess.role}>
      <header className="pc-hero-panel">
        <p className="eyebrow">Registry management</p>
        <h2>Registry overview</h2>
        <p>
          Review provider companies, MCP servers, endpoint coverage, tool counts, and risk posture
          from the live admin registry.
        </p>
        <div className="connector-actions" aria-label="Admin capability state">
          <span className="pc-badge pc-badge-success">{capability}</span>
          <span className="pc-badge">
            {registry.session.adminAccess.canViewSecurity ? 'Security view' : 'Registry view'}
          </span>
        </div>
      </header>

      <section className="pc-stat-grid" aria-label="Registry summary">
        <RegistryStat label="Environment" value={registry.summary.environment} />
        <RegistryStat label="Providers" value={registry.summary.providerCount} />
        <RegistryStat label="MCP servers" value={registry.summary.mcpServerCount} />
        <RegistryStat label="Endpoints" value={registry.summary.endpointCount} />
        <RegistryStat label="Tools" value={registry.summary.toolCount} />
        <RegistryStat label="Disabled objects" value={registry.summary.disabledObjectCount} />
      </section>

      {registry.providers.length === 0 ? (
        <p className="muted">No providers are registered in this environment.</p>
      ) : (
        <div className="connector-groups">
          {registry.providers.map((provider) => (
            <section className="connector-section" key={provider.providerSlug}>
              <header className="section-head">
                <div>
                  <p className="eyebrow">{provider.providerSlug}</p>
                  <h3>{provider.providerDisplayName}</h3>
                  <p>{provider.description ?? 'No provider description available.'}</p>
                </div>
                <span className={getStatusClassName(provider.status)}>
                  {formatStatus(provider.status)}
                </span>
              </header>
              <div className="pc-card-top" aria-label={`${provider.providerDisplayName} counts`}>
                <span className="pc-badge">{provider.mcpServerCount} MCP servers</span>
                <span className="pc-badge pc-badge-success">
                  {provider.activeMcpServerCount} active
                </span>
                <span className="pc-badge">{provider.toolCount} tools</span>
                <span className="pc-badge">
                  {provider.endpointEnvironmentCount} endpoint environments
                </span>
              </div>
              <div className="pc-connector-grid">
                {(registry.mcpServersByProvider.get(provider.providerSlug) ?? []).map((server) => (
                  <article className="pc-connector-card pc-admin-card" key={server.mcpServerSlug}>
                    <div className="pc-card-top pc-card-top-between">
                      <div className="pc-card-top">
                        <span className="pc-entity-icon" aria-hidden="true">
                          {getInitials(server.mcpServerDisplayName)}
                        </span>
                        <div className="pc-card-copy">
                          <h4 className="pc-entity-title">{server.mcpServerDisplayName}</h4>
                          <p className="pc-card-description">
                            {server.providerSlug} / {server.mcpServerSlug}
                          </p>
                        </div>
                      </div>
                      <span className={getStatusClassName(server.status)}>
                        {formatStatus(server.status)}
                      </span>
                    </div>
                    <p className="pc-card-description">
                      {server.description ?? 'No MCP server description available.'}
                    </p>
                    <div
                      className="pc-card-top"
                      aria-label={`${server.mcpServerDisplayName} metadata`}
                    >
                      <span className="pc-badge">{server.authBoundary}</span>
                      {server.categorySlug === null ? null : (
                        <span className="pc-badge">{server.categorySlug}</span>
                      )}
                    </div>
                    <div
                      className="pc-card-top"
                      aria-label={`${server.mcpServerDisplayName} counts`}
                    >
                      <span className="pc-badge">{server.endpointCount} endpoints</span>
                      <span className="pc-badge pc-badge-success">
                        {server.activeEndpointCount} active endpoint
                      </span>
                      <span className="pc-badge">{server.toolCount} tools</span>
                      <span className="pc-badge pc-badge-warning">
                        {server.highRiskToolCount} high risk
                      </span>
                      <span className="pc-badge pc-badge-warning">
                        {server.restrictedToolCount} restricted
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </AdminShell>
  );
}

function RegistryStat({ label, value }: { readonly label: string; readonly value: number | string }) {
  return (
    <div className="pc-stat-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function getStatusClassName(status: string): string {
  return status === 'active' ? 'pc-badge pc-badge-success' : 'pc-badge pc-badge-warning';
}

function formatStatus(status: string): string {
  return status.replaceAll('_', ' ');
}

function getInitials(displayName: string): string {
  return displayName
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
