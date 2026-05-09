---
title: API Reference
hide_title: true
---

<section className="pc-doc-hero">
  <p className="pc-eyebrow">OpenAPI and MCP transport</p>
  <h1>API Reference</h1>
  <p>Pine Connect publishes generated HTTP route documentation from Fastify route schemas, then documents the MCP transport boundary that AI clients use for JSON-RPC over Streamable HTTP.</p>
  <div className="pc-doc-actions">
    <a className="pc-doc-primary" href="/api-reference/generated/pine-connect-api">Open generated reference</a>
    <a className="pc-doc-secondary" href="/api-reference/mcp-endpoint">Read MCP endpoint notes</a>
  </div>
</section>

## Gateway endpoints

<div className="pc-api-row"><span className="pc-method pc-method-post">POST</span><code>/oauth/register</code><span>Dynamic MCP client registration</span></div>
<div className="pc-api-row"><span className="pc-method pc-method-get">GET</span><code>/.well-known/oauth-protected-resource</code><span>MCP protected resource metadata</span></div>
<div className="pc-api-row"><span className="pc-method pc-method-post">POST</span><code>/mcp</code><span>Streamable HTTP JSON-RPC transport</span></div>

## Reference sources

<section className="pc-doc-grid">
  <a className="pc-doc-card" href="/api-reference/generated/pine-connect-api">
    <strong>Generated OpenAPI</strong>
    <span>Browse documented HTTP schemas, response statuses, and generated route pages.</span>
  </a>
  <a className="pc-doc-card" href="/api-reference/mcp-endpoint">
    <strong>MCP endpoint</strong>
    <span>Understand how the `/mcp` transport differs from normal REST endpoints.</span>
  </a>
</section>

The generated OpenAPI artifact is published at:

```text
/openapi/pine-connect-api.json
```

MCP tool contracts are exposed by MCP tool metadata. The `/mcp` HTTP endpoint is documented here as the JSON-RPC transport boundary, while individual tool contracts are discovered at runtime through MCP `tools/list`.
