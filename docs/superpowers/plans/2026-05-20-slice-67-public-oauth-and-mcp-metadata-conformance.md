# Slice 67 Public OAuth And MCP Metadata Conformance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Make MCP Nexus public OAuth and MCP metadata conformant for remote MCP clients, with source-level smoke evidence and private ChatGPT/Claude-style setup docs.

**Architecture:** Keep metadata generated from `PineConfig` public URL fields only. API tests prove the protected-resource metadata, authorization-server metadata, and MCP bearer challenges stay internally consistent; a deterministic Node smoke report proves source evidence without requiring live secrets; docs explain private remote client testing without exposing credential-bearing values.

**Tech Stack:** Fastify route tests with Vitest, `@pine-connect/config` runtime config, Node `node:test` smoke reports, Next/Markdoc docs content.

---

## Files

- Modify: `apps/api/src/__tests__/mcp-oauth-route.test.ts`
- Modify: `apps/api/src/__tests__/mcp-route.test.ts`
- Modify: `apps/api/src/routes/mcp-route.ts`
- Create: `scripts/smoke/phase-8-metadata-report.mjs`
- Create: `scripts/smoke/phase-8-metadata-report.test.mjs`
- Modify: `package.json`
- Create: `docs/templates/phase-8-metadata-evidence.md`
- Create: `apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc`
- Modify: `apps/docs/src/lib/docs-navigation.ts`
- Modify: `apps/docs/src/content/docs/changelog/phase-8-deployment-config.mdoc`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`

---

### Task 1: Public OAuth Metadata And Challenge Tests

**Files:**
- Modify: `apps/api/src/__tests__/mcp-oauth-route.test.ts`
- Modify: `apps/api/src/__tests__/mcp-route.test.ts`

- [x] **Step 1: Add public HTTPS metadata fixture test**

  Add a test to `mcp-oauth-route.test.ts` that builds `createApiTestConfig({ env: { API_PUBLIC_URL: 'https://api.mcp-nexus.example.com', MCP_PUBLIC_URL: 'https://api.mcp-nexus.example.com/mcp', APP_BASE_URL: 'https://app.mcp-nexus.example.com' } })`, calls:

  - `GET /.well-known/oauth-protected-resource`
  - `GET /.well-known/oauth-authorization-server`

  Assert:

  - protected resource `resource === 'https://api.mcp-nexus.example.com/mcp'`
  - protected resource `authorization_servers === ['https://api.mcp-nexus.example.com']`
  - authorization server `issuer === 'https://api.mcp-nexus.example.com'`
  - authorization/token/register/JWKS endpoints use the same public origin
  - serialized metadata does not include `localhost`, `127.0.0.1`, `host.docker.internal`, `0.0.0.0`, `.local`, `.test`, or `http://`

- [x] **Step 2: Add public challenge consistency test**

  Add a test to `mcp-route.test.ts` using a public HTTPS config and an unauthenticated `POST /mcp` JSON-RPC request. Assert `WWW-Authenticate` equals:

  ```text
  Bearer resource_metadata="https://api.mcp-nexus.example.com/.well-known/oauth-protected-resource", scope="mcp:tools.read mcp:tools.call"
  ```

  Then fetch `/.well-known/oauth-protected-resource` and assert the challenge `resource_metadata` URL origin matches its `authorization_servers[0]`.

- [x] **Step 3: Add GET and DELETE challenge regression tests**

  Add tests to `mcp-route.test.ts` proving unauthenticated `GET /mcp` and `DELETE /mcp` return `WWW-Authenticate` with the protected-resource metadata URL while still returning `405`.

- [x] **Step 4: Run focused API tests and capture expected failure**

  Run:

  ```bash
  pnpm --filter @pine-connect/api test -- mcp-oauth-route mcp-route
  ```

  Expected before implementation: GET/DELETE challenge tests fail because those routes do not set `WWW-Authenticate`.

- [x] **Step 5: Task review**

  Perform and record:

  - Spec check: tests cover public metadata, challenge consistency, and `/mcp` challenge behavior.
  - Code quality check: tests are deterministic, do not use live secrets, and avoid brittle timestamps.
  - Security/audit/observability check: tests assert no local/internal URL leakage in public fixtures.

### Task 2: MCP Challenge Implementation

**Files:**
- Modify: `apps/api/src/routes/mcp-route.ts`

- [x] **Step 1: Add challenge header to rejected MCP methods**

  Update the `GET /mcp` and `DELETE /mcp` handlers so `405` responses include:

  ```ts
  .header('WWW-Authenticate', createMcpAuthenticateChallenge(config))
  ```

  Preserve existing status codes, JSON-RPC error body, request logging, and OpenAPI metadata.

- [x] **Step 2: Run focused API tests**

  Run:

  ```bash
  pnpm --filter @pine-connect/api test -- mcp-oauth-route mcp-route
  ```

  Expected: PASS.

- [x] **Step 3: Task review**

  Perform and record:

  - Spec check: unauthenticated `/mcp` probes now expose the challenge consistently.
  - Code quality check: implementation is minimal and reuses the existing challenge builder.
  - Security/audit/observability check: no token, session, or raw auth data is added to logs or responses.

### Task 3: Phase 8 Metadata Smoke Report

**Files:**
- Create: `scripts/smoke/phase-8-metadata-report.mjs`
- Create: `scripts/smoke/phase-8-metadata-report.test.mjs`
- Modify: `package.json`
- Create: `docs/templates/phase-8-metadata-evidence.md`

- [x] **Step 1: Write smoke report tests first**

  Create `phase-8-metadata-report.test.mjs` with `node:test` cases that assert:

  - exported source evidence IDs are stable:
    - `oauth_metadata_route_markers`
    - `mcp_challenge_route_markers`
    - `public_metadata_api_tests`
    - `private_remote_mcp_docs`
  - exported operator evidence group IDs are stable:
    - `public_protected_resource_metadata`
    - `public_authorization_server_metadata`
    - `remote_mcp_client_registration`
    - `remote_mcp_client_authorization`
    - `remote_mcp_tools_list_probe`
  - package script `smoke:phase8:metadata` exists.
  - default report has source status `pass` and operator evidence status `blocked`.
  - report rejects evidence containing tokens, authorization headers, callback query strings, localhost, loopback, Docker/internal hosts, private IPs, `.local`, `.test`, `.invalid`, non-HTTPS URLs, username/password URLs, database URLs, Redis URLs, raw prompts, or raw tool arguments.
  - deterministic template write creates `docs/templates/phase-8-metadata-evidence.md`.

- [x] **Step 2: Implement deterministic report**

  Implement `phase-8-metadata-report.mjs` using the same structure as `phase-8-deployment-config-report.mjs`:

  - `buildPhase8MetadataReport({ rootDir, remoteEvidenceJson, now })`
  - `runPhase8MetadataReport({ outputPath, rootDir, sourceRootDir, remoteEvidenceJson, now })`
  - source manifest checks exact markers in API tests/routes/docs.
  - remote evidence defaults to blocked until sanitized operator evidence is supplied.
  - evidence sanitizer rejects sensitive keys and values before markdown rendering.

- [x] **Step 3: Add package script**

  Add to root `package.json`:

  ```json
  "smoke:phase8:metadata": "node scripts/smoke/phase-8-metadata-report.mjs"
  ```

- [x] **Step 4: Run smoke tests and report command**

  Run:

  ```bash
  node --test scripts/smoke/phase-8-metadata-report.test.mjs
  pnpm smoke:phase8:metadata
  ```

  Expected: tests pass and `docs/templates/phase-8-metadata-evidence.md` is generated without secrets.

- [x] **Step 5: Task review**

  Perform and record:

  - Spec check: smoke command validates source-level metadata behavior without live secrets.
  - Code quality check: report is deterministic, path-safe, and follows existing Phase 8 smoke patterns.
  - Security/audit/observability check: sanitizer rejects credential-like values and unsafe URLs.

### Task 4: Private Remote MCP Client Docs

**Files:**
- Create: `apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc`
- Modify: `apps/docs/src/lib/docs-navigation.ts`
- Modify: `apps/docs/src/content/docs/changelog/phase-8-deployment-config.mdoc`

- [x] **Step 1: Add private remote setup guide**

  Create the Markdoc page with sections:

  - Purpose: private ChatGPT/Claude-style remote MCP testing before public directory submission.
  - MCP Nexus values: `MCP_PUBLIC_URL`, protected-resource metadata, authorization-server metadata.
  - AI client steps: configure remote MCP URL, follow challenge, register public OAuth client, complete browser authorization.
  - MCP Nexus steps: serve metadata, redirect to Keycloak/login, issue MCP access token, filter tool access.
  - Expected scopes: `mcp:tools.read` and `mcp:tools.call`.
  - Troubleshooting: metadata mismatch, redirect blocked, issuer/resource mismatch, stale client registration.
  - Strict “never share” list covering tokens, auth codes, callback URLs with query strings, cookies, secrets, provider payloads, prompts, and raw tool arguments.

- [x] **Step 2: Add docs navigation link**

  Add to the `Auth` group in `docs-navigation.ts`:

  ```ts
  { label: 'Private remote MCP setup', href: '/docs/auth/private-remote-mcp-client-setup' }
  ```

- [x] **Step 3: Add changelog pointer**

  Update `phase-8-deployment-config.mdoc` to mention:

  - `pnpm smoke:phase8:metadata`
  - `docs/templates/phase-8-metadata-evidence.md`
  - the new private remote MCP setup guide.

- [x] **Step 4: Run docs checks**

  Run:

  ```bash
  pnpm --filter @pine-connect/docs check
  pnpm --filter @pine-connect/docs typecheck
  ```

  Expected: PASS.

- [x] **Step 5: Task review**

  Perform and record:

  - Spec check: docs separate private testing from public marketplace submission and describe AI-client versus MCP Nexus responsibilities.
  - Code quality check: docs navigation is minimal and follows existing content conventions.
  - Security/audit/observability check: docs contain placeholders only and no live callback query strings or tokens.

### Task 5: Phase 8 Tracking And Verification

**Files:**
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`

- [x] **Step 1: Update trackers**

  Mark Slice 67 as complete in the Phase 8 roadmap and add a tracker note that Slice 67 added:

  - public HTTPS OAuth metadata tests.
  - MCP challenge regression tests.
  - `smoke:phase8:metadata`.
  - private remote MCP setup docs.

- [x] **Step 2: Run focused verification**

  Run:

  ```bash
  pnpm --filter @pine-connect/api test -- mcp-oauth-route mcp-route
  node --test scripts/smoke/phase-8-metadata-report.test.mjs
  pnpm smoke:phase8:metadata
  pnpm --filter @pine-connect/docs check
  pnpm --filter @pine-connect/docs typecheck
  git diff --check
  ```

  Expected: PASS.

- [x] **Step 3: Run broader verification if focused checks pass**

  Run:

  ```bash
  pnpm --filter @pine-connect/api typecheck
  pnpm --filter @pine-connect/api lint
  ```

  Expected: PASS.

- [x] **Step 4: Final review**

  Perform and record:

  - Spec compliance review: every Slice 67 deliverable is covered.
  - Code quality review: no duplicate metadata logic or broad refactor.
  - Observability review: request logging behavior is preserved.
  - Security review: metadata/evidence surfaces do not expose secrets or local production URLs.
  - Audit review: no audit event semantics changed.

- [x] **Step 5: Commit**

  Run:

  ```bash
  git status --short
  git add apps/api/src/__tests__/mcp-oauth-route.test.ts apps/api/src/__tests__/mcp-route.test.ts apps/api/src/routes/mcp-route.ts scripts/smoke/phase-8-metadata-report.mjs scripts/smoke/phase-8-metadata-report.test.mjs package.json docs/templates/phase-8-metadata-evidence.md apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc apps/docs/src/lib/docs-navigation.ts apps/docs/src/content/docs/changelog/phase-8-deployment-config.mdoc docs/product/2026-05-05-pine-connect-phase-tracker.md docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md docs/superpowers/plans/2026-05-20-slice-67-public-oauth-and-mcp-metadata-conformance.md
  git commit -m "feat: validate public oauth mcp metadata"
  ```

---

## Self-Review

- Spec coverage: The plan covers metadata builder tests, `/mcp` challenge tests, public resource/issuer consistency, remote MCP metadata smoke evidence, and private ChatGPT/Claude-style docs.
- Placeholder scan: No task uses TBD/TODO/fill-in placeholders. Each task names files, commands, and expected behavior.
- Type consistency: Test names, script names, evidence output names, and package script names are consistent across tasks.

## Completion Evidence

- Task 1 review: public HTTPS metadata tests assert protected-resource metadata, authorization-server metadata, challenge consistency, and local/internal URL leakage prevention.
- Task 2 review: `GET /mcp` and `DELETE /mcp` now reuse the existing MCP bearer challenge builder while preserving 405 behavior and request logging.
- Task 3 review: `pnpm smoke:phase8:metadata` writes deterministic source evidence and keeps remote MCP client evidence blocked until sanitized operator summaries are supplied.
- Task 4 review: private remote MCP client docs separate AI-client duties from MCP Nexus duties and list values that must never be shared.
- Task 5 review: Phase 8 tracking and the product tracker mark Slice 67 complete with public metadata, challenge, smoke, and docs evidence.
- Verification: `pnpm --filter @pine-connect/api test -- mcp-oauth-route mcp-route` passed with 50 API test files and 791 tests.
- Verification: `node --test scripts/smoke/phase-8-metadata-report.test.mjs` passed with 8 tests.
- Verification: `pnpm smoke:phase8:metadata` passed and wrote `docs/templates/phase-8-metadata-evidence.md`.
- Verification: `pnpm --filter @pine-connect/docs check` and `pnpm --filter @pine-connect/docs typecheck` passed.
- Verification: `pnpm --filter @pine-connect/api typecheck`, `pnpm --filter @pine-connect/api lint`, and `git diff --check` passed.
