# Phase 12 SDK Operator Publication Evidence

This committed file is a stable sanitized template for human/operator-owned SDK publication evidence.
It must contain placeholders only until a release owner records separate approved publication
evidence outside local readiness automation.

Actual npm publication has not been performed until completed operator evidence exists.

Do not paste tokens, OTPs, cookies, session output, npm auth config, recovery codes, auth headers,
private keys, passwords, database URLs, Redis URLs, raw prompts, raw tool arguments, raw provider
payloads, customer data, private registry configuration, shell history, or full terminal transcripts
into this template or any completed evidence file.

Source commit: `<source-commit-sha>`
Release owner: `<approved-role-or-alias>`
Security reviewer: `<approved-role-or-alias>`
Publish operator role: `<approved-role-or-alias>`
Publication evidence timestamp: `<utc-timestamp>`
No-secrets review: `<passed-or-blocked-with-sanitized-reason>`

## Package Publication Evidence

| Package name | Version | Source commit | Publish operator role | Publish timestamp | Provenance status | npm view status | Public install status | Import/typecheck status | Rollback decision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| @pine-connect/client | `<version>` | `<source-commit-sha>` | `<operator-role>` | `<utc-timestamp>` | `<provenance-status>` | `<view-status>` | `<install-status>` | `<typecheck-status>` | `<none-patch-release-deprecation-or-registry-removal>` |
| @pine-connect/provider | `<version>` | `<source-commit-sha>` | `<operator-role>` | `<utc-timestamp>` | `<provenance-status>` | `<view-status>` | `<install-status>` | `<typecheck-status>` | `<none-patch-release-deprecation-or-registry-removal>` |
| @pine-connect/sdk-safety | `<version>` | `<source-commit-sha>` | `<operator-role>` | `<utc-timestamp>` | `<provenance-status>` | `<view-status>` | `<install-status>` | `<typecheck-status>` | `<none-patch-release-deprecation-or-registry-removal>` |

## Rollback Review

- Rollback owner: `<approved-role-or-alias>`
- Rollback required: `<yes-no>`
- Rollback decision: `<none-patch-release-deprecation-registry-removal-token-revocation>`
- Fixed version: `<version-or-not-applicable>`
- Security reviewer approval for harmful-version response: `<approved-blocked-or-not-applicable>`
- npm policy checked for registry removal: `<yes-no-or-not-applicable>`
- Token involved: `<yes-no>`
- Token revocation status: `<revoked-not-applicable-or-blocked-with-sanitized-reason>`

## Sanitized Notes

- `<sanitized-note-or-none>`

## Publication Boundary

- Publication is human/operator-owned and is not performed by Codex, local smoke scripts, CI
  readiness checks, or repository automation.
- Evidence must include only sanitized status summaries.
- Evidence must not include credentials, registry auth material, private terminal output, raw
  provider payloads, raw prompts, or raw tool arguments.
