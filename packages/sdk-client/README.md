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
evidence is not public registry availability evidence.

## Usage

```ts
import { McpNexusClient } from '@pine-connect/client';

const client = new McpNexusClient({
  baseUrl: 'https://api.example.com',
  accessToken: async () => getShortLivedMcpNexusToken(),
});
```

## Authentication Boundary

Callers supply short-lived MCP Nexus tokens at runtime. This SDK does not acquire, refresh, persist,
vault, or log credentials.

## Security

Never log tokens, authorization headers, cookies, OAuth codes, or credential-bearing URLs from SDK
configuration, errors, or diagnostics.

Report SDK security issues and suspected vulnerabilities through the existing Pine Connect issue
tracker: https://github.com/Arelli-Goutham_pinegit/pine-connect/issues. Do not paste tokens,
authorization headers, cookies, OAuth codes, provider secrets, private keys, credential-bearing URLs,
raw provider payloads, raw MCP tool arguments, or other secrets into issues, logs, screenshots, or
evidence attachments.

## Docs And Support

- Public docs: https://github.com/Arelli-Goutham_pinegit/pine-connect/tree/main/apps/docs/src/content/sdks
- Installation handoff: https://github.com/Arelli-Goutham_pinegit/pine-connect/blob/main/apps/docs/src/content/sdks/installation.mdoc
- Support and issues: https://github.com/Arelli-Goutham_pinegit/pine-connect/issues

Package tarballs include build output from `dist`. Source files and tests are intentionally excluded
from the package allowlist.
