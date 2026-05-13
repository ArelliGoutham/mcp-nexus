# Slice 33: High-Risk Tool Confirmation

**Status:** In progress  
**Phase:** Phase 3 - Production Security And Compliance  
**Date:** 2026-05-13  
**Branch:** `slice-33-high-risk-tool-confirmation`

## Context

Phase 3 requires high-risk and restricted tool calls to require explicit user confirmation before Pine Connect routes the call to an external provider MCP. This slice builds the confirmation policy, short-lived confirmation sessions, runtime enforcement, customer confirmation page, audit-safe denial messages, and repeatable evidence.

This follows:

- `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`
- `docs/superpowers/plans/2026-05-11-phase-3-implementation-roadmap.md`
- `docs/engineering/agent-development-process.md`

## Non-Goals

- Provider-specific checkout/payment UX.
- Admin policy editing for per-tool confirmation overrides.
- Native MCP client UI extensions beyond safe confirmation URLs in denial results.
- Persisting raw tool arguments, provider tokens, authorization codes, or session cookies.

## Security Requirements

- High-risk and restricted tools are denied unless a valid confirmation token is supplied.
- Low and medium risk tools do not require confirmation.
- Confirmation is scoped to:
  - authenticated Pine user ID;
  - provider slug;
  - MCP server slug;
  - tool wire name;
  - risk level;
  - canonical request intent digest.
- Confirmation tokens are one-time use and expire quickly.
- Confirmation token fields are stripped from provider-bound tool arguments.
- Store only token hashes and safe metadata.
- Store unavailability fails closed for high-risk and restricted tools.
- Confirmation denial responses must be safe for MCP clients and user-readable.
- Audit metadata must never include raw tool arguments or secrets.

## Configuration

Add a `highRiskConfirmation` config group:

- `HIGH_RISK_CONFIRMATION_ENABLED`, default `true`.
- `HIGH_RISK_CONFIRMATION_STORE`, enum `memory | redis`, default `memory` for local/dev/test and `redis` for prod.
- `HIGH_RISK_CONFIRMATION_TTL_SECONDS`, bounded short TTL, default `300`.
- `HIGH_RISK_CONFIRMATION_BASE_URL`, optional explicit UI base; fallback to configured web public URL where available.
- `HIGH_RISK_CONFIRMATION_REQUIRED_RISK_LEVELS`, default `high,restricted`.

Production guardrail:

- `NODE_ENV=production` with `HIGH_RISK_CONFIRMATION_ENABLED=true` must not use memory store.

## Runtime Flow

1. Runtime policy resolves the target connector/tool and applies status, permission, kill switch, and rate-limit checks.
2. If policy denies, existing denial behavior remains unchanged.
3. If target tool risk level requires confirmation:
   - remove confirmation token fields from call arguments;
   - compute canonical request intent digest from sanitized arguments and target identifiers;
   - if no token is present, create a short-lived pending confirmation session and deny with `confirmation_required`;
   - if a token is present, atomically consume and validate it against user, target, risk level, and digest;
   - invalid, expired, reused, or mismatched tokens deny with `confirmation_required`;
   - unavailable confirmation store denies with `confirmation_policy_unavailable`.
4. Only after confirmation succeeds does the router resolve provider tokens and call the provider MCP.

## API Flow

Add customer-facing confirmation routes:

- `GET /confirmations/:sessionId`
  - Requires authenticated end user.
  - Returns safe confirmation details and current status.
- `POST /confirmations/:sessionId/approve`
  - Requires authenticated end user.
  - Marks pending session approved and returns a one-time token.
- `POST /confirmations/:sessionId/deny`
  - Requires authenticated end user.
  - Marks pending session denied.

The API must never return raw tool arguments, provider tokens, auth references, or sensitive provider payloads.

## UI Flow

Add `/confirmations/[sessionId]` in the customer UI:

- Shows provider/MCP/tool/risk/request digest/expiry.
- Offers approve and deny actions.
- Shows the one-time token only as a client-copyable value intended for the MCP client retry flow.
- Shows expired/used/denied states safely.
- Uses the existing Pine Connect design system and public runtime API config.

## Tasks

### Task 1: Security Domain And Store Contract

Owner scope:

- `packages/security/src/high-risk-confirmation-service.ts`
- `packages/security/src/__tests__/high-risk-confirmation-service.test.ts`
- `packages/security/src/index.ts`

TDD first:

- Creating a session stores safe metadata and hashes the token.
- Consuming a matching token succeeds once.
- Token reuse fails.
- Expired sessions fail.
- User, target, risk, or digest mismatch fails.
- Canonical digest is stable for semantically equal argument objects.
- Confirmation token fields are stripped before digest/provider call.

Implementation notes:

- Define `HighRiskConfirmationStore` port.
- Define `HighRiskConfirmationService`.
- Use Node crypto SHA-256/HMAC-style hashing with a config-provided secret or stable local secret input from runtime.
- Export typed schemas/helpers for router and API.

### Task 2: Config And Router Enforcement

Owner scope:

- `packages/config/src/config-schema.ts`
- `packages/config/src/__tests__/config-schema.test.ts`
- `.env.example`
- `packages/router/src/router-schemas.ts`
- `packages/router/src/runtime-router-service.ts`
- `packages/router/src/__tests__/runtime-router-service.test.ts`

TDD first:

- Config parses local defaults.
- Production memory store is rejected when confirmation is enabled.
- High-risk call without confirmation is denied before provider token resolution.
- Restricted call without confirmation is denied before provider token resolution.
- Low/medium calls continue without confirmation.
- Valid confirmation token allows provider call.
- Invalid/mismatched/expired token denies and does not call provider.
- Confirmation token fields are stripped before downstream provider call.
- Confirmation store error fails closed with safe denial.

Implementation notes:

- Add denial reasons `confirmation_required` and `confirmation_policy_unavailable`.
- Add optional confirmation service dependency to `RuntimeRouterService`.
- Keep provider token resolver and provider client untouched for denied calls.
- Audit denial/allow with safe metadata only.

### Task 3: API Store, Routes, And Factory Wiring

Owner scope:

- `apps/api/src/high-risk-confirmations/redis-high-risk-confirmation-store.ts`
- `apps/api/src/high-risk-confirmations/memory-high-risk-confirmation-store.ts`
- `apps/api/src/high-risk-confirmations/high-risk-confirmation-route.ts`
- `apps/api/src/__tests__/high-risk-confirmation-route.test.ts`
- `apps/api/src/runtime/api-service-factory.ts`
- `apps/api/src/app.ts`
- `apps/api/src/openapi/http-schemas.ts`
- `apps/api/src/__tests__/api-service-factory.test.ts`
- `apps/api/src/__tests__/openapi-generation.test.ts`

TDD first:

- Factory wires Redis store when configured.
- Factory rejects production unsafe memory store through config.
- Route requires end-user authentication.
- Route forbids accessing another user's confirmation.
- Approve returns token once and does not expose raw args/secrets.
- Deny marks session denied.
- OpenAPI contains the confirmation routes and safe schemas.

Implementation notes:

- Redis adapter must use atomic compare/update for one-time consumption where practical.
- Memory adapter is local/test only.
- Reuse app auth helpers/patterns without moving broad route logic into handlers.

### Task 4: Customer Confirmation UI

Owner scope:

- `apps/web/src/app/confirmations/[sessionId]/page.tsx`
- `apps/web/src/components/high-risk-confirmation-view.tsx`
- `apps/web/src/components/__tests__/high-risk-confirmation-view.test.tsx`
- `apps/web/src/lib/connector-api-client.ts`
- `apps/web/src/app/globals.css`

TDD first:

- Pending confirmation displays target metadata and approve/deny controls.
- Approve displays one-time retry token safely.
- Expired/denied/used states show non-secret, actionable messages.
- Unauthenticated API response keeps sign-in path behavior.

Implementation notes:

- Do not store confirmation token in localStorage.
- Do not display raw arguments.
- Keep styling consistent with current customer portal shell.

### Task 5: Evidence, Docs, And Reviews

Owner scope:

- `scripts/smoke/phase-3-high-risk-confirmation-report.mjs`
- `scripts/smoke/phase-3-high-risk-confirmation-report.test.mjs`
- `package.json`
- `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `apps/docs/docs/operations/admin-dashboard.md`
- this plan file

TDD first:

- Smoke report passes only when it sees confirmation-required behavior, one-time consumption, expiry/mismatch protection, and safe-output checks.
- Smoke output rejects secret-like fields and raw arguments.

Implementation notes:

- Add `smoke:phase3:high-risk-confirmation`.
- Document how MCP clients retry with confirmation token.
- Mark this plan checklist with evidence.

## Verification Commands

Focused:

```bash
pnpm --filter @pine-connect/security test -- high-risk-confirmation-service.test.ts
pnpm --filter @pine-connect/config test -- config-schema.test.ts
pnpm --filter @pine-connect/router test -- runtime-router-service.test.ts
pnpm --filter @pine-connect/api test -- high-risk-confirmation-route.test.ts api-service-factory.test.ts openapi-generation.test.ts
pnpm --filter @pine-connect/web test -- high-risk-confirmation-view.test.tsx
node --test scripts/smoke/phase-3-high-risk-confirmation-report.test.mjs
pnpm smoke:phase3:high-risk-confirmation
```

Broader:

```bash
pnpm --filter @pine-connect/security lint
pnpm --filter @pine-connect/security typecheck
pnpm --filter @pine-connect/router lint
pnpm --filter @pine-connect/router typecheck
pnpm --filter @pine-connect/api lint
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/web lint
pnpm --filter @pine-connect/web typecheck
git diff --check
```

## Review Gates

- Spec compliance review after each task.
- Code quality review after each task.
- Audit and observability eligibility review before commit.
- Final full-slice review before merge.

## Task 3 Evidence

- Red/green: route, store, factory, OpenAPI, security, and audit tests were added before/focused with implementation.
- Spec review: passed after Redis TTL preservation and safe route-schema fixes.
- Code quality review: approved after pre-mutation audit fail-closed, route param validation, and Redis readiness checks.
- Audit eligibility: applicable because confirmation access, approve, and deny are security-sensitive user decisions.
- Audit compliance: passed; `confirmation.access`, `confirmation.approve`, and `confirmation.deny` are registered and tested with safe metadata.
- Observability eligibility: applicable because this touches request handling, Redis behavior, and security allow/deny decisions.
- Observability compliance: passed for Task 3 scope through safe API errors, Redis readiness failure coverage, and no secret-bearing diagnostic payloads.
- Fresh verification:
  - `pnpm --filter @pine-connect/security test -- high-risk-confirmation-service.test.ts`
  - `pnpm --filter @pine-connect/api test -- high-risk-confirmation-route.test.ts api-service-factory.test.ts openapi-generation.test.ts`
  - `pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts`
  - `pnpm --filter @pine-connect/security lint`
  - `pnpm --filter @pine-connect/api lint`
  - `pnpm --filter @pine-connect/audit lint`
  - `pnpm --filter @pine-connect/security typecheck`
  - `pnpm --filter @pine-connect/audit typecheck`
  - `pnpm --filter @pine-connect/api typecheck`
  - `git diff --check`

## Task 4 Evidence

- Red/green: customer confirmation UI tests were added before implementation for pending metadata, approve/deny actions, safe terminal states, unauthenticated sign-in, stale navigation, late approval responses, and synchronous stale-token rendering during session changes.
- Red evidence:
  - `pnpm --filter @pine-connect/web test -- high-risk-confirmation-view.test.tsx` failed before the session-change reset because `first-session-retry-token` remained visible after navigation.
  - `pnpm --filter @pine-connect/web test -- high-risk-confirmation-view.test.tsx` failed before the in-flight mutation guard because `late-first-session-token` and `swiggy.checkout` replaced the new session view.
  - `pnpm --filter @pine-connect/web test -- high-risk-confirmation-view.test.tsx` failed before session-scoped render state because an already approved retry token rendered synchronously for a different `sessionId`.
- Spec review: passed for route, customer API client, safe metadata rendering, approve/deny states, sign-in behavior, and no raw argument display.
- Code quality review: approved after session-scoped render state and stale approve/deny response guards.
- Audit eligibility: customer UI does not emit audit events directly; Task 3 API routes remain the audited boundary for access, approve, and deny decisions.
- Audit compliance: passed for Task 4 scope because the UI renders only safe API fields and does not log or persist raw arguments, provider tokens, auth codes, or confirmation token hashes.
- Observability eligibility: applicable only at the API/runtime boundary for this slice; Task 4 adds no telemetry or background jobs.
- Observability compliance: passed for Task 4 scope through safe user-facing errors and no secret-bearing client diagnostics.
- Fresh verification:
  - `pnpm --filter @pine-connect/web test -- high-risk-confirmation-view.test.tsx`
  - `pnpm --filter @pine-connect/web lint`
  - `pnpm --filter @pine-connect/web typecheck`
  - `git diff --check`

## Task 5 Evidence

- Red/green: smoke report tests were added before implementation for deterministic Slice 33 evidence, source-derived implementation and verification signals, missing required evidence, non-passing evidence, secret-like field rejection, safe JSON output, and package script exposure.
- Red evidence:
  - `node --test scripts/smoke/phase-3-high-risk-confirmation-report.test.mjs` failed before implementation with `ERR_MODULE_NOT_FOUND` for `scripts/smoke/phase-3-high-risk-confirmation-report.mjs`.
  - `node --test scripts/smoke/phase-3-high-risk-confirmation-report.test.mjs` failed after adding implementation-source regressions because real repository evidence was missing the `safe_output_boundary` matcher.
- Green evidence:
  - `node --test scripts/smoke/phase-3-high-risk-confirmation-report.test.mjs` passed with 9/9 tests.
  - `pnpm smoke:phase3:high-risk-confirmation` passed and emitted sanitized Slice 33 evidence with `status: "pass"` and `missingRequiredChecks: []`.
- Spec review: passed inline after verifying default smoke evidence is derived from implementation source plus verification source for high/restricted confirmation-required behavior, one-time consumption, expiry protection, mismatch protection, and safe-output checks.
- Code quality review: passed inline for deterministic smoke module structure, safe markdown/JSON rendering, source-read failure behavior, and pre-output sensitive evidence rejection.
- Audit eligibility: not applicable because Task 5 changes release evidence and documentation only; runtime confirmation audit events were implemented at the API/router boundary in earlier tasks.
- Audit compliance: not applicable for this task scope; the smoke report rejects audit-unsafe fields and the docs maintain the existing masked-audit boundary.
- Observability eligibility: not applicable because Task 5 does not change request handling, provider routing, external calls, queues, caches, or telemetry.
- Observability compliance: not applicable for this task scope; smoke CLI errors are generic and safe.
- Fresh verification:
  - `node --test scripts/smoke/phase-3-high-risk-confirmation-report.test.mjs`
  - `pnpm smoke:phase3:high-risk-confirmation`
  - `pnpm exec prettier --check docs/superpowers/plans/2026-05-13-slice-33-high-risk-tool-confirmation.md apps/docs/docs/operations/admin-dashboard.md docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md docs/product/2026-05-05-pine-connect-phase-tracker.md scripts/smoke/phase-3-high-risk-confirmation-report.mjs scripts/smoke/phase-3-high-risk-confirmation-report.test.mjs package.json`
  - `pnpm lint`
  - `pnpm typecheck`
  - `git diff --check`

## Completion Checklist

- [x] Plan committed before implementation.
- [x] Task 1 implemented with red/green evidence.
- [x] Task 1 spec and quality reviews complete.
- [x] Task 2 implemented with red/green evidence.
- [x] Task 2 spec and quality reviews complete.
- [x] Task 3 implemented with red/green evidence.
- [x] Task 3 spec and quality reviews complete.
- [x] Task 4 implemented with red/green evidence.
- [x] Task 4 spec and quality reviews complete.
- [x] Task 5 implemented with red/green evidence.
- [x] Task 5 spec and quality reviews complete.
- [x] Final verification commands run.
- [x] Commit created and merged to `main`.
