# Local Runtime

## Purpose

Slice 1 gives developers a local Pine Connect runtime with PostgreSQL, Redis, Keycloak, an API health endpoint, a web dashboard shell, and validated configuration.

## Prerequisites

- Node.js `>=22.0.0`
- pnpm `>=9.0.0`
- Docker Desktop or Docker Engine with Compose

## Start Dependencies

```bash
cp .env.example .env
pnpm install
pnpm docker:up
```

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
```

## Seed Registry Fixtures

After migrations, seed deterministic local registry fixtures:

```bash
set -a; . ./.env; set +a; pnpm db:seed:registry
```

The seed adds a local no-auth MCP fixture for local-only validation and Swiggy example registry records for Food, Instamart, and Dineout. Swiggy endpoint URLs are non-secret example metadata and must be replaced through admin-managed registry configuration before live validation.

## Run Apps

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

## Verify Health

```bash
curl http://127.0.0.1:4000/health
```

Expected response:

```json
{ "status": "ok", "service": "pine-connect-api", "environment": "local" }
```

## Connector Portal And Deep Links

Use the example local environment to run the connector portal and deep-link flow:

```bash
set -a; . ./.env.example; set +a; pnpm docker:up
set -a; . ./.env.example; set +a; pnpm db:migrate
set -a; . ./.env.example; set +a; pnpm db:seed:registry
set -a; . ./.env.example; set +a; pnpm dev:api
set -a; . ./.env.example; set +a; pnpm dev:web
```

Local URLs:

```text
Web portal: http://localhost:3000/connectors
Local auth: http://localhost:3000/auth/pine-connect
API session check: http://127.0.0.1:4000/auth/session
```

Redis is required for deep-link creation and consumption in the local runtime. The API stores short-lived deep-link operational state in Redis while the web app consumes opaque `session` links through authenticated API calls.

## Local Auth Note

`AUTH_MODE=dev` is valid only with `PINE_ENV=local`. `AUTH_MODE=keycloak` uses the local Keycloak realm. See [Auth Local Testing](auth-local-testing.md) for local dev-auth, Keycloak, and HTTPS tunnel auth steps.

## Public Tunnel Note

ChatGPT and Claude remote MCP testing requires a public HTTPS URL. When tunnel testing is active, set:

```dotenv
APP_BASE_URL=https://your-tunnel-host
API_PUBLIC_URL=https://your-tunnel-host
NEXT_PUBLIC_API_BASE_URL=https://your-tunnel-host
MCP_PUBLIC_URL=https://your-tunnel-host/mcp
```

See [MCP Local Testing](mcp-local-testing.md) for authenticated `/mcp` curl checks and local HTTPS tunnel validation.

Keycloak valid redirect URIs must include the tunnel host. Real provider OAuth works locally only when the provider allows the tunnel callback URL.
