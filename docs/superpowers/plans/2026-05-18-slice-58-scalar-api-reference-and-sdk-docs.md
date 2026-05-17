# Slice 58 Scalar API Reference And SDK Docs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace generated Docusaurus OpenAPI pages with a Scalar-backed MCP Nexus API reference and authored SDK docs while preserving generated OpenAPI as the source artifact.

**Architecture:** Use the existing Fastify OpenAPI generator to produce `apps/docs/static/openapi/pine-connect-api.json`, then render that artifact through Scalar inside the Slice 57 docs shell. Add safe Scalar configuration, route redirects, SDK-authored docs, no-secrets checks, and visual QA without changing backend authorization behavior or publishing SDK packages.

**Tech Stack:** Fastify OpenAPI generation, generated OpenAPI JSON, Scalar API Reference, Markdoc/Next.js docs app from Slice 57, React, TypeScript, Vitest, Playwright/browser visual QA, MCP Nexus CSS tokens, no-secrets scanning.

---

## Required Process

All implementation must follow `docs/engineering/agent-development-process.md`.

Use `superpowers:subagent-driven-development` for execution unless the user explicitly chooses
inline execution. Dispatch one implementation subagent per task. After each subagent returns, perform
the review checklist below before starting the next task.

Per-task review checklist:

- [ ] Spec check: compare the task output against
  `docs/superpowers/specs/2026-05-18-slice-58-scalar-api-reference-and-sdk-docs-design.md`.
- [ ] TDD check: confirm a failing test or nearest practical pre-implementation verification was
  run before implementation. If TDD is not practical for a docs-only edit, record why and run the
  closest content/build check.
- [ ] Red/green evidence: include the focused failing command, expected failure, passing command, and
  relevant output summary in the task notes.
- [ ] Audit review: state whether the task is audit-eligible. Docs-only tasks should record
  `Audit eligibility: not applicable because the task changes read-only docs rendering/content`.
- [ ] Observability review: state whether the task is observability-eligible. New API routes must
  preserve request IDs and redaction.
- [ ] Security review: confirm no tokens, cookies, auth codes, API keys, client secrets, endpoint
  auth refs, provider OAuth values, raw provider payloads, or private hostnames were introduced.
- [ ] Code quality review: check route boundaries, config ownership, test names, duplicated style,
  TypeScript types, and file size.
- [ ] Accessibility and visual review: check keyboard reachability, focus styles, mobile layout, and
  dark-mode contrast where the task changes UI.
- [ ] Commit checkpoint: create a focused commit before moving to the next task unless the user asks
  not to commit.

## Files And Responsibilities

Owned by implementation, depending on Slice 57 final docs app paths:

- Modify `apps/docs/package.json`: add Scalar dependency, scripts for reference checks, and keep
  docs build wired to OpenAPI generation.
- Modify `apps/docs/src/app/api-reference/page.tsx` or the Slice 57 equivalent route: render Scalar
  from the generated OpenAPI URL.
- Create `apps/docs/src/components/api-reference/scalar-api-reference.tsx`: client-only Scalar
  wrapper and configuration boundary.
- Create `apps/docs/src/components/api-reference/scalar-theme.css`: MCP Nexus Scalar theme overrides
  if Slice 57 does not already provide a specific Scalar theme file.
- Create `apps/docs/src/lib/api-reference/scalar-config.ts`: safe Scalar configuration, try-it
  gating, grouping helpers, and no-auth-persistence defaults.
- Create `apps/docs/src/lib/api-reference/scalar-config.test.ts`: focused tests for safe defaults and
  local-only try-it gating.
- Modify `apps/docs/src/app/openapi/pine-connect-api.json/route.ts` or static routing equivalent:
  expose the generated artifact at `/openapi/pine-connect-api.json` if Slice 57 moved away from
  Docusaurus static serving.
- Modify `apps/docs/src/app/api-reference/[...legacy]/page.tsx`, `apps/docs/next.config.mjs`, or the
  Slice 57 redirect mechanism: redirect old generated API paths to `/api-reference`.
- Modify `apps/api/src/openapi/openapi-plugin.ts`: improve OpenAPI tags/group metadata only when
  needed for Scalar grouping.
- Modify `apps/api/src/openapi/generate-openapi.ts`: preserve generated artifact output and avoid
  hand-edited OpenAPI.
- Add or modify `apps/api/src/openapi/*.test.ts`: protect OpenAPI grouping and no-secret generation
  behavior where practical.
- Create `apps/docs/content/sdk/overview.md` or Slice 57 Markdoc path equivalent: SDK overview and
  support status.
- Create `apps/docs/content/sdk/auth.md`: access-token and auth guidance.
- Create `apps/docs/content/sdk/connectors.md`: connector listing and authorization guidance.
- Create `apps/docs/content/sdk/permissions.md`: permission verification guidance.
- Create `apps/docs/content/sdk/tool-calls.md`: MCP tool-call guidance.
- Create `apps/docs/content/sdk/reconnect-and-errors.md`: reconnect, revoked access, expired tokens,
  high-risk confirmation, policy-blocked tools, rate limits, timeout, and retry guidance.
- Modify Slice 57 docs navigation file, such as `apps/docs/src/lib/docs/navigation.ts`: add API
  Reference and SDK entries.
- Create `scripts/smoke/phase-6-scalar-api-reference-report.mjs`: local render, link, no-secret, and
  artifact checks for Slice 58.
- Modify `package.json`: add a `smoke:phase6:scalar-api-reference` script.
- Modify `docs/design/phase-6-visual-qa-checklist.md`: add API reference and SDK mobile/dark checks
  if the file exists after Slice 57.
- Modify `docs/product/2026-05-05-pine-connect-phase-tracker.md`: mark Slice 58 complete only after
  final verification.

Do not modify generated Docusaurus files under `apps/docs/docs/api-reference/generated/**` except to
remove them if Slice 57/58 intentionally removes the legacy generated page set and redirects are in
place.

## Task 1: Slice 57 Handoff And Spec Check

**Files:**
- Read: `docs/superpowers/specs/2026-05-18-slice-58-scalar-api-reference-and-sdk-docs-design.md`
- Read: `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`
- Read: `docs/design/mcp-nexus-interface-design-system.md`
- Read: Slice 57 changed docs app files
- Modify: none unless path names in this plan need a follow-up correction

- [ ] **Step 1: Confirm docs platform state**

Run:

```bash
git status --short
rg --files apps/docs | sort | sed -n '1,180p'
cat apps/docs/package.json
```

Expected: working tree changes are understood, and the docs app has either the Slice 57 Markdoc/Next
structure or a documented blocker.

- [ ] **Step 2: Stop if Slice 57 is not ready**

If `apps/docs` is still only Docusaurus and Slice 57 has not created the Markdoc/Next shell, stop and
report:

```text
Blocked: Slice 58 needs the Slice 57 docs shell before Scalar can be integrated into the intended platform.
```

Do not implement Scalar into legacy Docusaurus as a permanent route.

- [ ] **Step 3: Create the task handoff note**

Record the actual Slice 57 route, navigation, CSS, and content paths that replace the expected paths
listed in this plan. Use those paths for the remaining tasks.

- [ ] **Step 4: Complete review checklist**

Run the per-task review checklist. This task is planning/setup only, so TDD is not practical; the
nearest verification is the docs app path inventory and package manifest review.

## Task 2: Protect Generated OpenAPI As Source Artifact

**Files:**
- Modify: `apps/api/src/openapi/openapi-plugin.ts`
- Modify: `apps/api/src/openapi/generate-openapi.ts`
- Test: `apps/api/src/openapi/openapi-plugin.test.ts` or existing OpenAPI test file
- Generated by command only: `apps/docs/static/openapi/pine-connect-api.json`

- [ ] **Step 1: Write failing tests for OpenAPI safety and grouping**

Add tests that assert:

- The generated document remains OpenAPI 3.1.x.
- Security schemes are named `PineConnectSession` and `PineConnectMcpBearer`.
- Tags or grouping metadata cover customer connectors, provider/developer, admin governance, auth,
  and MCP runtime.
- The generated document does not contain credential-looking example values.
- The generated artifact is produced by `generateOpenApiDocument`, not hand-written test fixtures.

Run:

```bash
pnpm --filter @pine-connect/api test -- openapi
```

Expected: FAIL for missing grouping/safety assertions if not already implemented.

- [ ] **Step 2: Add generated grouping metadata at the source**

Update route schema tags or `registerOpenApi` transform logic so the generated document can drive
Scalar grouping without manual edits to `apps/docs/static/openapi/pine-connect-api.json`.

Required group names:

```text
Start and auth
Customer connectors
MCP runtime
Provider and developer
Admin governance
```

- [ ] **Step 3: Regenerate OpenAPI**

Run:

```bash
pnpm docs:openapi
```

Expected: `apps/docs/static/openapi/pine-connect-api.json` updates only through generation.

- [ ] **Step 4: Run focused verification**

Run:

```bash
pnpm --filter @pine-connect/api test -- openapi
pnpm --filter @pine-connect/api typecheck
```

Expected: PASS.

- [ ] **Step 5: Complete review checklist and commit**

Pay special attention to no-secret generation and the fact that generated JSON may change. Commit
only source changes plus the regenerated artifact if the repo tracks it.

## Task 3: Add Safe Scalar Configuration Boundary

**Files:**
- Create: `apps/docs/src/lib/api-reference/scalar-config.ts`
- Create: `apps/docs/src/lib/api-reference/scalar-config.test.ts`
- Modify: `apps/docs/package.json`

- [ ] **Step 1: Add Scalar dependency**

Install the integration matching the Slice 57 docs shell:

```bash
pnpm --filter @pine-connect/docs add @scalar/api-reference-react
```

If the route is intentionally served by the API app instead, install:

```bash
pnpm --filter @pine-connect/api add @scalar/fastify-api-reference
```

Expected: package manifest and lockfile update for only the selected integration.

If Slice 57 did not add a docs test script, add a focused Vitest script before writing config tests:

```json
"test": "vitest run"
```

Root `vitest` is already available in the workspace dev dependencies; add an app-local dependency
only if the docs package cannot resolve it through the existing workspace setup.

- [ ] **Step 2: Write failing tests for safe defaults**

Tests must assert the exported Scalar configuration has:

```text
hideTestRequestButton: true by default
hideClientButton: true
hiddenClients: true
persistAuth: false
telemetry: false
showDeveloperTools: never
agent.disabled: true
withDefaultFonts: false
url: /openapi/pine-connect-api.json
```

Also test that local try-it can be enabled only for local environment plus explicit opt-in.

Run:

```bash
pnpm --filter @pine-connect/docs test -- scalar-config
```

Expected: FAIL because the config module does not exist.

- [ ] **Step 3: Implement config module**

Create a small typed module that owns Scalar configuration and exports a single factory such as
`createScalarApiReferenceConfig(options)`. Do not put environment branching inside React render code.

- [ ] **Step 4: Run focused verification**

Run:

```bash
pnpm --filter @pine-connect/docs test -- scalar-config
pnpm --filter @pine-connect/docs typecheck
```

Expected: PASS.

- [ ] **Step 5: Complete review checklist and commit**

Security review must explicitly confirm the config does not prefill authentication credentials and
does not persist auth.

## Task 4: Render Scalar At The API Reference Route

**Files:**
- Create or modify: `apps/docs/src/app/api-reference/page.tsx`
- Create: `apps/docs/src/components/api-reference/scalar-api-reference.tsx`
- Create or modify: `apps/docs/src/components/api-reference/scalar-theme.css`
- Modify: Slice 57 docs layout or route metadata file if needed

- [ ] **Step 1: Write failing render tests**

Add route/component tests that assert:

- `/api-reference` renders the MCP Nexus docs shell.
- The Scalar wrapper receives `/openapi/pine-connect-api.json`.
- The page has accessible title text such as `API Reference`.
- The route does not render Docusaurus generated page links as the primary content.

Run:

```bash
pnpm --filter @pine-connect/docs test -- api-reference
```

Expected: FAIL before the route exists.

- [ ] **Step 2: Implement route and client wrapper**

Render Scalar inside the docs shell. Keep the wrapper client-only if the React integration requires
browser APIs. Import Scalar styles in the wrapper or docs root according to the integration's
requirements.

- [ ] **Step 3: Apply MCP Nexus theme**

Use MCP Nexus tokens for:

- Font family.
- Page background and surface.
- Borders and dividers.
- Focus rings.
- Method badges.
- Code/request/response panels.
- Sidebar active state.
- Dark mode.
- Mobile spacing and collapsed examples.

- [ ] **Step 4: Run focused verification**

Run:

```bash
pnpm --filter @pine-connect/docs test -- api-reference
pnpm --filter @pine-connect/docs typecheck
pnpm --filter @pine-connect/docs build
```

Expected: PASS.

- [ ] **Step 5: Complete review checklist and commit**

Visual review must include desktop and mobile route loading before committing.

## Task 5: Replace Legacy Generated API Routes

**Files:**
- Modify: Slice 57 redirect mechanism, such as `apps/docs/next.config.mjs`
- Modify or remove: `apps/docs/docs/api-reference/overview.md`
- Modify or remove: `apps/docs/docs/api-reference/mcp-endpoint.md`
- Remove or ignore with redirects: `apps/docs/docs/api-reference/generated/**`
- Test: docs route/redirect tests if the docs app has them

- [ ] **Step 1: Inventory old routes**

Run:

```bash
find apps/docs/docs/api-reference -maxdepth 3 -type f | sort
```

Expected: list old Docusaurus authored and generated API files.

- [ ] **Step 2: Write failing redirect tests**

Add tests or smoke assertions for:

```text
/api-reference/overview -> /api-reference
/api-reference/mcp-endpoint -> /sdk/tool-calls or /api-reference#mcp-runtime
/api-reference/generated/pine-connect-api -> /api-reference
/api-reference/generated/<operation> -> /api-reference
```

Run the focused docs test or smoke command. Expected: FAIL until redirects exist.

- [ ] **Step 3: Implement redirects or replacements**

Use the Slice 57 docs platform's redirect mechanism. Do not leave duplicate generated API docs in
the navigation.

- [ ] **Step 4: Run focused verification**

Run:

```bash
pnpm --filter @pine-connect/docs build
```

Expected: PASS with no broken links from removed generated pages.

- [ ] **Step 5: Complete review checklist and commit**

Spec check must confirm old generated Docusaurus API pages are replaced by Scalar.

## Task 6: Add SDK Auth And Access-Token Docs

**Files:**
- Create: `apps/docs/content/sdk/overview.md`
- Create: `apps/docs/content/sdk/auth.md`
- Modify: Slice 57 docs navigation file

- [ ] **Step 1: Write docs content checks**

Add content tests or a smoke script assertion that SDK docs include:

- No SDK package publishing claim.
- Short-lived bearer token warning.
- No browser localStorage for long-lived secrets.
- Provider tokens stay backend-only.
- Reconnect returns through MCP Nexus authorization.

Run the focused content check. Expected: FAIL until pages exist.

- [ ] **Step 2: Author SDK overview**

Cover SDK support status, base URL configuration, and the fact that this slice documents usage but
does not publish packages.

- [ ] **Step 3: Author auth guidance**

Document session-based browser auth, MCP OAuth access tokens, bearer-token handling, server-side
storage guidance, browser memory guidance, expiration, refresh/reconnect expectations, and forbidden
secret handling.

- [ ] **Step 4: Run focused verification**

Run:

```bash
pnpm --filter @pine-connect/docs build
```

Expected: PASS.

- [ ] **Step 5: Complete review checklist and commit**

Security review must explicitly check every token example is a placeholder that cannot be mistaken
for a real credential.

## Task 7: Add SDK Connector, Permission, Tool-Call, Reconnect, And Error Docs

**Files:**
- Create: `apps/docs/content/sdk/connectors.md`
- Create: `apps/docs/content/sdk/permissions.md`
- Create: `apps/docs/content/sdk/tool-calls.md`
- Create: `apps/docs/content/sdk/reconnect-and-errors.md`
- Modify: Slice 57 docs navigation file

- [ ] **Step 1: Write docs content checks**

Assert the docs cover:

- Connector listing.
- Start authorization.
- Permission verification before tool calls.
- MCP `tools/list` discovery and `tools/call`.
- Reconnect required, revoked access, expired token, policy blocked, high-risk confirmation, rate
  limit, timeout, safe retry, and user-actionable errors.

Run the focused content check. Expected: FAIL until pages exist.

- [ ] **Step 2: Author connector docs**

Use safe examples for listing connectors and starting authorization. Avoid production hostnames and
real connector secrets.

- [ ] **Step 3: Author permission docs**

Show how to inspect effective permission, distinguish allowed/denied/default/high-risk states, and
avoid tool calls when permission is denied or unclear.

- [ ] **Step 4: Author tool-call docs**

Document the MCP HTTP boundary, `tools/list`, `tools/call`, request IDs, high-risk confirmation
handoff, and safe response handling without raw provider payload examples.

- [ ] **Step 5: Author reconnect and error docs**

Map common HTTP/MCP errors to user action:

```text
401: sign in or obtain a new access token
403: permission denied or policy blocked
404: connector/tool no longer available
409: reconnect or confirmation required
429: back off and retry later
5xx: retry with bounded backoff and preserve request ID
```

- [ ] **Step 6: Run focused verification**

Run:

```bash
pnpm --filter @pine-connect/docs build
```

Expected: PASS.

- [ ] **Step 7: Complete review checklist and commit**

Code quality review for docs means checking information architecture, duplicate examples, stale
route names, and audience clarity.

## Task 8: Add No-Secret And Reference Smoke Checks

**Files:**
- Create: `scripts/smoke/phase-6-scalar-api-reference-report.mjs`
- Modify: `package.json`

- [ ] **Step 1: Write failing smoke checks**

The smoke script must check:

- `apps/docs/static/openapi/pine-connect-api.json` exists and parses.
- The OpenAPI artifact contains no banned secret patterns.
- SDK docs contain no banned secret patterns.
- Scalar config disables test requests by default.
- Legacy generated route strings are redirected or absent from navigation.
- No package publishing metadata was added for SDK packages.

Run:

```bash
node scripts/smoke/phase-6-scalar-api-reference-report.mjs
```

Expected: FAIL until the script and target docs are complete.

- [ ] **Step 2: Implement smoke script**

Use a conservative banned-pattern list for:

```text
Bearer ey
sk_
pk_live
client_secret
refresh_token
authorization_code=
Set-Cookie
endpointAuthRef
providerAccessToken
providerRefreshToken
api_key=
password=
```

Allow explicit prose that names forbidden fields only when the page is explaining what not to put in
docs. The script should print file paths and matching lines for actionable failures.

- [ ] **Step 3: Add package script**

Add:

```json
"smoke:phase6:scalar-api-reference": "node scripts/smoke/phase-6-scalar-api-reference-report.mjs"
```

- [ ] **Step 4: Run focused verification**

Run:

```bash
pnpm smoke:phase6:scalar-api-reference
pnpm --filter @pine-connect/docs build
```

Expected: PASS.

- [ ] **Step 5: Complete review checklist and commit**

Security review must include the no-secret scan output summary.

## Task 9: Mobile And Dark Mode Visual QA

**Files:**
- Modify: `docs/design/phase-6-visual-qa-checklist.md`
- Optional evidence files if the repo stores them: Phase 6 visual QA artifact directory

- [ ] **Step 1: Start docs server**

Run:

```bash
pnpm --filter @pine-connect/docs dev
```

Expected: docs server starts on the configured local port.

- [ ] **Step 2: Capture desktop light and dark screenshots**

Use Browser or Playwright to inspect:

```text
/api-reference
/sdk
/sdk/auth
/sdk/connectors
/sdk/permissions
/sdk/tool-calls
/sdk/reconnect-and-errors
```

Expected: Scalar renders, SDK pages render, no overlapping text, no broken code panels, no unreadable
dark-mode method badges.

- [ ] **Step 3: Capture mobile light and dark screenshots**

Use viewport widths around 390px and 430px. Verify nav drawer, collapsed examples, horizontal code
scrolling, readable endpoint rows, and tap target size.

- [ ] **Step 4: Update visual QA checklist**

Record checked routes, viewports, themes, and any residual risk in
`docs/design/phase-6-visual-qa-checklist.md`.

- [ ] **Step 5: Complete review checklist and commit**

Accessibility and visual review are the primary checks for this task.

## Task 10: Final Slice Verification And Tracker Update

**Files:**
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Read: `docs/superpowers/specs/2026-05-18-slice-58-scalar-api-reference-and-sdk-docs-design.md`
- Read: this plan

- [ ] **Step 1: Run final verification**

Run:

```bash
pnpm docs:openapi
pnpm smoke:phase6:scalar-api-reference
pnpm --filter @pine-connect/docs build
pnpm --filter @pine-connect/docs typecheck
pnpm --filter @pine-connect/api test -- openapi
pnpm --filter @pine-connect/api typecheck
pnpm lint
```

Expected: PASS. If any command cannot run, record the exact command, reason, substitute check, and
residual risk.

- [ ] **Step 2: Run final no-secret scan**

Run the smoke script again after all generated files and screenshots/checklists are updated.

Expected: PASS with no credential-looking examples.

- [ ] **Step 3: Perform final spec compliance review**

Confirm every acceptance criterion in the design spec is satisfied or explicitly deferred with a
reason that does not violate Slice 58 scope.

- [ ] **Step 4: Perform audit and observability compliance review**

Report:

```text
Audit eligibility: applicable/not applicable
Audit compliance: passed/not applicable
Observability eligibility: applicable/not applicable
Observability compliance: passed/not applicable
```

- [ ] **Step 5: Update phase tracker**

Mark Slice 58 complete only after final verification passes. Include command evidence and residual
risks.

- [ ] **Step 6: Commit final tracker/evidence changes**

Create a focused final commit for tracker/evidence updates.

## Final Completion Report

The implementing agent must report:

- Files changed.
- Scalar route and OpenAPI artifact URL.
- SDK pages added.
- Redirects added for old API pages.
- Tests and checks run.
- No-secret scan result.
- Mobile and dark-mode visual QA result.
- Audit eligibility and compliance result.
- Observability eligibility and compliance result.
- Confirmation that no SDK package publishing occurred.
- Working tree status.
