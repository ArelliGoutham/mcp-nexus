# Phase 11 SDK Package Publication Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` only.
> Phase 11 tasks must be dispatched to narrow implementation subagents. Each task must include
> implementer output, spec review, code quality and security review, audit eligibility,
> observability eligibility, no-secrets review, and focused verification before completion. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prepare the Pine Connect SDK packages for public npm package readiness with dry-run,
tarball, install, docs, and release-gate evidence, without claiming actual npm publication.

**Architecture:** Phase 11 treats SDK publication as a release-readiness pipeline, not a registry
action. The pipeline starts with a metadata and publication contract, then implements package
metadata and allowlists, generates dry-run tarball evidence, verifies clean consumer installs from
local tarballs, updates public docs, and closes with a release gate that separates readiness from
operator-owned npm publication.

**Tech Stack:** TypeScript SDK packages, pnpm workspaces, npm package metadata, `npm pack` or
package-manager dry-run commands, Node.js smoke scripts, `node:test`, Vitest, TypeScript
typechecking, Markdown/JSON evidence, no-secrets scanning, and CI command documentation.

---

## Scope Decision

Phase 11 is about public package readiness. It does not publish to npm, require a public URL, require
production deployment, or require hosted AI-client validation. All evidence must be reproducible from
the repository and generated tarballs.

In scope:

- `@pine-connect/client`
- `@pine-connect/provider`
- `@pine-connect/sdk-safety`
- Package metadata and SemVer contract.
- Explicit package contents allowlists.
- Public scoped npm readiness requiring `publishConfig.access: "public"` for `@pine-connect/*`
  packages unless a future product decision moves SDK distribution to a private registry.
- Dry-run pack and tarball inspection evidence.
- Install-from-tarball conformance.
- Public docs installation handoff.
- Release gate with CI-ready evidence.

Out of scope:

- Actual npm publication.
- npm token handling.
- Public registry page checks.
- Production DNS/TLS or public URL dependencies.
- Package runtime feature changes unrelated to publication readiness.

## Current Blockers

- Phase 11 local readiness is complete through Slice 89. Actual npm publication remains
  operator-owned and blocked until separate sanitized publication evidence exists.

## Required Process

Phase 11 implementation is subagent-driven only:

- [ ] Dispatch one implementation subagent per implementation task.
- [ ] Keep each implementation subagent scoped to the active slice and owned files.
- [ ] Run a spec review after each implementation task against the Phase 11 product doc, roadmap,
      and active slice spec.
- [ ] Run a code quality and security review after each implementation task.
- [ ] Record audit eligibility and observability eligibility for each task.
- [ ] Run focused verification before marking any task complete.
- [ ] Reject completion if generated docs, scripts, tarballs, logs, or evidence include secrets.

## Implementation Slices

### Slice 85: SDK Package Metadata And Publication Contract

Status: Complete / accepted.

Goal: Define the publication contract before any package manifest is edited.

Deliverables:

- [x] Slice 85 spec.
- [x] Public package naming decision for all three SDK packages.
- [x] First-public-version and SemVer rules.
- [x] Package manifest field contract covering `private`, `version`, `description`, `keywords`,
      `license`, `repository`, `homepage`, `bugs`, `author` or `maintainers`, `sideEffects`,
      `publishConfig`, `files`, `exports`, `main`, `types`, dependency boundaries, and script
      expectations.
- [x] First public local readiness version fixed at `0.1.0` for all three SDK packages unless a
      later reviewed product decision changes the value before Slice 86 implementation begins.
- [x] Public scoped npm access contract requiring `publishConfig.access: "public"` under
      `@pine-connect/*` unless a future product decision moves SDK distribution to a private registry.
- [x] Cross-slice rule that Slice 86 may remove `private: true` for local dry-run readiness, while
      Slice 89 validates final release readiness before any operator-owned real npm publication.
- [x] README and LICENSE coverage decision.
- [x] Package contents allowlist policy.
- [x] Provenance and CI evidence model.
- [x] No-secrets and security review policy for package tarballs.

Evidence:

- The spec must explicitly state that package manifests remain unchanged in Slice 85.
- The contract must prohibit npm publication claims.
- Docs-oriented verification uses `rg` and `git diff --check`.

### Slice 86: SDK Pack Dry-Run And Tarball Evidence

Status: Implemented locally for metadata and dry-run readiness.

Goal: Implement the metadata contract and produce deterministic package dry-run evidence without
publishing.

Deliverables:

- [x] Package manifest metadata updates for each SDK package.
- [x] Explicit `files` allowlists for each SDK package.
- [x] Remove `private: true` for local package dry-run readiness.
- [x] Set package versions to `0.1.0`.
- [x] Add `publishConfig.access: "public"` for public npm readiness under the `@pine-connect/*`
      scope.
- [x] Package README and license coverage.
- [x] Dry-run pack command wiring.
- [x] Tarball manifest inspection script.
- [x] Generated sanitized evidence for each package.

Evidence:

- Package tarballs include only approved files.
- Package manifests are locally packable and publishable for dry-run readiness without waiting for
  Slice 89 release-gate validation.
- Tarball evidence records package name, version, tarball path, integrity or hash, file list, build
  command, pack command, and source commit.
- Evidence rejects credentials, tokens, cookies, callback query strings, private keys, `.env` files,
  raw prompts, raw tool arguments, provider payloads, database URLs, and Redis URLs.
- Actual npm publication remains blocked.

Local implementation note:

- Implementer: worker implementation agents in current worktree, with owned files limited to SDK
  manifests, package README and LICENSE files, Slice 86 smoke script/tests/evidence, root smoke
  script wiring, and Phase 11 tracker updates.
- Spec review gate: explorer review pass for Slice 86 package metadata, allowlist, pack dry-run,
  generated evidence, and publication boundary requirements.
- Code quality and security review gate: explorer review pass; validation is deterministic, runs
  without network publication, rejects unexpected package files, and avoids committed tarballs.
- Security and no-secrets review result: pass; evidence rejects token, callback query, private key,
  raw prompt, raw tool argument, raw provider payload, database URL, and Redis URL patterns.
- Audit eligibility: not applicable; no runtime product audit event behavior changed.
- Observability eligibility: not applicable; no runtime telemetry or alerting behavior changed.
- CI evidence impact: root script `smoke:phase11:sdk-pack-dry-run` is available for CI wiring.
- Actual npm publication was not performed.
- Process result: Slice 86 implementation and remediations were subagent-driven, with worker agents
  performing scoped implementation tasks and explorer review gates validating completion.

### Slice 87: SDK Install-From-Tarball Conformance

Status: Complete.

Goal: Prove the generated SDK tarballs work from a clean consumer project.

Deliverables:

- [x] Temporary consumer conformance workflow.
- [x] Install generated tarballs for all three SDK packages.
- [x] TypeScript import and typecheck examples for public exports.
- [x] Runtime smoke import checks for ESM package entry points.
- [x] Dependency and peer/development dependency boundary checks.
- [x] Generated conformance evidence.

Evidence:

- Root script `smoke:phase11:sdk-install-from-tarball` builds the three SDK packages, packs real
  local tarballs under ignored `outputs/phase-11-sdk-install-from-tarball/tarballs`, creates an
  isolated temp consumer, installs the local tarballs with
  `npm install --ignore-scripts --no-audit --package-lock=false`, typechecks representative
  consumer imports, runs ESM runtime import checks, and rejects workspace symlink installs.
- Runtime evidence is generated into ignored `.tmp/phase-11-sdk-install-from-tarball-evidence.md`;
  the committed `docs/templates/phase-11-sdk-install-from-tarball-evidence.md` remains a placeholder
  template only.
- Public exports resolve through package `exports` and `types` for `@pine-connect/client`,
  `@pine-connect/provider`, and `@pine-connect/sdk-safety`.
- SDK packages do not require monorepo-only files at runtime.
- Actual npm publication was not performed.

Local implementation note:

- Implementer: worker implementation agent commit `3f1cd284cadb6e14b3308efd78144adec056ec8c`,
  with owned files limited to Slice 87 install-from-tarball smoke workflow, tests, evidence
  template, root script wiring, and Phase 11 tracker updates.
- Spec review gate: pass; review found only this missing process evidence documentation gap, and
  functional verification passed.
- Code quality review result: pass for the focused Slice 87 conformance workflow and generated
  evidence contract.
- Security/package-boundary review result: pass with no findings; tarball install checks reject
  workspace symlink installs and verify consumer imports resolve through package `exports` and
  `types` boundaries.
- Security and no-secrets review result: pass with no findings; evidence rejects token, callback
  query, private key, raw prompt, raw tool argument, raw provider payload, database URL, and Redis
  URL patterns.
- Audit eligibility: not applicable; no runtime product audit event behavior changed.
- Observability eligibility: not applicable; no runtime telemetry or alerting behavior changed.
- Focused verification result: pass; `pnpm smoke:phase11:sdk-install-from-tarball` completed
  build, pack, isolated consumer install, typecheck, ESM runtime import, symlink rejection, and
  sanitized evidence generation.
- CI evidence impact: root script `smoke:phase11:sdk-install-from-tarball` is available for CI
  wiring.
- Actual npm publication was not performed.
- Process result: Slice 87 implementation was subagent-driven, with spec and
  security/package-boundary review gates validating completion.

### Slice 88: SDK Public Docs Installation Handoff

Status: Complete.

Goal: Prepare public SDK docs for installation and release handoff without claiming that publication
has happened.

Deliverables:

- [x] Public installation docs for each SDK package.
- [x] Versioning and SemVer guidance.
- [x] Safe token handling guidance.
- [x] Package boundary and dependency guidance.
- [x] Tarball-readiness and publication-status wording.
- [x] Support, issue, and security disclosure handoff.

Evidence:

- Docs do not contain secrets or live credentials.
- Docs do not claim actual npm publication unless a later operator-owned evidence file proves it.
- Docs distinguish local tarball validation from registry publication.
- SDK installation handoff docs include intended post-publication registry commands for
  `@pine-connect/client`, `@pine-connect/provider`, and `@pine-connect/sdk-safety`.
- SDK installation handoff docs include Slice 87 local tarball commands for
  `outputs/phase-11-sdk-install-from-tarball/tarballs/pine-connect-client-0.1.0.tgz`,
  `outputs/phase-11-sdk-install-from-tarball/tarballs/pine-connect-provider-0.1.0.tgz`, and
  `outputs/phase-11-sdk-install-from-tarball/tarballs/pine-connect-sdk-safety-0.1.0.tgz`.
- SDK docs link the dry-run pack and install-from-tarball evidence templates:
  `docs/templates/phase-11-sdk-pack-dry-run-evidence.md` and
  `docs/templates/phase-11-sdk-install-from-tarball-evidence.md`.
- Auth and security docs state that SDK callers provide short-lived MCP Nexus tokens; SDKs do not
  acquire, refresh, persist, vault, or log credentials; provider tokens stay backend-only; provider
  OAuth access tokens, refresh tokens, raw provider responses, and raw MCP tool arguments must not be
  passed into SDK constructors, configuration, support logs, or evidence files.
- Provider SDK and SDK safety docs include package-specific safe examples.
- Actual npm publication has not been performed.

Local implementation note:

- Implementer: current Codex implementation worker in
  `/Users/arelligoutham/Desktop/pine-connect/.worktrees/sdk-publishing-readiness`, with owned files
  limited to SDK docs, SDK docs content tests, SDK navigation, package README links, Phase 11
  roadmap, and phase tracker updates.
- Spec review gate: pass; Slice 88 deliverables, publication boundary wording, local tarball
  boundary wording, evidence template links, and package-specific docs coverage were checked against
  this roadmap and the Phase 11 product tracker.
- Code quality review result: pass; docs use existing Markdoc/frontmatter patterns, navigation uses
  the existing SDK group, and tests assert the installation/auth/security/examples contract.
- Security/package-boundary review result: pass; docs separate registry commands from local tarball
  validation, avoid public npm availability claims, and keep provider credentials backend-only.
- Security and no-secrets review result: pass; docs and package README links avoid live credentials,
  npm tokens, cookies, OAuth codes, callback query strings, private keys, provider secrets, raw
  provider payloads, raw prompts, raw MCP tool arguments, database URLs, and Redis URLs.
- Audit eligibility: not applicable; no runtime product audit event behavior changed.
- Observability eligibility: not applicable; no runtime telemetry or alerting behavior changed.
- Focused verification result: pass after remediation with `pnpm --filter @pine-connect/docs check`,
  `pnpm --filter @pine-connect/docs test`, `pnpm smoke:phase11:sdk-pack-dry-run`,
  `pnpm smoke:phase11:sdk-install-from-tarball`, publication/secrets `rg` checks, and
  `git diff --check`.
- CI evidence impact: existing docs checks and Phase 11 smoke scripts cover the Slice 88 docs
  contract and local package-readiness evidence.
- Actual npm publication was not performed.

### Slice 89: SDK Publication Release Gate

Status: Complete.

Goal: Aggregate SDK package readiness into one release gate that separates readiness from actual npm
publication.

Deliverables:

- [x] `pnpm smoke:phase11:sdk-publication-release-gate` package script.
- [x] Aggregated metadata, pack, tarball inspection, install conformance, docs, no-secrets, SemVer,
      provenance, audit, observability, and CI evidence.
- [x] Phase 11 release evidence template.
- [x] Phase tracker closure update.
- [x] Release handoff note for operator-owned publication.

Evidence:

- Release gate fails if package metadata remains private, version remains `0.0.0`, allowlists are
  absent, tarball contents are unsafe, install conformance fails, docs claim publication without
  evidence, or no-secrets checks fail.
- Release gate validates final SDK package publication readiness after Slice 86 local dry-run
  metadata changes; it is not a prerequisite for Slice 86 to remove `private: true`.
- Release gate may produce `publication_ready`.
- Release gate must not produce `published_to_npm` without separate operator-owned publication
  evidence.
- Runtime evidence is generated into ignored `.tmp/phase-11-sdk-publication-release-gate-evidence.md`;
  the committed `docs/templates/phase-11-sdk-publication-release-gate-evidence.md` remains a
  placeholder template only.
- `published_to_npm: blocked_operator_owned` is the only local completion value for publication.
- Operator-owned publication checklist covers npm org access, trusted publishing/provenance, 2FA/token
  handling, manual publish execution, registry visibility, post-publication install check, and
  sanitized evidence attachment.
- Existing docs checks are recorded in release-gate evidence as
  `pnpm --filter @pine-connect/docs check` and `pnpm --filter @pine-connect/docs test`.
- Actual npm publication was not performed.

Local implementation note:

- Implementer: current Codex implementation worker in
  `/Users/arelligoutham/Desktop/pine-connect/.worktrees/sdk-publishing-readiness`, with owned files
  limited to the Slice 89 release-gate smoke workflow, tests, evidence template, SDK installation
  handoff docs, root script wiring, and Phase 11 tracker updates.
- Spec review gate: pass; Slice 89 deliverables, publication boundary wording, child smoke
  aggregation, package metadata, tarball policy, docs boundary, no-secrets, CI evidence, audit, and
  observability requirements were checked against this roadmap and the Phase 11 product tracker.
- Code quality review result: pass; the gate is deterministic, source-derived, uses existing Slice
  86/87 smoke evidence, and does not run npm publish, pnpm publish, npm login, or npm token commands.
- Security and no-secrets review result: pass; child smoke output, `.tmp` evidence when present,
  docs, package metadata rows, tarball policy, and release-gate markdown are scanned for sensitive
  evidence and unsafe publication claims.
- Audit eligibility: not applicable; no runtime product audit event behavior changed.
- Observability eligibility: eligible as CI logs and sanitized Markdown evidence only; no runtime
  telemetry or alerting behavior changed.
- Focused verification result: pass with the Slice 89 test, release-gate smoke, docs check, docs
  tests, Slice 86 smoke, Slice 87 smoke, diff check, and tracked tarball/output check.
- CI evidence impact: root script `smoke:phase11:sdk-publication-release-gate` is available for CI
  wiring and records the required CI command list.
- Actual npm publication was not performed; `published_to_npm` remains `blocked_operator_owned`.

## Cross-Slice Gates

Every Phase 11 implementation slice must report:

- [x] Implementer and owned file boundary.
- [x] Spec review result.
- [x] Code quality review result.
- [x] Security and no-secrets review result.
- [x] Audit eligibility and audit result.
- [x] Observability eligibility and observability result.
- [x] Focused verification commands and results.
- [x] CI evidence impact.
- [x] Explicit statement that actual npm publication was not performed.

## Completion Rule

Phase 11 local completion means Pine Connect has SDK package publication readiness evidence. It does
not mean the packages have been published to npm, are visible on public registry pages, or have been
adopted by customers. Actual publication remains operator-owned until a separate release action
records sanitized publication evidence.
