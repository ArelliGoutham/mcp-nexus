# Slice 25 Status Controls And Runtime Policy Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` or `superpowers:executing-plans` to implement this plan task-by-task. Workers must follow `docs/engineering/agent-development-process.md`, including TDD, spec compliance review, code quality review, audit eligibility review, observability eligibility review, and final verification.

**Goal:** Let Pine Connect admins change provider, MCP server, endpoint, and tool status from the admin dashboard and prove those status decisions are enforced before runtime routing.

**Architecture:** Keep status changes in the existing modular monolith boundaries. Registry status persistence belongs in `packages/registry` and `packages/db`; admin orchestration, RBAC, safe audit events, and OpenAPI routes belong in `apps/api`; runtime enforcement stays in `packages/router`; the admin dashboard consumes safe DTOs through `apps/web/src/lib/admin-api-client.ts`.

**Tech Stack:** TypeScript, Fastify, Kysely, Zod, Vitest, Next.js React, generated OpenAPI/Docusaurus docs.

---

## Slice Boundary

In scope:

- Dedicated status-only admin APIs for provider, MCP server, MCP endpoint, and MCP tool records.
- Server-side RBAC that allows only `pine_admin` to mutate status.
- Safe audit events for status changes with previous and new status.
- Runtime tests proving disabled/draft/archived provider, MCP server, endpoint, and tool records block tool calls.
- Admin dashboard status controls that do not require opening full edit forms.
- OpenAPI/docs/tracker updates.

Out of scope:

- Emergency kill switch automation and alerting.
- Scheduled provider health checks.
- Bulk status updates.
- Environment promotion.
- Changing the existing provider OAuth/token refresh behavior.

## Safety Rules

- Status APIs must not accept or return endpoint URLs, auth config refs, provider responses, tokens, cookies, auth codes, callback state, or raw provider payloads.
- Audit metadata must include only safe slugs, target IDs, `previousStatus`, `newStatus`, `changedFields: ['status']`, request ID, environment, and auth-boundary/category where already safe.
- End users, unauthenticated users, `pine_readonly_admin`, and `pine_security_admin` cannot mutate status in this slice.
- Runtime policy must block any non-`active` status for provider, MCP server, endpoint, or tool before downstream provider MCP calls.
- Tool default visibility and default permission remain separate from status. A disabled tool is blocked even if it is visible and permissioned.

## Task 1: Registry Status Contracts And Persistence

**Files:**

- Modify: `packages/registry/src/registry-schemas.ts`
- Modify: `packages/registry/src/registry-repository.ts`
- Modify: `packages/db/src/registry/kysely-registry-repository.ts`
- Test: `packages/registry/src/__tests__/registry-schemas.test.ts`
- Test: `packages/db/src/__tests__/registry-repository.test.ts`

- [ ] **Step 1: Write failing registry schema tests**

Add tests proving:

- `statusUpdateInputSchema` accepts only `draft`, `active`, `disabled`, and `archived`.
- Status update response schemas expose only safe object summaries and previous/new status.
- Extra fields such as `endpointUrl`, `authConfigRef`, `token`, `secret`, or `rawProviderResponse` are rejected.

Run:

```bash
pnpm --filter @pine-connect/registry test -- registry-schemas.test.ts
```

Expected: fails because status update schemas do not exist.

- [ ] **Step 2: Add registry status schemas and repository contracts**

Add:

- `statusUpdateInputSchema`
- `adminProviderStatusMutationSchema`
- `adminMcpServerStatusMutationSchema`
- `adminMcpEndpointStatusMutationSchema`
- `adminMcpToolStatusMutationSchema`

Add repository methods:

- `updateAdminProviderStatus(providerSlug, status)`
- `updateAdminMcpServerStatus(providerSlug, mcpServerSlug, status)`
- `updateAdminMcpEndpointStatus(providerSlug, mcpServerSlug, environment, status)`
- `updateAdminMcpToolStatus(toolId, status)`

Each method must return `null` when the target is missing and otherwise return safe updated metadata plus `previousStatus`.

- [ ] **Step 3: Write failing DB status tests**

Add tests proving:

- Provider status update changes only `provider_companies.status`.
- MCP server status update changes only `mcp_servers.status`.
- Endpoint status update changes only the selected environment endpoint.
- Tool status update changes only the selected tool.
- Missing targets return `null`.
- Returned objects do not contain endpoint URLs, auth refs, or provider-native raw response data.

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
```

Expected: fails because repository status methods do not exist.

- [ ] **Step 4: Implement Kysely status persistence**

Implement status-only updates using existing table names and mapper helpers. Do not create new migrations; status columns already exist. Prefer transaction boundaries where a method needs to read previous and updated status consistently.

- [ ] **Step 5: Verify registry and DB checks**

Run:

```bash
pnpm --filter @pine-connect/registry test -- registry-schemas.test.ts
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
pnpm --filter @pine-connect/registry typecheck
pnpm --filter @pine-connect/db typecheck
```

Expected: all focused registry and DB checks pass.

## Task 2: Admin Status Service, Audit, And API Routes

**Files:**

- Add: `apps/api/src/admin/admin-status-service.ts`
- Modify: `apps/api/src/admin/admin-registry-audit.ts`
- Modify: `apps/api/src/routes/admin-route.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Test: `apps/api/src/admin/__tests__/admin-status-service.test.ts`
- Test: `apps/api/src/__tests__/admin-route.test.ts`
- Test: `apps/api/src/__tests__/openapi-generation.test.ts`

- [ ] **Step 1: Write failing admin status service tests**

Add tests proving:

- Provider, MCP server, endpoint, and tool status updates call only the corresponding repository status method.
- Audit events contain safe slugs, target IDs, previous/new status, environment, request ID, and `changedFields: ['status']`.
- Audit events do not contain endpoint URLs, auth refs, provider response bodies, tokens, cookies, codes, state, or provider-native raw payloads.
- Missing targets return `null` and do not write audit events.

Run:

```bash
pnpm --filter @pine-connect/api test -- admin-status-service.test.ts
```

Expected: fails because `AdminStatusService` does not exist.

- [ ] **Step 2: Implement admin status service and audit helpers**

Add `AdminStatusService` with methods:

- `updateProviderStatus`
- `updateMcpServerStatus`
- `updateMcpEndpointStatus`
- `updateMcpToolStatus`

Add audit event types:

- `admin.provider_status_updated`
- `admin.mcp_server_status_updated`
- `admin.mcp_endpoint_status_updated`
- `admin.mcp_tool_status_updated`

- [ ] **Step 3: Write failing route and OpenAPI tests**

Add route tests for:

- `PATCH /admin/providers/:providerSlug/status`
- `PATCH /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/status`
- `PATCH /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints/:environment/status`
- `PATCH /admin/tools/:toolId/status`
- `pine_admin` can update status.
- `pine_readonly_admin`, `pine_security_admin`, `end_user`, and unauthenticated users cannot update status.
- Invalid status returns safe validation failure.
- Missing target returns safe `404`.

Add OpenAPI tests proving all four status routes appear with `200`, `400`, `401`, `403`, `404`, and `503`.

Run:

```bash
set -a; source /Users/arelligoutham/Desktop/pine-connect/.env; set +a; pnpm --filter @pine-connect/api test -- admin-route.test.ts admin-status-service.test.ts openapi-generation.test.ts
```

Expected: fails because routes do not exist.

- [ ] **Step 4: Implement admin status routes**

Register the four routes in `admin-route.ts`. Use existing `requireCurrentAdmin` and mutation RBAC behavior. Responses must use safe DTOs and never include raw endpoint URL or auth config ref.

- [ ] **Step 5: Verify API checks**

Run:

```bash
set -a; source /Users/arelligoutham/Desktop/pine-connect/.env; set +a; pnpm --filter @pine-connect/api test -- admin-route.test.ts admin-status-service.test.ts openapi-generation.test.ts
pnpm --filter @pine-connect/api typecheck
```

Expected: focused API checks pass.

## Task 3: Runtime Status Policy Verification

**Files:**

- Modify: `packages/router/src/__tests__/runtime-policy-service.test.ts`
- Modify only if tests reveal a gap: `packages/router/src/runtime-policy-service.ts`

- [ ] **Step 1: Write or extend runtime policy tests**

Add tests proving:

- A disabled provider returns `provider_disabled` and does not look up connection/permission.
- A draft, disabled, or archived MCP server returns `mcp_server_disabled`.
- A draft, disabled, or archived endpoint for the runtime environment returns `endpoint_unavailable`.
- A draft, disabled, or archived tool returns `tool_disabled`.
- A hidden but active tool returns `tool_disabled`.
- Runtime deny metadata contains only safe IDs/slugs/wire names and no provider-native raw tool name or endpoint URL.

Run:

```bash
pnpm --filter @pine-connect/router test -- runtime-policy-service.test.ts
```

Expected: either fails if a policy gap exists, or passes and documents current behavior.

- [ ] **Step 2: Fix runtime policy gaps if any**

If any test fails, update `RuntimePolicyService` only. Keep denial reasons stable unless a test proves the existing reason is incorrect.

- [ ] **Step 3: Verify router checks**

Run:

```bash
pnpm --filter @pine-connect/router test -- runtime-policy-service.test.ts runtime-router-service.test.ts
pnpm --filter @pine-connect/router typecheck
```

Expected: focused router checks pass.

## Task 4: Admin Web Status Controls

**Files:**

- Modify: `apps/web/src/lib/admin-api-client.ts`
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-management.test.tsx`

- [ ] **Step 1: Write failing web tests**

Add tests proving:

- `pine_admin` sees compact status controls for provider, MCP server, endpoint, and tool rows.
- `pine_readonly_admin` sees status labels but no status mutation controls.
- Changing status calls the matching status-only API endpoint.
- Successful status update refreshes admin registry data.
- Safe mutation errors are rendered without raw response details.

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-management.test.tsx
```

Expected: fails because status-only client methods and controls do not exist.

- [ ] **Step 2: Add admin web client methods**

Add:

- `updateAdminProviderStatus`
- `updateAdminMcpServerStatus`
- `updateAdminMcpEndpointStatus`
- `updateAdminMcpToolStatus`

Validate response shapes using the existing safe validator pattern.

- [ ] **Step 3: Add compact status controls**

Render a status select or segmented control beside each provider, MCP server, endpoint, and tool status for `canMutateRegistry` users. Keep the full edit forms intact for metadata edits. Disable controls while a status mutation is in flight.

- [ ] **Step 4: Verify web checks**

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-management.test.tsx
pnpm --filter @pine-connect/web typecheck
```

Expected: focused web checks pass.

## Task 5: Docs, Tracker, Reviews, And Merge

**Files:**

- Modify: `apps/docs/docs/operations/admin-dashboard.md`
- Modify generated OpenAPI docs under `apps/docs/docs/api-reference/generated/`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`

- [ ] **Step 1: Update docs**

Document:

- Status-only admin routes.
- RBAC behavior.
- Runtime enforcement boundary.
- Audit masking boundary for status updates.

- [ ] **Step 2: Update tracker**

Add:

```markdown
- [x] Create Slice 25 Status Controls And Runtime Policy Integration implementation plan.
- [x] Complete Slice 25 Status Controls And Runtime Policy Integration. Slice 25 added audited status-only admin mutations, dashboard status controls, runtime policy verification for disabled registry objects, and generated OpenAPI docs for status routes.
```

- [ ] **Step 3: Verification**

Run:

```bash
set -a; source /Users/arelligoutham/Desktop/pine-connect/.env; set +a; pnpm --filter @pine-connect/docs build
pnpm --filter @pine-connect/registry test -- registry-schemas.test.ts
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
set -a; source /Users/arelligoutham/Desktop/pine-connect/.env; set +a; pnpm --filter @pine-connect/api test
pnpm --filter @pine-connect/router test
pnpm --filter @pine-connect/web test
pnpm typecheck
git diff --check
```

Expected: all required checks pass. Existing Docusaurus `SchemaTabs` and CSS minimizer warnings may appear.

- [ ] **Step 4: Final reviews and merge**

Run spec compliance review and code quality review. Fix findings. Merge to `main`, remove `.worktrees/slice-25-status-controls-runtime-policy`, delete the branch, then proceed to Slice 26.
