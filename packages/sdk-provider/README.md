# @pine-connect/provider

TypeScript provider SDK for preparing safe Pine Connect MCP Nexus connector metadata.

## Publication Status

This package is prepared for local package dry-run validation at version `0.1.0`.
Actual npm publication has not been performed by this repository change.

## Usage

```ts
import { createProviderSubmissionArtifact } from '@pine-connect/provider';
```

The SDK validates provider, MCP endpoint, MCP server, and tool metadata while rejecting secret-like
values in exported artifacts.

Build output is published from `dist`. Source files and tests are intentionally excluded from the
package allowlist.
