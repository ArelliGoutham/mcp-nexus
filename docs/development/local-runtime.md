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

## Local Auth Note

`AUTH_MODE=dev` is valid only with `PINE_ENV=local`. Keycloak is available locally so Slice 3 can add real OIDC behavior without changing the local runtime shape.

## Public Tunnel Note

ChatGPT and Claude remote MCP testing requires a public HTTPS URL. When tunnel testing is active, set:

```dotenv
APP_BASE_URL=https://your-tunnel-host
MCP_PUBLIC_URL=https://your-tunnel-host/mcp
```

Real provider OAuth works locally only when the provider allows the tunnel callback URL.
