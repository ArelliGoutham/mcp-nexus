# Slice 50 Organization Marketplace Controls And Policy Templates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Inline execution is not allowed for Phase 5 unless the user explicitly overrides it for this slice. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add persisted organization marketplace controls, reusable policy templates, and server-side policy enforcement for marketplace discovery and runtime MCP tool exposure.

**Architecture:** Introduce a small organization policy domain in registry/auth/db layers, persist organization membership and policy state in PostgreSQL, expose admin policy APIs, and inject one policy evaluator into marketplace and runtime boundaries. UI surfaces consume safe policy DTOs only.

**Tech Stack:** TypeScript, Fastify, Zod, Kysely/PostgreSQL, Vitest, Next.js React components, OpenAPI generation, Docusaurus, existing Pine Connect audit/logging/masking patterns.

---

## Required References

- `docs/engineering/agent-development-process.md`
- `docs/product/2026-05-05-pine-connect-product.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/product/2026-05-15-pine-connect-phase-5-marketplace-commercialization.md`
- `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- `docs/superpowers/specs/2026-05-16-slice-50-org-marketplace-controls-policy-templates-design.md`

## Worktree

- Branch: `codex/slice-50-org-marketplace-policy`
- Worktree: `.worktrees/slice-50-org-marketplace-policy`

## Cross-Task Review Gate

After each implementation task:

- [x] **Independent review:** Use a fresh reviewer agent before starting the next task.
- [x] **Spec check:** Confirm output matches the Slice 50 design, Phase 5 roadmap, and product doc.
- [x] **Code-quality review:** Check architecture boundaries, TSDoc, type exports, no route-owned business decisions, no large unrelated refactors.
- [x] **Audit review:** Confirm whether audit is applicable and implemented with safe metadata.
- [x] **Observability review:** Confirm request IDs, safe errors, bounded queries, and no secret-bearing logs.
- [x] **Security/masking review:** Confirm no endpoint URLs, auth refs, tokens, auth codes, cookies, raw payloads, user emails, or provider responses leak.
- [x] **Focused verification:** Run the exact focused commands listed for the task.

## File Ownership Map

### Domain And Auth

- Modify: `packages/auth/src/auth-schemas.ts`
- Modify: `packages/auth/src/index.ts`
- Modify: `packages/auth/src/__tests__/auth-schemas.test.ts`
- Modify: `apps/api/src/auth/keycloak-auth-adapter.ts`
- Modify: `apps/api/src/__tests__/keycloak-auth-adapter.test.ts`
- Modify: `infra/keycloak/pine-connect-realm.json`
- Create: `packages/registry/src/organization-marketplace-policy.ts`
- Modify: `packages/registry/src/index.ts`
- Create: `packages/registry/src/__tests__/organization-marketplace-policy.test.ts`
- Modify: `packages/audit/src/audit-schemas.ts`
- Modify: `packages/audit/src/__tests__/audit-schemas.test.ts`

### Database Persistence

- Modify: `packages/db/src/database.ts`
- Create: `packages/db/src/migrations/0021_create_organization_marketplace_policies.ts`
- Modify: `packages/db/src/migrator.ts`
- Create: `packages/db/src/organizations/kysely-organization-policy-repository.ts`
- Modify: `packages/db/src/index.ts`
- Modify: `packages/db/src/__tests__/migration-provider.test.ts`
- Create: `packages/db/src/__tests__/organization-policy-repository.test.ts`

### API Services And Runtime Wiring

- Create: `apps/api/src/organizations/organization-marketplace-policy-service.ts`
- Create: `apps/api/src/organizations/current-organization.ts`
- Modify: `apps/api/src/marketplace/user-marketplace-service.ts`
- Modify: `apps/api/src/routes/marketplace-route.ts`
- Modify: `apps/api/src/routes/admin-route.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`
- Modify: `packages/router/src/runtime-policy-service.ts`
- Modify: `packages/router/src/router-schemas.ts`
- Modify: `packages/router/src/__tests__/runtime-policy-service.test.ts`
- Create: `apps/api/src/__tests__/organization-marketplace-policy-route.test.ts`
- Modify: `apps/api/src/__tests__/user-marketplace-route.test.ts`
- Modify: `apps/api/src/__tests__/mcp-route.test.ts`
- Modify: `apps/api/src/__tests__/api-service-factory.test.ts`

### Web UI

- Modify: `apps/web/src/lib/admin-api-client.ts`
- Modify: `apps/web/src/lib/marketplace-api-client.ts`
- Modify: `apps/web/src/components/admin/admin-shell.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Modify: `apps/web/src/components/marketplace-listing-grid-view.tsx`
- Modify: `apps/web/src/components/marketplace-listing-detail-view.tsx`
- Modify: `apps/web/src/components/admin/admin-shell.test.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- Modify: `apps/web/src/components/__tests__/marketplace-listing-grid-view.test.tsx`
- Modify: `apps/web/src/components/__tests__/marketplace-listing-detail-view.test.tsx`

### Docs And OpenAPI

- Modify: `apps/docs/sidebars.ts`
- Create: `apps/docs/docs/operations/organization-marketplace-policy.md`
- Modify: `apps/docs/docs/marketplace/user-marketplace.md`
- Modify: `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Generated: `apps/docs/static/openapi/pine-connect-api.json`
- Generated: `apps/docs/docs/api-reference/generated/*organization*marketplace*`

## Task 1: Policy Domain, Role, And Audit Contract

**Files:**
- Modify: `packages/auth/src/auth-schemas.ts`
- Modify: `packages/auth/src/__tests__/auth-schemas.test.ts`
- Modify: `apps/api/src/auth/keycloak-auth-adapter.ts`
- Modify: `apps/api/src/__tests__/keycloak-auth-adapter.test.ts`
- Modify: `infra/keycloak/pine-connect-realm.json`
- Create: `packages/registry/src/organization-marketplace-policy.ts`
- Modify: `packages/registry/src/index.ts`
- Create: `packages/registry/src/__tests__/organization-marketplace-policy.test.ts`
- Modify: `packages/audit/src/audit-schemas.ts`
- Modify: `packages/audit/src/__tests__/audit-schemas.test.ts`

- [x] **Step 1: Write failing auth and policy catalog tests**

Cover:

- `organization_admin` is a recognized Pine role.
- Keycloak role mapper preserves `organization_admin`.
- policy template catalog contains `balanced_marketplace`, `low_risk_only`, `approved_quick_commerce`, `provider_allowlist`, and `category_allowlist`.
- explicit block wins over allow.
- default block requires an allow match.
- risk-class policy denies high/restricted where configured.
- template catalog entries are immutable code-owned DTOs.

Run:

```bash
pnpm --filter @pine-connect/auth test -- auth-schemas.test.ts
pnpm --filter @pine-connect/api test -- keycloak-auth-adapter.test.ts
pnpm --filter @pine-connect/registry test -- organization-marketplace-policy.test.ts
```

Expected: fail because role and policy domain do not exist.

- [x] **Step 2: Implement role and policy catalog/evaluator**

Add:

- `organization_admin` to role schemas and Keycloak realm fixture.
- `OrganizationMarketplacePolicyTemplate`.
- `organizationMarketplacePolicyTemplates`.
- `evaluateOrganizationMarketplacePolicy`.
- bounded slugs/risk-class validation.

- [x] **Step 3: Write failing audit schema tests**

Cover strict metadata for:

- `organization.marketplace_policy_updated`
- `organization.marketplace_policy_template_applied`
- `organization.marketplace_policy_access_denied`
- `organization.marketplace_policy_runtime_denied`

Reject metadata with tokens, endpoint URLs, user emails, raw tool arguments, raw provider responses, auth refs, auth codes, cookies, and unknown keys.

Run:

```bash
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts
```

Expected: fail until audit event schemas exist.

- [x] **Step 4: Implement audit schema**

Add strict event schemas with safe organization, environment, provider, MCP, risk class, template, decision, and reason metadata.

- [x] **Step 5: Verify Task 1**

Run:

```bash
pnpm --filter @pine-connect/auth test -- auth-schemas.test.ts
pnpm --filter @pine-connect/api test -- keycloak-auth-adapter.test.ts
pnpm --filter @pine-connect/registry test -- organization-marketplace-policy.test.ts
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts
pnpm --filter @pine-connect/auth lint
pnpm --filter @pine-connect/registry lint
pnpm --filter @pine-connect/audit lint
pnpm --filter @pine-connect/auth typecheck
pnpm --filter @pine-connect/registry typecheck
pnpm --filter @pine-connect/audit typecheck
```

- [x] **Step 6: Task review gate**

Audit eligibility: applicable because policy audit event contracts are added. Observability eligibility: not applicable because this task defines pure domain/contracts.

## Task 2: Organization Policy Persistence

**Files:**
- Modify: `packages/db/src/database.ts`
- Create: `packages/db/src/migrations/0021_create_organization_marketplace_policies.ts`
- Modify: `packages/db/src/migrator.ts`
- Create: `packages/db/src/organizations/kysely-organization-policy-repository.ts`
- Modify: `packages/db/src/index.ts`
- Modify: `packages/db/src/__tests__/migration-provider.test.ts`
- Create: `packages/db/src/__tests__/organization-policy-repository.test.ts`

- [x] **Step 1: Write failing DB tests**

Cover:

- migration provider includes `0021_create_organization_marketplace_policies`;
- organizations and memberships persist;
- active admin membership is required for mutation authorization helper reads;
- only one active policy exists per organization/environment;
- applying a template creates/updates an active policy;
- explicit policy update normalizes bounded arrays and MCP server refs;
- policy reads return safe DTOs without user email or secrets.

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- organization-policy-repository.test.ts migration-provider.test.ts
```

Expected: fail because migration and repository do not exist.

- [x] **Step 2: Add migration and database types**

Create:

- `pine_organizations`
- `pine_organization_memberships`
- `organization_marketplace_policies`

Add indexes for:

- organization slug;
- membership user/status;
- active policy by organization/environment;
- blocked/allowed provider/category lookup where practical.

- [x] **Step 3: Implement repository**

Repository methods:

- `ensureLocalDefaultOrganization(input)`
- `findActiveMembershipForUser(input)`
- `listPolicyTemplates()`
- `getPolicyForOrganization(input)`
- `upsertPolicy(input)`
- `applyTemplate(input)`
- `findPolicyForUser(input)`

The repository must not write audit events.

- [x] **Step 4: Verify Task 2**

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- organization-policy-repository.test.ts migration-provider.test.ts
pnpm --filter @pine-connect/db lint
pnpm --filter @pine-connect/db typecheck
```

- [x] **Step 5: Task review gate**

Audit eligibility: not applicable because persistence does not emit audit. Observability eligibility: applicable because policy lookup is a hot-path dependency for runtime and marketplace reads.

## Task 3: Admin Policy APIs And Service

**Files:**
- Create: `apps/api/src/organizations/organization-marketplace-policy-service.ts`
- Create: `apps/api/src/organizations/current-organization.ts`
- Modify: `apps/api/src/routes/admin-route.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`
- Create: `apps/api/src/__tests__/organization-marketplace-policy-route.test.ts`
- Modify: `apps/api/src/__tests__/api-service-factory.test.ts`

- [x] **Step 1: Write failing route/service tests**

Cover:

- `organization_admin` with active admin membership can read and update own organization policy.
- `organization_admin` without membership receives 403 and safe audit.
- end users cannot mutate policy.
- readonly admin can read but not mutate.
- applying a template writes an audit event with template key and no raw rule payload.
- unsafe or oversized slugs/risk classes are rejected.
- APIs return safe messages and do not include endpoint URLs or user emails.

Run:

```bash
pnpm --filter @pine-connect/api test -- organization-marketplace-policy-route.test.ts
```

Expected: fail because APIs do not exist.

- [x] **Step 2: Implement service**

Service owns:

- current organization resolution;
- role plus membership enforcement;
- template application;
- policy upsert;
- audit events for allow/deny;
- safe errors.

Routes only parse input and call service.

- [x] **Step 3: Register routes and OpenAPI schemas**

Add:

- `GET /admin/organizations/marketplace-policy/templates`
- `GET /admin/organizations/:organizationId/marketplace-policy`
- `PUT /admin/organizations/:organizationId/marketplace-policy`
- `POST /admin/organizations/:organizationId/marketplace-policy/apply-template`

- [x] **Step 4: Verify Task 3**

Run:

```bash
pnpm --filter @pine-connect/api test -- organization-marketplace-policy-route.test.ts api-service-factory.test.ts
pnpm --filter @pine-connect/api lint
pnpm --filter @pine-connect/api typecheck
```

- [x] **Step 5: Task review gate**

Audit eligibility: applicable because policy reads/mutations and denies are role-sensitive. Observability eligibility: applicable because this adds operational policy APIs.

## Task 4: Marketplace And Runtime Enforcement

**Files:**
- Modify: `apps/api/src/marketplace/user-marketplace-service.ts`
- Modify: `apps/api/src/routes/marketplace-route.ts`
- Modify: `packages/router/src/runtime-policy-service.ts`
- Modify: `packages/router/src/router-schemas.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/__tests__/user-marketplace-route.test.ts`
- Modify: `apps/api/src/__tests__/mcp-route.test.ts`
- Modify: `packages/router/src/__tests__/runtime-policy-service.test.ts`

- [x] **Step 1: Write failing marketplace/runtime tests**

Cover:

- marketplace list omits provider/category/risk-blocked listings server-side;
- marketplace detail returns safe not-found for blocked direct URL;
- blocked detail writes safe deny audit;
- runtime `tools/list` omits blocked tools;
- runtime `tools/call` denies `organization_policy_blocked` before token resolution/provider call;
- default-block policy denies when no allow rule matches;
- missing organization/policy fails closed.

Run:

```bash
pnpm --filter @pine-connect/api test -- user-marketplace-route.test.ts mcp-route.test.ts
pnpm --filter @pine-connect/router test -- runtime-policy-service.test.ts
```

Expected: fail because policy evaluator is not wired into marketplace/runtime.

- [x] **Step 2: Wire marketplace policy**

Inject organization policy repository/service into `UserMarketplaceService`. Evaluate listing category/provider/MCP/risk metadata after repository reads and before DTO return. Do not rely only on SQL filters unless the same service policy is still applied.

- [x] **Step 3: Wire runtime policy**

Inject policy resolver into `RuntimePolicyService`. Evaluate resolved provider/MCP/category/tool risk before connection/token/permission checks that could reveal state or touch provider credentials.

- [x] **Step 4: Verify Task 4**

Run:

```bash
pnpm --filter @pine-connect/api test -- user-marketplace-route.test.ts mcp-route.test.ts
pnpm --filter @pine-connect/router test -- runtime-policy-service.test.ts
pnpm --filter @pine-connect/api lint
pnpm --filter @pine-connect/router lint
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/router typecheck
```

- [x] **Step 5: Task review gate**

Audit eligibility: applicable because runtime/listing allow/deny decisions change. Observability eligibility: applicable because runtime policy is a hot path.

## Task 5: Web UI Policy Surfaces

**Files:**
- Modify: `apps/web/src/lib/admin-api-client.ts`
- Modify: `apps/web/src/lib/marketplace-api-client.ts`
- Modify: `apps/web/src/components/admin/admin-shell.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Modify: `apps/web/src/components/marketplace-listing-grid-view.tsx`
- Modify: `apps/web/src/components/marketplace-listing-detail-view.tsx`
- Modify: `apps/web/src/components/admin/admin-shell.test.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- Modify: `apps/web/src/components/__tests__/marketplace-listing-grid-view.test.tsx`
- Modify: `apps/web/src/components/__tests__/marketplace-listing-detail-view.test.tsx`

- [x] **Step 1: Write failing UI/client tests**

Cover:

- admin shell includes organization policy navigation.
- policy workspace renders templates and current policy.
- mutation buttons are disabled without server mutation capability.
- marketplace list/detail show safe "blocked by organization policy" state.
- client sanitizers reject unsafe policy API payload keys.

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-shell.test.tsx admin-registry-overview.test.tsx marketplace-listing-grid-view.test.tsx marketplace-listing-detail-view.test.tsx admin-api-client.test.ts marketplace-api-client.test.ts
```

Expected: fail until UI/client support exists.

- [x] **Step 2: Implement admin client and workspace**

Add safe DTOs and API calls for policy templates and policy mutations. Render a compact policy workspace in admin UI without exposing raw internal IDs except safe organization ID where required by API links.

- [x] **Step 3: Implement customer policy states**

Map `organization_policy_blocked` and `blocked_by_policy` to clear marketplace states. Do not expose policy internals to end users.

- [x] **Step 4: Verify Task 5**

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-shell.test.tsx admin-registry-overview.test.tsx marketplace-listing-grid-view.test.tsx marketplace-listing-detail-view.test.tsx admin-api-client.test.ts marketplace-api-client.test.ts
pnpm --filter @pine-connect/web lint
pnpm --filter @pine-connect/web typecheck
```

- [x] **Step 5: Task review gate**

Audit eligibility: not applicable because UI does not write audit directly. Observability eligibility: not applicable because this task only renders existing API state.

## Task 6: Docs, OpenAPI, Tracker, And Release Notes

**Files:**
- Modify: `apps/docs/sidebars.ts`
- Create: `apps/docs/docs/operations/organization-marketplace-policy.md`
- Modify: `apps/docs/docs/marketplace/user-marketplace.md`
- Modify: `apps/docs/static/openapi/pine-connect-api.json`
- Modify generated docs under `apps/docs/docs/api-reference/generated/`
- Modify: `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`

- [x] **Step 1: Generate OpenAPI docs**

Run:

```bash
pnpm docs:openapi
```

Expected: organization marketplace policy routes appear in static OpenAPI and generated docs.

- [x] **Step 2: Add Docusaurus operations guide**

Document:

- organization policy concepts;
- templates;
- local org admin testing;
- runtime enforcement;
- audit and masking boundaries;
- what remains out of scope.

- [x] **Step 3: Update roadmap and tracker**

Check off Slice 50 deliverables and note residual boundary that commercial usage reporting remains Slice 51.

- [x] **Step 4: Verify docs**

Run:

```bash
pnpm --filter @pine-connect/docs build
rg -n "token|refresh_token|authorization code|password|secret|raw provider|payload" apps/docs/docs/operations/organization-marketplace-policy.md docs/superpowers/specs/2026-05-16-slice-50-org-marketplace-controls-policy-templates-design.md
```

Expected: docs build passes; sensitive scan returns only boundary/prohibition language.

- [x] **Step 5: Task review gate**

Audit eligibility: not applicable for docs. Observability eligibility: not applicable for docs.

## Task 7: Final Verification And Merge Readiness

- [x] **Step 1: Run full focused suite**

```bash
pnpm --filter @pine-connect/auth test -- auth-schemas.test.ts
pnpm --filter @pine-connect/registry test -- organization-marketplace-policy.test.ts
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- organization-policy-repository.test.ts migration-provider.test.ts
pnpm --filter @pine-connect/api test -- organization-marketplace-policy-route.test.ts user-marketplace-route.test.ts mcp-route.test.ts api-service-factory.test.ts
pnpm --filter @pine-connect/router test -- runtime-policy-service.test.ts
pnpm --filter @pine-connect/web test -- admin-shell.test.tsx admin-registry-overview.test.tsx marketplace-listing-grid-view.test.tsx marketplace-listing-detail-view.test.tsx admin-api-client.test.ts marketplace-api-client.test.ts
pnpm --filter @pine-connect/docs build
```

- [x] **Step 2: Run broad suite**

```bash
pnpm lint
pnpm typecheck
pnpm test
git diff --check
```

- [x] **Step 3: Final review**

Use a fresh reviewer to check full Slice 50 spec compliance, code quality, audit, observability, security/masking, and production-grade configuration.

Final review completed. No blocking findings. Follow-up noted: policy-hidden `tools/list` omissions do not emit one audit event per omitted tool; runtime `tools/call` denials are audited.

- [x] **Step 4: Commit and merge locally**

Commit message:

```bash
feat: enforce organization marketplace policy
```

Merge the worktree branch into local `main` only after final verification passes.
