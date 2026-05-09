---
title: Pine Connect
slug: /
hide_title: true
---

<section className="pc-doc-hero">
  <p className="pc-eyebrow">Secure MCP gateway</p>
  <h1>Build, secure, and validate Pine Connect integrations</h1>
  <p>Pine Connect is a secure MCP registry and gateway. Users connect Pine Connect once from an AI client, then Pine Connect exposes approved tools from registered external MCP servers through policy, permission, audit, masking, and routing controls.</p>
  <div className="pc-doc-actions">
    <a className="pc-doc-primary" href="/developer-guide/local-setup">Start local</a>
    <a className="pc-doc-secondary" href="/api-reference/overview">OpenAPI reference</a>
    <a className="pc-doc-secondary" href="/validation/overview">Validation runbooks</a>
  </div>
</section>

<section className="pc-doc-grid">
  <a className="pc-doc-card" href="/architecture/overview">
    <strong>Architecture</strong>
    <span>Understand the modular monolith, registry, gateway, auth, vault, permissions, audit, and routing boundaries.</span>
  </a>
  <a className="pc-doc-card" href="/developer-guide/local-setup">
    <strong>Local setup</strong>
    <span>Run API, web, docs, Keycloak, Postgres, Redis, and local MCP fixtures.</span>
  </a>
  <a className="pc-doc-card" href="/api-reference/overview">
    <strong>API reference</strong>
    <span>Browse generated OpenAPI pages and MCP endpoint notes.</span>
  </a>
  <a className="pc-doc-card" href="/validation/demo-readiness">
    <strong>Demo readiness</strong>
    <span>Validate Claude, Keycloak, provider MCP routing, and evidence capture.</span>
  </a>
</section>

<section className="pc-code-preview">
  <div className="pc-code-header"><span>Claude / mcp-remote</span><span>local</span></div>
  <pre><code>{`npx -y mcp-remote http://localhost:4000/mcp \
  --allow-http \
  --transport http-first`}</code></pre>
</section>
