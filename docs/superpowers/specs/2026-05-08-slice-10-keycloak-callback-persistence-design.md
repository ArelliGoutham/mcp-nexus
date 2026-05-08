# Slice 10 Keycloak Callback Persistence Design

**Status:** Implemented
**Date:** 2026-05-08
**Phase:** Phase 1 - Controlled Secure Gateway MVP
**Depends on:** Slice 3 auth foundation, Slice 5 connector portal and deep links, Slice 6 MCP OAuth foundation, Slice 9 runtime router

## Goal

Slice 10 replaces the safe `/auth/keycloak/callback` placeholder with full Keycloak sign-in and registration completion. After this slice, a user can authenticate through Keycloak, Pine Connect can persist a server-side session, and an AI-client MCP OAuth authorization flow can resume after login.

## Boundary

Included:

- Redis-backed, single-use Keycloak auth state storage.
- Keycloak login and registration start flows that persist state before redirecting to Keycloak.
- Keycloak callback handling that consumes state, validates callback state, exchanges the authorization code, upserts the Pine Connect user, creates a Pine Connect session, and sets the `pine_connect_session` cookie.
- Safe continuation after login:
  - direct auth page and direct dashboard sign-in redirect to the connector portal;
  - MCP OAuth authorization redirect returns to the original validated `/oauth/authorize` request so ChatGPT or Claude can receive the Pine Connect authorization code.
- Shared auth service method for identity-provider sign-in so local dev-auth and Keycloak use the same session creation rules.
- Audit events for Keycloak login success, invalid callback, state mismatch/expiry, disabled user, and operational callback failure.
- Local Keycloak testing documentation updates.

Excluded:

- External provider OAuth callbacks such as Swiggy OAuth.
- Provider token exchange, refresh, and reconnect handling.
- Live Swiggy MCP validation.
- Local no-auth downstream provider fixture call validation.
- Production Keycloak HA tuning beyond using existing Keycloak configuration.
- Organization-level auth, SSO federation, and admin portal RBAC expansion.

## Pre-Slice 10 Gap

Before this slice was implemented, Slice 3 behavior supported:

```text
GET /auth/keycloak/start
  -> builds a Keycloak authorization URL
  -> redirects to Keycloak

GET /auth/keycloak/callback
  -> validates code and state shape
  -> returns 501 keycloak_callback_not_available
```

That gap blocked real Keycloak login completion. It also blocked production-like MCP OAuth authorization because `/oauth/authorize` requires an existing Pine Connect session outside local dev-auth mode.

## Target Flows

### Direct Dashboard Sign-In

```text
User opens /auth/pine-connect
  -> clicks Sign in or Create account
  -> web link calls /auth/keycloak/start?mode=login|register
  -> API creates auth state in Redis
  -> API redirects to Keycloak with state
  -> Keycloak redirects to /auth/keycloak/callback?code=...&state=...
  -> API consumes matching auth state once
  -> API exchanges code with Keycloak
  -> API upserts Pine user
  -> API creates Pine session
  -> API sets pine_connect_session
  -> API redirects to APP_BASE_URL/connectors
```

### AI-Client MCP OAuth Sign-In

```text
ChatGPT / Claude opens /oauth/authorize
  -> API validates OAuth authorization request
  -> no Pine Connect session exists
  -> API redirects browser to /auth/pine-connect with safe client display fields
     and a server-safe return_to for the validated /oauth/authorize request
  -> user signs in or registers through Keycloak
  -> API completes Keycloak callback and sets pine_connect_session
  -> API redirects back to the validated /oauth/authorize URL
  -> /oauth/authorize now resolves the Pine session
  -> API issues Pine Connect MCP authorization code
  -> AI client exchanges code at /oauth/token
```

### Existing Local Dev-Auth Flow

Local dev-auth remains unchanged:

```text
AUTH_MODE=dev and PINE_ENV=local
  -> Continue as local test user
  -> deterministic local identity
  -> Pine session
```

Keycloak completion is used when `AUTH_MODE=keycloak`.

## Auth State Model

Keycloak auth state is short-lived operational state in Redis, not PostgreSQL.

Record fields:

```ts
interface KeycloakAuthStateRecord {
  readonly stateHash: string;
  readonly mode: 'login' | 'register';
  readonly environment: 'local' | 'dev' | 'uat' | 'prod';
  readonly redirectUri: string;
  readonly returnTo: string;
  readonly aiClient: {
    readonly clientName: string;
    readonly clientType: 'chatgpt' | 'claude' | 'local_test' | 'unknown';
    readonly externalClientId: string | null;
    readonly redirectUri: string | null;
    readonly requestedScopes: readonly string[];
  } | null;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly consumedAt: string | null;
}
```

Rules:

- `state` remains a cryptographically random public OAuth state value.
- Redis keys use a SHA-256 state hash, not the raw state string.
- The raw state is sent only to Keycloak and received only on callback.
- State records expire using `AUTH_STATE_TTL_SECONDS`.
- State consumption is atomic and single-use.
- Expired, missing, consumed, or environment-mismatched state returns a safe callback failure.
- No raw authorization code, state value, cookie, token, client secret, or session binding is stored in audit metadata.

## Return-To Rules

`returnTo` must be explicit and allow-listed.

Allowed values:

- Relative paths under the API origin beginning with `/oauth/authorize?` after the OAuth authorization request has already passed schema validation.
- Relative web paths under the app origin such as `/connectors`.
- Absolute URLs whose origin exactly matches `API_PUBLIC_URL` or `APP_BASE_URL` and whose path maps to the allowed relative paths above.

Rejected values:

- URLs with credentials.
- Non-HTTP(S) URLs.
- URLs outside Pine Connect API or app origins.
- Raw provider callback URLs.
- AI-client redirect URIs as callback return targets. AI-client redirect happens only after `/oauth/authorize` issues a Pine Connect OAuth authorization code.

## Auth Service Changes

`PineAuthService` must gain a provider-agnostic session creation method:

```ts
continueWithIdentity(input: {
  readonly requestId: string;
  readonly environment: AuthEnvironment;
  readonly identity: AuthenticatedIdentity;
  readonly reason: 'identity_provider_auth' | 'local_dev_auth';
  readonly aiClient?: AiClientConnectionInput;
}): Promise<ContinueAsLocalUserResult>;
```

`continueAsLocalUser` must call this method after the local adapter returns the deterministic identity. The Keycloak callback route must call this method after the Keycloak adapter returns an `AuthenticatedIdentity`.

Shared rules:

- Upsert the Pine user by `(authProvider, authSubject)`.
- Reject disabled users before creating a session.
- Create a server-side session using the existing hashed session binding approach.
- Sign the session cookie using the existing session codec.
- Optionally record AI-client connection metadata.
- Write `auth.login_succeeded`.
- Write `auth.ai_client_connection_recorded` when an AI-client continuation is present.
- Never return or audit raw session cookie material.

## Route Changes

### `/auth/keycloak/start`

Inputs:

- `mode=login|register`
- optional safe AI-client fields already used by the auth page:
  - `client_name`
  - `client_type`
  - `redirect_uri`
  - `scope`
- optional `return_to`

Behavior:

1. Reject invalid input with a safe `400 invalid_keycloak_start_request`.
2. Build `redirectUri` from `API_PUBLIC_URL/auth/keycloak/callback`.
3. Generate state.
4. Persist `KeycloakAuthStateRecord` in Redis with `AUTH_STATE_TTL_SECONDS`.
5. Build Keycloak authorization URL with the generated state.
6. Redirect to Keycloak.

Operational failure returns `503 keycloak_start_failed` without exposing Redis, Keycloak, or config details.

### `/auth/keycloak/callback`

Inputs:

- `code`
- `state`

Behavior:

1. Reject malformed query with `400 invalid_keycloak_callback`.
2. Consume auth state by state hash.
3. If state is missing, expired, consumed, or mismatched, return `400 invalid_keycloak_callback`.
4. Call `keycloakAuthAdapter.handleCallback({ code, state, expectedState, redirectUri })`.
5. Call `authService.continueWithIdentity(...)`.
6. Set `pine_connect_session`.
7. Redirect to stored `returnTo`.

Failure behavior:

- Invalid callback or state failure returns safe `400`.
- Keycloak exchange failure returns safe `503 keycloak_callback_failed`.
- Disabled user returns safe `403 keycloak_user_disabled`.
- No response body includes the authorization code, raw state, cookie, session binding, Keycloak token, or Keycloak secret.

### `/oauth/authorize`

Outside local dev-auth mode, unauthenticated requests must redirect to Pine Connect login instead of returning JSON `401`.

Rules:

- Validate the OAuth request first.
- Build a safe `return_to` containing the validated `/oauth/authorize` request.
- Redirect to `/auth/pine-connect/authorize`, which forwards to `APP_BASE_URL/auth/pine-connect` with safe display fields and the safe `return_to` value.
- Keep existing local dev-auth auto-auth behavior in `PINE_ENV=local` and `AUTH_MODE=dev`.
- If current session lookup fails operationally, keep returning safe `503` instead of redirecting.

## Redis Store Boundary

Add a focused API adapter for Keycloak auth state, similar in spirit to the deep-link Redis store:

```text
apps/api/src/auth/keycloak-auth-state-store.ts
  -> save(record, ttlSeconds)
  -> consume({ stateHash, environment, now })
```

The adapter must use a minimal Redis command interface, support an in-memory test adapter, and atomically consume matching records with a Lua script.

This store belongs in `apps/api` because it is API runtime infrastructure. The auth package keeps domain session orchestration and remains Redis-free.

## Security And Audit

Audit eligibility is applicable.

Required auth audit events:

- `auth.keycloak_start_created`
- `auth.login_succeeded`
- `auth.ai_client_connection_recorded`
- `auth.keycloak_callback_denied`
- `auth.session_rejected`

Allowed metadata:

- provider identifier `keycloak`
- auth mode `login` or `register`
- safe return type such as `connector_portal` or `mcp_oauth_authorize`
- AI-client type and requested scopes
- stable denial reason

Forbidden metadata:

- raw `code`
- raw `state`
- raw session cookie
- session binding
- ID token
- access token
- refresh token
- Keycloak client secret
- Redis URL
- database URL

## Observability

Observability eligibility is applicable.

Required behavior:

- Preserve Fastify request IDs through auth-start and callback.
- Use stable denial reason strings for callback failures.
- Return generic user-facing errors while keeping operational details out of responses.
- Do not add noisy logs for successful callbacks.
- Do not log full callback URLs because they contain authorization codes.

This slice does not add metrics, but it must keep enough structured reason codes for future counters.

## Local Testing Contract

Local Keycloak testing must work with Docker Compose:

```text
PINE_ENV=local
AUTH_MODE=keycloak
NEXT_PUBLIC_AUTH_MODE=keycloak
APP_BASE_URL=http://localhost:3000
API_PUBLIC_URL=http://localhost:4000
```

Expected local browser checks:

1. Open `http://localhost:3000/auth/pine-connect`.
2. Click Sign in or Create account.
3. Complete Keycloak login or registration.
4. Return to Pine Connect with a session cookie.
5. `/auth/session` returns authenticated user state.
6. Connector portal loads.

Remote MCP testing through ChatGPT or Claude still requires a public HTTPS tunnel and matching Keycloak valid redirect URIs.

## Documentation Updates

Update:

- `docs/development/auth-local-testing.md`
- `docs/development/local-runtime.md`
- `docs/development/mcp-local-testing.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

Docs must stop saying the Keycloak callback is a placeholder after this slice is implemented. They must still state that provider OAuth callbacks such as Swiggy remain separate work.

## Acceptance Criteria

- `/auth/keycloak/start` stores server-side auth state and redirects to Keycloak.
- `/auth/keycloak/callback` consumes state once, completes Keycloak code exchange, creates a Pine Connect session, sets the session cookie, and redirects safely.
- Reusing the same callback state fails safely.
- Missing, expired, malformed, or mismatched state fails safely.
- Disabled Keycloak users do not receive sessions.
- Keycloak sign-in can record AI-client connection metadata when the auth flow originated from MCP setup.
- `/oauth/authorize` in Keycloak mode redirects unauthenticated users into Pine Connect login and resumes after the session is created.
- Tests prove responses and audit metadata do not expose codes, raw state, cookies, provider tokens, or client secrets.
- `pnpm verify` passes.

## Agent Process

All implementation agents and review agents must follow:

- `docs/engineering/agent-development-process.md`
- TDD red/green/refactor workflow.
- Spec compliance review before code quality review.
- Audit compliance eligibility check.
- Observability compliance eligibility check.
- Final `pnpm verify` before completion.
