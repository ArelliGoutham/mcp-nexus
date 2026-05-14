# Slice 36: Developer Portal Shell And Navigation Design

**Status:** Draft for implementation
**Date:** 2026-05-14
**Phase:** Phase 4 - Controlled External Developer Onboarding
**Owner:** Pine Connect

## Goal

Create the first provider/developer-facing Pine Connect portal surface. The portal must be visibly and functionally separate from the customer connector portal and internal admin dashboard, while using the Slice 35 developer session API as the single source of truth for access, provider memberships, and safe account state.

## Context

Slice 35 added the production-grade identity and provider membership foundation:

- `provider_developer` role.
- Active provider membership records.
- `GET /developer/session`.
- Server-side developer access decisions.
- Membership and developer-session audit events.

Slice 36 does not add provider submission writes. It only gives authorized provider developers a safe place to land, switch between owned provider memberships, see onboarding progress placeholders, and navigate to future submission areas.

## Actors

| Actor | Expected behavior |
| --- | --- |
| Unauthenticated user | Sees a safe developer sign-in state with a Pine Connect sign-in action. |
| `end_user` | Sees a safe developer access denied state. No provider membership data is shown. |
| `provider_developer` with no active membership | Sees a safe access denied state explaining provider access is not active. |
| `provider_developer` with active membership | Can load the developer portal and see only safe membership metadata returned by `GET /developer/session`. |
| Pine admin/security/readonly admin | Does not gain developer access unless also granted `provider_developer` and active membership. Admin portal remains separate. |

## Routes

Add a dedicated developer route group:

```text
/developer
/developer/providers
/developer/submissions
/developer/validation
/developer/account
```

Route responsibilities:

- `/developer`: overview, active provider switcher, onboarding checklist, submission status overview.
- `/developer/providers`: provider membership overview and provider-scoped navigation placeholder.
- `/developer/submissions`: provider and MCP submission status placeholder for Slice 37 and Slice 38.
- `/developer/validation`: validation readiness/status placeholder for Slice 39.
- `/developer/account`: developer account and logout controls.

These routes must not be implemented as anchors under one page. They should be concrete Next.js pages that share a shell and render route-specific content.

## Data Contract

The web app reads:

```text
GET /developer/session
```

Allowed response:

```json
{
  "authenticated": true,
  "user": {
    "id": "user_id",
    "email": "developer@example.test",
    "displayName": "Developer User",
    "roles": ["provider_developer"]
  },
  "capabilities": {
    "canAccessDeveloperPortal": true,
    "canManageProviderSubmissions": false,
    "reason": "active_provider_membership"
  },
  "memberships": [
    {
      "id": "membership_id",
      "providerId": "provider_id",
      "providerSlug": "swiggy",
      "providerDisplayName": "Swiggy",
      "userId": "user_id",
      "userSubject": "keycloak|developer",
      "userEmail": "developer@example.test",
      "displayName": "Developer User",
      "membershipRole": "developer",
      "status": "active"
    }
  ]
}
```

Error handling:

- `401 unauthenticated`: show sign-in action.
- `403 developer_access_denied`: show safe denied state. Reason can be shown only as safe product language, not raw diagnostics.
- `503 developer_session_unavailable`: show safe retryable error.
- Unknown, malformed, or network failures: show generic safe developer portal error.

## UI Requirements

Developer portal shell:

- Use the existing Pine Connect visual language and `pc-*` layout primitives.
- Brand title: `Pine Connect Developer`.
- Top navigation: Overview, Providers, Submissions, Validation, Account.
- Left navigation: Developer workspace links with concrete URLs.
- Show the signed-in developer email/display name in the top action area when available.
- Provide explicit links to:
  - Customer portal (`/connectors`).
  - Admin dashboard (`/admin`) only when the current user has a Pine admin role.
- Do not embed the developer portal into the customer or admin shell.
- Do not show customer connection state or internal admin registry state.

Overview content:

- Hero: "Build and validate provider MCP integrations".
- Provider switcher for active memberships. This slice can store the selected provider in component state only.
- Onboarding checklist:
  - Provider profile.
  - MCP server submission.
  - Endpoint validation.
  - Tool discovery review.
  - Pine review.
- Submission status overview placeholders:
  - Draft submissions: `0`.
  - Submitted for review: `0`.
  - Validation runs: `0`.
  - Approved changes: `0`.

Provider content:

- List active provider memberships returned by `GET /developer/session`.
- Show safe membership role and status.
- Do not expose provider secrets or internal registry IDs beyond safe IDs already returned by Slice 35.

Submissions and validation content:

- Clearly communicate that submission and validation workflows arrive in later slices.
- Avoid fake hardcoded provider records or fake operational data.
- It is acceptable to show zero-state cards derived from the current active membership count.

Account content:

- Reuse safe sign-out and Keycloak login-session reset behavior.
- Display safe user identity and roles.
- Include customer/admin/developer portal boundary links where appropriate.

## Security Requirements

- Browser code must not trust role hiding for authorization. `/developer/session` remains the gate.
- Developer pages must not call admin registry APIs, customer connection APIs, or provider token APIs.
- Error UI must use safe messages only.
- No provider tokens, auth configs, endpoint secrets, OAuth codes, session cookies, or raw diagnostics can be rendered.
- No new local-storage/session-storage token persistence.

## Audit And Observability

This slice is primarily UI and API-client work. The audit event for developer-session access already exists in Slice 35 and is emitted server-side by `GET /developer/session`.

This slice must not add browser logs with user or membership details. Local errors should stay in component state and render safe copy.

## Out Of Scope

- Provider submission write APIs and forms.
- MCP server submission write APIs and forms.
- Endpoint validation jobs.
- Tool discovery preview.
- Admin review workflow.
- Provider self-service membership creation.
- Provider token or secret capture.

## Test Requirements

Add or update web tests for:

- Developer API client validates `GET /developer/session`.
- Developer API client returns safe messages for `401`, `403`, `503`, malformed responses, and network failures.
- Developer shell exposes concrete route links, customer portal boundary, and admin boundary only for admin roles.
- Developer portal overview renders provider switcher, checklist, and zero-state submission status for an allowed developer session.
- Developer portal renders safe sign-in, denied, and unavailable states.
- Developer route files exist for every developer tab.
- Customer/admin shell links to developer portal do not merge route ownership.

## Documentation Requirements

Update:

- Phase 4 roadmap with Slice 36 status.
- Phase tracker with Slice 36 progress.
- Developer guide with local developer portal URL and access expectations.

## Acceptance Criteria

- Authorized provider developer can load `/developer`.
- `/developer/providers`, `/developer/submissions`, `/developer/validation`, and `/developer/account` are concrete routes.
- Unauthorized users see safe sign-in or denied states.
- Admin and customer portals remain separate.
- Developer portal does not hardcode changing provider data beyond zero-state labels; provider context comes from `GET /developer/session`.
- Tests cover the route, API client, and UI state behavior.
