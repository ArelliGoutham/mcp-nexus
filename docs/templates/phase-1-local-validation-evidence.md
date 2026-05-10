# Phase 1 Local Validation Evidence

Generated at: 2026-05-10T10:22:14.311Z
Local HTTP evidence status: pass
Local command evidence status: pass

## Codex-owned local validation evidence

| Check | Status | Evidence |
| --- | --- | --- |
| API health | pass | HTTP 200 |
| Customer portal connectors | pass | HTTP 200 |
| MCP OAuth authorization metadata | pass | HTTP 200 |
| MCP protected resource metadata | pass | HTTP 200 |

## Codex-owned local command evidence

| Check | Status | Evidence |
| --- | --- | --- |
| pnpm smoke:local | pass | Pine Connect local E2E smoke passed |
| pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts | pass | 35 config schema tests passed |
| pnpm --filter @pine-connect/router test -- src/__tests__/runtime-policy-service.test.ts | pass | 44 router runtime policy tests passed |
| pnpm --filter @pine-connect/docs typecheck && pnpm --filter @pine-connect/docs build | pass | Docs typecheck and build exited 0 |

## User/operator-owned live Swiggy validation evidence

Live Swiggy status: pending user/operator-owned approved credentials, OTP flow, callback allow-list, and sanitized runtime evidence.

Do not include tokens, cookies, auth codes, callback state, provider response bodies, ciphertext, database URLs, Redis URLs, or sensitive screenshots exposing callback URLs, auth codes, state, cookies, provider data, tenant/user identifiers, account identifiers, tokens, secrets, or other sensitive runtime details.
