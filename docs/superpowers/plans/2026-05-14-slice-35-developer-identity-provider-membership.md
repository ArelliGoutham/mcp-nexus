# Slice 35 Developer Identity And Provider Membership Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` for inline execution. Steps use checkbox (`- [ ]`) syntax for tracking. Current user constraint: implement inline only; do not dispatch subagents unless the user explicitly re-enables them.

**Goal:** Add the Phase 4 identity, role, provider-membership, and ownership-policy foundation for external provider developers.

**Architecture:** Extend existing auth roles with `provider_developer`, add a Kysely-backed provider developer membership repository, and enforce provider ownership through a small testable authorization policy outside route handlers. Add developer-session and admin membership APIs with masked audit events, while leaving the full developer portal shell to Slice 36.

**Tech Stack:** TypeScript, Zod, Kysely/PostgreSQL migrations, Fastify routes, existing Pine Connect auth/audit/db packages, Keycloak local realm fixture, Vitest, OpenAPI generation, Docusaurus docs.

---

## Source Documents

- `docs/engineering/agent-development-process.md`
- `docs/engineering/module-boundaries.md`
- `docs/superpowers/specs/2026-05-14-slice-35-developer-identity-provider-membership-design.md`
- `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
- `docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

## Scope Decision

Slice 35 is API-first. It adds the role, membership model, ownership policy, server-side APIs, audit behavior, OpenAPI, and docs. It does not build the full developer portal shell or provider submission forms; those begin in Slice 36 and Slice 37.

## File Map

- Modify: `packages/auth/src/auth-schemas.ts`
  Add `provider_developer` to the recognized Pine role schema.
- Modify: `packages/auth/src/__tests__/auth-schemas.test.ts`
  Cover the new role in shared auth schemas.
- Modify: `apps/api/src/auth/keycloak-auth-adapter.ts`
  Map `provider_developer` from Keycloak claims.
- Modify: `apps/api/src/__tests__/keycloak-auth-adapter.test.ts`
  Verify Keycloak role mapping includes `provider_developer`.
- Modify: `infra/keycloak/pine-connect-realm.json`
  Add local role and deterministic local provider developer user.
- Create: `packages/auth/src/developer-authorization-policy.ts`
  Define provider developer membership DTOs and server-side ownership decisions.
- Create: `packages/auth/src/__tests__/developer-authorization-policy.test.ts`
  TDD coverage for active, inactive, wrong-provider, end-user, and admin-as-admin decisions.
- Modify: `packages/auth/src/index.ts`
  Export developer authorization policy types and functions.
- Create: `packages/db/src/migrations/0012_create_provider_developer_memberships.ts`
  Add membership table with safe constraints and indexes.
- Modify: `packages/db/src/database.ts`
  Add `ProviderDeveloperMembershipTable` and database map entry.
- Create: `packages/db/src/developer/kysely-developer-membership-repository.ts`
  Add Kysely membership repository.
- Create: `packages/db/src/__tests__/developer-membership-repository.test.ts`
  Cover create/update/list/active lookup and provider FK behavior.
- Modify: `packages/db/src/index.ts`
  Export the repository.
- Modify: `packages/audit/src/audit-schemas.ts`
  Add developer membership/session audit event types.
- Modify: `packages/audit/src/__tests__/audit-schemas.test.ts`
  Cover safe developer audit event metadata and sensitive rejection.
- Create: `apps/api/src/developer/developer-session-service.ts`
  Resolve developer session capabilities and owned provider memberships.
- Create: `apps/api/src/developer/developer-route.ts`
  Add `GET /developer/session`.
- Create: `apps/api/src/admin/admin-provider-membership-service.ts`
  Add admin membership read/write service with pre-mutation audit.
- Modify: `apps/api/src/routes/admin-route.ts`
  Add admin membership routes.
- Modify: `apps/api/src/runtime/api-service-factory.ts`
  Wire the membership repository into the production service bundle.
- Modify: `apps/api/src/app.ts`
  Register developer route.
- Create: `apps/api/src/__tests__/developer-session-route.test.ts`
  Cover developer session route behavior.
- Create: `apps/api/src/__tests__/admin-provider-membership-route.test.ts`
  Cover admin membership routes and RBAC.
- Modify: `apps/api/src/__tests__/api-service-factory.test.ts`
  Verify production factory exposes membership repository.
- Modify: `apps/api/src/openapi/http-schemas.ts`
  Add developer/admin membership response schemas where needed.
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`
  Verify new endpoints are documented.
- Run: `pnpm docs:openapi`
  Refresh generated OpenAPI docs after routes exist.
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
  Record Slice 35 completion after verification.
- Modify: `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
  Record Slice 35 implementation evidence after verification.
- Modify: `docs/development/auth-local-testing.md` or nearest existing local auth docs
  Document local provider developer role and user expectations.
- Modify: `apps/docs/docs/validation/overview.md` or relevant developer guide page
  Link the developer onboarding identity boundary.

## Actor And State Decisions

Actor behavior:

- `provider_developer`: developer onboarding APIs only when at least one active provider membership exists.
- `end_user`: customer APIs only; denied from developer onboarding APIs.
- `pine_admin`: can manage provider developer memberships through admin APIs.
- `pine_readonly_admin`: can list memberships but cannot mutate.
- `pine_security_admin`: can list memberships; mutation requires also having `pine_admin`.

Membership statuses:

- `active`
- `inactive`

Provider developer membership roles:

- `developer`
- `owner`

`owner` is provider-organization ownership. It is not a Pine admin role and cannot approve production registry changes.

## Audit And Observability Review

Audit eligibility: applicable. This slice adds identity, membership mutation, developer session, and denied-access behavior.

Required audit event semantics:

- `developer.session_accessed`
- `developer.access_denied`
- `developer.membership_created`
- `developer.membership_updated`
- `developer.membership_deactivated`

Audit metadata must include safe identifiers only:

- provider ID
- membership ID
- membership role/status
- decision
- reason
- request ID
- environment

Audit metadata must not include raw tokens, refresh tokens, auth codes, bearer tokens, cookies, session bindings, passwords, client secrets, endpoint secrets, provider response bodies, or provider OAuth material.

Observability eligibility: applicable. Developer session and membership APIs are authorization boundaries.

Observability compliance expectations:

- API denied paths log `requestId` and a reason code only.
- Failed membership persistence returns fail-closed `503` or `403` behavior without granting access.
- Logs do not include user credentials, cookies, session tokens, or provider secrets.
- Route handlers keep business decisions inside services or policies.

## Task 1: Extend Pine Roles And Local Identity Fixtures

**Files:**

- Modify: `packages/auth/src/auth-schemas.ts`
- Modify: `packages/auth/src/__tests__/auth-schemas.test.ts`
- Modify: `apps/api/src/auth/keycloak-auth-adapter.ts`
- Modify: `apps/api/src/__tests__/keycloak-auth-adapter.test.ts`
- Modify: `infra/keycloak/pine-connect-realm.json`

- [x] **Step 1: Write failing auth schema tests**

Update `packages/auth/src/__tests__/auth-schemas.test.ts` so the role list expectation includes the new role:

```ts
expect(pineRoleSchema.options).toEqual([
  'end_user',
  'pine_admin',
  'pine_security_admin',
  'pine_readonly_admin',
  'provider_developer',
]);
```

Add a session parsing assertion:

```ts
const parsed = pineSessionSchema.parse({
  id: '11111111-1111-4111-8111-111111111111',
  userId: '22222222-2222-4222-8222-222222222222',
  sessionBinding: 'binding',
  roles: ['provider_developer'],
  createdAt: new Date('2026-05-14T00:00:00.000Z'),
  expiresAt: new Date('2026-05-14T01:00:00.000Z'),
  revokedAt: null,
});

expect(parsed.roles).toEqual(['provider_developer']);
```

- [x] **Step 2: Run role schema test and verify RED**

Run:

```bash
pnpm --filter @pine-connect/auth test -- auth-schemas.test.ts
```

Expected: fail because `provider_developer` is not in `pineRoleSchema`.

- [x] **Step 3: Add `provider_developer` to shared role schema**

Modify `packages/auth/src/auth-schemas.ts`:

```ts
export const pineRoleSchema = z.enum([
  'end_user',
  'pine_admin',
  'pine_security_admin',
  'pine_readonly_admin',
  'provider_developer',
]);
```

- [x] **Step 4: Add failing Keycloak role mapping test**

In `apps/api/src/__tests__/keycloak-auth-adapter.test.ts`, add a test that constructs realm roles with `provider_developer` and expects the identity roles to include it.

Expected test shape:

```ts
expect(identity.roles).toEqual(['provider_developer']);
```

- [x] **Step 5: Run Keycloak test and verify RED**

Run:

```bash
pnpm --filter @pine-connect/api test -- keycloak-auth-adapter.test.ts
```

Expected: fail because `knownRoles` does not include `provider_developer`.

- [x] **Step 6: Add `provider_developer` to Keycloak role mapping**

Modify `apps/api/src/auth/keycloak-auth-adapter.ts`:

```ts
const knownRoles = new Set<PineRole>([
  'end_user',
  'pine_admin',
  'pine_security_admin',
  'pine_readonly_admin',
  'provider_developer',
]);
```

- [x] **Step 7: Add local Keycloak fixture role and user**

Modify `infra/keycloak/pine-connect-realm.json`:

- Add a realm role named `provider_developer`.
- Add a local user such as `local-developer@pineconnect.local`.
- Give that user realm role `provider_developer`.
- Keep password fixture local-only and consistent with the existing realm fixture pattern.

- [x] **Step 8: Verify GREEN**

Run:

```bash
pnpm --filter @pine-connect/auth test -- auth-schemas.test.ts
pnpm --filter @pine-connect/api test -- keycloak-auth-adapter.test.ts
```

Expected: both pass.

## Task 2: Add Developer Authorization Policy

**Files:**

- Create: `packages/auth/src/developer-authorization-policy.ts`
- Create: `packages/auth/src/__tests__/developer-authorization-policy.test.ts`
- Modify: `packages/auth/src/index.ts`

- [x] **Step 1: Write failing policy tests**

Create `packages/auth/src/__tests__/developer-authorization-policy.test.ts` with coverage for:

```ts
import { describe, expect, it } from 'vitest';
import {
  evaluateProviderDeveloperAccess,
  resolveDeveloperSessionCapabilities,
} from '../developer-authorization-policy.js';

const providerId = '11111111-1111-4111-8111-111111111111';

describe('developer authorization policy', () => {
  it('allows provider developers with active membership for the exact provider', () => {
    const decision = evaluateProviderDeveloperAccess({
      actor: {
        id: '22222222-2222-4222-8222-222222222222',
        roles: ['provider_developer'],
      },
      providerId,
      memberships: [
        {
          id: '33333333-3333-4333-8333-333333333333',
          providerId,
          providerSlug: 'swiggy',
          providerDisplayName: 'Swiggy',
          userId: '22222222-2222-4222-8222-222222222222',
          userSubject: 'keycloak|developer',
          userEmail: 'developer@example.test',
          displayName: 'Developer',
          membershipRole: 'developer',
          status: 'active',
        },
      ],
    });

    expect(decision).toEqual({
      allowed: true,
      reason: 'active_provider_membership',
      membershipId: '33333333-3333-4333-8333-333333333333',
    });
  });

  it('denies provider developers for a different provider', () => {
    const decision = evaluateProviderDeveloperAccess({
      actor: {
        id: '22222222-2222-4222-8222-222222222222',
        roles: ['provider_developer'],
      },
      providerId,
      memberships: [],
    });

    expect(decision).toEqual({
      allowed: false,
      reason: 'provider_membership_not_found',
    });
  });

  it('denies inactive memberships', () => {
    const decision = evaluateProviderDeveloperAccess({
      actor: {
        id: '22222222-2222-4222-8222-222222222222',
        roles: ['provider_developer'],
      },
      providerId,
      memberships: [
        {
          id: '33333333-3333-4333-8333-333333333333',
          providerId,
          providerSlug: 'swiggy',
          providerDisplayName: 'Swiggy',
          userId: '22222222-2222-4222-8222-222222222222',
          userSubject: 'keycloak|developer',
          userEmail: 'developer@example.test',
          displayName: 'Developer',
          membershipRole: 'owner',
          status: 'inactive',
        },
      ],
    });

    expect(decision).toEqual({
      allowed: false,
      reason: 'provider_membership_inactive',
    });
  });

  it('denies end users even if membership-like input is present', () => {
    const decision = evaluateProviderDeveloperAccess({
      actor: {
        id: '22222222-2222-4222-8222-222222222222',
        roles: ['end_user'],
      },
      providerId,
      memberships: [],
    });

    expect(decision).toEqual({
      allowed: false,
      reason: 'provider_developer_role_required',
    });
  });

  it('resolves developer portal capabilities only for active provider memberships', () => {
    const capabilities = resolveDeveloperSessionCapabilities({
      actor: {
        id: '22222222-2222-4222-8222-222222222222',
        roles: ['provider_developer'],
      },
      memberships: [],
    });

    expect(capabilities).toEqual({
      canAccessDeveloperPortal: false,
      canManageProviderSubmissions: false,
      reason: 'active_provider_membership_required',
    });
  });
});
```

- [x] **Step 2: Run policy test and verify RED**

Run:

```bash
pnpm --filter @pine-connect/auth test -- developer-authorization-policy.test.ts
```

Expected: fail because the module does not exist.

- [x] **Step 3: Implement minimal policy module**

Create `packages/auth/src/developer-authorization-policy.ts` with:

- `ProviderDeveloperMembershipStatus`
- `ProviderDeveloperMembershipRole`
- `ProviderDeveloperMembership`
- `DeveloperAccessDecision`
- `evaluateProviderDeveloperAccess`
- `resolveDeveloperSessionCapabilities`

Policy decisions must be pure functions with no database calls.

- [x] **Step 4: Export policy module**

Modify `packages/auth/src/index.ts`:

```ts
export * from './developer-authorization-policy.js';
```

- [x] **Step 5: Verify GREEN**

Run:

```bash
pnpm --filter @pine-connect/auth test -- developer-authorization-policy.test.ts auth-schemas.test.ts
```

Expected: pass.

## Task 3: Add Membership Persistence

**Files:**

- Create: `packages/db/src/migrations/0012_create_provider_developer_memberships.ts`
- Modify: `packages/db/src/database.ts`
- Create: `packages/db/src/developer/kysely-developer-membership-repository.ts`
- Create: `packages/db/src/__tests__/developer-membership-repository.test.ts`
- Modify: `packages/db/src/index.ts`

- [x] **Step 1: Write failing repository tests**

Create `packages/db/src/__tests__/developer-membership-repository.test.ts`.

Required behaviors:

- creates an active provider developer membership for an existing provider
- lists active memberships by Pine user ID
- lists admin membership summaries
- updates role/status without deleting the row
- denies missing provider IDs through FK constraints

Use existing database test helpers and `describe.skipIf(!runDatabaseTests)` pattern from repository tests.

- [x] **Step 2: Run repository test and verify RED**

Run:

```bash
pnpm --filter @pine-connect/db test -- developer-membership-repository.test.ts
```

Expected: fail because migration/table/repository do not exist.

- [x] **Step 3: Add migration**

Create `packages/db/src/migrations/0012_create_provider_developer_memberships.ts`:

```ts
import { sql } from 'kysely';
import type { Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists provider_developer_memberships (
      id uuid primary key default gen_random_uuid(),
      provider_id uuid not null references providers(id) on delete restrict,
      user_id uuid not null references pine_users(id) on delete restrict,
      user_subject text not null,
      user_email text not null,
      display_name text not null,
      role text not null check (role in ('developer', 'owner')),
      status text not null check (status in ('active', 'inactive')),
      created_by_user_id uuid references pine_users(id) on delete set null,
      updated_by_user_id uuid references pine_users(id) on delete set null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      constraint provider_developer_memberships_user_subject_check
        check (btrim(user_subject) <> ''),
      constraint provider_developer_memberships_user_email_check
        check (btrim(user_email) <> '' and position('@' in user_email) > 1),
      constraint provider_developer_memberships_display_name_check
        check (btrim(display_name) <> '')
    )
  `.execute(db);

  await sql`
    create unique index if not exists provider_developer_memberships_provider_subject_idx
      on provider_developer_memberships(provider_id, user_subject)
  `.execute(db);

  await sql`
    create index if not exists provider_developer_memberships_user_active_idx
      on provider_developer_memberships(user_id, status)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists provider_developer_memberships`.execute(db);
}
```

- [x] **Step 4: Add database table type**

Modify `packages/db/src/database.ts` with a `ProviderDeveloperMembershipTable` and add `provider_developer_memberships` to `PineDatabase`.

- [x] **Step 5: Implement repository**

Create `packages/db/src/developer/kysely-developer-membership-repository.ts` with methods:

```ts
createMembership(input)
updateMembership(membershipId, input)
listActiveMembershipsForUser(userId)
listAdminMemberships()
findMembershipById(membershipId)
```

The repository returns safe DTOs only; no secrets exist in this table.

- [x] **Step 6: Export repository**

Modify `packages/db/src/index.ts`:

```ts
export { KyselyDeveloperMembershipRepository } from './developer/kysely-developer-membership-repository.js';
```

- [x] **Step 7: Verify GREEN**

Run:

```bash
pnpm --filter @pine-connect/db test -- developer-membership-repository.test.ts migration-provider.test.ts
```

Expected: pass.

## Task 4: Add Developer Session API

**Files:**

- Create: `apps/api/src/developer/developer-session-service.ts`
- Create: `apps/api/src/developer/developer-route.ts`
- Create: `apps/api/src/__tests__/developer-session-route.test.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/app.ts`

- [x] **Step 1: Write failing route tests**

Create `apps/api/src/__tests__/developer-session-route.test.ts`.

Test cases:

- unauthenticated request returns `401`
- `end_user` returns `403`
- `provider_developer` with no active membership returns `403`
- `provider_developer` with active membership returns `200` and safe memberships
- repository failure returns fail-closed `503` and does not grant access
- denied access writes `developer.access_denied`
- successful access writes `developer.session_accessed`

- [x] **Step 2: Run route test and verify RED**

Run:

```bash
pnpm --filter @pine-connect/api test -- developer-session-route.test.ts
```

Expected: fail because `/developer/session` does not exist.

- [x] **Step 3: Implement developer session service**

Create `apps/api/src/developer/developer-session-service.ts`.

Responsibilities:

- Resolve current user memberships from the repository.
- Apply `resolveDeveloperSessionCapabilities`.
- Return safe DTOs only.
- Write audit events through injected `AuditEventWriter`.
- Fail closed when repository access fails.

- [x] **Step 4: Implement developer route**

Create `apps/api/src/developer/developer-route.ts`:

- Register `GET /developer/session`.
- Use existing `getCurrentUser` or route auth pattern.
- Return `401`, `403`, `503`, or `200`.
- Keep route handler thin; call `DeveloperSessionService`.

- [x] **Step 5: Wire route and service bundle**

Modify:

- `apps/api/src/runtime/api-service-factory.ts` to add `developerMembershipRepository`.
- `apps/api/src/app.ts` to register the developer route.

- [x] **Step 6: Verify GREEN**

Run:

```bash
pnpm --filter @pine-connect/api test -- developer-session-route.test.ts
```

Expected: pass.

## Task 5: Add Admin Membership APIs

**Files:**

- Create: `apps/api/src/admin/admin-provider-membership-service.ts`
- Create: `apps/api/src/__tests__/admin-provider-membership-route.test.ts`
- Modify: `apps/api/src/routes/admin-route.ts`

- [x] **Step 1: Write failing admin membership route tests**

Create `apps/api/src/__tests__/admin-provider-membership-route.test.ts`.

Test cases:

- `pine_admin` can list memberships.
- `pine_readonly_admin` can list memberships.
- `pine_security_admin` can list memberships.
- `end_user` and `provider_developer` receive `403`.
- `pine_admin` can create membership for an existing provider/user.
- `pine_admin` can update role/status.
- `pine_readonly_admin` cannot create/update.
- membership creation writes `developer.membership_created`.
- inactive status update writes `developer.membership_deactivated`.
- mutation audit failure returns fail-closed response before repository mutation.

- [x] **Step 2: Run admin route test and verify RED**

Run:

```bash
pnpm --filter @pine-connect/api test -- admin-provider-membership-route.test.ts
```

Expected: fail because `/admin/provider-memberships` routes do not exist.

- [x] **Step 3: Implement admin membership service**

Create `apps/api/src/admin/admin-provider-membership-service.ts`.

Service responsibilities:

- validate list/create/update inputs with Zod
- require `pine_admin` for mutations
- allow admin read roles for listing
- write audit before mutations
- call repository only after audit succeeds
- produce safe error codes

- [x] **Step 4: Add routes to admin route module**

Modify `apps/api/src/routes/admin-route.ts`:

```text
GET /admin/provider-memberships
POST /admin/provider-memberships
PATCH /admin/provider-memberships/:membershipId
```

Use OpenAPI `swaggerTransform` response schemas.

- [x] **Step 5: Verify GREEN**

Run:

```bash
pnpm --filter @pine-connect/api test -- admin-provider-membership-route.test.ts admin-route.test.ts admin-rbac.test.ts
```

Expected: pass.

## Task 6: Add Audit Event Types And Security-Critical Coverage

**Files:**

- Modify: `packages/audit/src/audit-schemas.ts`
- Modify: `packages/audit/src/composite-audit-event-writer.ts`
- Modify: `packages/audit/src/__tests__/audit-schemas.test.ts`
- Modify: `packages/audit/src/__tests__/composite-audit-event-writer.test.ts`

- [x] **Step 1: Write failing audit schema tests**

Add test cases that parse:

```ts
developer.session_accessed
developer.access_denied
developer.membership_created
developer.membership_updated
developer.membership_deactivated
```

Add a sensitive metadata rejection assertion for developer membership events.

- [x] **Step 2: Run audit tests and verify RED**

Run:

```bash
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts composite-audit-event-writer.test.ts
```

Expected: fail because event types do not exist.

- [x] **Step 3: Add audit event types**

Modify `packages/audit/src/audit-schemas.ts` to include the five developer event types.

- [x] **Step 4: Mark membership mutation and access-denied events security critical**

Modify `packages/audit/src/composite-audit-event-writer.ts` so security-critical fail-closed immutable audit coverage includes:

```ts
'developer.access_denied'
'developer.membership_created'
'developer.membership_updated'
'developer.membership_deactivated'
```

`developer.session_accessed` can remain non-critical unless later security review decides every session read must fail closed.

- [x] **Step 5: Verify GREEN**

Run:

```bash
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts composite-audit-event-writer.test.ts
```

Expected: pass.

## Task 7: Refresh OpenAPI And Docs

**Files:**

- Modify: `apps/api/src/openapi/http-schemas.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`
- Generated/Modify: `apps/docs/docs/api-reference/generated/*.api.mdx`
- Modify: `apps/docs/docs/validation/overview.md` or a developer onboarding docs page
- Modify: `docs/development/auth-local-testing.md` or nearest existing local auth docs
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
- Modify: `docs/superpowers/plans/2026-05-14-slice-35-developer-identity-provider-membership.md`

- [x] **Step 1: Add failing OpenAPI tests**

Update `apps/api/src/__tests__/openapi-generation.test.ts` to assert paths exist:

```text
/developer/session
/admin/provider-memberships
/admin/provider-memberships/{membershipId}
```

- [x] **Step 2: Run OpenAPI test and verify RED if route schemas are incomplete**

Run:

```bash
pnpm --filter @pine-connect/api test -- openapi-generation.test.ts
```

Expected before schema updates: fail if OpenAPI does not expose the new routes correctly.

- [x] **Step 3: Add response schemas and regenerate docs**

Update `apps/api/src/openapi/http-schemas.ts` with safe developer session and membership DTO schemas.

Run:

```bash
pnpm docs:openapi
```

Expected: generated docs include the new developer/admin membership routes.

- [x] **Step 4: Update local auth docs**

Document:

- local provider developer role
- local provider developer user expectation
- membership table requirement
- admin-created membership boundary
- no provider self-approval in Slice 35

- [x] **Step 5: Update tracker and roadmap**

Update:

- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`

Record Slice 35 completion only after verification commands pass.

## Task 8: Final Verification And Commit

**Files:**

- All files modified in Tasks 1-7.

- [x] **Step 1: Run focused package tests**

Run:

```bash
pnpm --filter @pine-connect/auth test -- auth-schemas.test.ts developer-authorization-policy.test.ts
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts composite-audit-event-writer.test.ts
pnpm --filter @pine-connect/db test -- developer-membership-repository.test.ts migration-provider.test.ts
pnpm --filter @pine-connect/api test -- developer-session-route.test.ts admin-provider-membership-route.test.ts openapi-generation.test.ts
```

Expected: all pass.

- [x] **Step 2: Run broad verification**

Run:

```bash
pnpm test
pnpm typecheck
pnpm lint
git diff --check
```

Expected: all pass.

- [x] **Step 3: Complete compliance review**

Record in the implementation notes:

```text
Audit eligibility: applicable
Audit compliance: passed
Observability eligibility: applicable
Observability compliance: passed
```

Verify:

- no provider secrets are read or written
- no raw auth cookies/tokens are logged
- provider ownership is checked server-side
- admin mutation audit happens before repository mutation
- production membership lookup failure fails closed

- [x] **Step 4: Commit**

Run:

```bash
git status --short
git add packages/auth/src packages/audit/src packages/db/src apps/api/src infra/keycloak apps/docs docs
git commit -m "feat: add provider developer membership foundation"
```

Expected: focused Slice 35 commit on `codex/slice-35-developer-identity-membership`.

## Implementation Notes

- Focused verification:
  - `pnpm --filter @pine-connect/auth test -- auth-schemas.test.ts developer-authorization-policy.test.ts` passed.
  - `pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts composite-audit-event-writer.test.ts` passed.
  - `pnpm --filter @pine-connect/db test -- developer-membership-repository.test.ts migration-provider.test.ts` passed.
  - `pnpm --filter @pine-connect/api test -- developer-session-route.test.ts admin-provider-membership-route.test.ts openapi-generation.test.ts` passed.
- Broad verification:
  - `pnpm test` passed.
  - `pnpm typecheck` passed.
  - `pnpm lint` passed.
  - `pnpm --filter @pine-connect/docs build` passed with existing Docusaurus warnings for generated `SchemaTabs` and CSS minimizer font-size handling.
  - `git diff --check` passed.
- Audit eligibility: applicable.
- Audit compliance: passed.
- Observability eligibility: applicable.
- Observability compliance: passed.
- Compliance review: no provider secrets are read or written; raw auth cookies, tokens, auth codes, and session bindings are not logged; provider ownership is checked server-side; admin mutation audit writes before repository mutation; developer membership lookup failures fail closed.

## Acceptance Criteria Checklist

- [x] `provider_developer` is a recognized Pine role across auth schemas and Keycloak role mapping.
- [x] Local Keycloak fixture includes provider developer role and deterministic local user.
- [x] Provider developer membership table exists with safe constraints and indexes.
- [x] Repository supports create, update, list active user memberships, and admin list operations.
- [x] Developer authorization policy denies non-owned, inactive, missing, and wrong-role access.
- [x] `GET /developer/session` returns safe capabilities and owned provider memberships.
- [x] Admin membership APIs support list/create/update with correct RBAC.
- [x] Membership changes and denied developer access write masked audit events.
- [x] OpenAPI docs include the new routes.
- [x] Product tracker and Phase 4 roadmap are reconciled.
- [x] `pnpm test`, `pnpm typecheck`, `pnpm lint`, and `git diff --check` pass.

## Residual Risk To Track

- The full developer portal shell is intentionally deferred to Slice 36.
- Provider self-service submission workflow is intentionally deferred to Slice 37.
- Production rollout depends on Phase 3 release-gate evidence and operator-managed infrastructure choices.
