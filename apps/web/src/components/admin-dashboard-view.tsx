const providerMcpServers = [
  {
    name: 'Food MCP',
    endpoint: 'POST /food',
    auth: 'OAuth',
    tools: 34,
    highRisk: 5,
    status: 'Active',
    description: 'Food ordering tools discovered from the provider-hosted MCP server.',
    authBoundary: 'OAuth boundary',
  },
  {
    name: 'Instamart MCP',
    endpoint: 'POST /in',
    auth: 'OAuth',
    tools: 21,
    highRisk: 7,
    status: 'Active',
    description: 'Grocery product search, cart, and order actions exposed by Swiggy Instamart.',
    authBoundary: 'Same provider auth',
  },
] as const;

const policyRows = [
  {
    name: 'search_products',
    description: 'Low-risk catalog lookup',
    policy: 'Default allow',
    scope: 'read',
  },
  {
    name: 'place_order',
    description: 'External purchase action',
    policy: 'User approval',
    scope: 'write',
  },
  {
    name: 'cancel_order',
    description: 'Destructive order change',
    policy: 'Explicit allow',
    scope: 'write',
  },
] as const;

export function AdminDashboardView() {
  return (
    <div className="pc-app-shell pc-admin-shell">
      <header className="pc-topbar" role="banner">
        <h1 className="pc-brand-heading">
          <a className="pc-brand" href="/admin">
            <span className="pc-brand-mark" aria-hidden="true">
              PC
            </span>
            <span>Pine Connect Admin</span>
          </a>
        </h1>
        <nav className="pc-topnav" aria-label="Admin sections">
          <a className="active" href="/admin">
            Registry
          </a>
          <a href="/admin">Providers</a>
          <a href="/admin">MCP Servers</a>
          <a href="/admin">Tool Policy</a>
          <a href="/admin">Audit</a>
        </nav>
        <div className="pc-top-actions" aria-label="Admin session tools">
          <span className="pc-badge pc-badge-accent">Local</span>
          <a className="auth-secondary-action" href="/admin">
            Admin
          </a>
        </div>
      </header>
      <main className="pc-app-body">
        <aside className="pc-sidebar sidebar" aria-label="Admin management">
          <nav className="pc-sidebar-panel" aria-label="Admin management links">
            <span className="pc-sidebar-title">Management</span>
            <a className="pc-sidebar-link active" href="/admin">
              Dashboard
            </a>
            <a className="pc-sidebar-link" href="/admin">
              Providers <span>4</span>
            </a>
            <a className="pc-sidebar-link" href="/admin">
              MCP Servers <span>9</span>
            </a>
            <a className="pc-sidebar-link" href="/admin">
              Discovered tools <span>124</span>
            </a>
            <a className="pc-sidebar-link" href="/admin">
              Audit log
            </a>
          </nav>
        </aside>
        <section className="pc-workspace workspace" aria-label="Admin registry workspace">
          <header className="pc-hero-panel">
            <p className="eyebrow">Registry management</p>
            <h2>Register providers, discover tools, and govern MCP access</h2>
            <p>
              Admins configure externally hosted MCP servers, inspect their tools, classify risk,
              and define default policy before users connect them from the customer portal.
            </p>
            <div className="connector-actions" aria-label="Registry actions">
              <a className="auth-primary-action" href="/admin">
                Register MCP server
              </a>
              <a className="auth-secondary-action" href="/admin">
                Run discovery
              </a>
            </div>
          </header>

          <section className="pc-stat-grid" aria-label="Registry summary">
            <div className="pc-stat-card">
              <span>Providers</span>
              <strong>4</strong>
            </div>
            <div className="pc-stat-card">
              <span>MCP servers</span>
              <strong>9</strong>
            </div>
            <div className="pc-stat-card">
              <span>Discovered tools</span>
              <strong>124</strong>
            </div>
            <div className="pc-stat-card">
              <span>Policy exceptions</span>
              <strong>11</strong>
            </div>
          </section>

          <section className="connector-groups" aria-labelledby="swiggy-provider-heading">
            <header className="section-head">
              <div>
                <h3 id="swiggy-provider-heading">Provider: Swiggy</h3>
                <p>One company can register multiple MCP servers with shared or distinct auth.</p>
              </div>
              <a className="ghost-btn" href="/admin">
                Provider settings
              </a>
            </header>
            <div className="pc-connector-grid">
              {providerMcpServers.map((server) => (
                <article className="pc-connector-card pc-admin-card" key={server.name}>
                  <div className="pc-card-top pc-card-top-between">
                    <div className="pc-card-top">
                      <span className="pc-entity-icon" aria-hidden="true">
                        {getServerInitials(server.name)}
                      </span>
                      <div className="pc-card-copy">
                        <h4 className="pc-entity-title">{server.name}</h4>
                        <p className="pc-card-description">
                          {server.endpoint} · {server.auth}
                        </p>
                      </div>
                    </div>
                    <span className="pc-badge pc-badge-success">{server.status}</span>
                  </div>
                  <p className="pc-card-description">{server.description}</p>
                  <div className="pc-card-top" aria-label={`${server.name} metadata`}>
                    <span className="pc-badge pc-badge-success">{server.tools} tools</span>
                    <span className="pc-badge pc-badge-warning">{server.highRisk} high risk</span>
                    <span className="pc-badge">{server.authBoundary}</span>
                  </div>
                  <div className="connector-actions" aria-label={`${server.name} actions`}>
                    <a className="auth-secondary-action" href="/admin">
                      Discover tools
                    </a>
                    <a className="auth-secondary-action" href="/admin">
                      Policy
                    </a>
                    <a className="ghost-btn" href="/admin">
                      Disable
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </section>
          <section className="pc-tool-list" aria-label="Tool policy examples">
            {policyRows.map((row) => (
              <article className="pc-tool-row pc-policy-row" key={row.name}>
                <div>
                  <strong>{row.name}</strong>
                  <span>{row.description}</span>
                </div>
                <span
                  className={
                    row.policy === 'Default allow'
                      ? 'pc-badge pc-badge-success'
                      : 'pc-badge pc-badge-warning'
                  }
                >
                  {row.policy}
                </span>
                <span className="pc-badge">{row.scope}</span>
              </article>
            ))}
          </section>
        </section>
      </main>
    </div>
  );
}

function getServerInitials(name: string): string {
  return name
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
