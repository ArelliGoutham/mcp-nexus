# Pine Connect Phase 11 SDK Package Publication Readiness

**Status:** Planned
**Date:** 2026-05-22
**Product:** Pine Connect
**Phase:** Phase 11 - SDK Package Publication Readiness

## Product Goal

Phase 11 prepares the Pine Connect SDK workspace packages for public npm package readiness without
claiming that any package has been published.

The phase converts the SDK publication gap left after Phase 9 into a production-grade readiness
contract: package metadata, package contents allowlists, dry-run pack evidence, install-from-tarball
conformance, public installation docs, and a final release gate. The phase must not require a public
deployment URL and must not depend on public npm registry state. It proves readiness through local
package builds, `npm pack` or package-manager dry runs, tarball inspection, install verification, and
sanitized CI evidence.

## Starting State

The SDK packages already exist and are internally usable:

- `packages/sdk-client` as `@pine-connect/client`
- `packages/sdk-provider` as `@pine-connect/provider`
- `packages/sdk-safety` as `@pine-connect/sdk-safety`

The current publication blockers are deliberate:

- packages are `private: true`;
- versions are `0.0.0`;
- package `files` allowlists are missing;
- `publishConfig` is missing;
- package metadata such as description, keywords, repository, license, author, side effects, and
  funding/support ownership needs a reviewed contract;
- package README and license coverage needs a publication-quality decision;
- pack and dry-run output has not been captured as release evidence;
- install-from-tarball behavior has not been proven from a consumer project.

## Product Boundary

In scope:

- Public package readiness for `@pine-connect/client`, `@pine-connect/provider`, and
  `@pine-connect/sdk-safety`.
- Package metadata contract for publishable npm packages.
- Package contents allowlists that include only compiled SDK outputs, type declarations, package
  metadata, README, license, and intentional docs/assets.
- Dry-run pack evidence with tarball manifest inspection.
- Install-from-tarball conformance in a temporary consumer project.
- Public docs handoff for installation, versioning, package boundaries, and support expectations.
- Release gate evidence that can run locally or in CI without publishing to npm.

Out of scope:

- Actual npm publication.
- Claiming a package exists on npm.
- Changing public package names after the contract is approved.
- Public URL, DNS, TLS, production deployment, or hosted AI-client validation.
- Collecting user credentials, provider credentials, npm automation tokens, or package registry
  secrets.
- Implementing package metadata in this planning slice.

## Production-Grade Concerns

### Security And Secrets

No SDK package or tarball may contain credentials, tokens, cookies, callback query strings,
authorization codes, private keys, database URLs, Redis URLs, provider secrets, raw provider
payloads, raw prompts, raw tool arguments, local `.env` files, test fixtures with live-looking
secrets, or generated evidence with sensitive values.

### Provenance And Integrity

The publication plan must define how future release evidence records source commit, package version,
package manager, Node version, tarball filename, tarball integrity hash, package file list, build
commands, and CI job identifiers when available. Provenance should be evidence-first, but no slice
may require an npm publish token to prove local readiness.

### Package Contents Allowlist

Every package must use an explicit allowlist. The release gate must fail if tarballs include source
maps with sensitive paths, raw source files not intentionally shipped, tests, local build caches,
coverage output, `.env` files, internal smoke evidence, monorepo config that is not needed by
consumers, or workspace-only scripts.

### Audit And Observability

Most Phase 11 implementation is not runtime audit-eligible because it changes package metadata,
docs, and release scripts. Every slice still needs an audit eligibility statement. CI and release
evidence should be observable as deterministic command output, generated Markdown/JSON evidence,
and reviewer-readable logs without leaking secrets.

### SemVer And Versioning

The phase defines `0.1.0` as the first public local readiness version for all three SDK packages
unless a later reviewed product decision changes the value before Slice 86 implementation begins.
The phase must also define pre-1.0 SemVer rules, changelog or release notes ownership, package
interdependency version alignment, and a Slice 89 release-gate rule that final readiness cannot pass
while packages remain `0.0.0` or `private: true`.

Slice 86 may make SDK package manifests locally packable and publishable for dry-run readiness by
removing `private: true`, setting version `0.1.0`, adding public scoped npm metadata, and adding
explicit `files` allowlists. Slice 89 validates final readiness before any operator-owned real npm
publication; release-gate validation is not required before Slice 86 can remove `private: true`.

For public npm readiness under the `@pine-connect/*` scope, package manifests must use
`publishConfig.access: "public"` unless a future product decision moves SDK distribution to a
private registry and updates this contract.

### CI Evidence

Readiness must be repeatable in CI using focused commands. CI evidence should include typecheck,
lint, tests, build, pack dry run, tarball file inspection, no-secrets scanning, and
install-from-tarball conformance. CI must not require production credentials or npm publication
credentials for readiness.

## Process Requirement

Phase 11 implementation is subagent-driven only. Each implementation task must have:

- one implementation subagent with a narrow file ownership boundary;
- one spec review after implementation, comparing changes against the Phase 11 product doc,
  roadmap, and active slice spec;
- one code quality and security review before completion;
- focused verification commands with captured results;
- explicit audit eligibility, observability eligibility, security, and no-secrets findings.

Coordinator-owned inline implementation is not allowed for Phase 11 slices unless a later product
decision updates this process requirement.

## Implementation Slices

### Slice 85: SDK Package Metadata And Publication Contract

Define the package metadata, SemVer, public package naming, license, README, provenance,
`publishConfig`, `private` removal, `files` allowlist, support, security, and release ownership
contract for all three SDK packages. This slice is a specification and planning slice only; it must
not edit package manifests. It defines `0.1.0` as the first public local readiness version and
requires `publishConfig.access: "public"` for public npm readiness under the `@pine-connect/*`
scope.

### Slice 86: SDK Pack Dry-Run And Tarball Evidence

Implement the metadata contract and add deterministic pack dry-run evidence. The evidence must
inspect tarball contents, reject unsafe files, record package integrity, and avoid actual
publication. This slice may remove `private: true`, set version `0.1.0`, add
`publishConfig.access: "public"`, add reviewed publish metadata, and add explicit `files`
allowlists so packages are locally packable and publishable for dry-run readiness.

### Slice 87: SDK Install-From-Tarball Conformance

Create a temporary consumer conformance workflow that installs the generated tarballs, imports each
SDK package, typechecks representative usage, and verifies dependency and exports behavior from a
consumer perspective.

### Slice 88: SDK Public Docs Installation Handoff

Update public SDK docs for installation, package names, versioning, safe token handling, package
boundaries, support channels, and release evidence expectations. Docs must not imply that npm
publication has occurred until the release gate records actual operator-owned publication evidence.

### Slice 89: SDK Publication Release Gate

Aggregate metadata, pack, tarball inspection, install conformance, docs, no-secrets, SemVer, and CI
evidence into one release gate. The gate may declare `publication_ready` only for readiness; actual
`published_to_npm` remains blocked until an operator performs and records publication separately.
This slice validates final readiness before any operator-owned real npm publication; it does not
block Slice 86 from removing `private: true` for local dry-run readiness.

## Completion Criteria

Phase 11 can be called locally complete when:

- SDK package metadata and publication contract are approved and implemented in later slices.
- `npm pack` or equivalent dry-run evidence exists for every SDK package.
- Tarball contents are allowlisted and no-secrets checks pass.
- Install-from-tarball conformance passes from a clean consumer project.
- Public docs describe install and versioning handoff without claiming publication.
- A release gate records readiness and keeps actual npm publication as operator-owned evidence.

## Residual Operator-Owned Work

The following remains outside local Phase 11 completion:

- npm organization access approval.
- npm provenance or trusted publishing configuration in the real registry.
- npm token creation, rotation, or storage.
- Actual npm publish execution.
- Registry availability, package page visibility, and post-publication download checks.
- Customer adoption or public support launch.
