# Slice 24 Tool Discovery And Metadata Review Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` or `superpowers:executing-plans` to implement this plan task-by-task. Workers must follow `docs/engineering/agent-development-process.md`, including TDD, spec compliance review, code quality review, audit eligibility review, observability eligibility review, and final verification.

**Goal:** Let Pine Connect admins discover tools from configured MCP endpoints and review/classify tool metadata before those tools become user-visible or callable.

**Architecture:** Extend the existing modular monolith boundaries. Provider MCP protocol discovery lives behind the router provider-client port. Registry tool read/update/discovery persistence lives in `packages/registry` and `packages/db`. Admin orchestration, RBAC, audit, safe response mapping, and OpenAPI routes live in `apps/api`. The admin dashboard consumes only safe DTOs from `apps/web`.

**Important constraint:** This slice must not make newly discovered tools automatically available to end users. New discovery results are persisted as draft/hidden/ask-user by default until a `pine_admin` reviews metadata and explicitly changes status/visibility.

---

## Slice Boundary

In scope:

- Provider MCP `tools/list` client support with sanitized success/failure handling.
- Tool discovery action for configured MCP endpoints.
- Tool discovery result persistence with `discoveredAt`.
- Admin read API for tools under one provider/MCP server.
- Admin update API for reviewed tool metadata.
- Admin UI for viewing discovered tools, triggering discovery, and editing classification.
- Audit events for discovery and tool metadata updates.
- Safe operational errors for discovery failures.
- OpenAPI/docs/tracker updates.

Out of scope:

- Runtime status policy enforcement changes. Those are Slice 25.
- Provider health dashboards. Those are Slice 26.
- Service-account OAuth/token support for admin discovery on OAuth-only provider endpoints. In this slice, OAuth endpoints return a safe `provider_auth_required_for_discovery` operational error until service credentials are added.
- Automatic risk inference beyond conservative defaults.

## Safety Rules

- Never log, audit, persist, or return raw provider response bodies.
- Never log or expose endpoint URLs, endpoint query strings, auth config refs, bearer tokens, cookies, auth codes, callback state, provider credentials, or raw provider error bodies.
- Persist only sanitized MCP tool metadata: name, title/display name, description, input schema, output schema, and required scopes.
- Strip or redact schema example/default/const values and token-like string values before persistence or UI display.
- New discovered tools must default to `status: draft`, `defaultVisibility: hidden`, and `defaultPermission: ask_user`.
- Existing reviewed fields must be preserved during rediscovery unless explicitly edited by an admin.
- `pine_admin` can discover/update tool metadata. `pine_security_admin` and `pine_readonly_admin` can read only.

## Task 1: Provider MCP Tools/List Client

**Files:**

- Modify: `packages/router/src/provider-mcp-client.ts`
- Test: `packages/router/src/__tests__/provider-mcp-client.test.ts`

- [x] **Step 1: Write failing provider discovery tests**

Add tests proving:

- `listTools()` sends JSON-RPC `tools/list` to the endpoint with no arguments.
- `listTools()` supports JSON and event-stream responses.
- Provider HTTP/network/invalid JSON/JSON-RPC errors return safe errors without raw provider bodies.
- Discovered tool payload parsing rejects malformed tool arrays safely.
- Token-like response data is not echoed in failure messages.

Run:

```bash
pnpm --filter @pine-connect/router test -- provider-mcp-client.test.ts
```

Expected: fails because `listTools()` does not exist.

- [x] **Step 2: Implement provider discovery port**

Add:

- `ProviderMcpListToolsInput`
- `ProviderMcpDiscoveredTool`
- `ProviderMcpListToolsResult`
- `ProviderMcpClient.listTools(input)`

The HTTP adapter must call `tools/list`, reuse the existing timeout/retry logic, and return only safe parsed tool metadata or safe failure codes.

- [x] **Step 3: Verify router tests**

Run:

```bash
pnpm --filter @pine-connect/router test -- provider-mcp-client.test.ts
pnpm --filter @pine-connect/router typecheck
```

Expected: all focused router tests pass.

## Task 2: Registry Tool Contracts And Persistence

**Files:**

- Modify: `packages/registry/src/registry-schemas.ts`
- Modify: `packages/registry/src/registry-repository.ts`
- Modify: `packages/db/src/database.ts`
- Add: `packages/db/src/migrations/0007_add_tool_discovery_metadata.ts`
- Modify: `packages/db/src/migrator.ts`
- Modify: `packages/db/src/registry/kysely-registry-repository.ts`
- Test: `packages/registry/src/__tests__/registry-schemas.test.ts`
- Test: `packages/db/src/__tests__/registry-repository.test.ts`

- [x] **Step 1: Write failing schema tests**

Add tests for:

- `mcpToolUpdateInputSchema` accepts reviewed metadata updates.
- `adminMcpToolSummarySchema` exposes safe tool metadata and `discoveredAt`.
- `toolDiscoveryResultSchema` rejects unsafe raw token-like examples/defaults.

Run:

```bash
pnpm --filter @pine-connect/registry test -- registry-schemas.test.ts
```

Expected: fails because the new schemas do not exist.

- [x] **Step 2: Add tool admin schemas**

Add:

- `mcpToolUpdateInputSchema` for display name, description, risk level, default permission, default visibility, and status.
- `adminMcpToolSummarySchema` for safe tool list responses.
- `discoveredMcpToolInputSchema` or equivalent sanitized discovery input.

- [x] **Step 3: Write failing DB tests**

Add DB tests proving:

- Discovered tools are inserted with `draft`, `hidden`, `ask_user`, and `discoveredAt`.
- Rediscovery updates schema/display metadata and `discoveredAt` but preserves reviewed risk/default/status fields for existing tools.
- Admin tool list returns safe summaries under provider/MCP server.
- Admin tool metadata update returns null for missing tools and never creates a tool.
- Sanitized schemas do not store raw token/example/default/const values.

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
```

Expected: fails because migration/repository methods do not exist.

- [x] **Step 4: Implement persistence**

Add migration column:

- `mcp_tools.discovered_at timestamptz`

Add repository methods:

- `recordDiscoveredMcpTools(providerSlug, mcpServerSlug, tools, discoveredAt)`
- `listAdminMcpTools(providerSlug, mcpServerSlug)`
- `updateAdminMcpTool(toolId, input)`

Preserve reviewed metadata on rediscovery.

- [x] **Step 5: Verify registry and DB tests**

Run:

```bash
pnpm --filter @pine-connect/registry test -- registry-schemas.test.ts
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
pnpm --filter @pine-connect/registry typecheck
pnpm --filter @pine-connect/db typecheck
```

Expected: all focused checks pass.

## Task 3: Admin Discovery Service, Audit, And API Routes

**Files:**

- Add/Modify: `apps/api/src/admin/admin-tool-discovery-service.ts`
- Modify: `apps/api/src/admin/admin-registry-audit.ts`
- Modify: `apps/api/src/routes/admin-route.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/app.ts`
- Test: `apps/api/src/admin/__tests__/admin-tool-discovery-service.test.ts`
- Test: `apps/api/src/__tests__/admin-route.test.ts`
- Modify API test stubs as needed.

- [x] **Step 1: Write failing service tests**

Add tests proving:

- Discovery selects the requested configured endpoint environment.
- No-auth local/dev/uat/prod-validated endpoints can be discovered without provider tokens.
- OAuth endpoints return a safe `provider_auth_required_for_discovery` failure until service credentials exist.
- Discovery persists sanitized tools through the registry repository.
- Discovery audit metadata contains counts/status/environment only, not raw endpoint URLs, auth refs, provider response bodies, tokens, cookies, codes, state, or schemas with raw examples.
- Discovery failure audit/log-facing metadata is safe.

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/admin/__tests__/admin-tool-discovery-service.test.ts
```

Expected: fails because service does not exist.

- [x] **Step 2: Implement admin discovery service**

The service should depend on:

- registry repository
- provider MCP client
- audit writer
- environment clock/request ID inputs

It must return safe success/failure DTOs and never throw raw provider failures to routes.

- [x] **Step 3: Write failing route tests**

Add route tests for:

- `GET /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/tools`
- `POST /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/tools/discover`
- `PATCH /admin/tools/:toolId`
- read-only/security admins can read tools but cannot discover/update.
- end users cannot access admin tool APIs.
- discovery safe failures do not expose raw provider data.
- update responses do not expose unsafe fields.

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/__tests__/admin-route.test.ts
```

Expected: fails because routes do not exist.

- [x] **Step 4: Implement routes and OpenAPI schemas**

Add safe routes:

- `GET /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/tools`
- `POST /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/tools/discover`
- `PATCH /admin/tools/:toolId`

Map validation, not-found, conflict, and discovery failures to documented safe responses.

- [x] **Step 5: Verify API tests**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/__tests__/admin-route.test.ts src/admin/__tests__/admin-tool-discovery-service.test.ts src/admin/__tests__/admin-registry-mutation-service.test.ts src/__tests__/openapi-generation.test.ts
pnpm --filter @pine-connect/api typecheck
```

Expected: all focused API checks pass.

## Task 4: Admin Web Tool Discovery And Review UI

**Files:**

- Modify: `apps/web/src/lib/admin-api-client.ts`
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-management.test.tsx`
- Modify: `apps/web/src/app/globals.css` only if needed.

- [x] **Step 1: Write failing web tests**

Add tests proving:

- Read-only admins can see safe tool rows but no discovery/update buttons.
- `pine_admin` can trigger discovery for a selected environment.
- Discovery success refreshes tool data.
- Discovery safe failure renders safe text only.
- `pine_admin` can edit risk/default permission/default visibility/status.
- Unsafe tool response fields or token-like response values are rejected.

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-management.test.tsx
```

Expected: fails because tool APIs/UI do not exist.

- [x] **Step 2: Add web client DTOs and methods**

Add:

- `AdminMcpToolSummary`
- `AdminMcpToolsResponse`
- `AdminToolDiscoveryResponse`
- `AdminMcpToolMutationResponse`
- `listAdminMcpTools`
- `discoverAdminMcpTools`
- `updateAdminMcpTool`

- [x] **Step 3: Add tool review UI**

Under each MCP server card:

- Show reviewed/discovered tools.
- Show risk, default permission, visibility, status, and discovered timestamp.
- Show discovery controls only for `canMutateRegistry`.
- Show edit controls only for `canMutateRegistry`.

- [x] **Step 4: Verify web tests**

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-management.test.tsx
pnpm --filter @pine-connect/web typecheck
```

Expected: focused web tests and typecheck pass.

## Task 5: Docs, Tracker, Reviews, And Merge

**Files:**

- Modify: `apps/docs/docs/operations/admin-dashboard.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify generated OpenAPI docs via docs build.

- [x] **Step 1: Update docs**

Document:

- Tool discovery route.
- OAuth endpoint discovery limitation.
- Safe discovery failure behavior.
- Default draft/hidden/ask-user behavior.
- Tool metadata update behavior.
- Audit and masking boundary.

- [x] **Step 2: Update tracker**

Add:

```markdown
- [x] Create Slice 24 Tool Discovery And Metadata Review implementation plan.
- [x] Complete Slice 24 Tool Discovery And Metadata Review. Slice 24 added safe MCP tools/list discovery, sanitized tool persistence, admin tool review APIs, generated OpenAPI docs, audit-safe discovery events, and admin UI controls for discovery and metadata classification.
```

- [x] **Step 3: Verification**

Run:

```bash
set -a; source /Users/arelligoutham/Desktop/pine-connect/.env; set +a; pnpm --filter @pine-connect/docs build
pnpm --filter @pine-connect/router test
pnpm --filter @pine-connect/api test
pnpm --filter @pine-connect/web test
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
pnpm typecheck
git diff --check
```

Expected: all required checks pass. Existing Docusaurus `SchemaTabs` and CSS minimizer warnings may appear.

- [x] Verification completed:

- `pnpm --filter @pine-connect/docs build`
- `set -a; source /Users/arelligoutham/Desktop/pine-connect/.env; set +a; pnpm --filter @pine-connect/api test`
- `pnpm --filter @pine-connect/web test`
- `pnpm --filter @pine-connect/router test`
- `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts registry-migration-provider.test.ts auth-migration-provider.test.ts mcp-oauth-migration-provider.test.ts`
- `pnpm typecheck`
- `git diff --check`

- [x] **Step 4: Final reviews and merge**

Run spec compliance review and code quality review. Fix findings. Merge to `main`, remove `.worktrees/slice-24-tool-discovery-review`, delete the branch, then proceed to Slice 25.

Final review findings were addressed before merge:

- Provider-native tool names are preserved only for provider calls and are not normalized into runtime invocation semantics.
- Discovery persistence is transactional and returns persisted rows for the current discovery batch.
- Invalid provider discovery payloads return safe operational failures instead of raw parse exceptions.
- Missing MCP servers return `404` from the admin tool list API.
- Admin UI surfaces safe endpoint/tool load failures instead of swallowing them.
- Admin and runtime audit metadata use safe Pine Connect wire names instead of provider-native tool names.
- OpenAPI status docs include the `404` response on the admin tool list route.
- Generated wire names are bounded for long valid provider/server/tool names.
