---
title: API Reference
---

Pine Connect API reference pages are generated from Fastify route schemas through OpenAPI.

The generated OpenAPI artifact is published at:

```text
/openapi/pine-connect-api.json
```

Use the generated API pages for documented HTTP route schemas, status codes, and request shapes. The MCP endpoint notes explain how `/mcp` differs from normal REST endpoints.

MCP tool contracts are exposed by MCP tool metadata. The `/mcp` HTTP endpoint is documented here as the JSON-RPC transport boundary, while individual tool contracts are discovered at runtime through MCP `tools/list`.
