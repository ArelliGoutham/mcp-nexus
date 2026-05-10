# Slice 23 Environment Endpoint Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Workers must also follow `docs/engineering/agent-development-process.md`, including TDD, spec compliance review, code quality review, audit eligibility review, observability eligibility review, and final verification.

**Goal:** Let Pine Connect admins manage environment-specific MCP endpoint metadata from the admin dashboard without exposing secrets or allowing no-auth production endpoints.

**Architecture:** Extend the Slice 21/22 admin boundary. Endpoint domain schemas and repository contracts live in `packages/registry`; Kysely persistence lives in `packages/db`; RBAC, audit orchestration, and safe HTTP response mapping live in `apps/api/src/admin` and `apps/api/src/routes/admin-route.ts`; admin UI and client-side response guards live in `apps/web/src/components/admin` and `apps/web/src/lib/admin-api-client.ts`. Endpoint URLs and auth config refs are write-only from the browser perspective after mutation submit: admin read/mutation responses may return masked host/path summaries but must not return raw endpoint URLs, query strings, credentials, tokens, cookies, auth codes, callback state, or raw provider responses.

**Tech Stack:** TypeScript, Fastify, Kysely/PostgreSQL, Zod, Next.js, Vitest, Docusaurus/OpenAPI.

---

## Slice Boundary

Slice 23 covers MCP endpoint create/update and environment-aware endpoint display.

In scope:

- Admin read API for endpoints under one provider/MCP server.
- `pine_admin` create/update APIs for endpoint metadata.
- Environment, transport, auth type, auth config ref, and status validation.
- Production guard: `authType: none` is rejected for `environment: prod`.
- Auth-boundary guard: OAuth endpoint auth config refs must match MCP server auth boundary.
- Safe endpoint display that masks raw endpoint URL and auth config ref.
- Audit events for endpoint create/update with safe metadata only.
- Admin UI forms for endpoint create/update, gated by `canMutateRegistry`.
- OpenAPI/docs/tracker updates.

Out of scope:

- Tool discovery from endpoints. That is Slice 24.
- Provider health checks. That is Slice 26.
- Status propagation beyond existing runtime endpoint status checks. Additional status controls are Slice 25.
- Production promotion workflows. They are deferred until later Phase 2 work.

## Required Safety Rules

- Never return raw `endpointUrl` or `authConfigRef` in admin list or mutation responses.
- Never log raw endpoint URLs, auth config refs, tokens, cookies, auth codes, callback state, or request bodies.
- No-auth endpoint type is blocked for production at schema, route, and repository/persistence boundaries.
- Read-only and security admins can view endpoint metadata summaries but cannot create or update endpoints.
- Admin mutation audit metadata may include provider slug, MCP server slug, endpoint environment, transport, auth type, previous/new status, changed fields, and a safe endpoint host/path summary. It must not include query strings, credentials, or auth config refs.

## Task 1: Registry Endpoint Contracts And Persistence

**Files:**

- Modify: `packages/registry/src/registry-schemas.ts`
- Modify: `packages/registry/src/registry-repository.ts`
- Modify: `packages/db/src/registry/kysely-registry-repository.ts`
- Test: `packages/registry/src/__tests__/registry-schemas.test.ts`
- Test: `packages/db/src/__tests__/registry-repository.test.ts`

- [ ] **Step 1: Write failing endpoint schema tests**

Add tests proving:

- `mcpEndpointInputSchema` accepts local/dev/uat/prod OAuth endpoints with matching auth refs.
- `mcpEndpointInputSchema` rejects prod no-auth endpoints.
- `mcpEndpointInputSchema` rejects URLs with credentials.
- `adminMcpEndpointSafeSummarySchema` parses safe endpoint summaries without raw URL/auth config ref fields.

Run:

```bash
pnpm --filter @pine-connect/registry test -- registry-schemas.test.ts
```

Expected: new safe-summary schema test fails because the schema does not exist yet.

- [ ] **Step 2: Add endpoint admin types and schemas**

In `packages/registry/src/registry-schemas.ts`, add:

- `mcpEndpointUpdateInputSchema`, same editable fields as create except provider/server slugs come from route params.
- `adminMcpEndpointSafeSummarySchema` for `{ id, providerSlug, mcpServerSlug, environment, endpointHost, endpointPath, transport, authType, hasAuthConfigRef, status }`.
- Export inferred types.

The safe summary must not include `endpointUrl` or `authConfigRef`.

- [ ] **Step 3: Write failing DB repository tests**

Add tests proving:

- `listAdminMcpEndpoints(providerSlug, mcpServerSlug)` returns all environments for that server with safe host/path and `hasAuthConfigRef`.
- `createAdminMcpEndpoint()` creates one endpoint and throws duplicate error on duplicate server/environment.
- `updateAdminMcpEndpoint()` updates an existing endpoint without creating a missing endpoint.
- Missing provider/server/endpoint returns `null` or the existing explicit not-found errors consistently with Slice 22.
- Prod no-auth and auth-boundary mismatches are rejected.

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
```

Expected: fails because endpoint admin repository methods do not exist.

- [ ] **Step 4: Implement strict endpoint repository methods**

Add to `RegistryRepository`:

- `listAdminMcpEndpoints(providerSlug, mcpServerSlug): Promise<readonly AdminMcpEndpointSummary[]>`
- `createAdminMcpEndpoint(input: McpEndpointInput): Promise<McpEndpointRecord>`
- `updateAdminMcpEndpoint(providerSlug, mcpServerSlug, environment, input: McpEndpointUpdateInput): Promise<McpEndpointRecord | null>`

In `KyselyRegistryRepository`, implement strict methods:

- Create uses `doNothing()` on `(mcp_server_id, environment)` and throws `MCP endpoint already exists: provider/server/environment`.
- Update returns `null` if provider, server, or endpoint is missing.
- Use existing `mcpEndpointInputSchema`/auth-boundary validation.
- Safe summaries derive `endpointHost` and `endpointPath` from `new URL(endpoint_url)` and never include query strings.

- [ ] **Step 5: Verify registry and DB tests pass**

Run:

```bash
pnpm --filter @pine-connect/registry test -- registry-schemas.test.ts
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
```

Expected: all focused tests pass.

## Task 2: Admin Mutation Service, Audit, And API Routes

**Files:**

- Modify: `apps/api/src/admin/admin-registry-audit.ts`
- Modify: `apps/api/src/admin/admin-registry-mutation-service.ts`
- Modify: `apps/api/src/routes/admin-route.ts`
- Modify: `apps/api/src/__tests__/admin-route.test.ts`
- Modify: `apps/api/src/admin/__tests__/admin-registry-mutation-service.test.ts`
- Modify: API test service stubs where required.

- [ ] **Step 1: Write failing service/audit tests**

Add tests proving endpoint create/update writes only safe audit metadata:

- event types `admin.mcp_endpoint_created` and `admin.mcp_endpoint_updated`
- target type `mcp_endpoint`
- metadata excludes `endpointUrl`, `authConfigRef`, `token`, `secret`, `cookie`, `code`, `state`
- update includes `previousStatus` and `newStatus`

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/admin/__tests__/admin-registry-mutation-service.test.ts
```

Expected: fails because endpoint audit/service methods do not exist.

- [ ] **Step 2: Implement endpoint audit helpers and service methods**

Add endpoint event type support to `admin-registry-audit.ts`.

Add service methods:

- `createMcpEndpoint({ actorUserId, requestId, input })`
- `updateMcpEndpoint({ actorUserId, requestId, providerSlug, mcpServerSlug, environment, input })`

Service must audit only successful mutations.

- [ ] **Step 3: Write failing admin route tests**

Add tests for:

- `GET /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints`
- `POST /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints`
- `PATCH /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints/:environment`
- readonly/security/end_user mutation blocks before repository calls.
- prod no-auth returns documented 400.
- duplicate endpoint create returns 409.
- missing endpoint update returns 404.
- auth-boundary mismatch returns safe 409.
- responses never contain raw endpoint URL/auth config ref/secrets.

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/__tests__/admin-route.test.ts
```

Expected: fails because routes do not exist.

- [ ] **Step 4: Implement admin endpoint routes**

Add route params schemas and body schemas.

Add HTTP routes:

- `GET /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints`
- `POST /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints`
- `PATCH /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints/:environment`

Use existing `requireAdmin`, validation, deny logging, and safe error response patterns.

Map errors:

- duplicate endpoint -> `409 registry_object_already_exists`
- auth-boundary mismatch -> `409 registry_mutation_conflict`
- missing provider/server/endpoint -> `404`
- invalid input -> `400 invalid_registry_mutation_input`

- [ ] **Step 5: Verify API tests pass**

Run:

```bash
pnpm --filter @pine-connect/api exec vitest run src/__tests__/admin-route.test.ts src/admin/__tests__/admin-registry-mutation-service.test.ts src/__tests__/openapi-generation.test.ts
```

Expected: all focused API tests pass.

## Task 3: Admin Web Endpoint Management UI

**Files:**

- Modify: `apps/web/src/lib/admin-api-client.ts`
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-management.test.tsx`
- Modify: `apps/web/src/app/globals.css` only if additional compact form/table styling is needed.

- [ ] **Step 1: Write failing web API client/UI tests**

Add tests proving:

- Read-only admins can see safe endpoint rows but no endpoint mutation buttons.
- `pine_admin` can open a create endpoint form from an MCP server card.
- Submitting creates `POST /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints`.
- Editing an endpoint calls the PATCH endpoint.
- Raw `endpointUrl` and `authConfigRef` from an unsafe response cause the web client validator to reject the response.

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-management.test.tsx
```

Expected: fails because endpoint client/UI methods do not exist.

- [ ] **Step 2: Add web client endpoint DTOs and methods**

Add types and validators:

- `AdminMcpEndpointSummary`
- `AdminMcpEndpointsResponse`
- `AdminMcpEndpointMutationResponse`
- `CreateAdminMcpEndpointInput`
- `UpdateAdminMcpEndpointInput`

Add methods:

- `listAdminMcpEndpoints(providerSlug, mcpServerSlug)`
- `createAdminMcpEndpoint(providerSlug, mcpServerSlug, input)`
- `updateAdminMcpEndpoint(providerSlug, mcpServerSlug, environment, input)`

Extend unsafe key validation to endpoint mutation responses.

- [ ] **Step 3: Add endpoint UI into admin registry overview**

Extend `LoadedAdminRegistry` with endpoints by provider/server key.

In each MCP server card:

- Show endpoint summaries grouped by environment.
- Show safe host/path only.
- Show transport, auth type, auth config presence, and status.
- If `canMutateRegistry`, show `New endpoint` and `Edit endpoint` actions.

Endpoint form fields:

- environment: local/dev/uat/prod
- endpoint URL: text input used only for submit
- transport: streamable_http/sse
- auth type: none/oauth2
- auth config ref: optional/required by auth type
- status: draft/active/disabled/archived

- [ ] **Step 4: Verify web tests pass**

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-management.test.tsx
pnpm --filter @pine-connect/web typecheck
```

Expected: all focused web tests and web typecheck pass.

## Task 4: Docs, Tracker, And Slice Completion

**Files:**

- Modify: `apps/docs/docs/operations/admin-dashboard.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md` only if a Slice 23 nuance must be clarified.
- Modify generated OpenAPI docs via `pnpm --filter @pine-connect/docs build` with env loaded.

- [ ] **Step 1: Update operations docs**

Document Slice 23:

- endpoint management routes
- no-auth prod guard
- safe endpoint display
- endpoint audit fields
- read-only mutation behavior

- [ ] **Step 2: Update phase tracker**

Add:

```markdown
- [x] Create Slice 23 Environment Endpoint Management implementation plan.
- [x] Complete Slice 23 Environment Endpoint Management. Slice 23 added environment-specific MCP endpoint create/update workflows, production no-auth guards, safe endpoint summaries, endpoint mutation audit events, generated OpenAPI docs, and endpoint management UI controls gated by admin RBAC.
```

- [ ] **Step 3: Generate docs and run verification**

Run:

```bash
set -a; source .env; set +a; pnpm --filter @pine-connect/docs build
pnpm --filter @pine-connect/api test
pnpm --filter @pine-connect/web test
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
pnpm typecheck
git diff --check
```

Expected: all required checks pass. Docusaurus may emit the existing `SchemaTabs` and CSS minimizer warnings; no new warning class should be introduced.

- [ ] **Step 4: Final reviews and merge**

Run spec compliance review and code quality review for Slice 23. Fix all findings. Merge to `main`, remove `.worktrees/slice-23-endpoint-management`, delete the branch, then proceed to Slice 24.

