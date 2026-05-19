# Slice 65 Phase 7 Visual QA Release Closeout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Phase 7 release evidence explicitly capture sanitized manual visual QA and accessibility results without allowing screenshots, callback URLs, secrets, or raw provider payloads into the repository.

**Status:** Implemented locally in `codex/slice-65-phase-7-visual-release`.

**Architecture:** Keep the existing source-level Phase 7 smoke gate intact, then add optional operator-supplied JSON evidence inputs that render deterministic manual QA status into `docs/templates/phase-7-experience-release-evidence.md`. The default smoke command remains useful in CI without browser evidence, while `PHASE7_REQUIRE_MANUAL_EVIDENCE=true` becomes the strict release-closeout mode.

**Tech Stack:** Node.js smoke script, `node:test`, Markdown release template generation, existing Phase 7 roadmap, no-secrets scanning, and `docs/engineering/agent-development-process.md`.

---

## Process Requirements

- Follow `docs/engineering/agent-development-process.md`.
- Use TDD for the behavior change: write failing tests before changing `scripts/smoke/phase-7-experience-release-report.mjs`.
- Keep operator visual evidence sanitized text-only. Do not commit screenshots, browser storage, callback URLs, authorization headers, cookies, tokens, raw provider payloads, or unmasked PII.
- Audit eligibility: not applicable unless this slice changes runtime auth, permissions, audit, routing, or dashboard mutation behavior. This slice should only change local release evidence tooling.
- Observability eligibility: not applicable unless this slice changes runtime request handling. This slice should only change local release evidence tooling.

## Files

- Modify: `scripts/smoke/phase-7-experience-release-report.test.mjs`
  - Add red tests for manual visual QA evidence, strict release mode, accessibility checklist rendering, no-secrets rejection, and source-gate immutability.
- Modify: `scripts/smoke/phase-7-experience-release-report.mjs`
  - Parse optional visual/accessibility JSON evidence, validate known routes/check IDs, reject secret-looking values, render status into the markdown template, and support `PHASE7_REQUIRE_MANUAL_EVIDENCE=true`.
- Modify: `docs/templates/phase-7-experience-release-evidence.md`
  - Regenerate deterministic evidence after the script changes.
- Modify: `docs/superpowers/plans/2026-05-18-phase-7-product-experience-release-hardening-roadmap.md`
  - Add Slice 65 status and clarify that strict manual evidence mode closes the local Phase 7 release gate.
- Create: `docs/superpowers/plans/2026-05-19-slice-65-phase-7-visual-qa-release-closeout.md`
  - This implementation plan.

## Evidence Contract

Manual visual evidence input:

```json
[
  {
    "surface": "Customer connectors",
    "route": "/connectors",
    "desktop": "pass",
    "mobile": "pass",
    "evidence": "Sanitized browser review passed for desktop and mobile; no duplicate route navigation, no secrets, no callback query strings."
  }
]
```

Accessibility evidence input:

```json
[
  {
    "id": "keyboard_focus",
    "status": "pass",
    "evidence": "Keyboard focus is visible on navigation, buttons, menus, forms, and cards."
  }
]
```

Allowed statuses are `pass`, `pending`, and `blocked`. Unknown routes/check IDs and secret-looking values must block the report.

## Tasks

### Task 1: Add failing tests for manual evidence parsing

**Files:**
- Modify: `scripts/smoke/phase-7-experience-release-report.test.mjs`

- [ ] **Step 1: Add test data helpers**

Add helper arrays for all manual visual routes and accessibility check IDs used by the generated template:

```js
const completeVisualEvidence = [
  { surface: 'Customer connectors', route: '/connectors', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized desktop and mobile review passed.' },
  { surface: 'Customer account', route: '/account', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized account review passed.' },
  { surface: 'Customer permissions', route: '/permissions', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized permissions review passed.' },
  { surface: 'Authorization context', route: '/auth/pine-connect', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized auth context review passed.' },
  { surface: 'Admin overview', route: '/admin', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized admin overview review passed.' },
  { surface: 'Admin registry', route: '/admin/providers', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized admin registry review passed.' },
  { surface: 'Admin audit', route: '/admin/audit', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized admin audit review passed.' },
  { surface: 'Admin safety', route: '/admin/security', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized admin safety review passed.' },
  { surface: 'Developer overview', route: '/developer', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized developer overview review passed.' },
  { surface: 'Developer submissions', route: '/developer/submissions', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized developer submissions review passed.' },
  { surface: 'Developer account', route: '/developer/account', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized developer account review passed.' },
  { surface: 'Docs overview', route: '/docs', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized docs overview review passed.' },
  { surface: 'API reference', route: '/api-reference', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized API reference review passed.' },
  { surface: 'SDK docs', route: '/sdks', desktop: 'pass', mobile: 'pass', evidence: 'Sanitized SDK docs review passed.' },
];

const completeAccessibilityEvidence = [
  { id: 'keyboard_focus', status: 'pass', evidence: 'Keyboard focus is visible.' },
  { id: 'landmarks_labels', status: 'pass', evidence: 'Landmarks and labels are clear.' },
  { id: 'mobile_navigation', status: 'pass', evidence: 'Mobile navigation exposes primary tasks.' },
  { id: 'contrast', status: 'pass', evidence: 'Text and controls are readable in light and dark themes.' },
  { id: 'actionable_states', status: 'pass', evidence: 'Denied, empty, loading, and error states have next actions.' },
];
```

- [ ] **Step 2: Add red test for complete sanitized evidence**

Add a test that calls `buildPhase7ExperienceReleaseReport` with the helper arrays as JSON strings and asserts:

```js
assert.equal(report.status, 'pass');
assert.equal(report.manualVisualQaStatus, 'pass');
assert.equal(report.accessibilityQaStatus, 'pass');
assert.equal(report.strictReleaseGateStatus, 'pass');
assert.match(report.markdown, /Manual visual QA status: pass/u);
assert.match(report.markdown, /Accessibility QA status: pass/u);
assert.match(report.markdown, /\| Customer connectors \| \/connectors \| pass \| pass \| Sanitized desktop and mobile review passed\. \|/u);
assert.match(report.markdown, /- \[x\] Keyboard focus is visible on navigation, buttons, menus, forms, and cards\./u);
```

- [ ] **Step 3: Add red test for strict release mode**

Add a test that passes `requireManualEvidence: true` without manual evidence and asserts:

```js
assert.equal(report.status, 'pass');
assert.equal(report.manualVisualQaStatus, 'pending');
assert.equal(report.accessibilityQaStatus, 'pending');
assert.equal(report.strictReleaseGateStatus, 'blocked');
assert.deepEqual(report.failedStrictCheckIds, ['manual_visual_qa', 'accessibility_qa']);
```

- [ ] **Step 4: Add red test for secret rejection**

Add a test that includes evidence text with a localhost OAuth callback URL containing query
parameters. Keep the actual value inside the test fixture only; do not paste callback URLs into
docs or release evidence. Assert:

```js
assert.equal(report.manualVisualQaStatus, 'blocked');
assert.equal(report.strictReleaseGateStatus, 'blocked');
assert.match(report.markdown, /contains a sensitive-looking value/u);
```

- [ ] **Step 5: Run focused tests and confirm red**

Run:

```bash
node --test scripts/smoke/phase-7-experience-release-report.test.mjs
```

Expected: FAIL because the report does not yet parse or render manual evidence.

### Task 2: Implement sanitized evidence parsing and rendering

**Files:**
- Modify: `scripts/smoke/phase-7-experience-release-report.mjs`

- [ ] **Step 1: Add route and accessibility definitions**

Create constant arrays for the manual visual QA rows and accessibility checks so tests and renderer use a single source of truth inside the smoke script:

```js
const manualVisualQaRows = [
  { surface: 'Customer connectors', route: '/connectors', expectedEvidence: 'Left navigation owns route links; top navigation has only global actions; hero, buttons, cards, and hover states match MCP Nexus.' },
  // include every existing template row with the same surface, route, and expected evidence text
];

const accessibilityQaChecks = [
  { id: 'keyboard_focus', label: 'Keyboard focus is visible on navigation, buttons, menus, forms, and cards.' },
  { id: 'landmarks_labels', label: 'Side navigation and main content expose clear landmarks and labels.' },
  { id: 'mobile_navigation', label: 'Mobile navigation exposes the same primary tasks without duplicate desktop route lists.' },
  { id: 'contrast', label: 'Text, icon, chip, and button contrast is readable in dark and light themes.' },
  { id: 'actionable_states', label: 'Access denied, sign-in-required, empty, loading, and error states have clear next actions.' },
];
```

- [ ] **Step 2: Add evidence parser helpers**

Implement:

```js
function parseEvidenceJson({ evidenceJson, label }) { /* empty means [] */ }
function normalizeEvidenceStatus(status) { /* pass, pending, blocked only */ }
function assertSafeEvidenceValue(value, label) { /* use sensitiveValuePattern */ }
function collectManualVisualQaEvidence(evidenceJson) { /* one row per known surface/route */ }
function collectAccessibilityQaEvidence(evidenceJson) { /* one row per known check ID */ }
```

Behavior:

- Empty or missing JSON produces pending evidence rows.
- Malformed JSON, non-array JSON, unknown routes, duplicate routes, unknown statuses, missing text evidence, or sensitive-looking values produce blocked evidence rows.
- Evidence text must be escaped for markdown table cells by replacing `|` with `\|` and newlines with spaces.

- [ ] **Step 3: Extend report shape**

Update `buildPhase7ExperienceReleaseReport` to accept:

```js
visualEvidenceJson,
accessibilityEvidenceJson,
requireManualEvidence = false,
```

Return:

```js
manualVisualQaStatus,
accessibilityQaStatus,
strictReleaseGateStatus,
failedStrictCheckIds,
```

Rules:

- `status` continues to describe automated source and no-secrets source checks.
- `manualVisualQaStatus` is `pass` only when every route has both desktop and mobile `pass`.
- `accessibilityQaStatus` is `pass` only when every accessibility check is `pass`.
- `strictReleaseGateStatus` is `blocked` when `requireManualEvidence` is true and either manual QA or accessibility QA is not `pass`.

- [ ] **Step 4: Extend markdown output**

Render:

```markdown
Manual visual QA status: pass|pending|blocked
Accessibility QA status: pass|pending|blocked
Strict release gate status: pass|blocked|not_required
```

Then render the manual matrix with concrete status/evidence values and the accessibility checklist with `[x]` only for `pass`.

- [ ] **Step 5: Wire CLI environment variables**

Update the CLI path to read:

```js
visualEvidenceJson: process.env.PHASE7_VISUAL_QA_EVIDENCE_JSON,
accessibilityEvidenceJson: process.env.PHASE7_ACCESSIBILITY_EVIDENCE_JSON,
requireManualEvidence: process.env.PHASE7_REQUIRE_MANUAL_EVIDENCE === 'true',
```

If `strictReleaseGateStatus === 'blocked'`, print blocked strict check IDs and set `process.exitCode = 1`.

- [ ] **Step 6: Run focused tests and confirm green**

Run:

```bash
node --test scripts/smoke/phase-7-experience-release-report.test.mjs
```

Expected: PASS.

### Task 3: Regenerate evidence and update roadmap

**Files:**
- Modify: `docs/templates/phase-7-experience-release-evidence.md`
- Modify: `docs/superpowers/plans/2026-05-18-phase-7-product-experience-release-hardening-roadmap.md`

- [ ] **Step 1: Regenerate deterministic default evidence**

Run:

```bash
pnpm smoke:phase7:experience-release
```

Expected: PASS with automated source gate `pass`, manual visual QA `pending`, accessibility QA `pending`, strict release gate `not_required`.

- [ ] **Step 2: Update roadmap status**

Change the Phase 7 roadmap status from Slice 64 to Slice 65 and add:

```markdown
### Slice 65: Phase 7 Visual QA Release Closeout

Status: Implemented locally in `docs/superpowers/plans/2026-05-19-slice-65-phase-7-visual-qa-release-closeout.md`.

Goal: Convert the Phase 7 evidence template into a sanitized evidence collector with optional strict manual release gating.
```

Also update completion criteria to say the local release gate supports strict manual visual/accessibility evidence mode, while operator approval remains outside the repo.

### Task 4: Verification and reviews

**Files:**
- Review all changed files.

- [ ] **Step 1: Focused verification**

Run:

```bash
node --test scripts/smoke/phase-7-experience-release-report.test.mjs
pnpm smoke:phase7:experience-release
pnpm --filter @pine-connect/docs check
pnpm --filter @pine-connect/docs typecheck
```

Expected: PASS.

- [ ] **Step 2: Strict evidence smoke verification**

Run a strict-mode command with complete sanitized inline JSON evidence:

```bash
VISUAL_JSON="$(node -e 'console.log(JSON.stringify([{surface:"Customer connectors",route:"/connectors",desktop:"pass",mobile:"pass",evidence:"Sanitized desktop and mobile review passed."},{surface:"Customer account",route:"/account",desktop:"pass",mobile:"pass",evidence:"Sanitized account review passed."},{surface:"Customer permissions",route:"/permissions",desktop:"pass",mobile:"pass",evidence:"Sanitized permissions review passed."},{surface:"Authorization context",route:"/auth/pine-connect",desktop:"pass",mobile:"pass",evidence:"Sanitized auth context review passed."},{surface:"Admin overview",route:"/admin",desktop:"pass",mobile:"pass",evidence:"Sanitized admin overview review passed."},{surface:"Admin registry",route:"/admin/providers",desktop:"pass",mobile:"pass",evidence:"Sanitized admin registry review passed."},{surface:"Admin audit",route:"/admin/audit",desktop:"pass",mobile:"pass",evidence:"Sanitized admin audit review passed."},{surface:"Admin safety",route:"/admin/security",desktop:"pass",mobile:"pass",evidence:"Sanitized admin safety review passed."},{surface:"Developer overview",route:"/developer",desktop:"pass",mobile:"pass",evidence:"Sanitized developer overview review passed."},{surface:"Developer submissions",route:"/developer/submissions",desktop:"pass",mobile:"pass",evidence:"Sanitized developer submissions review passed."},{surface:"Developer account",route:"/developer/account",desktop:"pass",mobile:"pass",evidence:"Sanitized developer account review passed."},{surface:"Docs overview",route:"/docs",desktop:"pass",mobile:"pass",evidence:"Sanitized docs overview review passed."},{surface:"API reference",route:"/api-reference",desktop:"pass",mobile:"pass",evidence:"Sanitized API reference review passed."},{surface:"SDK docs",route:"/sdks",desktop:"pass",mobile:"pass",evidence:"Sanitized SDK docs review passed."}]))')"
A11Y_JSON="$(node -e 'console.log(JSON.stringify([{id:"keyboard_focus",status:"pass",evidence:"Keyboard focus is visible."},{id:"landmarks_labels",status:"pass",evidence:"Landmarks and labels are clear."},{id:"mobile_navigation",status:"pass",evidence:"Mobile navigation exposes primary tasks."},{id:"contrast",status:"pass",evidence:"Text and controls are readable in light and dark themes."},{id:"actionable_states",status:"pass",evidence:"Denied, empty, loading, and error states have next actions."}]))')"
PHASE7_REQUIRE_MANUAL_EVIDENCE=true PHASE7_VISUAL_QA_EVIDENCE_JSON="$VISUAL_JSON" PHASE7_ACCESSIBILITY_EVIDENCE_JSON="$A11Y_JSON" node scripts/smoke/phase-7-experience-release-report.mjs
```

Expected: PASS and rendered strict release gate status `pass`.

- [ ] **Step 3: Broad verification**

Run:

```bash
pnpm verify
```

Expected: PASS.

- [ ] **Step 4: Compliance review**

Record:

```text
Spec compliance: passed against Slice 65 plan and Phase 7 roadmap.
Code quality: passed; release evidence parsing stays in the smoke script and does not alter runtime UI/backend behavior.
Audit eligibility: not applicable because this changes local release evidence tooling only.
Audit compliance: not applicable.
Observability eligibility: not applicable because this changes local release evidence tooling only.
Observability compliance: not applicable.
No-secrets review: passed via source scan and manual evidence parser rejection tests.
```

- [ ] **Step 5: Commit**

After verification passes:

```bash
git add docs/superpowers/plans/2026-05-19-slice-65-phase-7-visual-qa-release-closeout.md \
  scripts/smoke/phase-7-experience-release-report.mjs \
  scripts/smoke/phase-7-experience-release-report.test.mjs \
  docs/templates/phase-7-experience-release-evidence.md \
  docs/superpowers/plans/2026-05-18-phase-7-product-experience-release-hardening-roadmap.md
git commit -m "test: close phase 7 visual evidence gate"
```

## Self-Review

- Spec coverage: The plan covers sanitized manual visual evidence, accessibility evidence, strict release mode, tests, roadmap status, generated template, and no-secrets behavior.
- Placeholder scan: The only ellipsis appears in a shell example where the actual JSON is supplied during verification; implementation tasks define the concrete evidence contract and expected behavior.
- Type consistency: Evidence fields are consistently named `surface`, `route`, `desktop`, `mobile`, `evidence`, `id`, and `status`.
