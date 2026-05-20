# Slice 74 ChatGPT And MCP Apps Distribution Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [x]`) syntax for tracking. Follow
> `docs/engineering/agent-development-process.md` for spec compliance, TDD, code quality, audit,
> observability, security, verification, and no-secrets evidence.

**Goal:** Prepare MCP Nexus for ChatGPT/OpenAI Apps SDK and MCP Apps-compatible private/workspace
distribution while keeping public submission, live AI-client validation, provider-owned embedded UI
apps, and payment execution blocked by default.

**Architecture:** This slice is source-level readiness only. It adds authored docs, a deterministic
smoke evidence report, no-secrets validation, and roadmap/tracker updates. It does not add runtime
routes, host provider UI, submit public apps, or call live AI clients.

**Tech Stack:** Markdoc content, TypeScript docs navigation, Node smoke scripts, `node:test`, pnpm
workspace scripts, generated sanitized evidence templates.

---

## Source Documents

- Product: `docs/product/2026-05-20-pine-connect-phase-9-ai-client-app-distribution-sdk-foundation.md`
- Roadmap: `docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md`
- Phase tracker: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Process: `docs/engineering/agent-development-process.md`
- Existing private setup guide:
  `apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc`

## Files

- Create:
  - `apps/docs/src/content/docs/auth/chatgpt-apps-readiness.mdoc`
  - `apps/docs/src/content/docs/auth/mcp-apps-compatibility.mdoc`
  - `scripts/smoke/phase-9-apps-readiness-report.test.mjs`
  - `scripts/smoke/phase-9-apps-readiness-report.mjs`
  - `docs/templates/phase-9-apps-readiness-evidence.md`
- Modify:
  - `apps/docs/src/lib/docs-navigation.ts`
  - `package.json`
  - `docs/product/2026-05-20-pine-connect-phase-9-ai-client-app-distribution-sdk-foundation.md`
  - `docs/product/2026-05-05-pine-connect-phase-tracker.md`
  - `docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md`

## Task 1: Red Test For App Readiness Evidence

**Files:**
- Create: `scripts/smoke/phase-9-apps-readiness-report.test.mjs`
- Create later: `scripts/smoke/phase-9-apps-readiness-report.mjs`

- [x] **Step 1: Write the failing test**

Create a Node test that imports the planned app-readiness report module and checks:

- app profile IDs:
  `generic_remote_mcp`, `chatgpt_private`, `chatgpt_workspace`, `chatgpt_public_review`,
  `claude_style_remote`;
- metadata checklist IDs:
  `app_name`, `app_description`, `privacy_policy`, `terms_of_service`, `support_contact`,
  `mcp_resource_url`, `oauth_authorization_url`, `oauth_token_url`, `dynamic_client_registration`,
  `scopes`, `tool_discovery`, `safe_evidence`;
- capability matrix rows:
  `mcp_gateway_runtime`, `openai_apps_sdk_components`, `provider_owned_embedded_ui`,
  `payments_and_x402`, `public_directory_submission`;
- default manual groups remain blocked;
- generated evidence rejects sensitive values and callback URLs with query strings;
- `package.json` exposes `smoke:phase9:apps-readiness`.

- [x] **Step 2: Run the test and confirm the red failure**

Run:

```bash
node --test scripts/smoke/phase-9-apps-readiness-report.test.mjs
```

Expected: fail with `ERR_MODULE_NOT_FOUND` for
`scripts/smoke/phase-9-apps-readiness-report.mjs`.

## Task 2: App Distribution Docs

**Files:**
- Create: `apps/docs/src/content/docs/auth/chatgpt-apps-readiness.mdoc`
- Create: `apps/docs/src/content/docs/auth/mcp-apps-compatibility.mdoc`
- Modify: `apps/docs/src/lib/docs-navigation.ts`
- Modify: `docs/product/2026-05-20-pine-connect-phase-9-ai-client-app-distribution-sdk-foundation.md`

- [x] **Step 1: Add the ChatGPT/OpenAI Apps SDK readiness guide**

The guide must include:

- private versus workspace versus public review readiness;
- metadata checklist for name, description, privacy, support, terms, scopes, auth, and public URLs;
- `mcp:tools.read` and `mcp:tools.call` scopes;
- MCP Nexus OAuth and MCP gateway as the source of truth;
- clear statement that public submission, live ChatGPT validation, and public review are blocked.

- [x] **Step 2: Add the MCP Apps compatibility guide**

The guide must include:

- generic remote MCP compatibility;
- OpenAI Apps SDK-specific component behavior as profile-specific and not portable baseline;
- provider-owned embedded UI app hosting blocked until a later explicit product decision;
- payments/x402 blocked until a later explicit product decision;
- sanitized evidence boundaries.

- [x] **Step 3: Add both guides to docs navigation**

Add under the Auth group:

- `ChatGPT Apps readiness` -> `/docs/auth/chatgpt-apps-readiness`
- `MCP Apps compatibility` -> `/docs/auth/mcp-apps-compatibility`

## Task 3: Green App Readiness Smoke Report

**Files:**
- Create: `scripts/smoke/phase-9-apps-readiness-report.mjs`
- Modify: `package.json`

- [x] **Step 1: Implement exported vocabulary and checks**

Export:

- `phase9AppsReadinessProfileIds`
- `phase9AppsReadinessMetadataChecklistIds`
- `phase9AppsReadinessCapabilityIds`
- `phase9AppsReadinessManualEvidenceGroupIds`
- `defaultPhase9AppsReadinessOutputPath`
- `defaultPhase9AppsReadinessGeneratedAt`
- `assertNoSensitivePhase9AppsReadinessEvidence`
- `buildPhase9AppsReadinessReport`
- `runPhase9AppsReadinessReport`

- [x] **Step 2: Implement source manifest checks**

The manifest must verify:

- both authored docs exist and contain required markers;
- docs navigation links both pages;
- product doc distinguishes portable MCP from OpenAI Apps SDK-specific behavior;
- roadmap Slice 74 names `smoke:phase9:apps-readiness`;
- package script exists.

- [x] **Step 3: Implement generated evidence**

Write `docs/templates/phase-9-apps-readiness-evidence.md` with:

- source status;
- profile readiness table;
- metadata checklist table;
- capability matrix table;
- manual/live validation groups blocked by default;
- no-secrets boundary.

- [x] **Step 4: Add pnpm script**

Add:

```json
"smoke:phase9:apps-readiness": "node scripts/smoke/phase-9-apps-readiness-report.mjs"
```

## Task 4: Roadmap, Tracker, And Completion Notes

**Files:**
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md`
- Modify: `docs/superpowers/plans/2026-05-20-slice-74-chatgpt-and-mcp-apps-distribution-readiness.md`

- [x] **Step 1: Mark Slice 74 complete in the Phase 9 roadmap**

Update Slice 74 status to Complete and mark deliverables checked.

- [x] **Step 2: Add tracker completion note**

Add a Slice 74 note stating that app-distribution readiness is automated/source-level only and
manual/live validation remains blocked.

- [x] **Step 3: Add implementation notes to this plan**

Include:

- Spec compliance: passed
- Code quality: passed
- Audit eligibility and compliance result
- Observability eligibility and compliance result
- Security review: passed
- Verification commands and results

## Task 5: Verification

- [x] **Step 1: Run focused tests**

```bash
node --test scripts/smoke/phase-9-apps-readiness-report.test.mjs
pnpm smoke:phase9:apps-readiness
```

- [x] **Step 2: Run docs verification**

```bash
pnpm --filter @pine-connect/docs check
```

- [x] **Step 3: Run formatting guard and placeholder scan**

```bash
git diff --check
rg -n "T[B]D|TO[D]O|F[I]XME|P[L]ACEHOLDER" \
  apps/docs/src/content/docs/auth/chatgpt-apps-readiness.mdoc \
  apps/docs/src/content/docs/auth/mcp-apps-compatibility.mdoc \
  scripts/smoke/phase-9-apps-readiness-report.mjs \
  scripts/smoke/phase-9-apps-readiness-report.test.mjs \
  docs/templates/phase-9-apps-readiness-evidence.md \
  docs/superpowers/plans/2026-05-20-slice-74-chatgpt-and-mcp-apps-distribution-readiness.md
```

Expected: no matches.

## Completion Rule

Slice 74 is complete only when:

- `pnpm smoke:phase9:apps-readiness` passes and writes sanitized evidence;
- docs checks pass;
- manual/live ChatGPT, Claude, production, public review, provider UI app, and payment evidence
  remain blocked by default;
- the slice is committed, merged to local `main`, and the worktree is cleaned.

## Implementation Notes

Spec compliance: passed. Slice 74 adds ChatGPT/OpenAI Apps SDK readiness docs, MCP Apps
compatibility docs, app metadata checklist, portable MCP versus client-specific capability matrix,
and blocked-by-default app-readiness evidence.

Code quality: passed. The smoke report is a focused source-derived evidence script with explicit
exports, deterministic output, and no runtime app-client calls.

Audit eligibility: not applicable because this slice adds docs, package script wiring, and
source-derived evidence only. It does not change authentication, authorization, registry mutation,
tool-call routing, or admin/user runtime behavior.

Audit compliance: not applicable.

Observability eligibility: applicable because this slice defines distribution-readiness evidence and
manual/live validation diagnostic boundaries.

Observability compliance: passed. The generated report records source status, profile status,
capability status, metadata checklist status, blocked manual groups, and no-secrets boundaries
without raw logs, traces, metrics, prompts, tool arguments, provider payloads, callback query
strings, or credentials.

Security review: passed. The report rejects secret-looking values and sensitive evidence keys, docs
forbid tokens/cookies/auth codes/callback query strings/provider secrets/raw payloads, and public
submission/provider UI/payment execution remain blocked by default.

Verification:

- `node --test scripts/smoke/phase-9-apps-readiness-report.test.mjs`: passed.
- `pnpm smoke:phase9:apps-readiness`: passed and wrote
  `docs/templates/phase-9-apps-readiness-evidence.md`.
- `pnpm --filter @pine-connect/docs check`: passed.
- `git diff --check`: passed.
- Placeholder scan across Slice 74 docs, scripts, generated evidence, and plan: passed.
