const providerMcpServers = [
  {
    name: 'Food MCP',
    endpoint: 'POST /food',
    auth: 'OAuth',
    tools: 34,
    highRisk: 5,
    status: 'Active',
  },
  {
    name: 'Instamart MCP',
    endpoint: 'POST /in',
    auth: 'OAuth',
    tools: 21,
    highRisk: 7,
    status: 'Active',
  },
  {
    name: 'Dineout MCP',
    endpoint: 'POST /dineout',
    auth: 'OAuth',
    tools: 16,
    highRisk: 4,
    status: 'Draft',
  },
] as const;

export function AdminDashboardView() {
  const totalTools = providerMcpServers.reduce((total, server) => total + server.tools, 0);
  const highRiskTools = providerMcpServers.reduce((total, server) => total + server.highRisk, 0);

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
        <span className="pc-badge pc-badge-accent">Local</span>
      </header>
      <main className="pc-app-body">
        <aside className="pc-sidebar sidebar" aria-label="Admin management">
          <nav className="pc-sidebar-panel" aria-label="Admin management links">
            <span className="pc-sidebar-title">Management</span>
            <a className="pc-sidebar-link active" href="/admin">
              Registry
            </a>
            <a className="pc-sidebar-link" href="/admin">
              Providers
            </a>
            <a className="pc-sidebar-link" href="/admin">
              MCP Servers
            </a>
            <a className="pc-sidebar-link" href="/admin">
              Tool Policy
            </a>
            <a className="pc-sidebar-link" href="/admin">
              Audit Events
            </a>
          </nav>
        </aside>
        <section className="pc-workspace workspace" aria-label="Admin registry workspace">
          <header className="pc-hero-panel">
            <p className="eyebrow">Registry console</p>
            <h2>Register providers, discover tools, and govern MCP access</h2>
            <p>
              Review provider-hosted MCP servers before they are exposed through Pine Connect
              gateway routing and end-user permission flows.
            </p>
          </header>

          <section className="pc-stat-grid" aria-label="Registry summary">
            <div className="pc-stat-card">
              <span>Providers</span>
              <strong>1</strong>
            </div>
            <div className="pc-stat-card">
              <span>MCP servers</span>
              <strong>{providerMcpServers.length}</strong>
            </div>
            <div className="pc-stat-card">
              <span>Discovered tools</span>
              <strong>{totalTools}</strong>
            </div>
            <div className="pc-stat-card">
              <span>High risk tools</span>
              <strong>{highRiskTools}</strong>
            </div>
          </section>

          <section className="connector-groups" aria-labelledby="swiggy-provider-heading">
            <header className="workspace-header">
              <p className="eyebrow">Provider registry</p>
              <h3 id="swiggy-provider-heading">Provider: Swiggy</h3>
            </header>
            <div className="pc-connector-grid">
              {providerMcpServers.map((server) => (
                <article className="pc-connector-card pc-admin-card" key={server.name}>
                  <div className="pc-card-top">
                    <span className="pc-entity-icon" aria-hidden="true">
                      {getServerInitials(server.name)}
                    </span>
                    <div className="pc-card-copy">
                      <h4 className="pc-entity-title">{server.name}</h4>
                      <p className="pc-card-description">{server.endpoint}</p>
                    </div>
                  </div>
                  <div className="pc-card-top" aria-label={`${server.name} metadata`}>
                    <span className="pc-badge pc-badge-accent">{server.auth}</span>
                    <span className="pc-badge pc-badge-success">{server.tools} tools</span>
                    <span className="pc-badge pc-badge-warning">{server.highRisk} high risk</span>
                    <span className="pc-badge">{server.status}</span>
                  </div>
                </article>
              ))}
            </div>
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
