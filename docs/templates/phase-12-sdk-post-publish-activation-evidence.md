# Phase 12 SDK Post-Publish Activation Evidence Template

Status: placeholder_only_not_evidence

Use this template only after a human release owner has published the SDK packages and recorded
sanitized evidence outside repository automation. This file is not valid activation evidence until an
operator intentionally creates a JSON evidence file with real package/version/source commit,
provenance, and public install pass statuses for all three packages.

## Required JSON Shape

```json
{
  "source_commit": "REPLACE_WITH_SOURCE_COMMIT_SHA",
  "packages": [
    {
      "name": "@pine-connect/client",
      "version": "0.1.0",
      "source_commit": "REPLACE_WITH_SOURCE_COMMIT_SHA",
      "provenance": {
        "status": "REPLACE_WITH_pass_AFTER_OPERATOR_CHECK",
        "evidence": "REPLACE_WITH_SANITIZED_PROVENANCE_SUMMARY"
      },
      "public_install": {
        "status": "REPLACE_WITH_pass_AFTER_OPERATOR_CHECK",
        "evidence": "REPLACE_WITH_SANITIZED_PUBLIC_INSTALL_SUMMARY"
      }
    },
    {
      "name": "@pine-connect/provider",
      "version": "0.1.0",
      "source_commit": "REPLACE_WITH_SOURCE_COMMIT_SHA",
      "provenance": {
        "status": "REPLACE_WITH_pass_AFTER_OPERATOR_CHECK",
        "evidence": "REPLACE_WITH_SANITIZED_PROVENANCE_SUMMARY"
      },
      "public_install": {
        "status": "REPLACE_WITH_pass_AFTER_OPERATOR_CHECK",
        "evidence": "REPLACE_WITH_SANITIZED_PUBLIC_INSTALL_SUMMARY"
      }
    },
    {
      "name": "@pine-connect/sdk-safety",
      "version": "0.1.0",
      "source_commit": "REPLACE_WITH_SOURCE_COMMIT_SHA",
      "provenance": {
        "status": "REPLACE_WITH_pass_AFTER_OPERATOR_CHECK",
        "evidence": "REPLACE_WITH_SANITIZED_PROVENANCE_SUMMARY"
      },
      "public_install": {
        "status": "REPLACE_WITH_pass_AFTER_OPERATOR_CHECK",
        "evidence": "REPLACE_WITH_SANITIZED_PUBLIC_INSTALL_SUMMARY"
      }
    }
  ]
}
```

## Activation Command

```bash
PINE_CONNECT_SDK_POST_PUBLISH_EVIDENCE=/path/to/sanitized-evidence.json \
  pnpm smoke:phase12:sdk-post-publish-activation
```

An explicit file path argument is also supported:

```bash
pnpm smoke:phase12:sdk-post-publish-activation -- /path/to/sanitized-evidence.json
```

## Forbidden Material

Do not include tokens, cookies, OTPs, npm auth config, authorization headers, private keys, database
URLs, Redis URLs, provider payloads, raw prompts, raw MCP tool arguments, raw provider responses,
session identifiers, callback query strings, screenshots with credentials, `.npmrc` contents, or
provider secrets.

## Blocked Default

Without a separate JSON evidence file, the activation report must remain
`blocked_operator_evidence_required` with `published_to_npm: blocked_operator_owned`. Public
registry availability wording must not be enabled from this placeholder.
