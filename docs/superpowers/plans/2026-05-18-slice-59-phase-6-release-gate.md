# Slice 59 Phase 6 Release Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a deterministic Phase 6 release gate that packages sanitized UI, docs, API reference,
accessibility, route-render, visual QA, link-check, no-secret, and release-note evidence before
Phase 6 can ship.

**Architecture:** Implement one Node ESM smoke report under `scripts/smoke` with `node:test`
coverage, a package script, a generated sanitized Markdown artifact, a tracked visual checklist, and
release notes. The report derives pass/block status from committed files and optional sanitized
manual evidence; it never requires production services and treats local browser/route checks as
optional evidence when services are available.

**Tech Stack:** Node.js ESM, built-in `node:test`, package scripts, Markdown evidence artifacts,
Markdoc/Next.js docs build checks from Slice 57, Scalar/OpenAPI checks from Slice 58, existing Phase
6 smoke scripts, repository link/no-secret scans.

---

## Reference Documents

- `docs/engineering/agent-development-process.md`
- `docs/superpowers/specs/2026-05-18-slice-59-phase-6-release-gate-design.md`
- `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`
- `docs/design/phase-6-visual-qa-checklist.md`
- `docs/design/mcp-nexus-interface-design-system.md`
- `scripts/smoke/phase-5-marketplace-release-report.mjs`
- `scripts/smoke/phase-5-marketplace-release-report.test.mjs`
- `docs/templates/phase-5-marketplace-release-evidence.md`

## Implementation Ownership

Implementation agents for this plan should request write ownership for these files before coding:

- Create: `scripts/smoke/phase-6-release-gate-report.mjs`
- Create: `scripts/smoke/phase-6-release-gate-report.test.mjs`
- Modify: `package.json`
- Create: `docs/templates/phase-6-release-gate-evidence.md`
- Create: `docs/design/phase-6-release-gate-visual-checklist.md`
- Create: `docs/release-notes/phase-6-ui-docs-modernization.md`
- Modify: `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-18-slice-59-phase-6-release-gate.md`

Do not modify production service code unless a later implementation owner explicitly broadens the
slice. Do not start production services.

## Required Per-Task Subagent Workflow

Every implementation task below must be executed by a fresh subagent when using
`superpowers:subagent-driven-development`. The coordinator must review the subagent result before
starting the next task.

At the end of every task, record these review lines in this plan:

```text
Spec compliance: pass/fail
Audit eligibility: not applicable because Slice 59 is an offline release-gate/docs artifact
Observability eligibility: applicable
Observability compliance: pass/fail
Security/masking: pass/fail
Code quality: pass/fail
```

Security/masking review must explicitly confirm that generated evidence and optional JSON inputs do
not include tokens, cookies, auth codes, provider payloads, endpoint auth refs, DB/Redis URLs,
provider endpoint URLs, raw prompts, raw tool-call arguments, or real customer/tenant/account
identifiers.

## Task 1: Release Report Contract And Tests

**Files:**

- Create: `scripts/smoke/phase-6-release-gate-report.test.mjs`
- Create: `scripts/smoke/phase-6-release-gate-report.mjs`

- [ ] **Step 1: Subagent setup**

Dispatch a fresh implementation subagent with only Task 1 context. Require test-first work and the
per-task review gate above.

- [ ] **Step 2: Write failing contract tests**

Create `scripts/smoke/phase-6-release-gate-report.test.mjs` covering:

- required evidence IDs exactly match:
  - `phase6_design_system_contract`
  - `product_shell_auth_profile_contract`
  - `customer_surface_route_rendering`
  - `admin_surface_route_rendering`
  - `docs_markdoc_build`
  - `scalar_openapi_reference_render`
  - `docs_redirects_and_links`
  - `visual_checklist_artifact`
  - `accessibility_evidence`
  - `dark_mobile_visual_qa`
  - `no_secret_scan`
  - `release_notes`
  - `command_evidence`
- default output path is `docs/templates/phase-6-release-gate-evidence.md`
- default generated timestamp is `2026-05-18T00:00:00.000Z`
- a fully supplied sanitized evidence set produces `phase6ReleaseStatus === 'pass'`
- missing required evidence produces `phase6ReleaseStatus === 'blocked'`
- unexpected evidence IDs produce `phase6ReleaseStatus === 'blocked'`
- pending Markdoc evidence blocks the release
- pending Scalar/OpenAPI evidence blocks the release
- unsafe keys and values throw the generic safe error
- unsafe values are not echoed in thrown messages
- rendered Markdown contains the expected tables and boundary language

Run:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
```

Expected: fail because the report module does not exist yet.

- [ ] **Step 3: Implement minimal report module exports**

Create `scripts/smoke/phase-6-release-gate-report.mjs` with these exports:

- `requiredPhase6ReleaseEvidenceIds`
- `defaultPhase6ReleaseOutputPath`
- `defaultPhase6ReleaseGeneratedAt`
- `safePhase6ReleaseErrorMessage`
- `defaultPhase6CommandChecks`
- `buildPhase6ReleaseGateReport`
- `assertNoSensitivePhase6ReleaseEvidence`
- `formatSafePhase6ReleaseError`
- `runPhase6ReleaseGateReport`

The implementation should mirror the Phase 5 report structure while using Slice 59 names and
evidence groups. Use small pure helpers for normalization, status resolution, sensitive scanning,
Markdown rendering, optional JSON parsing, and source-derived evidence.

- [ ] **Step 4: Implement sensitive evidence rejection**

Reject sensitive-looking keys and values recursively before rendering or writing. Include key/value
coverage for:

- token, access token, refresh token, provider token
- auth code, authorization code, callback state, authorization header
- cookie, session, password, API key, client secret, private key
- credential reference, endpoint auth reference, endpoint URL
- database URL, Redis URL
- provider payload, provider response body, raw prompt, raw tool-call arguments
- user ID, customer ID, tenant ID, account ID, organization ID
- payment credential, card number
- bearer/basic authorization values
- database or Redis connection URLs
- query-string URLs
- credential assignments such as `client_secret=`, `access_token=`, `refresh_token=`,
  `password=`, `api_key=`, `session=`, `state=`, and `code=`
- public/private key prefixes and card-like digit sequences

- [ ] **Step 5: Verify Task 1 tests**

Run:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
git diff --check -- scripts/smoke/phase-6-release-gate-report.mjs scripts/smoke/phase-6-release-gate-report.test.mjs
```

Expected: tests pass and `git diff --check` has no output.

- [ ] **Step 6: Task 1 review gate**

Record:

```text
Spec compliance:
Audit eligibility: not applicable because Slice 59 is an offline release-gate/docs artifact
Observability eligibility: applicable
Observability compliance:
Security/masking:
Code quality:
```

## Task 2: Source-Derived Evidence And Package Script

**Files:**

- Modify: `scripts/smoke/phase-6-release-gate-report.mjs`
- Modify: `scripts/smoke/phase-6-release-gate-report.test.mjs`
- Modify: `package.json`
- Create: `docs/templates/phase-6-release-gate-evidence.md`

- [ ] **Step 1: Subagent setup**

Dispatch a fresh implementation subagent with Task 2 context and the Task 1 module as the existing
baseline.

- [ ] **Step 2: Add package script test**

Extend tests to assert:

```js
packageJson.scripts['smoke:phase6:release-gate'] ===
  'node scripts/smoke/phase-6-release-gate-report.mjs';
```

Run:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
```

Expected: fail until `package.json` is updated.

- [ ] **Step 3: Add package script**

Add this script to root `package.json`:

```json
"smoke:phase6:release-gate": "node scripts/smoke/phase-6-release-gate-report.mjs"
```

- [ ] **Step 4: Add source-derived evidence manifest**

In `phase-6-release-gate-report.mjs`, add a manifest that checks committed source paths and safe
markers for these groups:

- `phase6_design_system_contract`: `scripts/smoke/phase-6-design-system-contract.test.mjs`,
  `docs/design/mcp-nexus-interface-design-system.md`, `apps/web/src/styles/mcp-nexus-tokens.css`,
  `apps/web/src/styles/mcp-nexus-primitives.css`
- `product_shell_auth_profile_contract`: `scripts/smoke/phase-6-shell-auth-theme-contract.test.mjs`,
  Slice 54 profile/shell files, auth context files, and Keycloak handoff documentation from the
  current worktree
- `customer_surface_route_rendering`: Slice 55 customer routes and component files
- `admin_surface_route_rendering`: Slice 56 admin routes and component files
- `docs_markdoc_build`: Slice 57 Markdoc docs package files and build script
- `scalar_openapi_reference_render`: Slice 58 Scalar route/component files and OpenAPI artifact
- `docs_redirects_and_links`: Slice 57 redirect map, Markdoc content, and docs shell files
- `visual_checklist_artifact`: `docs/design/phase-6-release-gate-visual-checklist.md`
- `accessibility_evidence`: accessibility test/evidence files introduced by Slices 53-58 or manual
  sanitized evidence when browser automation is unavailable
- `dark_mobile_visual_qa`: visual checklist plus optional sanitized visual evidence
- `no_secret_scan`: the generated evidence artifact, visual checklist, release notes, Markdoc docs,
  and OpenAPI/Scalar artifact
- `release_notes`: `docs/release-notes/phase-6-ui-docs-modernization.md`
- `command_evidence`: required focused/broad command evidence

When a source path is not present because an earlier Phase 6 slice has not landed in the execution
worktree, keep the group `blocked` with a sanitized missing-slice message.

- [ ] **Step 5: Implement optional sanitized evidence inputs**

Support these environment variables:

- `PHASE6_RELEASE_GATE_GENERATED_AT`
- `PHASE6_RELEASE_GATE_MANUAL_EVIDENCE_JSON`
- `PHASE6_RELEASE_GATE_ROUTE_EVIDENCE_JSON`
- `PHASE6_RELEASE_GATE_ACCESSIBILITY_EVIDENCE_JSON`
- `PHASE6_RELEASE_GATE_VISUAL_EVIDENCE_JSON`

Each JSON variable must be parsed, normalized, restricted to known evidence IDs, sensitive-scanned,
and merged without allowing unknown IDs to satisfy required evidence.

- [ ] **Step 6: Generate default artifact**

Run:

```bash
pnpm smoke:phase6:release-gate
```

Expected: writes `docs/templates/phase-6-release-gate-evidence.md`. If Slices 57/58/visual evidence
are not present yet, the command may exit non-zero with `blocked`, but the artifact must still be
written with sanitized blocked evidence.

- [ ] **Step 7: Verify Task 2**

Run:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
git diff --check -- package.json scripts/smoke/phase-6-release-gate-report.mjs scripts/smoke/phase-6-release-gate-report.test.mjs docs/templates/phase-6-release-gate-evidence.md
```

Expected: tests pass and `git diff --check` has no output.

- [ ] **Step 8: Task 2 review gate**

Record the required spec, audit, observability, security/masking, and code-quality results.

## Task 3: Visual Checklist Artifact

**Files:**

- Create: `docs/design/phase-6-release-gate-visual-checklist.md`
- Modify: `scripts/smoke/phase-6-release-gate-report.test.mjs`
- Modify: `scripts/smoke/phase-6-release-gate-report.mjs`

- [ ] **Step 1: Subagent setup**

Dispatch a fresh implementation subagent with Task 3 context.

- [ ] **Step 2: Add checklist tests**

Extend report tests to assert the checklist contains:

- required viewport labels: `320px`, `375px`, `430px`, `600px`, `900px`, `1200px`
- light and dark theme sections
- customer route patterns from `docs/design/phase-6-visual-qa-checklist.md`
- admin, profile/account, auth handoff, docs, SDK, redirect, Scalar/API reference, and mobile
  agent-entry sections
- checkbox syntax for every route/theme row
- sensitive evidence prohibition language

Run:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
```

Expected: fail until the checklist is created.

- [ ] **Step 3: Create checklist**

Create a production checklist that extends `docs/design/phase-6-visual-qa-checklist.md`. Include
checkbox tables for:

- customer flows
- admin flows
- profile/account
- auth context and Keycloak handoff
- docs home and SDK pages
- redirected legacy docs URLs
- Scalar API reference
- mobile agent-entry connector approval
- light theme
- dark theme
- hover/focus states
- required viewports
- accessibility notes
- no-secret screenshot/evidence rules

Use sanitized placeholder artifact references such as `phase6/customer-connectors-375-dark.png`
only when naming screenshot slots. Do not include real screenshots or real user/provider values.

- [ ] **Step 4: Wire checklist into report**

Update the report source-derived evidence so `visual_checklist_artifact` passes only when the
checklist exists and contains all required route/theme/viewport markers.

- [ ] **Step 5: Verify Task 3**

Run:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
pnpm smoke:phase6:release-gate
git diff --check -- docs/design/phase-6-release-gate-visual-checklist.md scripts/smoke/phase-6-release-gate-report.mjs scripts/smoke/phase-6-release-gate-report.test.mjs docs/templates/phase-6-release-gate-evidence.md
```

Expected: tests pass. The smoke command may remain blocked until all release evidence groups exist,
but generated output must be sanitized.

- [ ] **Step 6: Task 3 review gate**

Record the required spec, audit, observability, security/masking, and code-quality results.

## Task 4: Docs, Markdoc, Scalar, Link, And Route Checks

**Files:**

- Modify: `scripts/smoke/phase-6-release-gate-report.mjs`
- Modify: `scripts/smoke/phase-6-release-gate-report.test.mjs`
- Modify: `docs/templates/phase-6-release-gate-evidence.md`

- [ ] **Step 1: Subagent setup**

Dispatch a fresh implementation subagent with Task 4 context.

- [ ] **Step 2: Add tests for docs/API readiness**

Add tests that prove:

- Markdoc evidence is `blocked` if the expected Slice 57 build script or Markdoc entry files are
  absent
- Markdoc evidence can pass when supplied with safe source markers and command evidence
- Scalar evidence is `blocked` if the expected Slice 58 render/check script or Scalar route files
  are absent
- Scalar evidence can pass when supplied with safe source markers and command evidence
- docs redirect/link evidence blocks missing redirect maps or missing internal links
- route render evidence accepts sanitized optional JSON and rejects raw URLs with query strings
- services-down route evidence is represented as `blocked` or `pending`, not a test failure that
  requires production services

Run:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
```

Expected: fail until the checks are implemented.

- [ ] **Step 3: Implement Markdoc and docs build detection**

Detect the actual Slice 57 build command from package scripts. Preferred accepted commands:

- `pnpm build:docs`
- a Slice 57-specific Markdoc build script if one exists after Slice 57 lands

Pass `docs_markdoc_build` only when:

- Markdoc package/config/source files exist
- the command evidence indicates a sanitized successful build
- no unsafe evidence appears in docs examples

Block with a sanitized message when Markdoc files or command evidence are absent.

- [ ] **Step 4: Implement Scalar/OpenAPI render detection**

Pass `scalar_openapi_reference_render` only when:

- the generated OpenAPI artifact exists
- Scalar route/component/config files exist after Slice 58 lands
- command evidence indicates a sanitized successful render/check
- unsafe "try it" behavior is disabled or explicitly gated by Slice 58 evidence

Block with a sanitized message when Scalar files or command evidence are absent.

- [ ] **Step 5: Implement route render evidence checks**

Use route patterns, not production URLs. Required route groups:

- customer: `/connectors`, `/connected`, `/permissions`,
  `/connectors/<provider>/<mcp>`, `/connectors/<provider>/<mcp>/connect`,
  `/connectors/<provider>/<mcp>/permissions`
- admin: Slice 56 admin overview, organizations, connectors, policies, audit, and settings routes
- profile/account: Slice 54 account/profile route
- auth handoff: Slice 54 auth-context route and Keycloak handoff notes
- docs: docs home, SDK page, redirected legacy docs path, Scalar API reference path
- mobile agent-entry: connector approval route in mobile viewport evidence

Do not start production services. If a local dev server is already running, optional evidence may
record status class, viewport, theme, and sanitized screenshot filename. If no server is running,
the report should block the route-render group with instructions for sanitized manual evidence.

- [ ] **Step 6: Implement deterministic link checks**

Add repository-file link checks for Markdoc/Markdown docs content and redirect maps. The check
should fail safely for:

- missing replacement for old Docusaurus validation/API/docs URLs
- missing docs link target
- unsafe docs URL with query-string credential patterns
- missing release-gate links to evidence artifact and release notes

- [ ] **Step 7: Verify Task 4**

Run:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
pnpm smoke:phase6:release-gate
git diff --check -- scripts/smoke/phase-6-release-gate-report.mjs scripts/smoke/phase-6-release-gate-report.test.mjs docs/templates/phase-6-release-gate-evidence.md
```

Expected: tests pass. The smoke command may be `blocked` until Slice 57/58 command evidence exists,
but it must write sanitized evidence.

- [ ] **Step 8: Task 4 review gate**

Record the required spec, audit, observability, security/masking, and code-quality results.

## Task 5: Accessibility, Dark/Mobile QA, And No-Secret Scan Evidence

**Files:**

- Modify: `scripts/smoke/phase-6-release-gate-report.mjs`
- Modify: `scripts/smoke/phase-6-release-gate-report.test.mjs`
- Modify: `docs/templates/phase-6-release-gate-evidence.md`

- [ ] **Step 1: Subagent setup**

Dispatch a fresh implementation subagent with Task 5 context.

- [ ] **Step 2: Add accessibility and QA tests**

Extend tests to assert:

- accessibility evidence requires keyboard navigation, focus visibility, accessible names, contrast,
  mobile touch targets, and no hover-only mobile disclosure
- dark/mobile evidence requires dark-mode hover rows, icon alignment, chip/dot centering, code/API
  panels, dropdowns, drawers, and no horizontal scroll
- no-secret scan includes the generated evidence artifact, visual checklist, release notes, Markdoc
  content, Scalar/OpenAPI artifact, and screenshot manifest/file names
- unsafe screenshot filenames or evidence notes are rejected
- safe manual accessibility/dark/mobile JSON can satisfy blocked groups

Run:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
```

Expected: fail until evidence checks are implemented.

- [ ] **Step 3: Implement accessibility evidence validation**

Require either source-derived accessibility checks or sanitized manual evidence for:

- keyboard navigation
- visible focus rings
- icon-only accessible names
- contrast
- mobile touch targets
- no hover-only disclosure on mobile

Manual evidence must use only safe surface names, viewport labels, theme labels, and sanitized
artifact names.

- [ ] **Step 4: Implement dark/mobile QA validation**

Require evidence for:

- dark row hover behavior
- centered icons, chip dots, status indicators, and avatars
- readable code/API panels in dark mode
- dropdown/drawer focus and clipping checks
- no horizontal scroll at all required viewport widths
- mobile customer authorization primary actions
- mobile docs/API reference usability

- [ ] **Step 5: Implement no-secret scan command evidence**

Add a deterministic scan over the files named in the design spec. The scan may use internal Node
logic instead of shelling out to `rg`, but it must reject sensitive keys/values before writing
evidence. The report should document scan scope in a sanitized table.

- [ ] **Step 6: Verify Task 5**

Run:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
pnpm smoke:phase6:release-gate
git diff --check -- scripts/smoke/phase-6-release-gate-report.mjs scripts/smoke/phase-6-release-gate-report.test.mjs docs/templates/phase-6-release-gate-evidence.md
```

Expected: tests pass. Generated evidence is sanitized.

- [ ] **Step 7: Task 5 review gate**

Record the required spec, audit, observability, security/masking, and code-quality results.

## Task 6: Release Notes

**Files:**

- Create: `docs/release-notes/phase-6-ui-docs-modernization.md`
- Modify: `scripts/smoke/phase-6-release-gate-report.test.mjs`
- Modify: `scripts/smoke/phase-6-release-gate-report.mjs`
- Modify: `docs/templates/phase-6-release-gate-evidence.md`

- [ ] **Step 1: Subagent setup**

Dispatch a fresh implementation subagent with Task 6 context.

- [ ] **Step 2: Add release-note tests**

Extend tests to assert release notes mention:

- MCP Nexus UI refresh scope
- Markdoc-authored docs replacing Docusaurus
- new docs URL structure and redirects
- Scalar-backed API reference
- unchanged backend authorization, RBAC, audit, masking, provider review, high-risk confirmation,
  and Keycloak credential ownership
- operator-owned production rollout for hosting, DNS, cache, and domain promotion
- no unsafe endpoint, token, cookie, auth code, provider payload, DB/Redis, customer, tenant, or
  account identifier content

Run:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
```

Expected: fail until release notes are created.

- [ ] **Step 3: Write release notes**

Create `docs/release-notes/phase-6-ui-docs-modernization.md` with concise sections:

- `Summary`
- `What changed`
- `Docs migration`
- `API reference`
- `Redirects`
- `Security boundaries unchanged`
- `Operator rollout`
- `Validation evidence`

Use only safe example route patterns and sanitized artifact names.

- [ ] **Step 4: Wire release notes into report**

Update `release_notes` evidence to pass only when the release-note file exists and contains all
required sections and markers.

- [ ] **Step 5: Verify Task 6**

Run:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
pnpm smoke:phase6:release-gate
git diff --check -- docs/release-notes/phase-6-ui-docs-modernization.md scripts/smoke/phase-6-release-gate-report.mjs scripts/smoke/phase-6-release-gate-report.test.mjs docs/templates/phase-6-release-gate-evidence.md
```

Expected: tests pass. Generated evidence is sanitized.

- [ ] **Step 6: Task 6 review gate**

Record the required spec, audit, observability, security/masking, and code-quality results.

## Task 7: Roadmap, Tracker, And Final Verification

**Files:**

- Modify: `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-18-slice-59-phase-6-release-gate.md`
- Modify: `docs/templates/phase-6-release-gate-evidence.md`

- [ ] **Step 1: Subagent setup**

Dispatch a fresh implementation subagent with Task 7 context.

- [ ] **Step 2: Update roadmap and tracker**

After evidence exists, update the Phase 6 roadmap and phase tracker to state:

- Slice 59 release gate implemented
- Phase 6 release remains blocked unless the generated evidence status is `pass`
- production rollout of docs hosting, DNS, cache, and domain promotion remains operator-owned
- local route/browser evidence may be manual/sanitized if local services are unavailable

- [ ] **Step 3: Run focused verification**

Run:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
pnpm smoke:phase6:release-gate
pnpm smoke:phase6:design-system
pnpm smoke:phase6:shell-auth-theme
```

Expected:

- report tests pass
- release-gate command writes `docs/templates/phase-6-release-gate-evidence.md`
- design-system smoke passes
- shell/auth-theme smoke passes
- if release-gate status is blocked because Markdoc, Scalar, route, accessibility, or visual
  evidence is intentionally absent, document that exact sanitized blocker in the plan before final
  completion

- [ ] **Step 4: Run docs/API verification when scripts exist**

Run the applicable commands:

```bash
pnpm build:docs
pnpm docs:openapi
```

Expected:

- commands pass when the corresponding Slice 57/58 scripts and dependencies are present
- if a command is unavailable because Slice 57/58 did not land in the execution worktree, record the
  missing script as a release blocker with sanitized evidence

- [ ] **Step 5: Run broad verification**

Run:

```bash
pnpm lint
pnpm typecheck
pnpm test
git diff --check
```

Expected: all commands pass. If a command cannot run, record the exact command, reason, nearest
practical substitute, and residual risk.

- [ ] **Step 6: Run explicit no-secret scan**

Run a final scan equivalent to:

```bash
rg -n "bearer |basic |access_token|refresh_token|provider_token|authorization code|auth code|callback state|client_secret|api_key|password|cookie|session=|postgres://|postgresql://|redis://|rediss://|provider payload|provider response body|raw prompt|raw tool|endpoint auth|database url|redis url|card number|payment credential" docs/templates/phase-6-release-gate-evidence.md docs/design/phase-6-release-gate-visual-checklist.md docs/release-notes/phase-6-ui-docs-modernization.md scripts/smoke/phase-6-release-gate-report.mjs scripts/smoke/phase-6-release-gate-report.test.mjs
```

Expected: matches only prohibition/boundary/test-pattern language, never real sensitive values.

- [ ] **Step 7: Final review**

Check and record:

- all design spec requirements are represented in tests or artifacts
- no production services are required
- local route/browser checks are optional/manual when services are down
- Markdoc and Scalar are pass only with evidence and blocked when missing
- link checks and no-secret scans are represented
- accessibility, dark mode, and mobile QA evidence are represented
- release notes are present and safe
- audit eligibility and observability eligibility are reported
- code quality review finds no oversized or unrelated changes

- [ ] **Step 8: Commit**

Commit only Slice 59 files with a focused message:

```bash
git add package.json scripts/smoke/phase-6-release-gate-report.mjs scripts/smoke/phase-6-release-gate-report.test.mjs docs/templates/phase-6-release-gate-evidence.md docs/design/phase-6-release-gate-visual-checklist.md docs/release-notes/phase-6-ui-docs-modernization.md docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md docs/superpowers/plans/2026-05-18-slice-59-phase-6-release-gate.md
git commit -m "test: add phase 6 release gate evidence"
```

- [ ] **Step 9: Task 7 review gate**

Record the required spec, audit, observability, security/masking, and code-quality results.

## Slice 59 Implementation Review Notes

Implementation status: DONE_WITH_CONCERNS. The release-gate command, report module, node:test
coverage, package script, evidence artifact, visual checklist, release notes, roadmap update, and
phase tracker update are implemented in the Slice 59 worktree.

Current generated evidence status: `blocked`. The generated artifact is
`docs/templates/phase-6-release-gate-evidence.md`.

Sanitized blockers recorded by the gate:

- Slice 57 Markdoc source artifacts and Markdoc build evidence are not present in this execution
  worktree.
- Slice 58 Scalar source artifacts and Scalar render evidence are not present in this execution
  worktree.
- Docs redirect/link evidence is blocked until the Markdoc docs platform redirect mechanism is
  present.
- No-secret scan remains blocked for generated OpenAPI/manual docs content until sanitized operator
  review evidence is attached.
- Required command evidence is pending until final verification commands are recorded as sanitized
  evidence or supplied through the optional JSON inputs.

Verification recorded during implementation:

- `node --test scripts/smoke/phase-6-release-gate-report.test.mjs`: pass.
- `pnpm smoke:phase6:release-gate`: blocked as designed; artifact written.
- `pnpm smoke:phase6:design-system`: pass.
- `pnpm smoke:phase6:shell-auth-theme`: pass.
- `pnpm build:docs`: pass after dependencies were installed from the lockfile.
- `pnpm docs:openapi`: pass when rerun sequentially; the first concurrent run collided with the
  docs build OpenAPI generator.
- `pnpm typecheck`: pass.
- `pnpm lint`: fail in pre-existing `packages/permissions` type-aware ESLint errors outside Slice
  59 ownership.
- `pnpm test`: fail in `apps/api/src/__tests__/health-route.test.ts` because local Postgres on
  port 5432 was unavailable; no service was started for this slice.
- `git diff --check`: pass.
- explicit no-secret scan: pass with matches limited to prohibition text and test/pattern fixtures,
  not real sensitive values.

Task review gate:

```text
Spec compliance: pass
Audit eligibility: not applicable because Slice 59 is an offline release-gate/docs artifact
Audit compliance: not applicable
Observability eligibility: applicable
Observability compliance: pass
Security/masking: pass
Code quality: pass
```

Security/masking review: generated evidence and optional JSON inputs are recursively scanned before
rendering. The report emits only sanitized blocker summaries and never echoes tokens, cookies, auth
codes, provider payloads, endpoint auth refs, DB/Redis URLs, provider endpoint URLs, raw prompts, raw
tool-call arguments, or real customer/tenant/account identifiers.

## Completion Report Template

Use this exact structure in the final implementation report:

```text
Files changed:
- ...

Behavior implemented:
- ...

Verification:
- node --test scripts/smoke/phase-6-release-gate-report.test.mjs: pass/fail
- pnpm smoke:phase6:release-gate: pass/blocked/fail
- pnpm smoke:phase6:design-system: pass/fail
- pnpm smoke:phase6:shell-auth-theme: pass/fail
- pnpm build:docs: pass/blocked/not run with reason
- pnpm docs:openapi: pass/blocked/not run with reason
- pnpm lint: pass/fail
- pnpm typecheck: pass/fail
- pnpm test: pass/fail
- git diff --check: pass/fail
- no-secret scan: pass/fail

Audit eligibility: not applicable because Slice 59 is an offline release-gate/docs artifact
Audit compliance: not applicable
Observability eligibility: applicable
Observability compliance: pass/fail
Security/masking: pass/fail
Working tree: clean/dirty with explanation
Residual risk:
- ...
```
