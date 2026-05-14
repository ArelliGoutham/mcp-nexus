# Slice 36: Developer Portal Shell And Navigation Implementation Plan

**Status:** Completed
**Date:** 2026-05-14
**Phase:** Phase 4 - Controlled External Developer Onboarding
**Goal:** Create a separate provider/developer-facing portal surface backed by the Slice 35 developer session API.

> **Required process:** Follow `docs/engineering/agent-development-process.md`. Use TDD, update this checklist as work completes, run focused verification first, then broader checks.

## Source Documents

- `docs/engineering/agent-development-process.md`
- `docs/product/2026-05-05-pine-connect-product.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md`
- `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`
- `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
- `docs/superpowers/specs/2026-05-14-slice-35-developer-identity-provider-membership-design.md`
- `docs/superpowers/plans/2026-05-14-slice-35-developer-identity-provider-membership.md`
- `docs/superpowers/specs/2026-05-14-slice-36-developer-portal-shell-navigation-design.md`

## Scope

In scope:

- Developer web API client for `GET /developer/session`.
- Developer portal shell and route group.
- Provider switcher from active memberships.
- Onboarding checklist and zero-state submission/validation overview.
- Safe account/logout controls.
- Customer/admin/developer portal boundary links.
- Tests and docs.

Out of scope:

- Provider submission forms.
- MCP server/endpoint submission forms.
- Validation jobs.
- Tool discovery preview.
- Admin review queue.

## Implementation Tasks

- [x] **Task 1: Confirm Slice 36 design and active API contract**
  - [x] Read Slice 35 developer session service and route.
  - [x] Confirm the allowed and denied response shapes.
  - [x] Confirm no backend route changes are required for this shell slice.

- [x] **Task 2: Add developer API client tests first**
  - Create `apps/web/src/lib/developer-api-client.test.ts`.
  - Cover valid session parsing.
  - Cover safe `401`, `403`, `503`, malformed response, and network failure messages.
  - Run focused test and confirm it fails because the client does not exist.

- [x] **Task 3: Implement developer API client**
  - Create `apps/web/src/lib/developer-api-client.ts`.
  - Export session, membership, capability, and error types.
  - Fetch `GET /developer/session` with `credentials: 'include'`.
  - Preserve only safe error messages.
  - Include status code and safe reason on `DeveloperApiError`.
  - Run focused client test to green.

- [x] **Task 4: Add developer shell tests first**
  - Create `apps/web/src/components/developer/developer-shell.test.tsx`.
  - Verify concrete developer top-nav and sidebar links.
  - Verify customer portal link exists.
  - Verify admin dashboard link appears only for Pine admin roles.
  - Run focused test and confirm it fails because the shell does not exist.

- [x] **Task 5: Implement developer shell**
  - Create `apps/web/src/components/developer/developer-shell.tsx`.
  - Use existing full-bleed `pc-*` app shell classes.
  - Add top navigation and sidebar route links.
  - Keep admin/customer links separate from developer routes.
  - Run shell test to green.

- [x] **Task 6: Add developer portal view tests first**
  - Create `apps/web/src/components/developer/developer-portal-view.test.tsx`.
  - Mock `getDeveloperSession`, `logoutSession`, and `logoutKeycloakSession`.
  - Cover loading, sign-in, access denied, unavailable, overview, provider, submission, validation, and account states.
  - Run focused test and confirm it fails because the view does not exist.

- [x] **Task 7: Implement developer portal view**
  - Create `apps/web/src/components/developer/developer-portal-view.tsx`.
  - Load `GET /developer/session`.
  - Render route-specific sections based on active section.
  - Render provider switcher from active memberships only.
  - Render zero-state submission and validation cards without fake provider records.
  - Render safe account/logout controls.
  - Run portal view test to green.

- [x] **Task 8: Add route file tests first**
  - Create `apps/web/src/app/developer/developer-routes.test.tsx`.
  - Verify concrete route files exist for all developer tabs.
  - Run focused test and confirm it fails because route files do not exist.

- [x] **Task 9: Add developer route group**
  - Create:
    - `apps/web/src/app/developer/page.tsx`
    - `apps/web/src/app/developer/providers/page.tsx`
    - `apps/web/src/app/developer/submissions/page.tsx`
    - `apps/web/src/app/developer/validation/page.tsx`
    - `apps/web/src/app/developer/account/page.tsx`
  - Each route renders `DeveloperPortalView` with the correct active section.
  - Run route test to green.

- [x] **Task 10: Add portal boundary links to existing shells**
  - Update `apps/web/src/components/user-portal-shell.tsx` with a developer portal boundary link.
  - Update `apps/web/src/components/admin/admin-shell.tsx` with a developer portal boundary link when useful.
  - Update existing shell tests for link expectations.
  - Run affected shell tests.

- [x] **Task 11: Styling pass**
  - Reuse `pc-*` classes wherever possible.
  - Add minimal developer-specific CSS only if needed.
  - Keep layout full-bleed and avoid app-shell card effects.
  - Keep metadata text smaller than normal body copy.
  - Run UI-focused tests.

- [x] **Task 12: Documentation updates**
  - Update `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`.
  - Update `docs/product/2026-05-05-pine-connect-phase-tracker.md`.
  - Update `apps/docs/docs/developer-guide/provider-developer-membership.md` or local setup docs with `/developer`.

- [x] **Task 13: Focused verification**
  - Run `pnpm --filter @pine-connect/web test -- developer`.
  - Run affected shell/component tests.
  - Run `pnpm --filter @pine-connect/web typecheck`.
- Run `pnpm --filter @pine-connect/web lint`.

- [x] **Task 14: Compliance review**
  - Spec compliance review against Slice 36 design.
  - Audit eligibility check.
  - Observability eligibility check.
  - Architecture/code quality review.

- [x] **Task 15: Commit**
  - Stage only Slice 36 files.
  - Commit with a focused message.

## Verification Commands

Focused:

```bash
pnpm --filter @pine-connect/web test -- developer
pnpm --filter @pine-connect/web test -- user-portal-shell admin-shell
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

Broader if time permits:

```bash
pnpm test
pnpm typecheck
pnpm lint
```

## Audit And Observability Eligibility

Audit eligibility: not applicable for new browser UI only. Server-side developer-session access audits were added in Slice 35 and are triggered by the existing `GET /developer/session` route.

Observability eligibility: not applicable for new browser UI only. No new backend route, provider call, queue, cache, or runtime routing behavior is introduced in this slice.

## Compliance Review

- Spec compliance: passed. The implementation adds concrete `/developer` route pages, safe developer API client parsing, route-specific developer portal sections, provider membership switcher, zero-state submission/validation content, safe account/logout controls, and explicit customer/admin/developer portal boundary links.
- Security review: passed. The browser UI depends on `GET /developer/session`, does not call admin registry or customer connection APIs, preserves only safe error messages, and does not render provider tokens, endpoint secrets, session cookies, OAuth codes, or raw diagnostics.
- Audit eligibility: not applicable because this slice adds browser UI only. Existing Slice 35 server-side `developer.session_accessed` and `developer.access_denied` events remain the audit boundary.
- Audit compliance: not applicable.
- Observability eligibility: not applicable because this slice does not add backend request handling, provider calls, queues, cache behavior, or runtime routing.
- Observability compliance: not applicable.
- Code quality review: passed. The developer API client owns parsing and safe error handling; the shell owns navigation; the portal view owns route-specific rendering. No submission or provider workflow business logic was added to the UI.

## Risks

- This slice must not imply provider submissions are functional before Slice 37.
- The developer portal must not leak internal admin registry or customer connection data.
- If `/developer/session` is unavailable, the UI must fail closed with a safe retryable message.
