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
evidence does not claim that the package is already available from the public npm registry.

## Usage

```ts
import { createProviderSubmissionArtifact } from '@pine-connect/provider';
```

The SDK validates provider, MCP endpoint, MCP server, and tool metadata while rejecting secret-like
values in exported artifacts.

## Authentication Boundary

Callers supply access tokens and provider credentials to Pine Connect runtime services outside this
SDK. This SDK does not acquire, refresh, persist, or own credentials.

## Security

Never log tokens, authorization headers, cookies, OAuth codes, provider secrets, or
credential-bearing URLs from SDK configuration, errors, artifacts, or diagnostics.

## Docs And Support

- Public docs: https://github.com/Arelli-Goutham_pinegit/pine-connect/tree/main/apps/docs/docs
- Support and issues: https://github.com/Arelli-Goutham_pinegit/pine-connect/issues

Build output is published from `dist`. Source files and tests are intentionally excluded from the
package allowlist.
