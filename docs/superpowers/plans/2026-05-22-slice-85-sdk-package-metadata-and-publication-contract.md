# Slice 85 SDK Package Metadata And Publication Contract Spec

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` only
> for later implementation. Slice 85 itself is a planning/specification slice and must not edit SDK
> package manifests. Later implementation tasks must include implementer output, spec review, code
> quality and security review, audit eligibility, observability eligibility, no-secrets review, and
> focused verification.

**Status:** Complete / accepted
**Date:** 2026-05-22
**Product doc:** `docs/product/2026-05-22-pine-connect-phase-11-sdk-package-publication-readiness.md`
**Roadmap:** `docs/superpowers/plans/2026-05-22-phase-11-sdk-package-publication-readiness-roadmap.md`

## Goal

Define the publication contract for the Pine Connect SDK packages before any package metadata is
implemented.

This slice is intentionally docs-only. It must not change:

- `packages/sdk-client/package.json`
- `packages/sdk-provider/package.json`
- `packages/sdk-safety/package.json`
- SDK source files
- SDK build, lint, test, or typecheck scripts

## Packages Covered

- `packages/sdk-client` currently named `@pine-connect/client`
- `packages/sdk-provider` currently named `@pine-connect/provider`
- `packages/sdk-safety` currently named `@pine-connect/sdk-safety`

## Publication Contract

### Package Names

The initial public package names should remain:

- `@pine-connect/client`
- `@pine-connect/provider`
- `@pine-connect/sdk-safety`

Any later rename requires an explicit product decision before Slice 86 starts because name changes
affect docs, examples, conformance tests, package scopes, and npm organization ownership.

### Versioning

Slice 86 must replace `0.0.0` with the reviewed first-public local readiness version `0.1.0`
before package dry-run readiness can pass.

Rules:

- Use SemVer.
- Use `0.1.0` as the first public local readiness version for all three SDK packages unless a later
  reviewed product decision changes the value before Slice 86 implementation begins.
- Keep all three SDK packages version-aligned unless a future release policy says otherwise.
- Block release-gate readiness when any package remains `0.0.0`.
- Require release notes or a changelog entry for public package readiness.
- Document breaking-change rules for pre-1.0 releases in public SDK docs.

### Required Manifest Fields

Each SDK package manifest must have a reviewed value for:

- `name`
- `version`
- `description`
- `type`
- `main`
- `types`
- `exports`
- `files`
- `sideEffects`
- `license`
- `repository`
- `homepage`
- `bugs`
- `keywords`
- `publishConfig`
- `scripts`
- runtime `dependencies`
- `peerDependencies` when consumer-owned dependencies are required
- `devDependencies` only when local package development requires them

Slice 86 may make each SDK package locally packable and publishable for dry-run readiness by removing
`private: true`, setting version `0.1.0`, adding reviewed publication metadata, and adding explicit
`files` allowlists. Slice 86 must not wait for Slice 89 release-gate checks before removing
`private: true`; it must instead produce local dry-run, tarball inspection, and no-secrets evidence
for those metadata changes. Slice 89 validates final release readiness before any operator-owned
real npm publication.

### Publish Configuration

`publishConfig` must be explicit and must not include secrets.

The contract should require:

- `publishConfig.access: "public"` for public npm readiness under the `@pine-connect/*` scope;
- registry configuration only if needed by the organization;
- no auth token, username, password, one-time password, or environment-specific secret values;
- no public URL dependency beyond normal npm package metadata fields.

If a future product decision moves SDK distribution to a private registry, that decision must update
this contract before implementation changes the public scoped npm access requirement.

### Package Contents Allowlist

Each package must use `files` to allow only intentional consumer artifacts.

Allowed categories:

- compiled JavaScript in `dist`;
- TypeScript declaration files in `dist`;
- package manifest;
- package README;
- repository license file or package-local license file;
- intentionally published small docs or metadata files if approved by the slice spec.

Disallowed categories:

- `.env` files;
- test files and fixtures unless explicitly approved as examples;
- coverage output;
- local build caches;
- monorepo-only smoke evidence;
- raw source maps with sensitive local paths;
- private keys;
- tokens, cookies, auth codes, client secrets, provider secrets, database URLs, or Redis URLs;
- raw provider payloads, raw prompts, or raw tool arguments;
- internal planning docs;
- package-manager lockfiles inside package tarballs unless explicitly required.

### README And License Coverage

Each public package must have README coverage before readiness can pass.

Minimum README content:

- package purpose;
- install command using the final package name;
- minimal safe initialization example;
- authentication boundary: callers supply access tokens and the SDK does not acquire credentials;
- security note prohibiting token logging;
- link to public docs;
- support and issue-reporting channel;
- publication status wording that does not claim npm publication before operator evidence exists.

License coverage must be explicit for each package. If the repository license applies, the package
tarball must include it or npm metadata must point to it in a way consumers can inspect from the
package.

### Dependency Boundaries

The SDK packages must avoid pulling in server-only dependencies, workspace-only packages, test-only
utilities, or runtime code that requires Pine Connect monorepo paths. Consumer-owned dependencies
must be peer dependencies only when the consumer must supply them.

### Security And No-Secrets Requirements

No package manifest, README, tarball, generated evidence, or CI output may contain:

- bearer tokens;
- npm tokens;
- cookies;
- OAuth authorization codes;
- callback URLs with query strings;
- private keys;
- provider credentials;
- database or Redis URLs with credentials;
- raw provider exchange bodies;
- raw prompts;
- raw tool arguments;
- local `.env` values.

No SDK publication readiness command may require production credentials or npm publish credentials.

### Provenance And CI Evidence

Later slices must record:

- source commit SHA;
- package name;
- package version;
- Node and package-manager versions;
- build command;
- pack command;
- tarball filename;
- tarball hash or integrity;
- inspected file list;
- no-secrets result;
- focused test/typecheck/lint/build result;
- CI job identifier when available.

Actual npm trusted publishing, npm provenance flags, and registry-side verification remain
operator-owned unless a later implementation slice explicitly adds CI configuration without storing
secrets.

### Audit And Observability

Slice 85 is docs-only and not runtime audit-eligible.

Later implementation slices must still report:

- audit eligibility for metadata, scripts, docs, and release evidence changes;
- observability eligibility for CI logs and generated evidence;
- security review for package contents and evidence;
- no-secrets review for package manifests, README files, tarballs, and logs.

## Acceptance Criteria

- [x] Product doc exists and defines Phase 11 as npm/public package readiness and dry-run evidence.
- [x] Roadmap exists and includes Slices 85-89.
- [x] Slice 85 spec exists and states no package manifests are edited in Slice 85.
- [x] Product doc, roadmap, and spec all state that actual npm publication is out of scope.
- [x] Product doc, roadmap, and spec include security, provenance, package contents allowlist,
  audit/observability, SemVer/versioning, and CI evidence concerns.
- [x] Roadmap and spec require subagent-driven implementation only.
- [x] Phase tracker includes Phase 11 planned checklist entries.
- [x] Docs-oriented verification runs with `rg` checks and `git diff --check`.

## Verification For This Planning Slice

Run:

```bash
rg -n "Phase 11|Slice 85|Slice 86|Slice 87|Slice 88|Slice 89|publication_ready|published_to_npm|subagent-driven|no-secrets|SemVer|publishConfig|files" docs/product/2026-05-22-pine-connect-phase-11-sdk-package-publication-readiness.md docs/superpowers/plans/2026-05-22-phase-11-sdk-package-publication-readiness-roadmap.md docs/superpowers/plans/2026-05-22-slice-85-sdk-package-metadata-and-publication-contract.md docs/product/2026-05-05-pine-connect-phase-tracker.md
git diff --check
```

Expected:

- `rg` finds required Phase 11, slice, process, and package publication readiness terms.
- `git diff --check` exits with status 0.

## Non-Goals

- Do not publish to npm.
- Do not create or use npm tokens.
- Do not change package manifests in Slice 85.
- Do not add public URL dependencies.
- Do not claim registry availability or public package page visibility.
