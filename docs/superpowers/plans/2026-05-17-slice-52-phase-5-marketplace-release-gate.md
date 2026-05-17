# Slice 52 Phase 5 Marketplace Release Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Each task must run spec compliance, code quality, audit eligibility, observability eligibility, and security/masking review before the next task starts.

**Goal:** Add a deterministic Phase 5 marketplace release gate that packages local marketplace/commercial readiness evidence and keeps production rollout blocked until sanitized operator evidence is supplied.

**Architecture:** Implement one source-derived smoke report under `scripts/smoke`, with a tracked sanitized Markdown artifact under `docs/templates`. The report scans committed Phase 5 source, docs, tests, and OpenAPI outputs for required evidence groups; production rollout evidence is optional operator JSON and is blocked by default.

**Tech Stack:** Node.js ESM, built-in `node:test`, package scripts, Docusaurus Markdown, existing Phase 3/4 smoke-report patterns.

---

## Reference Documents

- `docs/engineering/agent-development-process.md`
- `docs/superpowers/specs/2026-05-17-slice-52-phase-5-marketplace-release-gate-design.md`
- `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `scripts/smoke/phase-4-developer-release-report.mjs`
- `scripts/smoke/phase-4-production-readiness-report.mjs`

## Task 1: Smoke Report Contract And Tests

**Files:**

- Create: `scripts/smoke/phase-5-marketplace-release-report.test.mjs`
- Create: `scripts/smoke/phase-5-marketplace-release-report.mjs`

- [x] **Step 1: Write failing report tests**

Create tests covering:

- default local source evidence can pass while production rollout remains blocked
- all required local evidence IDs are present
- all required production evidence IDs are present by default
- safe production evidence JSON can make `productionRolloutStatus` pass
- missing or unexpected production evidence blocks production rollout
- sensitive keys and values are rejected without echoing unsafe values
- the runner writes the default artifact path

Run:

```bash
node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs
```

Expected: fail because the report module does not exist.

- [x] **Step 2: Implement report module**

Implement:

- `requiredPhase5MarketplaceReleaseEvidenceIds`
- `requiredPhase5MarketplaceProductionEvidenceIds`
- `defaultPhase5MarketplaceCommandChecks`
- `defaultPhase5MarketplaceReleaseOutputPath`
- `defaultPhase5MarketplaceReleaseGeneratedAt`
- `safePhase5MarketplaceReleaseErrorMessage`
- `defaultPhase5MarketplaceSourceManifest`
- `buildPhase5MarketplaceReleaseReport`
- `assertNoSensitivePhase5MarketplaceReleaseEvidence`
- `formatSafePhase5MarketplaceReleaseError`
- `runPhase5MarketplaceReleaseReport`

The module must:

- Build local evidence from source paths and markers.
- Build default pending production evidence when operator JSON is absent.
- Accept production evidence from `PHASE5_MARKETPLACE_RELEASE_PRODUCTION_EVIDENCE_JSON`.
- Reject sensitive keys and values before render and write.
- Render a Markdown report with local, production, command, and detail sections.
- Exit non-zero only when `localReleaseStatus !== 'pass'`.

- [x] **Step 3: Verify report tests pass**

Run:

```bash
node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs
```

Expected: pass.

- [x] **Step 4: Task 1 review gate**

Record:

```text
Spec compliance: pass/fail
Code quality: pass/fail
Audit eligibility: not applicable because this is an offline evidence generator
Observability eligibility: applicable
Observability compliance: pass/fail
Security/masking: pass/fail
```

Task 1 review:

- `node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs` passed with 7/7 tests.
- `git diff --check -- scripts/smoke/phase-5-marketplace-release-report.mjs scripts/smoke/phase-5-marketplace-release-report.test.mjs docs/superpowers/plans/2026-05-17-slice-52-phase-5-marketplace-release-gate.md` passed with no output.
- Spec compliance: passed after adding `authorizationHeader` sensitive-key rejection and moving package/docs exposure checks to later tasks.
- Code quality: passed after Task 2 added the package script named by the command evidence checklist.
- Audit eligibility: not applicable because this is an offline evidence generator.
- Observability eligibility: applicable.
- Observability compliance: passed; the command has deterministic statuses and safe failure messages for local CI/operator logs.
- Security/masking: passed; recursive key/value checks reject unsafe evidence before render/write and avoid echoing unsafe values.

## Task 2: Package Script And Evidence Artifact

**Files:**

- Modify: `package.json`
- Create: `docs/templates/phase-5-marketplace-release-evidence.md`
- Modify: `scripts/smoke/phase-5-marketplace-release-report.test.mjs`

- [x] **Step 1: Add package script test coverage**

Extend tests to assert:

```js
packageJson.scripts['smoke:phase5:marketplace-release'] ===
  'node scripts/smoke/phase-5-marketplace-release-report.mjs'
```

Run:

```bash
node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs
```

Expected: fail until `package.json` is updated.

- [x] **Step 2: Add package script**

Add:

```json
"smoke:phase5:marketplace-release": "node scripts/smoke/phase-5-marketplace-release-report.mjs"
```

- [x] **Step 3: Generate default artifact**

Run:

```bash
pnpm smoke:phase5:marketplace-release
```

Expected: writes `docs/templates/phase-5-marketplace-release-evidence.md`, local release is `pass`, production rollout is `blocked`, and command exits 0.

- [x] **Step 4: Re-run report tests**

Run:

```bash
node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs
```

Expected: pass.

- [x] **Step 5: Task 2 review gate**

Record spec, code-quality, audit, observability, and security/masking review results.

Task 2 review:

- `node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs` passed with 9/9 tests.
- `pnpm smoke:phase5:marketplace-release` wrote `docs/templates/phase-5-marketplace-release-evidence.md`.
- The generated artifact reports local release `pass`, production rollout `blocked`, and command evidence `pending`.
- `git diff --check -- package.json scripts/smoke/phase-5-marketplace-release-report.test.mjs docs/templates/phase-5-marketplace-release-evidence.md` passed with no output.
- Spec compliance: passed.
- Code quality: passed in combined Task 1-2 review.
- Audit eligibility: not applicable because this only exposes/runs an offline evidence generator.
- Observability eligibility: applicable.
- Observability compliance: passed; command and artifact statuses are deterministic and safe.
- Security/masking: passed; artifact contains only boundary/prohibition language for sensitive terms.

## Task 3: Docusaurus Validation Guide

**Files:**

- Create: `apps/docs/docs/validation/phase-5-marketplace-release-gate.md`
- Modify: `apps/docs/docs/validation/overview.md`
- Modify: `apps/docs/sidebars.ts`
- Modify: `scripts/smoke/phase-5-marketplace-release-report.test.mjs`

- [x] **Step 1: Add docs link test coverage**

Extend tests to assert:

- `apps/docs/sidebars.ts` contains `validation/phase-5-marketplace-release-gate`
- `apps/docs/docs/validation/overview.md` links to `/validation/phase-5-marketplace-release-gate`
- the validation guide mentions the command, artifact path, default blocked production rollout, and sensitive evidence boundary

Run:

```bash
node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs
```

Expected: fail until docs are added.

- [x] **Step 2: Add validation guide**

Write Docusaurus page with:

- command: `pnpm smoke:phase5:marketplace-release`
- artifact path: `docs/templates/phase-5-marketplace-release-evidence.md`
- local evidence group descriptions
- production rollout evidence group descriptions
- result states
- operator-owned production boundary
- sensitive evidence prohibition

- [x] **Step 3: Wire sidebar and validation overview**

Add the page to the Validation sidebar and overview hero/cards/coverage list.

- [x] **Step 4: Verify docs**

Run:

```bash
node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs
pnpm --filter @pine-connect/docs build
```

Expected: pass. Existing unrelated Docusaurus warnings may remain, but the build must exit 0.

- [x] **Step 5: Task 3 review gate**

Record spec, code-quality, audit, observability, and security/masking review results.

Task 3 review:

- `node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs` passed with 10/10 tests.
- `pnpm --filter @pine-connect/docs build` completed successfully; existing unrelated Docusaurus warnings remained for `SchemaTabs` export and CSS minifier font size.
- `git diff --check -- apps/docs/docs/validation/phase-5-marketplace-release-gate.md apps/docs/docs/validation/overview.md apps/docs/sidebars.ts scripts/smoke/phase-5-marketplace-release-report.test.mjs` passed with no output.
- Spec compliance: passed.
- Code quality: passed.
- Audit eligibility: not applicable because this is docs/sidebar/test coverage for an offline release-gate guide.
- Observability eligibility: applicable.
- Observability compliance: passed; the guide documents command behavior, statuses, blocked production rollout, and observability routing evidence.
- Security/masking: passed; docs prohibit sensitive evidence and avoid unsafe production guidance.

## Task 4: Roadmap, Tracker, And Final Verification

**Files:**

- Modify: `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-17-slice-52-phase-5-marketplace-release-gate.md`

- [x] **Step 1: Update roadmap and tracker**

Mark Slice 52 implemented after verification evidence exists, and state that Phase 5 production rollout remains operator-owned.

- [x] **Step 2: Run focused verification**

Run:

```bash
node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs
pnpm smoke:phase5:marketplace-release
pnpm --filter @pine-connect/docs build
```

Focused verification results:

- `node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs` passed with 10/10 tests.
- `pnpm smoke:phase5:marketplace-release` exited 0 and wrote `docs/templates/phase-5-marketplace-release-evidence.md`.
- `pnpm --filter @pine-connect/docs build` exited 0. Existing unrelated Docusaurus warnings remained for `SchemaTabs` export and CSS minifier font size.

- [x] **Step 3: Run broad verification**

Run:

```bash
pnpm lint
pnpm typecheck
pnpm test
git diff --check
rg -n "token|refresh_token|authorization code|password|secret|payment credential|card number|raw payload|provider response body|raw prompt|raw tool" docs/templates/phase-5-marketplace-release-evidence.md apps/docs/docs/validation/phase-5-marketplace-release-gate.md docs/superpowers/specs/2026-05-17-slice-52-phase-5-marketplace-release-gate-design.md docs/superpowers/plans/2026-05-17-slice-52-phase-5-marketplace-release-gate.md
```

Expected: command exits 0, and sensitive scan returns only boundary/prohibition language.

Broad verification results:

- `pnpm lint` exited 0.
- `pnpm typecheck` exited 0.
- `pnpm test` exited 0. Smoke tests passed 155/155; workspace package tests passed with existing DB integration skips unchanged.
- `git diff --check` exited 0.
- Sensitive scan exited 0 and matched only boundary/prohibition language plus the documented scan command; no secret values were present.

- [x] **Step 4: Final review**

Check:

- all Slice 52 design requirements are represented
- local release evidence is source-derived and deterministic
- production rollout evidence is blocked by default
- unsafe evidence is rejected without echoing unsafe values
- docs and sidebar expose the release gate
- no hardcoded environment-changing runtime values were added

Final review results:

- Spec compliance: passed; the implementation covers all Slice 52 design requirements.
- Code quality: passed; the report is deterministic, tested, and exposed through a package script.
- Audit eligibility: not applicable because this is an offline release-gate evidence generator and docs update.
- Observability eligibility: applicable.
- Observability compliance: passed; the artifact reports local evidence, command status, production rollout status, and operator-owned rollout blockers.
- Security/masking: passed; unsafe evidence is rejected before render/write and error formatting avoids echoing unsafe values.
- Environment/config review: passed; production rollout inputs are config/env supplied, and no hardcoded environment-changing runtime values were added.

- [x] **Step 5: Commit and merge locally**

Commit message:

```bash
feat: add phase 5 marketplace release gate
```

Merge the worktree branch to local `main`, clean the worktree, and leave unrelated main-worktree changes untouched.

Merge result:

- Feature commit: `735c5ab feat: add phase 5 marketplace release gate`
- Local main merge commit: `a6bd281 Merge slice 52 phase 5 marketplace release gate`
