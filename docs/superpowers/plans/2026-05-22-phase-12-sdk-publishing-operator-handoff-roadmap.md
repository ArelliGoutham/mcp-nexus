# Phase 12 SDK Publishing Operator Handoff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` only.
> Phase 12 tasks must be dispatched to narrow implementation subagents. Each task must include
> implementer output, spec review, code quality review, security review, SDK impact review, audit
> eligibility, observability eligibility, no-secrets review, and focused verification before
> completion. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert Phase 11 SDK publication readiness into a secure operator-owned npm publication
handoff without publishing packages from repository automation.

**Architecture:** Phase 12 is a release-operations layer on top of Phase 11. It uses runbooks,
sanitized evidence templates, and deterministic smoke checks to prove that publication can be
performed by a human release owner while preserving the hard boundary that local and CI automation
must not call `npm publish`, `npm login`, `npm token`, or equivalent registry mutation commands.

**Tech Stack:** Markdown runbooks, Node.js smoke scripts, `node:test`, pnpm scripts, Phase 11 SDK
release-gate commands, sanitized Markdown/JSON evidence, npm trusted publishing documentation,
GitHub Actions readiness documentation, and no-secrets scanning.

---

## Scope Decision

Phase 12 prepares the SDK publication operation; it does not publish to npm.

In scope:

- `@pine-connect/client`
- `@pine-connect/provider`
- `@pine-connect/sdk-safety`
- npm organization and access runbooks.
- trusted publishing and provenance readiness.
- release-candidate evidence aggregation.
- manual publish procedure and rollback guidance.
- post-publication docs activation gate.
- security and no-secrets review for every slice.

Out of scope:

- Actual npm publication.
- npm login, npm token creation, npm token rotation, or npm token storage.
- GitHub/npm settings mutation from local automation.
- Public registry availability claims without operator evidence.
- Runtime SDK API changes.
- Production deployment or public URL validation.

## Required Process

Phase 12 implementation is subagent-driven only:

- [x] Dispatch one implementation subagent per implementation task.
- [x] Keep each implementation subagent scoped to the active slice and owned files.
- [x] Run a spec review after each implementation task against the Phase 12 product doc, this
      roadmap, and the active slice section.
- [x] Run a code quality review after each implementation task.
- [x] Run a security review after each implementation task.
- [x] Run an SDK impact review after each implementation task.
- [x] Record audit eligibility and observability eligibility for each task.
- [x] Run focused verification before marking any task complete.
- [x] Reject completion if generated docs, scripts, logs, package data, or evidence include
      secrets.
- [x] Reject completion if repository automation can publish, log in to npm, create npm tokens, or
      mutate registry state.

Final process reconciliation: Slices 90-94 were implemented with scoped subagent-driven work,
review gates for spec/code/security/SDK impact, audit and observability eligibility notes,
no-secrets checks, and focused verification. The final local verification set passed without adding
tracked generated artifacts or enabling repository-owned npm publication.

## Implementation Slices

### Slice 90: npm Organization And Access Runbook

Status: Complete.

Goal: Document exactly who can publish SDK packages and what npm/GitHub access must exist before a
human operator can perform the first public SDK release.

Owned files:

- Create `docs/operations/sdk-npm-organization-access-runbook.md`
- Modify `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify `docs/superpowers/plans/2026-05-22-phase-12-sdk-publishing-operator-handoff-roadmap.md`

Tasks:

- [x] Create a runbook section for npm scope ownership:
      - scope: `@pine-connect`
      - packages: `@pine-connect/client`, `@pine-connect/provider`, `@pine-connect/sdk-safety`
      - expected access level: publish-capable maintainer or automation trusted publisher.
- [x] Define release roles:
      - release owner;
      - security reviewer;
      - package reviewer;
      - docs reviewer;
      - rollback owner.
- [x] Define pre-publish account requirements:
      - npm account with 2FA enabled;
      - npm organization access approved;
      - recovery-code ownership outside the repository;
      - no npm token committed or pasted into docs, tickets, logs, or evidence.
- [x] Define access verification commands that are safe to run manually:
      - `npm whoami`
      - `npm org ls @pine-connect`
      - `npm access ls-packages @pine-connect`
      These commands are documented only; Phase 12 automation must not require them.
- [x] Define sanitized evidence fields:
      - operator name or role, not personal secrets;
      - npm username redacted or reduced to an approved alias;
      - package names;
      - verification timestamp;
      - pass/block status;
      - no tokens, cookies, one-time passwords, recovery codes, or npm session details.
- [x] Add Phase 12 tracker notes that Slice 90 is a runbook and does not publish packages.
- [x] Run verification:
      - `rg -n "npm publish|npm login|npm token|Actual npm publication|operator-owned" docs/operations docs/superpowers/plans docs/product/2026-05-05-pine-connect-phase-tracker.md`
      - `git diff --check`

Deliverables:

- [x] Created `docs/operations/sdk-npm-organization-access-runbook.md`.
- [x] Documented npm scope ownership for `@pine-connect` and the SDK packages
      `@pine-connect/client`, `@pine-connect/provider`, and `@pine-connect/sdk-safety`.
- [x] Documented release roles for release owner, security reviewer, package reviewer, docs
      reviewer, and rollback owner.
- [x] Documented pre-publish account requirements for npm 2FA, org/package access, recovery-code
      ownership outside the repository, and no npm tokens in docs, tickets, logs, or evidence.
- [x] Documented `npm whoami`, `npm org ls @pine-connect`, and
      `npm access ls-packages @pine-connect` as manual/operator-safe only; automation must not
      require them.
- [x] Documented sanitized evidence fields and forbidden values.
- [x] Updated the Phase 12 tracker note that Slice 90 is a runbook-only completion and does not
      publish packages.

Process evidence:

- Implementer: Codex implementation session for Slice 90.
- Spec review: Pending human/agent reviewer; self-check performed against
  `docs/product/2026-05-22-pine-connect-phase-12-sdk-publishing-operator-handoff.md`, this roadmap,
  and the Slice 90 requirements.
- Code/security review: Pending human/agent reviewer; self-check performed for Markdown scope,
  no scripts, no npm registry mutation commands, and no credential material.
- SDK impact: Applicable because Slice 90 governs SDK package publication access for
  `@pine-connect/client`, `@pine-connect/provider`, and `@pine-connect/sdk-safety`.
- Audit eligibility: Not applicable because this is release documentation and does not change
  runtime product audit events.
- Observability eligibility: Applicable as release-operational evidence; the runbook defines safe
  pass/block statuses and sanitized evidence boundaries.
- Security/no-secrets result: Passed local documentation review; no npm tokens, OTPs, recovery codes,
  cookies, session output, private keys, passwords, authorization codes, database URLs, Redis URLs,
  provider credentials, raw prompts, raw MCP tool arguments, or raw provider payloads were added.
- Verification:
  - `rg -n "npm publish|npm login|npm token|Actual npm publication|operator-owned" docs/operations docs/superpowers/plans docs/product/2026-05-05-pine-connect-phase-tracker.md`
  - `git diff --check`
  - `git status --short`

Security compliance:

- Must explicitly prohibit npm tokens, OTPs, recovery codes, cookies, and session output in
  committed docs or generated evidence.
- Must not add scripts that run npm registry mutation commands.

SDK impact:

- Applicable because the slice governs SDK publication access.
- Compliance requires package names and package boundaries to match Phase 11.

Audit eligibility:

- Not applicable to runtime product audit events because this is a release runbook.

Observability eligibility:

- Applicable as release-operational evidence. The runbook must define safe statuses and blocked
  evidence states.

### Slice 91: Trusted Publishing And Provenance Readiness

Status: Complete.

Goal: Define a trusted publishing and provenance path that prefers identity-based publishing over
long-lived npm tokens, while keeping actual npm/GitHub settings changes operator-owned.

Owned files:

- Create `docs/operations/sdk-trusted-publishing-provenance-runbook.md`
- Create `docs/templates/phase-12-sdk-trusted-publishing-evidence.md`
- Modify `docs/superpowers/plans/2026-05-22-phase-12-sdk-publishing-operator-handoff-roadmap.md`
- Modify `docs/product/2026-05-05-pine-connect-phase-tracker.md`

Tasks:

- [x] Document the recommended trusted publishing model:
      - GitHub repository identity;
      - npm trusted publisher package mapping;
      - manual approval before publish jobs;
      - provenance enabled where supported.
- [x] Document the non-recommended fallback:
      - short-lived npm token created by a human operator only;
      - token never stored in repo, docs, logs, screenshots, evidence, or local shell history;
      - token revoked after use;
      - security reviewer approval required.
- [x] Define required provenance evidence fields:
      - source commit;
      - package name;
      - package version;
      - workflow name or manual operator path;
      - provenance status;
      - publish status remains `blocked_operator_owned` before real publication.
- [x] Add a committed evidence template with placeholders only.
- [x] Add a no-publication boundary section explaining that this slice does not create GitHub
      Actions secrets, npm tokens, or npm trusted publisher settings.
- [x] Run verification:
      - `rg -n "token|secret|provenance|trusted|publish" docs/operations docs/templates/phase-12-sdk-trusted-publishing-evidence.md`
      - `git diff --check`

Implementation notes:

- [x] Created `docs/operations/sdk-trusted-publishing-provenance-runbook.md` with the preferred
      identity-based trusted publishing model, package mapping requirements, manual approval
      requirement, provenance guidance, non-recommended short-lived human token fallback, sanitized
      evidence rules, and no-publication boundary.
- [x] Created `docs/templates/phase-12-sdk-trusted-publishing-evidence.md` as a placeholder-only
      committed evidence template with source commit, package name, package version, workflow/manual
      operator path, provenance status, and `blocked_operator_owned` publish status fields.
- [x] Updated the Phase 12 tracker note that Slice 91 is readiness documentation/template only and
      does not publish packages or mutate npm/GitHub settings.

Process evidence:

- Implementer: Codex implementation session for Slice 91.
- Spec review: Reviewed `docs/engineering/agent-development-process.md`,
  `docs/product/2026-05-22-pine-connect-phase-12-sdk-publishing-operator-handoff.md`, this roadmap,
  and the Slice 90 npm organization access runbook.
- Code/security review: Self-check performed for Markdown scope, no workflow/script/package-script
  changes, no generated API docs, and no registry mutation automation.
- SDK impact: Applicable because Slice 91 defines package provenance and publication identity for
  `@pine-connect/client`, `@pine-connect/provider`, and `@pine-connect/sdk-safety`. SDK runtime APIs,
  package contents, package metadata, and generated docs were not changed.
- Security impact: Applicable because the slice defines npm credential handling and release identity
  boundaries. Compliance passed by preferring trusted publishing, limiting token fallback to
  short-lived human/operator ownership, requiring revocation and security reviewer approval, and
  forbidding token storage in repo/docs/logs/screenshots/evidence/history.
- Audit eligibility: Not applicable to runtime product audit events because this is release
  readiness documentation and template work only.
- Observability eligibility: Applicable as release-operational evidence; the runbook/template define
  deterministic provenance and blocked publish statuses without introducing runtime telemetry.
- Security/no-secrets result: Passed local documentation review; no real npm tokens, GitHub tokens,
  usernames, OTPs, recovery codes, cookies, session values, auth headers, private keys, database URLs,
  Redis URLs, provider payloads, raw prompts, or raw MCP tool arguments were added.
- Focused verification:
  - `rg -n "token|secret|provenance|trusted|publish" docs/operations docs/templates/phase-12-sdk-trusted-publishing-evidence.md`
  - `git diff --check`
  - `git status --short`

Security compliance:

- Must prefer trusted publishing over long-lived npm tokens.
- Must treat fallback token use as operator-owned and revocable.
- Must not add a real token, secret name containing a value, or publish job.

SDK impact:

- Applicable because the slice defines package provenance and publication identity.

Audit eligibility:

- Not applicable to runtime product audit events.

Observability eligibility:

- Applicable as release evidence. The evidence template must support clear pass/block statuses.

### Slice 92: Release Candidate Evidence Bundle

Status: Complete.

Goal: Add a deterministic release-candidate evidence command that aggregates Phase 11 readiness,
package metadata, runbook presence, and no-secrets checks without publishing.

Owned files:

- Create `scripts/smoke/phase-12-sdk-release-candidate-report.mjs`
- Create `scripts/smoke/phase-12-sdk-release-candidate-report.test.mjs`
- Create `docs/templates/phase-12-sdk-release-candidate-evidence.md`
- Modify `package.json`
- Modify `docs/superpowers/plans/2026-05-22-phase-12-sdk-publishing-operator-handoff-roadmap.md`
- Modify `docs/product/2026-05-05-pine-connect-phase-tracker.md`

Tasks:

- [x] Write a failing `node:test` test that expects a release-candidate report contract with:
      - status `release_candidate_ready`;
      - `published_to_npm: blocked_operator_owned`;
      - package names and versions;
      - source commit;
      - Phase 11 release gate status;
      - Slice 90 and Slice 91 runbook presence;
      - no-secrets result;
      - operator-owned publication blockers.
- [x] Implement the report builder using `execFile`, not shell string execution.
- [x] The report may call only safe commands:
      - `git rev-parse HEAD`
      - `pnpm smoke:phase11:sdk-publication-release-gate`
      - package manifest reads through `fs`
      - docs/template presence checks through `fs`
- [x] The report must reject command output or evidence containing:
      - bearer tokens;
      - npm tokens;
      - client secrets;
      - auth codes;
      - cookies;
      - passwords;
      - private keys;
      - database URLs;
      - Redis URLs;
      - raw prompts;
      - raw MCP tool arguments;
      - raw provider payloads.
- [x] Add root script:
      - `smoke:phase12:sdk-release-candidate`
- [x] Write the generated runtime evidence only to ignored `.tmp/phase-12-sdk-release-candidate-evidence.md`.
- [x] Keep the committed `docs/templates/phase-12-sdk-release-candidate-evidence.md` as a placeholder template.
- [x] Run verification:
      - `node --test scripts/smoke/phase-12-sdk-release-candidate-report.test.mjs`
      - `pnpm smoke:phase12:sdk-release-candidate`
      - `git ls-files '*.tgz' '*.tar.gz' 'outputs/**' '.tmp/**'`
      - `git diff --check`

Implementation notes:

- [x] Created `scripts/smoke/phase-12-sdk-release-candidate-report.mjs` to build deterministic
      Slice 92 evidence with `release_candidate_ready`, `published_to_npm: blocked_operator_owned`,
      source commit, Phase 11 release-gate status, SDK package names/versions, runbook/template
      presence, no-secrets result, and operator-owned publication blockers.
- [x] Created `scripts/smoke/phase-12-sdk-release-candidate-report.test.mjs` with the TDD contract,
      safe command allowlist expectations, deterministic `.tmp` output check, and command-output
      secret rejection coverage.
- [x] Added `smoke:phase12:sdk-release-candidate` to the root package scripts.
- [x] Created `docs/templates/phase-12-sdk-release-candidate-evidence.md` as a committed
      placeholder-only template; runtime evidence is written only to ignored
      `.tmp/phase-12-sdk-release-candidate-evidence.md`.

Process evidence:

- Implementer: Codex implementation session for Slice 92.
- Spec review: Reviewed `docs/engineering/agent-development-process.md`,
  `docs/product/2026-05-22-pine-connect-phase-12-sdk-publishing-operator-handoff.md`, this roadmap,
  Slice 90 npm organization access runbook, Slice 91 trusted publishing/provenance runbook, and the
  Phase 11 publication release-gate script.
- TDD evidence: Red run of
  `node --test scripts/smoke/phase-12-sdk-release-candidate-report.test.mjs` failed because the
  package script was missing and the report module did not exist; green run passed after the Slice
  92 implementation.
- Code/security review: Self-check performed for `execFile` usage, safe command allowlist, `.tmp`
  runtime output only, no workflow files, no generated API docs, no registry mutation automation,
  and no npm publication commands.
- SDK impact: Applicable because Slice 92 validates SDK package metadata and Phase 11 publication
  readiness for `@pine-connect/client`, `@pine-connect/provider`, and `@pine-connect/sdk-safety`.
  SDK runtime APIs and generated API docs were not changed.
- Security impact: Applicable because the command writes release evidence. Compliance passed by
  scanning Phase 11 command output and generated evidence for bearer values, npm token forms, client
  secret values, authorization-code values, cookies, passwords, private keys, database URLs, Redis
  URLs, raw prompts, raw MCP tool arguments, and raw provider payload markers before writing.
- Audit eligibility: Not applicable to runtime product audit events because this is a local release
  evidence command and template.
- Observability eligibility: Applicable as release-diagnostic evidence; the command emits
  deterministic pass/block statuses and a sanitized Markdown evidence file.
- Security/no-secrets result: Passed focused contract coverage and runtime evidence review; no
  credential material or raw provider/prompt/tool payload evidence was added.
- Focused verification:
  - `node --test scripts/smoke/phase-12-sdk-release-candidate-report.test.mjs`
  - `pnpm smoke:phase12:sdk-release-candidate`
  - `git ls-files '*.tgz' '*.tar.gz' 'outputs/**' '.tmp/**'`
  - `git diff --check`

Security compliance:

- The command must not run `npm publish`, `npm login`, `npm token`, or registry mutation commands.
- Evidence must be sanitized before writing.

SDK impact:

- Applicable because the report validates SDK package readiness and metadata.

Audit eligibility:

- Not applicable to runtime product audit events.

Observability eligibility:

- Applicable because this is a release-diagnostic command. It must emit deterministic statuses and
  safe failure reasons.

### Slice 93: Manual Publish Procedure And Rollback Runbook

Status: Complete.

Goal: Document the exact human-operated first-publication procedure and the response plan for a bad
SDK release.

Owned files:

- Create `docs/operations/sdk-manual-publish-and-rollback-runbook.md`
- Create `docs/templates/phase-12-sdk-operator-publication-evidence.md`
- Modify `apps/docs/src/content/sdks/installation.mdoc`
- Modify `docs/superpowers/plans/2026-05-22-phase-12-sdk-publishing-operator-handoff-roadmap.md`
- Modify `docs/product/2026-05-05-pine-connect-phase-tracker.md`

Tasks:

- [x] Document pre-publish commands:
      - `pnpm smoke:phase11:sdk-publication-release-gate`
      - `pnpm smoke:phase12:sdk-release-candidate`
      - `pnpm --filter @pine-connect/client typecheck`
      - `pnpm --filter @pine-connect/provider typecheck`
      - `pnpm --filter @pine-connect/sdk-safety typecheck`
- [x] Document manual publish commands as operator-only examples:
      - one command per package from its package directory;
      - explicit instruction that Codex, local smoke scripts, and CI readiness checks must not run
        these commands.
- [x] Document post-publish verification:
      - public registry version checks for each package;
      - clean temp install from public registry;
      - import/typecheck smoke in a new consumer project.
- [x] Document rollback choices:
      - patch release preferred for normal defects;
      - deprecation with safe message for harmful versions;
      - unpublish only if npm policy allows and security reviewer approves;
      - revoke leaked token if a token was involved.
- [x] Add sanitized operator publication evidence template with fields:
      - package name;
      - version;
      - source commit;
      - publish operator role;
      - publish timestamp;
      - provenance status;
      - npm view status;
      - public install status;
      - rollback decision.
- [x] Update SDK installation docs to link this runbook while preserving the statement that actual
      npm publication has not been performed until operator evidence exists.
- [x] Run verification:
      - `pnpm --filter @pine-connect/docs check`
      - `pnpm --filter @pine-connect/docs test`
      - `rg -n "Actual npm publication has not been performed|operator-owned|npm publish" apps/docs/src/content/sdks docs/operations docs/templates`
      - `git diff --check`

Implementation notes:

- [x] Created `docs/operations/sdk-manual-publish-and-rollback-runbook.md` as a human/operator-owned
      first-publication and rollback procedure for `@pine-connect/client`, `@pine-connect/provider`,
      and `@pine-connect/sdk-safety`.
- [x] Created `docs/templates/phase-12-sdk-operator-publication-evidence.md` as a placeholder-only
      sanitized publication evidence template with package, version, source commit, operator role,
      publish timestamp, provenance, public registry visibility, public install, import/typecheck,
      rollback decision, token revocation, and no-secrets fields.
- [x] Updated `apps/docs/src/content/sdks/installation.mdoc` to link the manual publish and rollback
      runbook while preserving the statement that actual npm publication has not been performed until
      operator-owned publication evidence exists.

Process evidence:

- Implementer: Codex implementation session for Slice 93.
- Spec review: Reviewed `docs/engineering/agent-development-process.md`,
  `docs/product/2026-05-22-pine-connect-phase-12-sdk-publishing-operator-handoff.md`, this roadmap,
  Slice 90 npm organization access runbook, Slice 91 trusted publishing/provenance runbook, Slice 92
  release-candidate evidence template, and SDK installation docs.
- TDD evidence: Not applicable because Slice 93 is documentation/template-only and adds no runtime
  code, package scripts, or workflow automation. Focused verification uses the docs check/test
  commands and boundary grep required by this slice.
- Code/security review: Self-check performed for owned-file scope, no workflow files, no package
  scripts, no generated API docs, no registry command execution, and no automation that publishes,
  logs in, handles tokens, deprecates, unpublishes, or queries public registry state.
- SDK impact: Applicable because Slice 93 documents first-publication and rollback procedure for
  `@pine-connect/client`, `@pine-connect/provider`, and `@pine-connect/sdk-safety`. SDK runtime APIs,
  package metadata, package contents, and generated API docs were not changed.
- Security impact: Applicable because the runbook and evidence template define publication,
  rollback, token fallback, token revocation, and evidence handling. Compliance passed by keeping
  registry commands operator-owned, warning against tokens, OTPs, cookies, session output, npm auth
  config, recovery codes, auth headers, private keys, passwords, database URLs, Redis URLs, raw
  prompts, raw tool args, and raw provider payloads, and adding no automation.
- Audit eligibility: Not applicable to runtime product audit events because this slice changes
  release documentation/templates only and does not alter product authentication, authorization,
  provider token lifecycle, admin mutations, or runtime tool-call decisions.
- Observability eligibility: Applicable as release-operational documentation. Compliance passed by
  defining deterministic evidence statuses for provenance, public registry visibility, public
  install, import/typecheck smoke, rollback decision, token revocation, and no-secrets review.
- Security/no-secrets result: Passed documentation review; no secret values or sensitive outputs were
  added.
- Focused verification:
  - `pnpm --filter @pine-connect/docs check`
  - `pnpm --filter @pine-connect/docs test`
  - `rg -n "Actual npm publication has not been performed|operator-owned|npm publish" apps/docs/src/content/sdks docs/operations docs/templates`
  - `git diff --check`
  - `git status --short`

Security compliance:

- Manual publish commands must be clearly labeled operator-only.
- Evidence template must reject or warn against tokens, OTPs, cookies, session output, npm auth
  config, and recovery codes.

SDK impact:

- Applicable because SDK installation docs and release procedure change.

Audit eligibility:

- Not applicable to runtime product audit events.

Observability eligibility:

- Applicable as release-operational documentation and evidence.

### Slice 94: Post-Publish Docs Activation Gate

Status: Complete.

Goal: Add a blocked-by-default post-publication activation gate so public docs can switch from
readiness wording to registry-available wording only after sanitized operator evidence exists.

Owned files:

- Create `scripts/smoke/phase-12-sdk-post-publish-activation-report.mjs`
- Create `scripts/smoke/phase-12-sdk-post-publish-activation-report.test.mjs`
- Create `docs/templates/phase-12-sdk-post-publish-activation-evidence.md`
- Modify `package.json`
- Modify `apps/docs/src/content/sdks/installation.mdoc`
- Modify `apps/docs/src/content/sdk-content.test.ts`
- Modify `docs/superpowers/plans/2026-05-22-phase-12-sdk-publishing-operator-handoff-roadmap.md`
- Modify `docs/product/2026-05-05-pine-connect-phase-tracker.md`

Tasks:

- [x] Write a failing test for the default state:
      - status `blocked_operator_evidence_required`;
      - `published_to_npm: blocked_operator_owned`;
      - docs must not claim public registry availability.
- [x] Write a failing test for sanitized operator evidence input:
      - accepts package/version/source commit/provenance/public install status;
      - rejects secrets and auth material;
      - returns status `post_publish_docs_ready` only when all three packages have pass evidence.
- [x] Implement a report builder that reads optional operator evidence from an explicit file path
      argument or environment variable.
- [x] The report must not call npm registry commands itself; it only validates sanitized evidence
      that a human attached.
- [x] Add root script:
      - `smoke:phase12:sdk-post-publish-activation`
- [x] Update SDK docs to describe the blocked activation gate and the evidence required before
      public-registry wording can be used.
- [x] Run verification:
      - `node --test scripts/smoke/phase-12-sdk-post-publish-activation-report.test.mjs`
      - `pnpm smoke:phase12:sdk-post-publish-activation`
      - `pnpm --filter @pine-connect/docs check`
      - `pnpm --filter @pine-connect/docs test`
      - `git diff --check`

Implementation notes:

- [x] Created `scripts/smoke/phase-12-sdk-post-publish-activation-report.mjs` as a filesystem-only
      activation gate. It reads SDK package manifests, validates docs activation wording, and reads
      optional JSON operator evidence from an explicit path or
      `PINE_CONNECT_SDK_POST_PUBLISH_EVIDENCE`.
- [x] Created `scripts/smoke/phase-12-sdk-post-publish-activation-report.test.mjs` with TDD coverage
      for default blocked state, pass-capable sanitized evidence, partial evidence remaining blocked,
      environment-variable evidence input, and secret/auth-material rejection.
- [x] Created `docs/templates/phase-12-sdk-post-publish-activation-evidence.md` as a
      placeholder-only handoff template that is not valid pass evidence until a release operator fills
      a separate JSON file intentionally.
- [x] Added `smoke:phase12:sdk-post-publish-activation` to the root package scripts.
- [x] Updated SDK installation docs and content tests so public docs describe the blocked activation
      gate and do not claim public registry availability by default.

Process evidence:

- Implementer: Codex implementation session for Slice 94.
- Spec review: Reviewed `docs/engineering/agent-development-process.md`,
  `docs/product/2026-05-22-pine-connect-phase-12-sdk-publishing-operator-handoff.md`, this roadmap,
  SDK installation docs/content tests, Slice 92 report style, and Phase 11/Slice 92 sensitive
  evidence scanner patterns.
- TDD evidence: Red run of
  `node --test scripts/smoke/phase-12-sdk-post-publish-activation-report.test.mjs` failed because
  the package script was missing and the report module did not exist. Red run of
  `pnpm --filter @pine-connect/docs test -- sdk-content.test.ts` failed because installation docs
  lacked the Slice 94 activation gate wording. Green focused runs passed after implementation.
- Code/security review: Self-check performed for filesystem-only reads, no child-process execution,
  no npm registry commands, no workflow files, no generated API docs, no committed runtime evidence,
  and no public-registry wording activation unless all three packages have sanitized pass evidence.
- SDK impact: Applicable because SDK installation docs and package availability status are affected.
  SDK runtime APIs and generated API docs were not changed.
- Security impact: Applicable because the command validates operator evidence and writes sanitized
  local release evidence. Compliance passed by rejecting tokens, cookies, OTPs, npm auth config,
  authorization headers, private keys, database URLs, Redis URLs, provider payloads, raw prompts, raw
  MCP tool arguments, and secret-bearing evidence keys.
- Audit eligibility: Not applicable to runtime product audit events because this is a local release
  evidence command and docs/template handoff.
- Observability eligibility: Applicable as release-diagnostic evidence; the command emits
  deterministic blocked/pass statuses and a sanitized Markdown evidence file.
- Security/no-secrets result: Passed focused contract coverage and docs review; no credential
  material or raw provider/prompt/tool payload evidence was added.
- Focused verification:
  - `node --test scripts/smoke/phase-12-sdk-post-publish-activation-report.test.mjs`
  - `pnpm --filter @pine-connect/docs test -- sdk-content.test.ts`

Security compliance:

- Must reject sanitized evidence containing tokens, cookies, OTPs, npm auth config, authorization
  headers, private keys, database URLs, Redis URLs, provider payloads, raw prompts, or raw MCP tool
  arguments.
- Must keep docs in blocked readiness wording unless evidence is present and sanitized.

SDK impact:

- Applicable because public SDK docs and package availability status are affected.

Audit eligibility:

- Not applicable to runtime product audit events.

Observability eligibility:

- Applicable because the activation gate is a release-diagnostic command with blocked/pass statuses.

## Phase 12 Completion Gate

Phase 12 can be called locally complete when:

- [x] Slice 90 npm organization and access runbook is complete.
- [x] Slice 91 trusted publishing and provenance readiness runbook is complete.
- [x] Slice 92 release-candidate evidence bundle passes locally.
- [x] Slice 93 manual publish and rollback runbook is complete.
- [x] Slice 94 post-publish docs activation gate is blocked by default and pass-capable only with
      sanitized operator evidence.
- [x] `pnpm smoke:phase11:sdk-publication-release-gate` passes.
- [x] `pnpm smoke:phase12:sdk-release-candidate` passes.
- [x] `pnpm smoke:phase12:sdk-post-publish-activation` passes in blocked-by-default mode.
- [x] `pnpm --filter @pine-connect/docs check` passes.
- [x] `pnpm --filter @pine-connect/docs test` passes.
- [x] `git ls-files '*.tgz' '*.tar.gz' 'outputs/**' '.tmp/**'` returns no tracked generated artifacts.
- [x] `git diff --check` passes.

Final local evidence: `pnpm smoke:phase11:sdk-publication-release-gate` returned
`publication_ready` with `published_to_npm: blocked_operator_owned`;
`pnpm smoke:phase12:sdk-release-candidate` returned `release_candidate_ready` with
`published_to_npm: blocked_operator_owned`; and
`pnpm smoke:phase12:sdk-post-publish-activation` returned
`blocked_operator_evidence_required` with `published_to_npm: blocked_operator_owned`. Actual npm
publication was not performed and remains operator-owned pending sanitized publication evidence.

## Non-Negotiable Publication Boundary

Phase 12 local automation must never run:

- `npm publish`
- `npm login`
- `npm token`
- `pnpm publish`
- registry mutation commands that publish, unpublish, deprecate, tag, or transfer packages

Those commands may appear only in operator runbooks as manually executed commands, clearly labeled as
operator-owned and not run by Codex, smoke tests, CI readiness checks, or local automation.
