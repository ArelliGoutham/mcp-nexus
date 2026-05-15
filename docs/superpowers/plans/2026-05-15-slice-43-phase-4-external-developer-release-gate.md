# Slice 43 Phase 4 External Developer Release Gate Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Follow `docs/engineering/agent-development-process.md`. Implementation is inline unless the user explicitly asks for subagents. Treat every task as a small subagent-like unit: finish its spec check, code/content-quality check, security review, audit review, observability review, and focused verification before moving to the next task.

**Goal:** Produce deterministic local release-gate evidence that Phase 4 controlled external developer onboarding is safe to release locally or in lower environments.

**Architecture:** Add a source-derived smoke-report command modeled after the existing Phase 2 and Phase 3 release gates. The report reads committed files, validates required evidence groups, rejects sensitive evidence, writes sanitized Markdown, and is documented in Docusaurus. No runtime behavior changes are allowed.

**Tech Stack:** Node `node:test`, ESM smoke scripts, Docusaurus Markdown, TypeScript sidebar config, existing docs/templates evidence pattern, `rg` secret scans, `pnpm --filter @pine-connect/docs build`.

---

## Required Process

- Work inside `.worktrees/slice-43-phase-4-release-gate` on branch `codex/slice-43-phase-4-release-gate`.
- Follow `docs/engineering/agent-development-process.md`.
- Follow `docs/superpowers/specs/2026-05-15-slice-43-phase-4-external-developer-release-gate-design.md`.
- This slice is release-gate evidence and docs only. Do not edit runtime API routes, web portal behavior, database migrations, generated OpenAPI artifacts, or environment files unless verification proves a direct issue with the release-gate docs/script.
- Do not include real tokens, auth codes, callback state, sessions, cookies, passwords, API keys, client secrets, provider access credentials, provider response bodies, private provider URLs, or raw auth metadata in the evidence artifact.
- Do not use changing environment values as hardcoded release assumptions.

## Per-Task Inline Gate

Every task must end with these completed checks before moving on:

- [ ] **Spec check:** Compare the task output against the Slice 43 design and Phase 4 roadmap.
- [ ] **Code/content-quality check:** Confirm code/docs are deterministic, focused, maintainable, and consistent with existing Phase 2/3 release-gate patterns.
- [ ] **Security review:** Confirm sensitive evidence is rejected or absent and no external developer self-approval path is implied.
- [ ] **Audit review:** Confirm release evidence proves audit eligibility or documents that the task only packages existing evidence.
- [ ] **Observability review:** Confirm evidence uses safe identifiers and does not instruct operators/developers to share raw logs or token-bearing traces.
- [ ] **Focused verification:** Run the task-specific command(s) and record the result in this plan.

## Files

Create:

- `scripts/smoke/phase-4-developer-release-report.mjs`
- `scripts/smoke/phase-4-developer-release-report.test.mjs`
- `docs/templates/phase-4-developer-release-evidence.md`
- `apps/docs/docs/validation/phase-4-developer-release-gate.md`

Modify:

- `package.json`
- `apps/docs/sidebars.ts`
- `apps/docs/docs/validation/overview.md`
- `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- this plan file

Do not modify:

- `apps/docs/docs/api-reference/generated/**`
- `apps/api/**`
- `apps/web/**`
- `packages/**`
- `.env`
- `.env.example`
- `docker-compose.yml`

---

## Task 1: Spec And Plan Checkpoint

- [x] Create the Slice 43 design document.
- [x] Create this implementation plan.
- [x] Confirm required evidence group IDs map to committed Phase 4 source/docs from Slices 35-42.
- [ ] Run:

```bash
rg -n "Slice 43|Phase 4 External Developer Release Gate|developer_identity_membership|tool_preview_handoff" docs/superpowers/specs/2026-05-15-slice-43-phase-4-external-developer-release-gate-design.md docs/superpowers/plans/2026-05-15-slice-43-phase-4-external-developer-release-gate.md
```

- [x] Complete the **Per-Task Inline Gate** for Task 1.

Task 1 inline gate:

- [x] Spec check: design and plan match the Phase 4 roadmap Slice 43 deliverables and verification requirements.
- [x] Code/content-quality check: plan follows existing Phase 2/3 release-gate pattern and defines narrow file scope.
- [x] Security review: plan requires sanitized evidence, fail-closed secret rejection, and no provider self-approval.
- [x] Audit review: plan packages existing Phase 4 audit evidence rather than inventing new audit behavior.
- [x] Observability review: plan requires safe identifiers and no raw logs or token-bearing traces in evidence.
- [x] Focused verification: `rg -n "Slice 43|Phase 4 External Developer Release Gate|developer_identity_membership|tool_preview_handoff" docs/superpowers/specs/2026-05-15-slice-43-phase-4-external-developer-release-gate-design.md docs/superpowers/plans/2026-05-15-slice-43-phase-4-external-developer-release-gate.md` passed.

## Task 2: Release Report Tests First

- [x] Add `scripts/smoke/phase-4-developer-release-report.test.mjs`.
- [x] Tests must cover:
  - [x] pass report when all required evidence groups and command checks pass.
  - [x] blocked report for missing required group.
  - [x] blocked report for a blocked required group.
  - [x] blocked report for unexpected group.
  - [x] sensitive evidence rejection for unsafe keys and unsafe values.
  - [x] safe error formatting that does not echo unsafe data.
  - [x] CLI runner writes sanitized Markdown through injected filesystem.
  - [x] `package.json` contains `smoke:phase4:developer-release`.
  - [x] Docusaurus sidebar includes `validation/phase-4-developer-release-gate`.
- [ ] Run the expected failing test:

```bash
node --test scripts/smoke/phase-4-developer-release-report.test.mjs
```

- [x] Complete the **Per-Task Inline Gate** for Task 2.

Task 2 inline gate:

- [x] Spec check: tests cover all Slice 43 release-gate design requirements including blocked, unsafe, and docs/script evidence.
- [x] Code/content-quality check: tests mirror Phase 3 release-gate test style and use injected filesystem for deterministic CLI behavior.
- [x] Security review: tests require secret rejection and safe error formatting.
- [x] Audit review: tests require audit/masking evidence group coverage through the required group set.
- [x] Observability review: tests validate sanitized Markdown output and avoid raw logs or environment-specific traces.
- [x] Focused verification: `node --test scripts/smoke/phase-4-developer-release-report.test.mjs` failed as expected with `ERR_MODULE_NOT_FOUND` for the not-yet-created implementation.

## Task 3: Release Report Implementation

- [x] Add `scripts/smoke/phase-4-developer-release-report.mjs`.
- [x] Export:
  - [x] `requiredPhase4DeveloperReleaseEvidenceIds`
  - [x] `defaultPhase4DeveloperCommandChecks`
  - [x] `defaultPhase4DeveloperReleaseOutputPath`
  - [x] `safePhase4DeveloperReleaseErrorMessage`
  - [x] `defaultPhase4DeveloperSourceManifest`
  - [x] `buildPhase4DeveloperReleaseReport`
  - [x] `assertNoSensitivePhase4DeveloperReleaseEvidence`
  - [x] `formatSafePhase4DeveloperReleaseError`
  - [x] `runPhase4DeveloperReleaseReport`
- [x] The report must fail closed for sensitive evidence before rendering and before writing.
- [x] The default source manifest must read only committed source/docs/test files and derive evidence from safe markers.
- [ ] Run:

```bash
node --test scripts/smoke/phase-4-developer-release-report.test.mjs
```

- [x] Complete the **Per-Task Inline Gate** for Task 3.

Task 3 inline gate:

- [x] Spec check: implementation exports the required API and enforces the required evidence group IDs.
- [x] Code/content-quality check: script follows the Phase 3 release-gate structure with deterministic normalization, source manifest checks, and Markdown rendering.
- [x] Security review: sanitizer runs before rendering and again before returning/writing; safe error formatter avoids echoing unsafe values.
- [x] Audit review: report includes `audit_masking` as a required source-derived evidence group.
- [x] Observability review: report uses source paths and safe marker summaries rather than raw logs or runtime traces.
- [x] Focused verification: `node --test scripts/smoke/phase-4-developer-release-report.test.mjs` passed after package/docs integration was added.

## Task 4: Package Script And Evidence Artifact

- [x] Add `smoke:phase4:developer-release` to `package.json`.
- [ ] Run:

```bash
pnpm smoke:phase4:developer-release
```

- [x] Confirm the command writes `docs/templates/phase-4-developer-release-evidence.md`.
- [ ] Scan the generated artifact:

```bash
rg -n "Bearer|refresh_token|access_token|client_secret|password=|session=|state=|code=" docs/templates/phase-4-developer-release-evidence.md
```

Expected result: no matches.

- [x] Complete the **Per-Task Inline Gate** for Task 4.

Task 4 inline gate:

- [x] Spec check: package script and artifact path match the Slice 43 design.
- [x] Code/content-quality check: script name follows existing `smoke:phaseN:*` command naming.
- [x] Security review: artifact scan returned no matches for token/auth-code/session secret patterns.
- [x] Audit review: generated artifact includes the `audit_masking` evidence group.
- [x] Observability review: generated artifact is source-derived and avoids runtime logs or external traces.
- [x] Focused verification: `pnpm smoke:phase4:developer-release` passed; `rg -n "Bearer|refresh_token|access_token|client_secret|password=|session=|state=|code=" docs/templates/phase-4-developer-release-evidence.md` returned no matches.

## Task 5: Docusaurus Validation Docs

- [x] Add `apps/docs/docs/validation/phase-4-developer-release-gate.md`.
- [x] Update `apps/docs/sidebars.ts` to include the Phase 4 release-gate page after Phase 3.
- [x] Update `apps/docs/docs/validation/overview.md` hero/actions, cards, and coverage bullets.
- [ ] Run:

```bash
rg -n "phase-4-developer-release-gate|Phase 4 developer release gate|smoke:phase4:developer-release" apps/docs/sidebars.ts apps/docs/docs/validation/overview.md apps/docs/docs/validation/phase-4-developer-release-gate.md
pnpm --filter @pine-connect/docs build
```

- [x] Complete the **Per-Task Inline Gate** for Task 5.

Task 5 inline gate:

- [x] Spec check: validation docs explain command, artifact, result states, automated evidence, operator-owned evidence, and sensitive evidence boundary.
- [x] Code/content-quality check: docs are linked from sidebar and validation overview without duplicating full report internals.
- [x] Security review: docs state external developers cannot self-approve production exposure and list prohibited sensitive evidence.
- [x] Audit review: docs explain release evidence and audit/masking coverage without creating new audit behavior.
- [x] Observability review: docs keep operator-owned observability routing separate from local deterministic evidence.
- [x] Focused verification: docs `rg` scan passed; `pnpm --filter @pine-connect/docs build` passed after installing worktree dependencies and building workspace package dist.

## Task 6: Tracker And Roadmap Reconciliation

- [x] Mark Slice 43 completed locally in `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`.
- [x] Update `docs/product/2026-05-05-pine-connect-phase-tracker.md` with Phase 4 release-gate status and evidence path.
- [ ] Run:

```bash
rg -n "Slice 43|Phase 4 External Developer Release Gate|phase-4-developer-release-evidence" docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md
```

- [x] Complete the **Per-Task Inline Gate** for Task 6.

Task 6 inline gate:

- [x] Spec check: roadmap and tracker now reference Slice 43 completion and the Phase 4 release evidence path.
- [x] Code/content-quality check: tracker update is a concise status addition and does not rewrite unrelated phase history.
- [x] Security review: tracker records deployment/operator-owned residuals instead of claiming production approval.
- [x] Audit review: tracker references sanitized release evidence.
- [x] Observability review: tracker notes managed observability routing remains operator-owned deployment evidence.
- [x] Focused verification: `rg -n "Slice 43|Phase 4 External Developer Release Gate|phase-4-developer-release-evidence" docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md` passed.

## Task 7: Final Verification And Review

- [x] Run:

```bash
node --test scripts/smoke/phase-4-developer-release-report.test.mjs
pnpm smoke:phase4:developer-release
pnpm --filter @pine-connect/docs build
git diff --check
git status --short
```

- [x] Review spec compliance.
- [x] Review code quality.
- [x] Review security and masking.
- [x] Review audit/observability evidence.
- [x] Confirm no runtime files outside planned scope were changed.

Task 7 inline gate:

- [x] Spec check: Required evidence groups, release gate command, docs page, evidence template, tracker update, and roadmap update are present.
- [x] Code/content-quality check: Report generation is deterministic, unit-tested, file-system bounded, and exposed through a root package script.
- [x] Security review: Evidence output is sanitized; secret-like keys and values fail the gate before writing the Markdown artifact.
- [x] Audit review: Required evidence explicitly includes audit masking and review/approval control coverage.
- [x] Observability review: Required evidence explicitly includes docs/OpenAPI and validation command coverage for local release review.
- [x] Focused verification: Unit test, smoke command, docs build, whitespace check, and status review all completed.

## Verification Log

- `node --test scripts/smoke/phase-4-developer-release-report.test.mjs` passed 9 tests.
- `pnpm smoke:phase4:developer-release` passed and generated `docs/templates/phase-4-developer-release-evidence.md`.
- `pnpm --filter @pine-connect/docs build` passed. Docusaurus still reports the existing generated `SchemaTabs` warning and CSS minimizer font-size warning.
- `git diff --check` passed with no whitespace findings.
- `git status --short` showed only Slice 43 docs, smoke script, package script, sidebar, tracker, and roadmap changes.
