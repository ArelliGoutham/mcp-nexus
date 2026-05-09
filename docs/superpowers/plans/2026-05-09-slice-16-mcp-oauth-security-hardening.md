# Slice 16 MCP OAuth Security Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Make Pine Connect's MCP OAuth/resource-server behavior closer to the MCP authorization and Streamable HTTP security standards before Keycloak validation.

**Architecture:** Keep Pine Connect as the MCP authorization server and protected resource server. Harden the `/mcp` resource boundary by requiring MCP bearer tokens, enforcing token scopes by JSON-RPC method, validating request origins, and tightening production URL configuration.

**Tech Stack:** Fastify, `@modelcontextprotocol/sdk`, Zod, Vitest, JOSE JWT validation, existing Pine Connect config/auth modules.

**Status:** Implemented and verified on 2026-05-09.

**Keycloak validation note:** During local Keycloak validation, the browser login flow reached `/auth/keycloak/callback` but failed with `openid-client` reporting that the callback issuer parameter was missing. The callback route now preserves Keycloak's optional `iss` and `session_state` parameters and forwards them to the OIDC adapter before token exchange.

---

### Task 1: Track MCP OAuth Scopes Consistently

**Files:**
- Modify: `packages/auth/src/mcp-oauth-schemas.ts`
- Modify: `packages/auth/src/__tests__/mcp-oauth-schemas.test.ts`
- Modify: `apps/api/src/oauth/mcp-oauth-route.ts`

- [x] **Step 1: Write failing schema tests**
  - Assert default client registration and authorization scopes are `mcp:tools.read mcp:tools.call`.
  - Assert `refresh_token` DCR metadata remains accepted for `mcp-remote`.

- [x] **Step 2: Run schema tests and verify RED**
  - Run: `pnpm --filter @pine-connect/auth test -- mcp-oauth-schemas`
  - Expected: failures showing the old `mcp:tools` default.

- [x] **Step 3: Update OAuth scope defaults**
  - Replace old `mcp:tools` defaults with `mcp:tools.read mcp:tools.call`.
  - Keep supported scopes aligned with OAuth metadata.

- [x] **Step 4: Run schema and route tests and verify GREEN**
  - Run: `pnpm --filter @pine-connect/auth test -- mcp-oauth-schemas`
  - Run: `pnpm --filter @pine-connect/api test -- mcp-oauth-route`

### Task 2: Require Bearer Tokens and Enforce Scopes on `/mcp`

**Files:**
- Modify: `apps/api/src/mcp/mcp-auth.ts`
- Modify: `apps/api/src/routes/mcp-route.ts`
- Modify: `apps/api/src/__tests__/mcp-route.test.ts`

- [x] **Step 1: Write failing MCP route tests**
  - Cookie-only `/mcp` requests return `401`.
  - `tools/list` with only `mcp:tools.call` returns `403 insufficient_scope`.
  - `tools/call` with only `mcp:tools.read` returns `403 insufficient_scope`.
  - Valid read/call scoped bearer tokens still work.

- [x] **Step 2: Run MCP route tests and verify RED**
  - Run: `pnpm --filter @pine-connect/api test -- mcp-route`
  - Expected: failures showing cookie fallback and missing scope enforcement.

- [x] **Step 3: Update MCP auth result and route policy**
  - Return MCP OAuth scopes from bearer-token verification.
  - Stop accepting browser session cookies for production `/mcp` requests.
  - Preserve only the local explicit bearer-session bridge for local dev testing.
  - Enforce `mcp:tools.read` for read-style JSON-RPC methods and `mcp:tools.call` for `tools/call`.

- [x] **Step 4: Run MCP route tests and verify GREEN**
  - Run: `pnpm --filter @pine-connect/api test -- mcp-route`

### Task 3: Add MCP Origin and Challenge Hardening

**Files:**
- Modify: `apps/api/src/oauth/mcp-authenticate-challenge.ts`
- Modify: `apps/api/src/routes/mcp-route.ts`
- Modify: `apps/api/src/__tests__/mcp-route.test.ts`

- [x] **Step 1: Write failing origin/challenge tests**
  - Request with foreign `Origin` is rejected before MCP processing.
  - Request with configured app/API origin is accepted.
  - `WWW-Authenticate` includes `resource_metadata` and requested scope guidance.

- [x] **Step 2: Run MCP route tests and verify RED**
  - Run: `pnpm --filter @pine-connect/api test -- mcp-route`

- [x] **Step 3: Implement origin and challenge policy**
  - Allow no `Origin`, configured app origin, configured API origin, and local loopback origins in local env.
  - Reject other origins with a safe JSON-RPC error.
  - Add scope to the bearer challenge.

- [x] **Step 4: Run MCP route tests and verify GREEN**
  - Run: `pnpm --filter @pine-connect/api test -- mcp-route`

### Task 4: Tighten Production URL Configuration

**Files:**
- Modify: `packages/config/src/config-schema.ts`
- Modify: `packages/config/src/__tests__/config-schema.test.ts`

- [x] **Step 1: Write failing config tests**
  - Non-local `MCP_PUBLIC_URL=http://...` is rejected.
  - Non-local `KEYCLOAK_ISSUER_URL=http://...` is rejected.

- [x] **Step 2: Run config tests and verify RED**
  - Run: `pnpm --filter @pine-connect/config test -- config-schema`

- [x] **Step 3: Add config validation**
  - Require HTTPS for `MCP_PUBLIC_URL` and `KEYCLOAK_ISSUER_URL` outside local.

- [x] **Step 4: Run config tests and verify GREEN**
  - Run: `pnpm --filter @pine-connect/config test -- config-schema`

### Task 5: Final Verification

**Files:**
- Validate changed packages only.

- [x] **Step 1: Run focused unit tests**
  - Run: `pnpm --filter @pine-connect/auth test -- mcp-oauth-schemas`
  - Run: `pnpm --filter @pine-connect/api test -- mcp-route mcp-oauth-route`
  - Run: `pnpm --filter @pine-connect/config test -- config-schema`

- [x] **Step 2: Run focused static checks**
  - Run: `pnpm --filter @pine-connect/auth typecheck`
  - Run: `pnpm --filter @pine-connect/api typecheck`
  - Run: `pnpm --filter @pine-connect/config typecheck`
  - Run: `pnpm --filter @pine-connect/auth lint`
  - Run: `pnpm --filter @pine-connect/api lint`
  - Run: `pnpm --filter @pine-connect/config lint`

**Additional local validation performed:**
- `POST /oauth/register` returned a public MCP OAuth client.
- `GET /oauth/authorize` redirected unauthenticated users to Pine Connect browser auth.
- Pine Connect browser auth redirected to Keycloak.
- Keycloak login with the seeded `local-user` returned to Pine Connect callback.
- Pine Connect callback set `pine_connect_session` and redirected to the stored return URL.
- MCP OAuth authorization issued an authorization code bound to the registered client.
- `POST /oauth/token` exchanged the code with PKCE for a bearer token with `mcp:tools.read mcp:tools.call`.
- `POST /mcp` accepted that bearer token for `tools/list`.
