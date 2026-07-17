# Slice 35 Developer Identity And Provider Membership Design

**Status:** Draft for review
**Date:** 2026-05-14
**Phase:** Phase 4 - External Developer Onboarding
**Depends on:** Phase 1 gateway/auth foundations, Phase 2 admin RBAC and registry management, Phase 3 security controls, `docs/engineering/agent-development-process.md`, `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`

## Goal

Add the minimum production-grade identity and provider membership foundation for external provider developers.

This slice introduces a new actor type, `provider_developer`, without weakening the existing customer and MCP Nexus admin boundaries. It must prove that provider developers can access only developer-onboarding resources owned by their provider organization, while `end_user`, `pine_admin`, `pine_security_admin`, and `pine_readonly_admin` keep their existing behavior.

## Product Boundary

Slice 35 is an authorization and membership slice. It does not build provider submission forms, MCP endpoint submission, validation jobs, tool preview, or approval workflows. Those come later in Phase 4 after the ownership model is stable.

In scope:

- Keycloak role/group contract for `provider_developer`.
- Provider organization membership persistence.
- Developer session capability API.
- Server-side provider ownership policy.
- Access-denied responses for developer onboarding routes.
- MCP Nexus admin membership management primitives.
- Audit events for membership changes and denied developer access.
- Documentation for local developer/admin test users.

Out of scope:

- Public provider signup.
- Provider self-approval.
- Provider submission state machines.
- Endpoint secret capture.
- Tool discovery preview.
- Validation job queues.
- Marketplace or end-user provider discovery changes.

## Actors And Access Matrix

| Actor | Existing/ New | Slice 35 Permission |
| --- | --- | --- |
| `end_user` | Existing | Cannot access developer onboarding or internal admin membership management. Keeps customer portal behavior. |
| `provider_developer` | New | Can read current developer session and owned provider memberships. Cannot access internal admin registry, audit, runtime safety, or customer connection data. |
| `pine_readonly_admin` | Existing | Can read admin-visible membership summaries if granted admin dashboard access. Cannot mutate memberships. |
| `pine_admin` | Existing | Can create, list, update, and deactivate provider developer memberships. |
| `pine_security_admin` | Existing | Can read membership/audit state and participate in security review later; no broad mutation privilege unless also `pine_admin`. |

The implementation must treat React navigation and hidden controls as presentation only. Every sensitive API must enforce roles and provider ownership server-side.

## Identity Model

### Keycloak Role Contract

Add local realm support for:

```text
provider_developer
```

The role means the authenticated user is allowed to enter the developer onboarding surface only after MCP Nexus resolves at least one active provider membership for that user.

The role does not imply ownership of every provider. Ownership comes only from the MCP Nexus provider membership table.

### Local Seed Users

Local development should provide deterministic test users without production hardcoding:

| Purpose | Example Local User | Roles |
| --- | --- | --- |
| Customer user | `local-user@mcpnexus.local` | `end_user` |
| Provider developer | `local-developer@mcpnexus.local` | `provider_developer` |
| Admin user | `local-admin@mcpnexus.local` | `pine_admin` |
| Security admin | `local-security@mcpnexus.local` | `pine_security_admin` |
| Read-only admin | `local-readonly@mcpnexus.local` | `pine_readonly_admin` |

Exact usernames/passwords must remain environment/local-doc controlled. Do not bake credentials into application code.

## Data Model

Add a provider developer membership model that links an authenticated MCP Nexus user to a provider organization.

Recommended logical shape:

```text
provider_developer_memberships
  id
  provider_id
  user_subject
  user_email
  display_name
  status
  role
  created_at
  updated_at
  created_by_user_id
  updated_by_user_id
```

Allowed membership statuses:

```text
active
inactive
```

Allowed provider developer roles for this slice:

```text
developer
owner
```

`owner` is provider-organization ownership inside MCP Nexus. It is not a MCP Nexus admin role and cannot approve production registry changes.

### Persistence Rules

- `provider_id` must reference an existing provider registry record.
- A user can have memberships in multiple provider organizations.
- `(provider_id, user_subject)` should be unique for active membership identity.
- Deactivation should preserve history; do not hard-delete in normal admin flows.
- Membership read APIs must not expose provider secrets, endpoint secrets, OAuth tokens, vault record IDs, or raw audit metadata.

## API Surface

### Developer Session

Add a developer-facing session endpoint:

```text
GET /developer/session
```

Response shape:

```json
{
  "user": {
    "subject": "masked-user-subject",
    "email": "developer@example.test",
    "displayName": "Developer User",
    "roles": ["provider_developer"]
  },
  "capabilities": {
    "canAccessDeveloperPortal": true,
    "canManageProviderSubmissions": false
  },
  "memberships": [
    {
      "providerId": "provider-id",
      "providerSlug": "provider-slug",
      "providerName": "Provider Name",
      "membershipRole": "developer",
      "status": "active"
    }
  ]
}
```

Behavior:

- Unauthenticated: `401`.
- Authenticated `end_user` only: `403`.
- Authenticated `provider_developer` with no active membership: `403` with safe access-denied details.
- Authenticated `provider_developer` with active membership: `200`.
- Authenticated MCP Nexus admin without `provider_developer`: not a developer session unless they also have a developer membership.

### Owned Provider Check

Add or expose a reusable server-side policy function:

```text
assertProviderDeveloperAccess(actor, providerId)
```

Expected decisions:

- Allow only active memberships for the exact provider.
- Deny inactive memberships.
- Deny same-role but different-provider access.
- Deny `end_user` without provider membership.
- Deny MCP Nexus admin-as-admin unless the API explicitly supports admin override.

This policy should live outside route handlers and be testable without HTTP.

### Admin Membership Management

Add admin-facing membership primitives under the admin API boundary:

```text
GET /admin/provider-memberships
POST /admin/provider-memberships
PATCH /admin/provider-memberships/:membershipId
```

Behavior:

- `pine_admin` can list, create, update role/status.
- `pine_readonly_admin` can list only.
- `pine_security_admin` can list only unless also `pine_admin`.
- `end_user` and `provider_developer` cannot access admin membership APIs.
- Writes must validate provider existence.
- Writes must audit membership changes.

No Phase 4 endpoint should let a provider developer create their own active membership.

## UI Surface

Slice 35 may add minimal UI only where it helps verify boundaries:

- Developer access-denied page or state.
- Developer session smoke route if required for manual testing.
- Admin membership list/control may be minimal, but all mutations must already exist in the API and tests.

The full developer portal shell belongs to Slice 36.

## Audit Requirements

Audit eligibility: applicable.

Required audit events:

```text
developer.membership_created
developer.membership_updated
developer.membership_deactivated
developer.access_denied
developer.session_accessed
```

Audit metadata must include safe operational identifiers:

- actor user ID or safe subject hash
- target provider ID
- target membership ID
- environment
- decision
- reason

Audit metadata must not include:

- raw provider tokens
- refresh tokens
- auth codes
- bearer tokens
- session cookies
- passwords
- client secrets
- endpoint secret values
- unmasked provider response bodies

If the existing audit schema requires event names to follow a different naming convention, implementation may adapt names while preserving the semantics above.

## Observability Requirements

Observability eligibility: applicable.

Membership APIs and developer session checks affect authorization boundaries. Logs and errors must be structured and safe:

- include request ID/correlation ID where available
- include actor role category, not raw identity details unless already masked
- include provider ID only when it is safe operational metadata
- never log tokens, cookies, auth codes, session state, or provider secrets
- return safe error messages that distinguish sign-in required from access denied without leaking provider membership details

Metrics are optional for Slice 35, but the implementation should leave a clear seam for later provider onboarding metrics.

## Security Requirements

- `provider_developer` must not access internal admin registry routes.
- `provider_developer` must not access customer connection state.
- `end_user` must not access developer onboarding APIs.
- Provider ownership is enforced by membership table, not by client-provided slug alone.
- Provider slug/path parameters must be resolved to provider ID server-side before ownership checks.
- Admin override must be explicit and route-specific.
- Production behavior must fail closed if membership persistence is unavailable.
- Local development may use deterministic seed memberships, but production must not depend on local-only seed data.

## Configuration Requirements

All changing values must be environment/config driven:

- developer portal enabled flag if needed
- local seed membership behavior
- Keycloak role names if the existing auth config already externalizes role names
- admin/developer redirect URLs

Do not hardcode production provider IDs, user subjects, callback URLs, or credentials.

## Testing Requirements

Use TDD. Write failing tests before implementation.

Required focused test coverage:

- `provider_developer` can read developer session only with active membership.
- `provider_developer` cannot read another provider's owned resource.
- inactive membership is denied.
- `end_user` cannot access developer session.
- `provider_developer` cannot access internal admin routes.
- `pine_admin` can create/update/deactivate memberships.
- `pine_readonly_admin` cannot mutate memberships.
- membership writes audit safe events.
- denied developer access audits safe events.
- API responses mask sensitive identity and provider data.
- production membership persistence failure denies access rather than allowing unknown ownership.

Suggested test locations:

```text
packages/db/src/__tests__/developer-membership-repository.test.ts
packages/auth/src/__tests__/developer-authorization-policy.test.ts
apps/api/src/__tests__/developer-session-route.test.ts
apps/api/src/__tests__/admin-provider-membership-route.test.ts
```

Broader verification before merge:

```bash
pnpm test
pnpm typecheck
pnpm lint
git diff --check
```

## Documentation Requirements

Update:

- `docs/product/2026-05-05-mcp-nexus-phase-tracker.md`
- `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
- local auth/development docs that list local roles and user expectations
- Docusaurus developer/admin docs if new API pages or visible routes are added

Generated OpenAPI docs must be refreshed if new HTTP routes are introduced.

## Acceptance Criteria

Slice 35 is complete when:

- `provider_developer` is represented in local identity docs and Keycloak/local auth configuration.
- Provider membership persistence exists and is covered by tests.
- Developer session API returns safe capabilities and memberships for active owned providers.
- Server-side policy denies non-owned provider access.
- MCP Nexus admin can manage memberships; read-only/security-only users cannot mutate.
- `end_user` cannot access developer onboarding APIs.
- Provider developers cannot access internal admin APIs.
- Membership changes and denied access emit masked audit events.
- OpenAPI/docs/tracker are updated.
- `pnpm test`, `pnpm typecheck`, `pnpm lint`, and `git diff --check` pass.

## Review Questions

Please review these choices before implementation:

1. Should Slice 35 include a minimal admin membership UI, or keep membership management API-only until the developer portal shell exists?
2. Should provider developers be allowed to have multiple active memberships in local testing by default?
3. Should `pine_admin` be able to impersonate/read a developer session for support, or should support views remain separate admin-only reads?
