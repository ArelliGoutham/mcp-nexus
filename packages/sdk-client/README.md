# @pine-connect/client

TypeScript client SDK for consumer applications that call Pine Connect MCP Nexus APIs.

## Publication Status

This package is prepared for local package dry-run validation at version `0.1.0`.
Actual npm publication has not been performed by this repository change.

## Usage

```ts
import { McpNexusClient } from '@pine-connect/client';

const client = new McpNexusClient({
  baseUrl: 'https://api.example.com',
  accessToken: async () => 'replace-with-runtime-token',
});
```

Build output is published from `dist`. Source files and tests are intentionally excluded from the
package allowlist.
