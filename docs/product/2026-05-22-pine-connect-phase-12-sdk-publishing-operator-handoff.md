# Pine Connect Phase 12 SDK Publishing Operator Handoff

**Status:** Planned  
**Date:** 2026-05-22  
**Product:** Pine Connect  
**Phase:** Phase 12 - SDK Publishing Operator Handoff

## Product Goal

Phase 12 turns the Phase 11 SDK publication-readiness evidence into an operator-executable npm
publication handoff. The goal is to make the real publication path clear, auditable, reversible,
and secure without letting repository automation publish packages or handle npm credentials.

Phase 12 is still readiness and handoff work. It must not publish to npm from local automation, CI
smoke scripts, documentation checks, or Codex execution. The only real publication path is a
separate operator-owned action with sanitized evidence attached afterward.

## Starting State

Phase 11 completed local readiness for:

- `@pine-connect/client`
- `@pine-connect/provider`
- `@pine-connect/sdk-safety`

The repository now has:

- package metadata and explicit package `files` allowlists;
- SDK package README and license coverage;
- pack dry-run and tarball inspection evidence;
- install-from-tarball conformance evidence;
- public SDK installation docs;
- a release gate that reports `publication_ready`;
- a release gate boundary that reports `published_to_npm: blocked_operator_owned`;
- an explicit statement that actual npm publication was not performed.

## Product Boundary

In scope:

- npm organization and `@pine-connect` scope access runbook.
- Release-owner checklist and separation of duties.
- Trusted publishing and provenance readiness design.
- Release candidate evidence bundle that aggregates Phase 11 evidence.
- Manual publication procedure with exact preflight and postflight checks.
- Rollback, deprecation, and bad-release response guidance.
- Post-publication docs activation checklist that remains blocked until sanitized operator evidence
  exists.
- Security review gates for package contents, publish commands, npm credentials, provenance, and
  release evidence.

Out of scope:

- Running `npm publish`, `npm login`, `npm token`, or equivalent registry mutation commands.
- Creating or storing npm tokens.
- Changing the public package names.
- Claiming npm package availability before operator evidence exists.
- Modifying SDK runtime APIs unless a later product decision creates a separate SDK feature phase.
- Public registry page verification without operator-owned publish evidence.

## Security Requirements

Phase 12 must preserve the Phase 11 package security boundary:

- No SDK package or release evidence may include credentials, tokens, cookies, callback query
  strings, authorization codes, private keys, database URLs, Redis URLs, provider secrets, raw
  provider payloads, raw prompts, raw MCP tool arguments, local `.env` files, or generated outputs
  with sensitive values.
- Repository automation must not publish packages, log in to npm, create npm tokens, rotate npm
  tokens, or mutate package registry state.
- Any future trusted publishing setup must prefer identity-based trusted publishing over long-lived
  npm tokens.
- If npm tokens are ever used by a human operator, token creation, storage, rotation, and deletion
  remain outside the repository and must be recorded only as sanitized evidence.
- Post-publication docs may say packages are available only after sanitized operator-owned evidence
  proves registry publication and install verification.

## Audit And Observability Requirements

Phase 12 is mostly release-process and documentation work, not product runtime behavior. It is
therefore usually not runtime audit-eligible. It is still release-observability eligible because
operators need deterministic evidence, safe command output, and clear blocked statuses.

Every slice must state:

- SDK impact and compliance.
- Security impact and compliance.
- Audit eligibility and compliance.
- Observability eligibility and compliance.
- Verification commands and residual operator-owned work.

## Completion Criteria

Phase 12 is locally complete when:

- npm organization and access requirements are documented with no secrets.
- trusted publishing/provenance readiness is documented and locally checkable without credentials.
- a release candidate evidence bundle can be generated without publishing.
- the manual publish and rollback runbook is complete and security-reviewed.
- post-publication docs activation remains blocked until sanitized operator evidence exists.
- all slices preserve the no-publication automation boundary.

## Residual Operator-Owned Work

The following stays outside local completion:

- npm organization access approval.
- npm trusted publishing configuration in the real npm/GitHub settings.
- npm 2FA enrollment and recovery-code management.
- Actual npm package publication.
- Public registry page checks.
- Public install checks from the registry.
- Public launch announcement and customer adoption tracking.
