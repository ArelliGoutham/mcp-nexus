# SDK Trusted Publishing And Provenance Runbook

**Status:** Ready for operator review
**Phase:** Phase 12 - SDK Publishing Operator Handoff
**Scope:** `@pine-connect` SDK package publication identity and provenance readiness only

## Purpose

This runbook defines the preferred trusted publishing and provenance path for the first public Pine
Connect SDK package release. It is documentation and handoff material only. Repository automation,
smoke tests, CI readiness checks, and Codex must not publish packages, create npm tokens, log in to
npm, or mutate npm/GitHub settings.

Actual npm and GitHub configuration changes remain operator-owned and must be recorded only as
sanitized evidence after they occur.

## Recommended Trusted Publishing Model

The recommended publication identity is npm trusted publishing backed by a GitHub repository
identity, not a long-lived npm automation token.

Required model:

- **GitHub repository identity:** the trusted publisher must be scoped to the Pine Connect
  repository identity approved by the release owner and security reviewer.
- **npm trusted publisher package mapping:** each SDK package must have an operator-configured npm
  trusted publisher mapping for:
  - `@pine-connect/client`
  - `@pine-connect/provider`
  - `@pine-connect/sdk-safety`
- **Manual approval before publish jobs:** any future publish-capable job must require explicit
  human approval before a package can be published.
- **Provenance enabled where supported:** the publication path must request package provenance when
  npm and the selected trusted publishing path support it.

Operators should treat trusted publishing as a release identity control. The mapping should be
reviewed before each first-publication attempt and whenever the repository name, package name,
workflow identity, environment approval policy, or npm package ownership changes.

## Trusted Publishing Readiness Checklist

Before any real publication attempt, the release owner and security reviewer must confirm:

- the package name matches the Phase 11 publication contract;
- the package version matches the approved release candidate;
- the GitHub repository identity is the expected Pine Connect repository identity;
- the npm trusted publisher mapping targets the expected package and repository identity;
- any publish-capable job requires manual approval;
- package provenance is enabled where supported;
- no long-lived npm token is required for the preferred path;
- evidence remains sanitized and uses `blocked_operator_owned` until actual operator-owned
  publication evidence exists.

## Non-Recommended Fallback

The fallback path is a short-lived npm token created by a human operator only. This fallback is
non-recommended and must be used only when trusted publishing is unavailable or explicitly blocked
for the release.

Fallback requirements:

- the token is created by a human operator outside repository automation;
- the token is never stored in the repository, documentation, issue comments, logs, screenshots,
  evidence files, local shell history, environment dumps, or CI configuration;
- the token is used only for the approved operator-owned release action;
- the token is revoked immediately after use;
- a security reviewer approves the fallback before use;
- the release owner records only sanitized fallback evidence, never the token value, token prefix,
  npm auth configuration, one-time password, recovery code, cookie, session output, or shell history.

Fallback evidence must explain why trusted publishing was not used and must retain
`publish_status: blocked_operator_owned` until a separate operator-owned publication record proves
actual publication.

## Required Provenance Evidence Fields

The committed Slice 91 template and any sanitized operator-owned provenance readiness evidence must
include these fields:

- source commit;
- package name;
- package version;
- workflow name or manual operator path;
- provenance status;
- publish status.

Before real publication, publish status must remain:

```text
blocked_operator_owned
```

Allowed provenance readiness statuses:

- `trusted_publishing_ready`
- `blocked_missing_trusted_publisher_mapping`
- `blocked_missing_manual_approval`
- `blocked_provenance_unsupported`
- `blocked_security_review_required`
- `blocked_operator_owned`

The status should be package-specific when package readiness differs.

## Sanitized Evidence Rules

Sanitized evidence may include:

- approved release role or alias;
- source commit SHA;
- package name and version;
- repository identity label or approved repository slug;
- workflow name, protected environment name, or manual operator path label;
- trusted publisher mapping status;
- manual approval status;
- provenance status;
- publish status as `blocked_operator_owned` before real publication;
- security reviewer approval status;
- no-secrets review result;
- sanitized blockers.

Sanitized evidence must not include:

- npm tokens or token prefixes;
- GitHub tokens;
- one-time passwords;
- recovery codes;
- cookies;
- session output;
- authorization headers;
- private keys;
- passwords;
- authorization codes;
- raw npm auth configuration;
- shell history;
- personal email addresses unless explicitly approved for release evidence;
- database URLs;
- Redis URLs;
- provider credentials or raw provider payloads;
- raw prompts or raw MCP tool arguments.

## No-Publication Boundary

Slice 91 does not create GitHub Actions secrets, npm tokens, npm trusted publisher settings, GitHub
environment approvals, publish workflows, package scripts, or registry mutation automation.

This slice does not run or add automation for package publication, login, token creation, unpublish,
deprecate, dist-tag, transfer, or other registry mutation actions. Those actions remain forbidden
for local/CI automation in Phase 12 and may appear only as operator-owned future release actions in
the appropriate manual runbook.

Actual npm publication remains blocked until a separate operator-owned release action records
sanitized publication evidence.

## Security, SDK, Audit, And Observability Review

Security impact is applicable because the runbook defines npm credential and release identity
handling. Compliance depends on preferring identity-based publishing, making token fallback
short-lived and revocable, and excluding secrets from committed docs, logs, screenshots, and evidence.

SDK impact is applicable because trusted publishing and provenance govern the first public release
path for `@pine-connect/client`, `@pine-connect/provider`, and `@pine-connect/sdk-safety`. This
runbook changes release readiness documentation only and does not change SDK runtime APIs, package
contents, package metadata, or generated docs.

Audit eligibility is not applicable to runtime product audit events because this runbook does not
change product runtime behavior, authentication, authorization, token lifecycle behavior, or admin
mutation behavior.

Observability eligibility is applicable as release-operational evidence. The template and runbook
define deterministic blocked/readiness statuses while keeping evidence sanitized.
