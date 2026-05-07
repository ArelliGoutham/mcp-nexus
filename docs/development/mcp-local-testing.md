# MCP Local Testing

## Purpose

Slice 4 exposes Pine Connect as a remote MCP server at `/mcp`.

The local authentication bridge accepts either:

- The `pine_connect_session` HTTP-only cookie set by local dev-auth.
- A bearer value containing the same signed Pine Connect session value for CLI and tunnel testing.

The bearer-session bridge is local development support. Production MCP OAuth access-token issuance is a separate slice.

## Start Local Runtime

```bash
cp .env.example .env
pnpm install
pnpm docker:up
set -a; . ./.env; set +a; pnpm db:migrate
set -a; . ./.env; set +a; pnpm db:seed:registry
```

Run the API in one terminal:

```bash
set -a; . ./.env; set +a; pnpm dev:api
```

Run the web app in another terminal:

```bash
set -a; . ./.env; set +a; pnpm dev:web
```

## Get A Local Session

For browser testing, open:

```text
http://localhost:3000/auth/pine-connect
```

Use `Continue as local test user`.

For CLI testing, call local dev-auth and capture the `pine_connect_session` cookie from the response:

```bash
curl -i \
  -X POST http://localhost:4000/auth/dev/continue \
  -H 'content-type: application/json' \
  -d '{"clientName":"local-mcp-test","clientType":"local_test","requestedScopes":["mcp:tools"]}'
```

Copy only the cookie value from the `set-cookie` header for local bearer testing.

## Call tools/list

```bash
SESSION_VALUE='paste-local-session-cookie-value'

curl -s http://localhost:4000/mcp \
  -H "authorization: Bearer ${SESSION_VALUE}" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | jq
```

Expected management tools:

```text
list_connectors
get_connector_details
get_connected_connectors
start_connector_connection
manage_connector_permissions
```

## Call list_connectors

```bash
curl -s http://localhost:4000/mcp \
  -H "authorization: Bearer ${SESSION_VALUE}" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"list_connectors","arguments":{}}}' | jq
```

Expected result: a `structuredContent.connectors` array containing active registry connectors for `PINE_ENV`. In the default local runtime, this includes `local_test/echo`.

Swiggy seed records are example metadata for Food, Instamart, and Dineout. They do not appear in the default `PINE_ENV=local` catalog or MCP management tool tests because their seeded endpoints are `environment: dev` and `status: draft`. Use Swiggy targets only after an active endpoint exists for the current environment.

## Call Deep-Link Management Tools

Authenticated MCP management tools return web links into the connector portal:

- `start_connector_connection` returns `structuredContent.connectionUrl`.
- `manage_connector_permissions` returns `structuredContent.permissionsUrl`.

Example connection-link request:

```bash
curl -s http://localhost:4000/mcp \
  -H "authorization: Bearer ${SESSION_VALUE}" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"start_connector_connection","arguments":{"providerSlug":"local_test","mcpServerSlug":"echo"}}}' | jq
```

Example permissions-link request:

```bash
curl -s http://localhost:4000/mcp \
  -H "authorization: Bearer ${SESSION_VALUE}" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"manage_connector_permissions","arguments":{"providerSlug":"local_test","mcpServerSlug":"echo"}}}' | jq
```

The returned URL contains a `session` query value. Treat that value as a credential: do not copy it into shared logs, tickets, chat messages, or screenshots. Deep links expire according to `DEEP_LINK_TTL_SECONDS` and are consumed once by the authenticated user they were created for.

## HTTPS Tunnel

Remote AI-client testing requires a public HTTPS URL. Set:

```dotenv
APP_BASE_URL=https://your-tunnel-host
API_PUBLIC_URL=https://your-tunnel-host
NEXT_PUBLIC_API_BASE_URL=https://your-tunnel-host
MCP_PUBLIC_URL=https://your-tunnel-host/mcp
```

Then restart the API and web app. Use the tunnel `/mcp` URL with the same local bearer-session bridge only for development validation.
