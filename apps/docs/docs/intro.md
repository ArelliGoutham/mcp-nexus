---
title: Pine Connect
slug: /
hide_title: true
---

<section className="pc-dev-portal-shell">
  <div className="pc-dev-frame">
    <header className="pc-dev-topbar">
      <a className="pc-dev-brand" href="/">
        <span className="pc-dev-logo">PC</span>
        <span>Pine Connect Developer Docs</span>
      </a>
      <nav className="pc-dev-primary-nav" aria-label="Primary documentation navigation">
        <a className="active" href="/">Docs</a>
        <a href="/api-reference/overview">API Reference</a>
        <a href="/validation/overview">Validation</a>
        <a href="/operations/overview">Operations</a>
        <a href="/validation/demo-readiness">Changelog</a>
      </nav>
      <div className="pc-dev-top-actions">
        <span className="pc-dev-search">Search docs</span>
        <a className="pc-dev-start" href="/developer-guide/local-setup">Start local</a>
      </div>
    </header>

    <nav className="pc-dev-topic-nav" aria-label="Documentation topics">
      <a className="active" href="/">Get Started</a>
      <a href="/architecture/overview">Gateway Architecture</a>
      <a href="/api-reference/mcp-endpoint">OAuth &amp; MCP</a>
      <a href="/api-reference/overview">Provider Connections</a>
      <a href="/api-reference/generated/set-a-connector-tool-permission">Permissions</a>
      <a href="/operations/overview">Audit &amp; Masking</a>
    </nav>

    <div className="pc-dev-layout">
      <aside className="pc-dev-guides" aria-label="Guide navigation">
        <p>Guides</p>
        <a className="active" href="/">Introduction</a>
        <a href="/developer-guide/local-setup">Local setup</a>
        <a href="/api-reference/mcp-endpoint">MCP OAuth flow</a>
        <a href="/architecture/overview">Provider registry</a>
        <a href="/api-reference/generated/set-a-connector-tool-permission">Permissions</a>
        <p>API Reference</p>
        <a href="/api-reference/generated/start-pine-connect-browser-authorization">OAuth endpoints</a>
        <a href="/api-reference/overview">Connector APIs</a>
        <a href="/api-reference/generated/pine-connect-api">Generated routes</a>
      </aside>

      <main className="pc-dev-content">
        <section className="pc-dev-hero">
          <p className="pc-eyebrow">Secure MCP gateway</p>
          <h1>Build, secure, and validate Pine Connect integrations</h1>
          <p>Documentation for running Pine Connect locally, registering provider MCPs, connecting AI clients, validating OAuth, and operating audit-ready tool routing.</p>
          <div className="pc-doc-actions">
            <a className="pc-doc-primary" href="/developer-guide/local-setup">Start local</a>
            <a className="pc-doc-secondary" href="/api-reference/overview">OpenAPI reference</a>
            <a className="pc-doc-secondary" href="/validation/overview">Validation runbook</a>
          </div>
        </section>

        <section className="pc-dev-card-grid" aria-label="Core documentation areas">
          <a className="pc-dev-card" href="/architecture/overview">
            <strong>Build</strong>
            <span>Register provider MCP servers and discover exposed tools.</span>
            <em>Registry</em>
          </a>
          <a className="pc-dev-card" href="/api-reference/mcp-endpoint">
            <strong>Secure</strong>
            <span>Use Pine Connect OAuth, provider OAuth vaulting, and tool permissions.</span>
            <em>OAuth &amp; MCP</em>
          </a>
          <a className="pc-dev-card" href="/validation/overview">
            <strong>Validate</strong>
            <span>Run local mock MCP and Swiggy validation evidence flows.</span>
            <em>Runbooks</em>
          </a>
        </section>

        <section className="pc-dev-endpoints">
          <div className="pc-dev-section-head">
            <div>
              <h2>Popular API endpoints</h2>
              <p>Generated OpenAPI pages keep endpoint details current.</p>
            </div>
          </div>
          <a className="pc-dev-endpoint-row" href="/api-reference/generated/register-a-public-mcp-o-auth-client">
            <span className="pc-method pc-method-post">POST</span>
            <code>/oauth/register</code>
            <strong>Dynamic MCP client</strong>
          </a>
          <a className="pc-dev-endpoint-row" href="/api-reference/generated/read-mcp-o-auth-protected-resource-metadata">
            <span className="pc-method pc-method-get">GET</span>
            <code>/.well-known/oauth-protected-resource</code>
            <strong>MCP metadata</strong>
          </a>
          <a className="pc-dev-endpoint-row" href="/api-reference/mcp-endpoint">
            <span className="pc-method pc-method-post">POST</span>
            <code>/mcp</code>
            <strong>JSON-RPC transport</strong>
          </a>
        </section>

        <section className="pc-code-preview">
          <div className="pc-code-header"><span>Claude / mcp-remote</span><span>local</span></div>
          <pre><code>{`npx -y mcp-remote http://localhost:4000/mcp \\
  --allow-http \\
  --transport http-first`}</code></pre>
        </section>
      </main>

      <aside className="pc-dev-page-nav" aria-label="On this page">
        <p>On this page</p>
        <a className="active" href="#overview">Overview</a>
        <a href="/developer-guide/local-setup">Start local</a>
        <a href="/api-reference/overview">API endpoints</a>
        <a href="/api-reference/mcp-endpoint">MCP config</a>
      </aside>
    </div>
  </div>
</section>
