# Slice 18 - Customer Portal Completion

**Status:** Complete  
**Date:** 2026-05-10  
**Process:** Follow `docs/engineering/agent-development-process.md` for all implementation and subagent review work.

## Goal

Make the customer-facing Pine Connect portal usable for local Keycloak testing and connector management. The portal must not look like an incomplete centered card. It should use the full browser viewport with no outer page margins, no app-level card shadow, and no rounded outer shell. Interior cards are allowed for content modules.

## User Outcomes

- A user can authenticate through Pine Connect and see their active session state in the portal.
- A user can sign out from the Account page and force the next auth test to show Keycloak again.
- A user can browse approved connectors from the portal, open a connector, and start connect or permission management from the dashboard without requiring a deep-link session token.
- A user can view connected connectors separately from the full catalog.
- The Permissions tab has useful portal behavior and links users to connector-level permission management.
- Local no-auth provider MCP testing still works when Pine Connect itself is using Keycloak auth mode.

## Layout Requirements

- Customer portal routes must use the complete page width and height.
- Do not wrap the portal in a centered outer card.
- Do not add browser-page margins around the portal.
- Keep app shell border radius, app shell border, and app shell box shadow disabled.
- Preserve the Pine Labs-inspired visual language from Slice 17 inside the page content.

## Implementation Tasks

- [x] Create Slice 18 implementation plan.
- [x] Add/adjust failing web tests for full-bleed layout, account/logout, direct connect, direct permissions, connected connectors, and permissions overview.
- [x] Add/adjust failing API tests showing local no-auth connector completion works in local Keycloak mode.
- [x] Implement customer portal shell and page behavior.
- [x] Implement account session and logout page.
- [x] Implement direct dashboard connector connection and permission loading.
- [x] Implement connected connectors and permissions overview routes.
- [x] Update safe local completion behavior and user-safe messages.
- [x] Update product tracker and docs if the user-facing flow changed.
- [x] Run focused tests, then broader web/API verification.
- [x] Run spec, audit, observability, and code quality reviews before commit.

## Audit And Observability Notes

Audit eligibility is applicable for sign-out, connection completion, permission management, and local connection completion. Existing backend audited service paths must continue to be used. The frontend must not log tokens or expose provider credentials.

Observability eligibility is applicable for API route behavior and error handling. This slice should preserve request IDs, safe errors, and existing structured backend handling. The frontend should surface safe user-actionable errors only.

### Compliance Result

- Audit compliance: passed. The slice does not add browser-side token logging or credential display. Local connector completion continues through the backend connection/vault path and remains limited to local environments.
- Observability compliance: passed. API route behavior preserves existing request handling and user-safe error responses. The connected connector page isolates per-connector status lookup failures so one failed status read does not block the full portal page.
- Spec compliance: passed after follow-up fixes for the complete customer portal shell, account/logout page, connected connectors page, permissions overview, direct connector actions, and local Keycloak-mode no-auth connector completion.
- Code quality review: completed. Medium issues from review were addressed by scoping full-bleed shell CSS to the customer portal and making connected connector status loading resilient per connector.

## Verification

- `pnpm --filter @pine-connect/web test` - passed, 10 test files and 71 tests.
- `pnpm --filter @pine-connect/web typecheck && pnpm --filter @pine-connect/web lint` - passed.
- `pnpm --filter @pine-connect/web build` - passed.
- `pnpm --filter @pine-connect/api typecheck && pnpm --filter @pine-connect/api lint` - passed.
- `pnpm --filter @pine-connect/api test` - passed, 22 test files and 258 tests.

## Out Of Scope

- Admin dashboard registry CRUD completion.
- Production OAuth provider onboarding UX beyond existing start/callback flows.
- Full activity/audit timeline implementation if backend audit read APIs are not available yet.
