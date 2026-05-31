# MCP Local Testing

## Purpose

Slice 6 exposes Pine Connect as a remote MCP server at `/mcp` with OAuth metadata,
dynamic client registration, PKCE authorization-code exchange, and bearer access-token
validation.

The local runtime accepts:

- A Pine Connect MCP OAuth access token issued by `/oauth/token`.
- The `pine_connect_session` HTTP-only cookie set by local dev-auth.
- A local-only bearer value containing the same signed Pine Connect session value for CLI testing.

The bearer-session bridge is local development support. Use the OAuth flow below for
ChatGPT-style remote MCP registration demos.

## Start Local Runtime

Use the default containerized runtime for local MCP testing:

```bash
cp .env.example .env
pnpm install
pnpm docker:up
```

`pnpm docker:up` starts PostgreSQL, Redis, Keycloak, migration and seed jobs,
the API, the web portal, and local observability containers. Use `pnpm docker:ps`
to see the fixed API and web ports, and `pnpm docker:logs` to follow the
container logs.

Use host API/web processes only when you intentionally need a debugger or fast
inner-loop package work. Start only the shared dependencies, then run the apps
from the host:

```bash
pnpm docker:infra:up
set -a; . ./.env; set +a; pnpm db:migrate
set -a; . ./.env; set +a; pnpm db:seed:registry
set -a; . ./.env; set +a; pnpm dev:api
set -a; . ./.env; set +a; pnpm dev:web
```

For a quick local verification before manual MCP OAuth testing, run `pnpm smoke:local`.
The smoke command covers local dev-auth, authenticated catalog access, MCP
`tools/list`, management deep-link creation, deep-link consumption, local
connection completion, active connection status, and permission grant/revoke
mutations for `local_test/echo`. After the local permission is explicitly
allowed, the smoke also checks that the policy-gated external tool surface
includes `local_test_echo__echo`.

To validate the actual downstream local no-auth MCP call, start the fixture:

```bash
pnpm smoke:local:fixture
```

Then run:

```bash
set -a; . ./.env; set +a; pnpm smoke:local
```

For one-command fixture startup plus smoke execution:

```bash
set -a; . ./.env; set +a; pnpm smoke:local:with-fixture
```

## Runtime Routing Flags

Slice 9 adds runtime routing and policy enforcement configuration:

- `ALLOW_NO_AUTH_MCP` controls whether endpoints with `authType=none` can be
  exposed and called. It is intended for local/dev validation only; production
  rejects `ALLOW_NO_AUTH_MCP=true`.
- `PROVIDER_CALL_TIMEOUT_MS` sets the per-attempt downstream provider MCP call
  timeout.
- `PROVIDER_CALL_MAX_RETRIES` sets the number of retry attempts after the first
  downstream provider MCP call attempt.
- `AUDIT_ENABLED` controls runtime audit writes. `AUDIT_ENABLED=false` is only
  valid in local development.

External MCP tools are exposed by `tools/list` only when runtime policy permits
them for the authenticated user: active registry records, an endpoint for the
current `PINE_ENV`, a valid connection boundary, required scopes, and an
effective allow permission. Denied tools are omitted from the external tool
surface and denied calls do not reach the provider endpoint.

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

## OAuth Discovery And Registration Smoke

For local curl testing, use loopback URLs:

```bash
export API_PUBLIC_URL=http://127.0.0.1:4000
export MCP_PUBLIC_URL=http://localhost:4000/mcp
```

For ChatGPT, Claude, or another remote client, expose the API and web app through one
public HTTPS tunnel host and set:

```dotenv
APP_BASE_URL=https://your-tunnel-host
API_PUBLIC_URL=https://your-tunnel-host
NEXT_PUBLIC_API_BASE_URL=https://your-tunnel-host
MCP_PUBLIC_URL=https://your-tunnel-host/mcp
```

Discovery endpoints:

```bash
curl -s "$API_PUBLIC_URL/.well-known/oauth-protected-resource" | jq
curl -s "$API_PUBLIC_URL/.well-known/oauth-authorization-server" | jq
```

Register a public MCP OAuth client. Use a localhost redirect for curl/MCP Inspector
testing; use the AI client's redirect URI when registering from ChatGPT or Claude.

```bash
export REDIRECT_URI=http://localhost:8787/oauth/callback

CLIENT_JSON=$(curl -s "$API_PUBLIC_URL/oauth/register" \
  -H 'content-type: application/json' \
  -d "{\"client_name\":\"Local MCP OAuth Smoke\",\"redirect_uris\":[\"$REDIRECT_URI\"],\"scope\":\"mcp:tools.read mcp:tools.call\"}")

export CLIENT_ID=$(echo "$CLIENT_JSON" | jq -r .client_id)
echo "$CLIENT_JSON" | jq
```

Create a PKCE verifier and challenge:

```bash
export CODE_VERIFIER=$(node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))")
export CODE_CHALLENGE=$(node -e "const crypto=require('node:crypto'); console.log(crypto.createHash('sha256').update(process.env.CODE_VERIFIER).digest('base64url'))")
```

Start authorization. When `PINE_ENV=local` and `AUTH_MODE=dev`, Pine Connect
uses the deterministic local test user and redirects directly back to the
registered redirect URI with an MCP OAuth authorization code.

```bash
AUTH_LOCATION=$(curl -s -i -G "$API_PUBLIC_URL/oauth/authorize" \
  --data-urlencode response_type=code \
  --data-urlencode client_id="$CLIENT_ID" \
  --data-urlencode redirect_uri="$REDIRECT_URI" \
  --data-urlencode code_challenge="$CODE_CHALLENGE" \
  --data-urlencode code_challenge_method=S256 \
  --data-urlencode resource="$MCP_PUBLIC_URL" \
  --data-urlencode scope='mcp:tools.read mcp:tools.call' \
  --data-urlencode state=local-smoke \
  | awk 'tolower($1)=="location:" {print $2}' | tr -d '\r')

export AUTH_CODE=$(node -e "console.log(new URL(process.argv[1]).searchParams.get('code'))" "$AUTH_LOCATION")
echo "$AUTH_LOCATION"
```

In non-local Keycloak mode, unauthenticated `/oauth/authorize` requests do not
issue a code immediately. Pine Connect redirects the browser to
`/auth/pine-connect/authorize` with a validated `return_to` value for the
original authorize request. From there, the user signs in with Keycloak. The
Keycloak start route stores short-lived callback state, the callback consumes
that state once, creates the Pine Connect server session, sets the
`pine_connect_session` HTTP-only cookie, and redirects back to the validated
`/oauth/authorize` URL. The resumed authorize request then uses the session
cookie and redirects to the registered MCP OAuth client callback with the Pine
Connect authorization code.

For local manual testing of the Keycloak branch, switch the environment to
`AUTH_MODE=keycloak`, restart the API and web app, and drive the authorize URL in
a browser instead of extracting `AUTH_LOCATION` with curl. Keep the same safe
handling rules as the local dev-auth flow: do not paste callback URLs, cookies,
authorization codes, access tokens, or deep-link session values into shared
logs, tickets, chat messages, or screenshots. Safe summaries such as status
codes, redirect host/path, and token response fields like `{token_type,
expires_in, scope}` are enough for documentation or review notes.

Exchange the code for a Pine Connect MCP access token:

```bash
TOKEN_JSON=$(curl -s "$API_PUBLIC_URL/oauth/token" \
  -H 'content-type: application/x-www-form-urlencoded' \
  --data-urlencode grant_type=authorization_code \
  --data-urlencode code="$AUTH_CODE" \
  --data-urlencode client_id="$CLIENT_ID" \
  --data-urlencode redirect_uri="$REDIRECT_URI" \
  --data-urlencode code_verifier="$CODE_VERIFIER" \
  --data-urlencode resource="$MCP_PUBLIC_URL")

export MCP_ACCESS_TOKEN=$(echo "$TOKEN_JSON" | jq -r .access_token)
echo "$TOKEN_JSON" | jq '{token_type, expires_in, scope}'
```

Call `/mcp` with the returned access token:

```bash
curl -s "$MCP_PUBLIC_URL" \
  -H "authorization: Bearer ${MCP_ACCESS_TOKEN}" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | jq
```

Expected: the management tools list includes `_meta.securitySchemes` with Pine Connect
OAuth authorization and token endpoints.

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

After completing the local connection and granting allow for the local echo
tool permission, `tools/list` can also include the policy-gated external tool:

```text
local_test_echo__echo
```

Slice 11B extends this path so the local smoke also calls
`local_test_echo__echo` against the local no-auth MCP fixture after permission
allow, then verifies an explicit deny blocks a direct external tool call before
the downstream fixture. Live Swiggy provider calls remain a separate,
credential-gated validation path.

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

In the default local runtime, consume the connection deep link and complete the
local demo connection through:

```text
POST /connectors/local_test/echo/connection/local-complete
GET /connectors/local_test/echo/connection
```

The completion endpoint is available only for `PINE_ENV=local` and
`AUTH_MODE=dev`. It creates local connection and vault metadata so the status
endpoint reports an active connection without contacting a real provider OAuth
callback.

After consuming a permissions deep link, use the authenticated permission APIs
to inspect and mutate persisted tool decisions:

```text
GET /connectors/local_test/echo/permissions
PUT /connectors/local_test/echo/permissions/:toolId
DELETE /connectors/local_test/echo/permissions/:toolId
```

`PUT` accepts `{ "permission": "allow" }` or `{ "permission": "deny" }`.
`DELETE` revokes the explicit decision and returns the effective default
decision for that tool. The local smoke chooses one `toolId` from the permission
list and verifies allow, deny, and revoke without printing cookies, bearer
tokens, deep-link sessions, raw response bodies, database URLs, ciphertext, or
secrets.

Inserted Slice 10 completed Pine Connect Keycloak browser login, callback
persistence, session creation, and MCP OAuth authorize resume. Slice 11B owns
the local no-auth downstream MCP fixture-call validation and the live Swiggy
validation runbook. The local path validates Pine Connect request handling,
persistence, audit-safe mutation behavior, permission state transitions,
policy-gated external tool exposure, approved local provider routing, and
blocked local provider routing without using real provider credentials.

## HTTPS Tunnel

Remote AI-client testing requires a public HTTPS URL. Set:

```dotenv
APP_BASE_URL=https://your-tunnel-host
API_PUBLIC_URL=https://your-tunnel-host
NEXT_PUBLIC_API_BASE_URL=https://your-tunnel-host
MCP_PUBLIC_URL=https://your-tunnel-host/mcp
```

Then restart the API and web app. Prefer the OAuth smoke flow above for remote MCP
registration demos. The local bearer-session bridge remains available only for
development validation.
