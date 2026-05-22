# Phase 12 SDK Release Candidate Evidence

This committed file is a stable placeholder template for Slice 92 release-candidate evidence.
Runtime evidence must be generated only at `.tmp/phase-12-sdk-release-candidate-evidence.md`.
Do not paste credentials, private material, database connection strings, Redis connection strings,
provider payloads, prompt text, or MCP tool argument payloads into this template.

Generated: `<runtime-generated-at>`
Source commit: `<source-commit-sha>`
Status: `release_candidate_ready`
published_to_npm: `blocked_operator_owned`
Actual npm publication: not performed
Phase 11 release gate: `<publication_ready-or-blocked>`

## SDK Packages

| Package | Version | Status | Manifest |
| --- | --- | --- | --- |
| @pine-connect/client | `<version>` | `<present-or-blocked>` | packages/sdk-client/package.json |
| @pine-connect/provider | `<version>` | `<present-or-blocked>` | packages/sdk-provider/package.json |
| @pine-connect/sdk-safety | `<version>` | `<present-or-blocked>` | packages/sdk-safety/package.json |

## Runbook Presence

| Check | Status | Path |
| --- | --- | --- |
| slice90_npm_organization_access | `<present-or-blocked>` | docs/operations/sdk-npm-organization-access-runbook.md |
| slice91_trusted_publishing_provenance | `<present-or-blocked>` | docs/operations/sdk-trusted-publishing-provenance-runbook.md |
| slice92_release_candidate_template | `<present-or-blocked>` | docs/templates/phase-12-sdk-release-candidate-evidence.md |

## No-Secrets Result

No-secrets result: `<pass-or-blocked>`
Evidence: `<sanitized-summary>`

## Operator-Owned Publication Blockers

- Actual npm publication remains operator-owned and is not performed by this command.
- npm organization access approval must be recorded by the release owner.
- Trusted publishing/provenance readiness must be approved before a real release.
- Manual registry visibility and public install checks remain blocked until publication exists.
- Sanitized operator-owned publication evidence must be attached outside this local readiness file.
