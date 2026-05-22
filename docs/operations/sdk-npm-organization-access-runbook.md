# SDK npm Organization Access Runbook

**Status:** Ready for operator use
**Phase:** Phase 12 - SDK Publishing Operator Handoff
**Scope:** `@pine-connect` SDK package publication access only

## Purpose

This runbook defines the npm organization access, release roles, pre-publish account requirements,
manual access checks, and sanitized evidence rules required before a human operator can publish the
Pine Connect SDK packages.

Phase 12 does not publish packages. Actual npm publication remains a separate operator-owned action
and must not be performed by repository automation, smoke tests, CI readiness checks, or Codex.

## npm Scope Ownership

The npm scope is `@pine-connect`.

The first public SDK packages under this scope are:

- `@pine-connect/client`
- `@pine-connect/provider`
- `@pine-connect/sdk-safety`

Each package must be owned by the `@pine-connect` npm organization before publication. The expected
publisher access is one of:

- a human npm account with publish-capable maintainer access to the package or organization;
- an approved trusted publisher mapping for the package that is configured by an operator outside
  repository automation.

Repository automation must not be required to authenticate to npm, mutate npm organization settings,
or hold npm credentials for Slice 90.

## Release Roles

Every SDK publication attempt must assign these roles before any package is published:

- **Release owner:** owns the release decision, confirms the release candidate, and coordinates the
  operator handoff.
- **Security reviewer:** reviews no-secrets boundaries, package contents, 2FA requirements, and
  sanitized evidence before publication.
- **Package reviewer:** confirms package names, versions, package metadata, tarball readiness, and
  `files` allowlists for the three SDK packages.
- **Docs reviewer:** confirms SDK docs still use readiness wording until sanitized operator-owned
  publication evidence exists.
- **Rollback owner:** owns bad-release response, deprecation decision support, and rollback evidence.

One person may hold more than one role only when the release owner records that separation of duties
was reviewed and accepted for the release.

## Pre-Publish Account Requirements

Before publication, the release owner must confirm that the publishing identity has:

- npm account access with 2FA enabled according to the organization's release policy;
- approved access to the `@pine-connect` npm organization;
- package-level access, org-level access, or trusted publisher access sufficient for
  `@pine-connect/client`, `@pine-connect/provider`, and `@pine-connect/sdk-safety`;
- recovery-code ownership and storage outside the repository, tickets, logs, screenshots, shell
  history, and evidence artifacts;
- no npm token committed, pasted into documentation, copied into tickets, written to logs, or stored
  in evidence.

Forbidden committed or shared values include npm tokens, one-time passwords, recovery codes, cookies,
session output, private keys, passwords, authorization codes, raw npm auth configuration, database
URLs, Redis URLs, provider credentials, raw provider payloads, raw prompts, and raw MCP tool
arguments.

## Manual Access Verification

The commands below are manual/operator-safe checks for a logged-in human operator. They are examples
only and must not be required by automation, smoke tests, CI checks, or release-candidate scripts.

```bash
npm whoami
npm org ls @pine-connect
npm access ls-packages @pine-connect
```

Operators must not paste full command output into committed files if the output includes personal
identity details, session details, tokens, cookies, one-time passwords, recovery codes, or private
registry configuration. Use sanitized summaries instead.

## Sanitized Evidence Fields

Sanitized Slice 90 access evidence may include:

- evidence timestamp in UTC;
- release owner role or approved operator alias;
- security reviewer role or approved alias;
- package reviewer role or approved alias;
- docs reviewer role or approved alias;
- rollback owner role or approved alias;
- npm username reduced to an approved alias or redacted form;
- npm organization scope: `@pine-connect`;
- package names:
  - `@pine-connect/client`
  - `@pine-connect/provider`
  - `@pine-connect/sdk-safety`
- access verification command names only, without raw sensitive output;
- verification status: `passed`, `blocked_missing_org_access`, `blocked_missing_package_access`,
  `blocked_missing_2fa`, `blocked_missing_reviewer`, or `blocked_operator_owned`;
- no-secrets review result;
- notes containing only sanitized, actionable blockers.

Sanitized evidence must not include:

- npm tokens;
- one-time passwords;
- recovery codes;
- cookies;
- npm session details;
- private keys;
- passwords;
- authorization codes;
- raw npm auth configuration;
- personal email addresses unless explicitly approved for release evidence;
- database URLs;
- Redis URLs;
- provider credentials or raw provider payloads;
- raw prompts or raw MCP tool arguments.

## No-Publication Boundary

Slice 90 confirms access requirements only. It does not publish packages, does not log in to npm, does
not create npm tokens, does not rotate npm tokens, and does not mutate npm or GitHub settings.

Actual npm publication is blocked until a later operator-owned release action records sanitized
publication evidence outside this runbook's local completion scope.
