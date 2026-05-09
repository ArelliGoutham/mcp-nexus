---
title: Slice 11B Validation Runbook
---

Slice 11B validates Pine Connect end to end after the documentation portal and
OpenAPI foundation are in place.

Validation scope:

- Local no-auth MCP can be registered and called in local/dev.
- Local no-auth MCP is blocked in prod configuration.
- Live Swiggy MCP can be configured for the target environment.
- A user can connect Swiggy auth where credentials and callback allow-lists are
  available.
- A user can grant Swiggy tool permissions.
- An approved Swiggy tool call can route through Pine Connect.
- An unapproved Swiggy tool call is blocked before the downstream provider.
- Audit events and logs remain masked.

Do not record real Swiggy credentials or tokens in this document.

## Local No-Auth MCP Validation

The deterministic local validation path uses the seeded `local_test/echo`
connector and the local no-auth MCP fixture.

Start local infrastructure and seed the registry:

```bash
cp .env.example .env
pnpm install
pnpm docker:up
set -a; . ./.env; set +a; pnpm db:migrate
set -a; . ./.env; set +a; pnpm db:seed:registry
```

Start Pine Connect API and web in separate terminals:

```bash
set -a; . ./.env; set +a; pnpm dev:api
```

```bash
set -a; . ./.env; set +a; pnpm dev:web
```

Start the local downstream MCP fixture in another terminal:

```bash
pnpm smoke:local:fixture
```

Run the local smoke in a separate terminal:

```bash
set -a; . ./.env; set +a; pnpm smoke:local
```

For a single-process local validation path, use:

```bash
set -a; . ./.env; set +a; pnpm smoke:local:with-fixture
```

Expected final output:

```text
Pine Connect local E2E smoke passed
```

The smoke must prove all of these without printing cookies, bearer values,
deep-link sessions, raw provider tokens, authorization codes, ciphertext,
database URLs, Redis URLs, or local secrets:

- local dev-auth creates a Pine Connect user session
- connector catalog contains `local_test/echo`
- MCP management tools are listed
- `local_test_echo__echo` is hidden before local connection and permission allow
- local connection completion activates the connector
- permission allow exposes `local_test_echo__echo`
- an approved `local_test_echo__echo` call reaches the downstream fixture
- explicit permission deny blocks a direct `local_test_echo__echo` call
- permission revoke returns the effective default decision

## Production No-Auth Block

No-auth MCP endpoints are allowed only for local/dev validation. Production
startup configuration must reject no-auth exposure:

```bash
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
```

Expected coverage:

```text
rejects no-auth MCP exposure outside local and dev
```

Runtime policy must also deny no-auth endpoints when the active environment
does not allow them:

```bash
pnpm --filter @pine-connect/router test -- src/__tests__/runtime-policy-service.test.ts
```

Expected coverage:

```text
no_auth_mcp_blocked
```

Do not deploy registry records with `authType: none` for production endpoints.

## Swiggy Validation

Swiggy validation is credential-gated and must be run only in an approved target
environment where Swiggy OAuth credentials, callback allow-lists, and active MCP
endpoints are available.

Before starting, record only safe metadata:

```text
Target environment:
Pine Connect API public URL:
Pine Connect app public URL:
Swiggy provider slug:
Swiggy MCP server slug:
Swiggy tool wire name:
Swiggy auth config ref:
Validation operator:
Validation date:
```

Do not record client secrets, authorization codes, access tokens, refresh
tokens, callback `state`, cookies, deep-link sessions, account identifiers, raw
provider responses, database URLs, Redis URLs, or ciphertext.

### Swiggy Setup Checklist

- Confirm the Swiggy provider and MCP server registry records are active for
  the target environment.
- Confirm the selected endpoint has `authType: oauth2`.
- Confirm the endpoint URL is an approved Swiggy MCP URL for that environment.
- Confirm `PROVIDER_OAUTH_CONFIGS_JSON` is loaded through environment or the
  approved secret manager, never committed to the repository.
- Confirm the Swiggy endpoint `authConfigRef` matches `SWIGGY_AUTH_CONFIG_REF`
  or the default `provider-auth-config:swiggy`.
- Confirm Swiggy callback allow-list contains
  `${API_PUBLIC_URL}/provider-oauth/callback`.
- Confirm audit logging is enabled for non-local environments.
- Confirm application logs redact authorization, cookies, tokens, secrets, and
  provider response bodies.

### Swiggy Preflight Command

Run the preflight before opening a live Swiggy OAuth challenge:

```bash
set -a; . ./.env; set +a; pnpm smoke:swiggy:preflight
```

The command exits `0` only when safe metadata, runtime guardrails, secret
presence in provider OAuth runtime config, callback allow-list confirmation,
active endpoint confirmation, audit, and logging prerequisites are ready.

Expected ready final line:

```text
Pine Connect Swiggy live validation preflight passed
```

If the command prints `Status: BLOCKED`, do not start live Swiggy OAuth. Fix the
listed prerequisite outside the repository, then rerun the preflight.

Pine Connect runtime guardrails checked by the preflight:

```text
PINE_ENV
API_PUBLIC_URL as an HTTP(S) URL without credentials, query string, or fragment
APP_BASE_URL as an HTTP(S) URL without credentials, query string, or fragment
AUTH_MODE=keycloak
AUDIT_ENABLED=true
LOGGING_ENABLED=true
ALLOW_NO_AUTH_MCP=false
TOKEN_ENCRYPTION_MODE=kms for UAT/prod
```

Operator-provided runtime inputs:

```text
SWIGGY_PROVIDER_SLUG
SWIGGY_MCP_SERVER_SLUG
SWIGGY_APPROVED_TOOL_WIRE_NAME
SWIGGY_APPROVED_REQUIRED_SCOPE
SWIGGY_BLOCKED_TOOL_WIRE_NAME
SWIGGY_VALIDATION_OPERATOR
SWIGGY_AUTH_CONFIG_REF
PROVIDER_OAUTH_CONFIGS_JSON
SWIGGY_CALLBACK_ALLOWLIST_CONFIRMED
SWIGGY_MCP_ENDPOINT_ACTIVE_CONFIRMED
SWIGGY_LOW_RISK_TOOL_CONFIRMED
```

`PROVIDER_OAUTH_CONFIGS_JSON` must contain the selected auth config ref with
`clientId`, `clientSecret`, `authorizationUrl`, `tokenUrl`, and `scopes`.
Only presence and safe URL validity are reported. Values must never be pasted
into docs, logs, screenshots, or evidence notes.

### Swiggy User Flow Checklist

- Sign in to Pine Connect with Keycloak.
- Open the connector catalog and select the target Swiggy MCP.
- Start Swiggy connection from the Pine Connect connector portal or an MCP
  management deep link.
- Pine Connect opens the Swiggy provider challenge URL from the browser.
- Complete Swiggy OAuth in the provider challenge window.
- Swiggy redirects back to `/provider-oauth/callback`.
- Pine Connect redirects back to the connector detail page without `code` or
  `state` query values.
- Verify Pine Connect reports the connection as active.
- Open permissions for the target Swiggy MCP.
- Grant allow for one low-risk read-only tool.
- Keep another Swiggy tool unapproved or explicitly denied.

### Swiggy MCP Call Checklist

Use ChatGPT, Claude, or an equivalent MCP client connected to Pine Connect:

- Call `tools/list` and confirm only approved visible tools appear.
- Call the approved Swiggy tool and confirm Pine Connect routes it.
- Call the unapproved Swiggy tool by direct tool name and confirm Pine Connect
  blocks it before the downstream provider call.
- Confirm audit contains allow/deny decisions with request IDs and safe resource
  IDs.
- Confirm logs do not contain raw provider tokens, refresh tokens, auth codes,
  cookies, callback state, provider challenge URL query values, or raw provider
  response bodies.

### Provider Token Refresh And Reconnect Checklist

Provider token refresh is a backend runtime behavior only. MCP clients, browser
JavaScript, documentation evidence, screenshots, logs, traces, and audit
metadata must not receive raw provider access tokens, refresh tokens, auth
config values, callback codes, callback `state`, ciphertext, or provider
response bodies.

During an approved Swiggy runtime validation:

- Confirm expired provider access tokens are refreshed server-side before the
  downstream MCP call.
- Confirm refresh tokens are read only inside the backend runtime and are never
  returned through public APIs, browser responses, MCP tool results, logs, or
  audit metadata.
- Confirm a successful refresh rotates vault tokens and the original MCP tool
  call continues to the downstream provider.
- Confirm a missing or failed refresh marks the connection
  `reconnect_required` and blocks the downstream MCP call with safe reconnect
  action metadata.
- Confirm reconnect repeats provider OAuth for the existing Pine Connect
  connection and preserves existing Pine Connect tool permissions.
- Confirm any missing provider scopes after reconnect still block tools through
  the normal runtime scope and permission checks.

### Sanitized Result Record

Use `docs/templates/swiggy-live-validation-evidence.md` for repository-local
evidence capture. Commit only sanitized evidence. Store sensitive operational
evidence in the approved internal evidence system, not in this repository.

Use this format for validation notes:

```text
Target environment:
Provider/MCP:
Approved tool wire name:
Blocked tool wire name:
Approved call result: pass/fail
Blocked call result: pass/fail
Audit masking check: pass/fail
Log masking check: pass/fail
Refresh/reconnect check: pass/fail/not executed
Notes:
```

If Swiggy credentials or callback allow-lists are unavailable, record:

```text
Live Swiggy validation status: not executed
Reason: credentials/callback allow-list/active endpoint unavailable
Deterministic local substitute: local_test/echo smoke passed
```

## UAT Readiness Checklist

- Keycloak login and callback work on UAT public URLs.
- MCP OAuth registration and authorization work from the target MCP client.
- Registry records are environment-scoped and do not mix dev, UAT, and prod data.
- Audit is enabled.
- Logs are structured and masked.
- Local no-auth endpoints are absent from UAT unless explicitly approved for a
  short validation window.
- Rollback plan exists for disabling a provider endpoint.

## Production Readiness Checklist

- `ALLOW_NO_AUTH_MCP=false`.
- `AUTH_MODE=keycloak`.
- `TOKEN_ENCRYPTION_MODE=kms` or the approved production vault adapter.
- `AUDIT_ENABLED=true`.
- Provider secrets are loaded from the approved secret manager.
- Provider endpoint activation requires admin review.
- Emergency disable procedure exists for provider, MCP server, endpoint, and tool.
- OpenAPI docs contain no secrets or live tokens.
- Swiggy live validation evidence is sanitized before sharing.
