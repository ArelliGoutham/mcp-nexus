# @pine-connect/sdk-safety

Shared TypeScript safety helpers for Pine Connect SDK error serialization and redaction.

## Publication Status

This package is prepared for local package dry-run validation at version `0.1.0`.
Actual npm publication has not been performed by this repository change.

## Usage

```ts
import { assertNoSdkSensitiveEvidence, redactSdkSensitiveString } from '@pine-connect/sdk-safety';
```

Use these helpers to keep SDK evidence, errors, and diagnostics free of tokens, credential URLs,
private keys, raw prompts, raw tool arguments, and provider payloads.

Build output is published from `dist`. Source files and tests are intentionally excluded from the
package allowlist.
