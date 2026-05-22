# @pine-connect/provider

TypeScript provider SDK for preparing safe Pine Connect MCP Nexus connector metadata.

## Publication Status

This package is prepared for local package dry-run validation at version `0.1.0`.
Actual npm publication has not been performed by this repository change.

## Install

```bash
npm install @pine-connect/provider
```

This install command documents the intended public package name. The repository-local readiness
evidence is not public registry availability evidence.

## Usage

```ts
import {
  createEndpointMetadata,
  createMcpServerMetadata,
  createProviderMetadata,
  createProviderSubmissionArtifact,
  createToolMetadata,
} from '@pine-connect/provider';

const provider = createProviderMetadata({
  slug: 'demo-provider',
  displayName: 'Demo Provider',
  supportEmail: 'support@example.com',
  documentationUrl: 'https://example.com/docs',
});

const endpoint = createEndpointMetadata({
  environment: 'dev',
  endpointUrl: 'https://mcp.example.com/mcp',
  transport: 'streamable_http',
  authType: 'oauth2',
  authConfigRef: 'provider-auth-config:demo-provider',
});

const tool = createToolMetadata({
  name: 'orders.search',
  displayName: 'Search orders',
  description: 'Searches orders visible to the connected account.',
  inputSchema: { type: 'object', properties: {} },
  riskLevel: 'low',
  defaultPermission: 'allow_after_connection',
  permissionGroup: 'Orders',
  requiresConfirmation: false,
});

const artifact = createProviderSubmissionArtifact({
  provider,
  mcpServers: [
    createMcpServerMetadata({
      slug: 'demo-mcp',
      displayName: 'Demo MCP',
      authBoundary: 'provider',
      endpoints: [endpoint],
      tools: [tool],
    }),
  ],
});
```

The SDK validates provider, MCP endpoint, MCP server, and tool metadata while rejecting secret-like
values in exported artifacts.

## Authentication Boundary

Provider tokens stay backend-only in Pine Connect runtime services outside this SDK. This SDK does
not acquire, refresh, persist, vault, or log credentials.

## Security

Never log tokens, authorization headers, cookies, OAuth codes, provider secrets, or
credential-bearing URLs from SDK configuration, errors, artifacts, or diagnostics.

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
