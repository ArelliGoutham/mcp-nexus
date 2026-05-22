# @pine-connect/client

TypeScript client SDK for consumer applications that call Pine Connect MCP Nexus APIs.

## Publication Status

This package is prepared for local package dry-run validation at version `0.1.0`.
Actual npm publication has not been performed by this repository change.

## Install

```bash
npm install @pine-connect/client
```

This install command documents the intended public package name. The repository-local readiness
evidence does not claim that the package is already available from the public npm registry.

## Usage

```ts
import { McpNexusClient } from '@pine-connect/client';

const client = new McpNexusClient({
  baseUrl: 'https://api.example.com',
  accessToken: async () => 'replace-with-runtime-token',
});
```

## Authentication Boundary

Callers supply access tokens at runtime. This SDK does not acquire, refresh, persist, or own
credentials.

## Security

Never log tokens, authorization headers, cookies, OAuth codes, or credential-bearing URLs from SDK
configuration, errors, or diagnostics.

## Docs And Support

- Public docs: https://github.com/Arelli-Goutham_pinegit/pine-connect/tree/main/apps/docs/docs
- Support and issues: https://github.com/Arelli-Goutham_pinegit/pine-connect/issues

Build output is published from `dist`. Source files and tests are intentionally excluded from the
package allowlist.
