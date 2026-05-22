# Slice 102: Playground Evidence Export And Release Gate

**Status:** Complete - local release gate implemented, verified, and reviewed
**Date:** 2026-05-22
**Phase:** 13 - Playground And Simulation Service

## Required Process

This slice must strictly follow `docs/engineering/agent-development-process.md`.

Implementation must be subagent driven:

- [ ] Use a dedicated worktree: `.worktrees/slice-102-playground-release-gate`.
- [ ] Use focused implementation subagents for non-overlapping tasks.
- [ ] Run spec review after each implementation task.
- [ ] Run code quality review after each implementation task.
- [ ] Run security review after each implementation task.
- [ ] Run SDK impact review after each implementation task.
- [ ] Run audit and observability eligibility review after each implementation task.
- [ ] Run final verification before merge.

## Goal

Add a Phase 13 release gate that proves the standalone MCP Nexus Playground service is locally
ready from a safety and separation perspective without adding deployment files, Dockerfiles, public
URLs, or production execution.

The release gate must generate sanitized local evidence at:

```text
.tmp/phase-13-playground-release-evidence.md
```

The `.tmp` evidence is generated output and must remain untracked.

## Scope

In scope:

- Add a sanitized evidence template for Phase 13.
- Add a smoke report script that checks playground service separation and safety boundaries.
- Add tests for the report script.
- Add root script `smoke:phase13:playground-release`.
- Update the Phase 13 section in the phase tracker with local completion evidence and residual
  operator-owned deployment work.

Out of scope:

- Dockerfiles, compose changes, Kubernetes manifests, Helm charts, or image definitions.
- Public hostname provisioning.
- Production provider execution.
- Real provider credential handling.
- Portal links into playground.
- Changes to SDK packages unless a review proves they are directly affected.

## Owned Files

- Create `docs/templates/phase-13-playground-release-evidence.md`
- Create `scripts/smoke/phase-13-playground-release-report.mjs`
- Create `scripts/smoke/phase-13-playground-release-report.test.mjs`
- Modify `package.json`
- Modify `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify this spec file to update task status and evidence notes.

## Required Safety Properties

The release gate must fail closed if any of these conditions are not true:

- `apps/playground/package.json` exists.
- `packages/playground/package.json` exists.
- `apps/playground` and `packages/playground` contain no Dockerfile or container image definition.
- Existing API, web, docs, and non-playground runtime packages do not import `@pine-connect/playground`
  or `packages/playground`.
- Playground does not import `apps/api`, `apps/web`, `apps/docs`, `@pine-connect/api`,
  `@pine-connect/web`, or `@pine-connect/docs`.
- `PLAYGROUND_ALLOW_PRODUCTION_EXECUTION` defaults to false.
- `PLAYGROUND_EXECUTION_MODE` defaults to `simulation`.
- `PLAYGROUND_SANDBOX_TARGETS_JSON` defaults to an empty array.
- Sandbox runner public root API does not expose test hooks or caller-supplied target arrays.
- Generated evidence contains no secrets, raw prompts, raw MCP tool arguments, provider payloads,
  auth codes, cookies, tokens, database URLs, Redis URLs, private keys, or npm tokens.
- Generated evidence is written only to `.tmp/phase-13-playground-release-evidence.md`.

## Implementation Tasks

### Task 1: Evidence Template Contract

Owner: implementation subagent.

Files:

- `docs/templates/phase-13-playground-release-evidence.md`
- `scripts/smoke/phase-13-playground-release-report.test.mjs`

Steps:

- [x] Write a failing test that expects the template path to exist and contain the required evidence
      sections.
- [x] Add the template with placeholders only.
- [x] Include sections:
      - status;
      - generated at;
      - source commit;
      - service separation;
      - safety boundaries;
      - verification commands;
      - tracked generated artifact check;
      - residual operator-owned work.
- [x] Verify the template does not contain real tokens, raw payloads, private URLs, database URLs, or
      environment-specific secrets.

Focused verification:

```bash
node --test scripts/smoke/phase-13-playground-release-report.test.mjs
git diff --check
```

### Task 2: Release Report Script

Owner: implementation subagent.

Files:

- `scripts/smoke/phase-13-playground-release-report.mjs`
- `scripts/smoke/phase-13-playground-release-report.test.mjs`

Steps:

- [x] Write failing tests for report construction and secret rejection.
- [x] Build a deterministic report object with status `playground_release_ready` when checks pass.
- [x] Reuse or mirror the boundary checks from `phase-13-playground-boundary-report.mjs` without
      introducing reverse runtime imports.
- [x] Verify no Dockerfiles under `apps/playground` or `packages/playground`.
- [x] Verify playground config defaults for production execution, execution mode, and sandbox
      targets.
- [x] Verify public root package exports do not expose `findPlaygroundSandboxTarget` or
      `runPlaygroundSandboxTargetForTest`.
- [x] Verify the report renders sanitized markdown from the template contract.
- [x] Restrict runtime evidence output to
      `.tmp/phase-13-playground-release-evidence.md`.
- [x] Reject sensitive command output and sensitive generated markdown before writing evidence.

Focused verification:

```bash
node --test scripts/smoke/phase-13-playground-release-report.test.mjs
node scripts/smoke/phase-13-playground-release-report.mjs
git diff --check
git ls-files '.tmp/**' 'outputs/**' '*.tgz' '*.tar.gz'
```

### Task 3: Root Script And Phase Tracker

Owner: implementation subagent.

Files:

- `package.json`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/superpowers/plans/2026-05-22-slice-102-playground-release-gate.md`

Steps:

- [x] Add root script:

```json
"smoke:phase13:playground-release": "node scripts/smoke/phase-13-playground-release-report.mjs"
```

- [x] Update Phase 13 tracker evidence with local release gate coverage.
- [x] Document residual operator-owned work:
      - future Dockerfile/image creation;
      - public hostname and deployment configuration;
      - production environment secrets/config provisioning;
      - operator-owned live/public verification.
- [x] Keep status honest: this is local readiness only, not public deployment.

Evidence notes:

- Root script `smoke:phase13:playground-release` runs
  `node scripts/smoke/phase-13-playground-release-report.mjs`.
- Phase tracker records local release gate coverage only and leaves Dockerfile/image creation,
  public hostname/deployment configuration, production secret/config provisioning, and live/public
  verification as operator-owned work.
- Final slice verification and review remain unchecked until the controller runs them.

Focused verification:

```bash
pnpm smoke:phase13:playground-release
git diff --check
```

### Task 4: Final Slice Verification And Review

Owner: controller plus review subagents.

Steps:

- [x] Run the full required verification below.
- [x] Run spec compliance review against the Phase 13 roadmap and this slice spec.
- [x] Run code quality review.
- [x] Run security review.
- [x] Run SDK impact review.
- [x] Run audit and observability eligibility review.
- [x] Commit focused changes only after verification passes.

Required verification:

```bash
pnpm smoke:phase13:playground-release
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground test -- config.test.ts sandbox-runner.test.ts
pnpm --filter @pine-connect/playground typecheck
pnpm --filter @pine-connect/playground-app test
pnpm --filter @pine-connect/playground-app typecheck
pnpm smoke:phase13:playground-boundary
node --test scripts/smoke/phase-13-playground-release-report.test.mjs
git diff --check
git ls-files '.tmp/**' 'outputs/**' '*.tgz' '*.tar.gz'
find apps/playground packages/playground -iname '*dockerfile*' -o -name 'Dockerfile'
rg -n "playground" apps/api || true
rg -n "from ['\"](?:.*apps/api|.*apps/web|.*apps/docs)|@pine-connect/(?:api|web|docs)" apps/playground/src packages/playground/src || true
```

## SDK Impact

Expected: not applicable.

Reason: Slice 102 adds local playground release evidence and smoke coverage only. It does not change
SDK packages, SDK public exports, MCP Nexus public API schemas, OAuth flows, connector flows, or SDK
documentation.

The final review must still explicitly verify this.

## Security Review Requirements

Security impact: applicable because this slice creates release evidence and smoke checks that could
accidentally expose sensitive values.

The implementation must verify:

- no secrets in templates, generated markdown, command output, or tests;
- no generated `.tmp` evidence is tracked;
- no raw prompts, tool args, provider payloads, tokens, cookies, auth codes, database URLs, Redis
  URLs, private keys, npm tokens, or session identifiers are emitted;
- output path is constrained to the expected `.tmp` file;
- no deployment or publish command is executed.

## Audit And Observability Review Requirements

Audit eligibility: not applicable for production audit writes because this slice does not change
runtime user/provider/admin behavior.

Observability eligibility: applicable for release evidence. The smoke report should emit safe,
short console status lines only.

## Completion Criteria

- [x] Root release smoke script exists and passes.
- [x] Evidence file is generated only under ignored `.tmp`.
- [x] Evidence is sanitized.
- [x] Phase tracker records local completion and residual operator work.
- [x] No Dockerfiles or deployment artifacts are added.
- [x] No playground reverse dependencies are introduced.
- [x] Full verification passes.
- [x] Final subagent review returns no blocking findings.

Final verification evidence:

- `pnpm smoke:phase13:playground-release` passed with `playground_release_ready`.
- `pnpm --filter @pine-connect/playground test` passed.
- `pnpm --filter @pine-connect/playground test -- config.test.ts sandbox-runner.test.ts` passed.
- `pnpm --filter @pine-connect/playground typecheck` passed.
- `pnpm --filter @pine-connect/playground-app test` passed.
- `pnpm --filter @pine-connect/playground-app typecheck` passed.
- `pnpm smoke:phase13:playground-boundary` passed.
- `node --test scripts/smoke/phase-13-playground-release-report.test.mjs` passed.
- `git diff --check` passed.
- `git ls-files '.tmp/**' 'outputs/**' '*.tgz' '*.tar.gz'` produced no tracked artifacts.
- `find apps/playground packages/playground \( -iname '*dockerfile*' -o -name 'Dockerfile' \)` produced no files.
- `rg -n "playground" apps/api || true` produced no matches.
- `rg -n "from ['\"](?:.*apps/api|.*apps/web|.*apps/docs)|@pine-connect/(?:api|web|docs)" apps/playground/src packages/playground/src || true` produced no matches.
