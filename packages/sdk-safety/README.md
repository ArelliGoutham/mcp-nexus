# @pine-connect/sdk-safety

Shared TypeScript safety helpers for Pine Connect SDK error serialization and redaction.

## Publication Status

This package is prepared for local package dry-run validation at version `0.1.0`.
Actual npm publication has not been performed by this repository change.

## Install

```bash
npm install @pine-connect/sdk-safety
```

This install command documents the intended public package name. The repository-local readiness
evidence is not public registry availability evidence.

## Usage

```ts
import { assertNoSdkSensitiveEvidence, redactSdkSensitiveString } from '@pine-connect/sdk-safety';

const message = redactSdkSensitiveString('Request failed with status 503.');
assertNoSdkSensitiveEvidence(message);

console.log(message);
```

Use these helpers to keep SDK evidence, errors, and diagnostics free of tokens, credential URLs,
private keys, raw prompts, raw tool arguments, and provider payloads.

## Authentication Boundary

Callers supply short-lived MCP Nexus tokens outside this SDK, and provider tokens stay backend-only.
This SDK only redacts and checks evidence strings and does not acquire, refresh, persist, vault, or
log credentials.

## Security

Never log tokens, authorization headers, cookies, OAuth codes, provider secrets, or
credential-bearing URLs before passing evidence through redaction and no-secrets checks.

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
