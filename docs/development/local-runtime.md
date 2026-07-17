# Local Runtime

## Purpose

Slice 1 gives developers a local MCP Nexus runtime with PostgreSQL, Redis, Keycloak, an API health endpoint, a web dashboard shell, and validated configuration.

## Prerequisites

- Node.js `>=22.0.0`
- pnpm `>=9.0.0`
- Docker Desktop or Docker Engine with Compose

## Phase 15 Local Compose Runtime

Docker Compose is now the default local runtime for MCP Nexus development. The
Compose path starts the API, web portal, PostgreSQL, Redis, migration and seed
jobs, and the local observability stack together so local smoke evidence comes
from the same containerized runtime.

```bash
cp .env.example .env
pnpm install
pnpm docker:up
```

Operational commands:

| Task                      | Command             |
| ------------------------- | ------------------- |
| Start the local runtime   | `pnpm docker:up`    |
| Show service status       | `pnpm docker:ps`    |
| Follow service logs       | `pnpm docker:logs`  |
| Stop the local runtime    | `pnpm docker:down`  |
| Reset local runtime state | `pnpm docker:reset` |

Fixed local service URLs:

| Service    | URL                     |
| ---------- | ----------------------- |
| API        | `http://localhost:4000` |
| Web portal | `http://localhost:3000` |
| Grafana    | `http://localhost:3001` |
| Loki       | `http://localhost:3100` |
| Prometheus | `http://localhost:9090` |
| Keycloak   | `http://localhost:8080` |

Local observability evidence is written under `.local/observability/`. Audit
events are appended to `.local/observability/audit/immutable-audit.jsonl`, and
local alert summaries are appended to `.local/observability/audit/alerts.jsonl`.
The local Compose stack routes container stdout logs to Loki and exposes
Prometheus service probes, Loki logs, audit evidence, and alert evidence in
Grafana. Tempo is provisioned as a local datasource for future trace
instrumentation. Grafana starts with local datasources and dashboards for
development smoke evidence.

Prometheus keeps local metrics for 3 days. Loki keeps local logs for 72 hours.
This local observability retention is intentionally short so repeated smoke
runs do not grow developer workstation state without bound.

Observability images are pinned in `docker-compose.yml` so local evidence does
not drift with floating image tags. Alloy mounts the local Docker socket
read-only so it can discover Compose containers for log collection. Treat that
socket mount as local-development-only; read-only mounts still expose Docker API
metadata and must not be copied into production deployments.

The default containerized browser auth path uses local `AUTH_MODE=dev` because
it is deterministic for smoke runs, does not require Keycloak browser state, and
keeps local evidence repeatable. Keycloak mode is available but not the default containerized browser auth path.
Use Keycloak only when validating the Keycloak-specific browser login or remote
OAuth behavior.

## Focused Package Development

Use `pnpm dev:api` and `pnpm dev:web` when working directly on one package and
you intentionally want host processes instead of the default Compose runtime.
Keep PostgreSQL and Redis available through Compose before running those
commands.

## Local E2E Demo Smoke

Use this sequence to start the default Compose runtime and run the local demo
smoke.

Setup:

```bash
cp .env.example .env
pnpm install
pnpm docker:up
```

Smoke check after the API and web services are healthy:

```bash
set -a; . ./.env; set +a; pnpm smoke:local
```

For downstream local MCP call validation, run the no-auth fixture in another
terminal before the smoke:

```bash
pnpm smoke:local:fixture
```

Or start the fixture and run the smoke in one command:

```bash
set -a; . ./.env; set +a; pnpm smoke:local:with-fixture
```

For a presentable local demo report, use:

```bash
set -a; . ./.env; set +a; pnpm smoke:demo:local
```

This runs the local fixture-backed smoke path and prints sanitized pass/fail
demo steps. Treat this as the default local demo proof before recording any
browser walkthrough.

The expected local connector for this smoke path is `local_test/echo`.
The smoke completes the local-only connection flow, verifies the persisted
connection becomes active, reads the tool permission list, and exercises allow,
deny, and revoke for one listed tool. After the allow mutation, it also checks
that MCP `tools/list` includes the policy-gated external tool
`local_test_echo__echo`, calls that tool through MCP Nexus when allowed, and
verifies a direct call is blocked after explicit deny.

## Runtime Policy Configuration

The local runtime includes Slice 9 router and provider-call controls:

```dotenv
AUDIT_ENABLED=true
ALLOW_NO_AUTH_MCP=true
PROVIDER_CALL_TIMEOUT_MS=5000
PROVIDER_CALL_MAX_RETRIES=1
```

`ALLOW_NO_AUTH_MCP=true` allows local/dev no-auth MCP endpoints, such as the
seeded local echo metadata, to pass runtime policy after the user has an active
connection and an effective allow permission. It must stay disabled outside
local/dev; production config validation rejects it.

`PROVIDER_CALL_TIMEOUT_MS` and `PROVIDER_CALL_MAX_RETRIES` bound downstream MCP
provider calls made by the runtime router. The current fixture-backed local
smoke and demo report validate both approved downstream routing and denied-call
blocking for the seeded local no-auth MCP fixture.

`AUDIT_ENABLED=false` is valid only for local development. Runtime allow, deny,
and provider-call outcomes are audit-eligible behavior, and non-local
environments must keep audit writes enabled.

## Run Database Migrations

```bash
set -a
. ./.env
set +a
pnpm db:migrate
```

Expected migration output:

```text
0001_create_runtime_metadata: Success
0002_create_registry: Success
0003_constrain_registry_auth_config_refs: Success
0004_create_auth_foundation: Success
0005_create_mcp_oauth: Success
0006_create_connections_vault_permissions: Success
```

Migration `0006_create_connections_vault_permissions` adds the local
connection, vault token metadata, and per-tool permission tables used by the
connector portal and local smoke. Run it before testing local completion or
permission mutations.

## Seed Registry Fixtures

After migrations, seed deterministic local registry fixtures:

```bash
set -a; . ./.env; set +a; pnpm db:seed:registry
```

The seed adds a local no-auth MCP fixture for local-only validation and Swiggy example registry records for Food, Instamart, and Dineout. In the default `MCP_NEXUS_ENV=local` runtime, only the active `local_test/echo` endpoint appears in the local connector catalog and MCP management tool tests. Swiggy endpoint URLs are non-secret example metadata; those endpoints are seeded as `environment: dev` and `status: draft`, so Swiggy appears locally only after an active endpoint exists for the current environment through admin-managed registry configuration.

## Run Apps For Focused Package Development

The default local path is `pnpm docker:up`. Use host API and web processes only
for focused package development when you need fast inner-loop rebuilds or
debuggers attached to the Node.js processes.

In one terminal:

```bash
set -a
. ./.env
set +a
pnpm dev:api
```

In another terminal:

```bash
set -a
. ./.env
set +a
pnpm dev:web
```

## Documentation Portal

The documentation portal runs as a separate Docusaurus app:

```bash
set -a; . ./.env; set +a; pnpm docs:openapi
pnpm dev:docs
```

Local docs URL:

```text
http://localhost:3002
```

The generated OpenAPI artifact is written to:

```text
apps/docs/static/openapi/mcp-nexus-api.json
```

## Verify Health

```bash
curl http://localhost:4000/health
```

Expected response:

```json
{ "status": "ok", "service": "mcp-nexus-api", "environment": "local" }
```

## Connector Portal And Deep Links

Use the default Compose runtime to run the connector portal and deep-link flow.

Setup:

```bash
cp .env.example .env
pnpm install
pnpm docker:up
```

Local URLs:

```text
Web portal: http://localhost:3000/connectors
Local auth: http://localhost:3000/auth/mcp-nexus
API session check: http://localhost:4000/auth/session
```

Redis is required for deep-link creation and consumption in the local runtime. The API stores short-lived deep-link operational state in Redis while the web app consumes opaque `session` links through authenticated API calls.

In `MCP_NEXUS_ENV=local` with `AUTH_MODE=dev`, consuming a valid
`connect_connector` deep link enables a local completion call at
`POST /connectors/local_test/echo/connection/local-complete`. This stores a
local demo connection and local vault token metadata so
`GET /connectors/local_test/echo/connection` returns an active connection.
This is a local-only stand-in for provider OAuth.

After consuming a `manage_permissions` deep link, the local permission APIs
return effective tool permissions for the connector. The local smoke verifies
`GET /connectors/local_test/echo/permissions`, then grants allow, grants deny,
and revokes the explicit permission for one tool through the authenticated
permission endpoints.

Default local smoke should use the active `local_test/echo` connector:

```text
Connector detail: http://localhost:3000/connectors/local_test/echo
Connect route: http://localhost:3000/connectors/local_test/echo/connect
Permissions route: http://localhost:3000/connectors/local_test/echo/permissions
```

Use Swiggy targets such as `swiggy/instamart` only after Swiggy has an active endpoint for the current `MCP_NEXUS_ENV`. The seeded Swiggy records are example metadata and do not appear in the default local catalog because their endpoints are `environment: dev` and `status: draft`.

External tool exposure is policy-gated. MCP `tools/list` includes external
tools only after registry, endpoint, connection, scope, no-auth policy, and
permission checks pass for the authenticated user. Inserted Slice 10 completed
MCP Nexus Keycloak browser login and MCP OAuth authorize resume. Slice 11B
validates the local no-auth downstream fixture call and documents the
credential-gated Swiggy validation path. The local completion path proves MCP Nexus
Connect persistence, vault boundaries, deep-link handling, permission mutation
behavior, external tool exposure, approved local provider routing, and blocked
local provider routing without using real provider credentials.

## Local Auth Note

`AUTH_MODE=dev` is valid only with `MCP_NEXUS_ENV=local`. `AUTH_MODE=keycloak` uses the local Keycloak realm. See [Auth Local Testing](auth-local-testing.md) for local dev-auth, Keycloak, and HTTPS tunnel auth steps.

For local browser auth, use the same loopback hostname for the web and API URLs. If the portal is opened on `localhost`, set `API_PUBLIC_URL` and `NEXT_PUBLIC_API_BASE_URL` to `http://localhost:4000`; do not mix that with `127.0.0.1`.

## MCP OAuth Local Note

The local runtime exposes MCP Nexus OAuth metadata and dynamic client registration:

```text
Protected resource metadata: http://127.0.0.1:4000/.well-known/oauth-protected-resource
Authorization server metadata: http://127.0.0.1:4000/.well-known/oauth-authorization-server
Dynamic client registration: http://127.0.0.1:4000/oauth/register
Authorize endpoint: http://127.0.0.1:4000/oauth/authorize
Token endpoint: http://127.0.0.1:4000/oauth/token
MCP endpoint: http://localhost:4000/mcp
```

`MCP_OAUTH_AUTH_CODE_TTL_SECONDS` and `MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS` control
local OAuth code and access-token lifetimes. See [MCP Local Testing](mcp-local-testing.md)
for a copy-paste OAuth registration and token-exchange smoke.

## Public Tunnel Note

ChatGPT and Claude remote MCP testing requires a public HTTPS URL. When tunnel testing is active, set:

```dotenv
APP_BASE_URL=https://your-tunnel-host
API_PUBLIC_URL=https://your-tunnel-host
NEXT_PUBLIC_API_BASE_URL=https://your-tunnel-host
MCP_PUBLIC_URL=https://your-tunnel-host/mcp
```

See [MCP Local Testing](mcp-local-testing.md) for authenticated `/mcp` curl checks,
OAuth registration smoke, and local HTTPS tunnel validation.

Keycloak valid redirect URIs must include the tunnel host. Real provider OAuth works locally only when the provider allows the tunnel callback URL.
