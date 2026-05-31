# Auth Local Testing

## Modes

Pine Connect supports two local auth modes:

- `AUTH_MODE=dev` is a local-only mode that uses the deterministic local dev-auth path.
- `AUTH_MODE=keycloak` uses the local Keycloak realm imported by Docker Compose.

`AUTH_MODE=dev` is valid only when `PINE_ENV=local`.

When `NEXT_PUBLIC_AUTH_MODE=dev`, the web auth page shows the local test-user path
and does not start Keycloak. When `NEXT_PUBLIC_AUTH_MODE=keycloak`, the web auth
page shows Keycloak sign-in and create-account links and does not show local
dev-auth.

## Local Dev-Auth

Use this mode when testing Pine Connect locally without completing a browser OIDC login.

1. Run `pnpm docker:up`.
2. Open `http://localhost:3000/auth/pine-connect`.
3. Use `Continue as local test user`.

The default Compose runtime starts the API and web apps in containers with
`PINE_ENV=local`, `AUTH_MODE=dev`, `NEXT_PUBLIC_AUTH_MODE=dev`,
`APP_BASE_URL=http://localhost:3000`, `API_PUBLIC_URL=http://localhost:4000`,
and `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000`.

## Keycloak Mode

Use this mode when testing the local Keycloak realm, local sign-in, or local registration start flow.

The default Compose runtime uses local dev-auth for deterministic smoke runs. For
Keycloak browser testing, start only shared dependencies through Compose and run
the API and web apps from the host with Keycloak auth variables so the
containerized API/web services do not also bind ports `4000` and `3000`.

1. Run `pnpm docker:infra:up`.
2. Set `PINE_ENV=local`.
3. Set `AUTH_MODE=keycloak`.
4. Set `NEXT_PUBLIC_AUTH_MODE=keycloak`.
5. Set `APP_BASE_URL` to the web URL, for example `http://localhost:3000`.
6. Set `API_PUBLIC_URL` and `NEXT_PUBLIC_API_BASE_URL` to the API URL, for example `http://localhost:4000`.
7. Run `pnpm db:migrate`.
8. Start the API and web apps from the host with `pnpm dev:api` and `pnpm dev:web`.
9. Open `${APP_BASE_URL}/auth/pine-connect`.
10. Use `Sign in` for an existing local user or `Create account` for Keycloak registration.

The Keycloak callback was completed in the inserted Slice 10. After successful
Keycloak login or registration, the API consumes short-lived Redis auth state,
creates a Pine Connect session, sets the `pine_connect_session` cookie, and
redirects back to the connector portal or the validated MCP OAuth authorize URL.

For local browser auth, keep `APP_BASE_URL`, `API_PUBLIC_URL`, and `NEXT_PUBLIC_API_BASE_URL` on the same loopback hostname. Mixing `localhost` and `127.0.0.1` prevents the browser from sending the local session cookie on API requests.

### Keycloak Callback Smoke

Use one loopback hostname consistently across web and API URLs.

Run setup first:

```bash
set -a; . ./.env; set +a; pnpm docker:infra:up
set -a; . ./.env; set +a; pnpm db:migrate
```

Then start the API in one terminal:

```bash
set -a; . ./.env; set +a; pnpm dev:api
```

Start the web app in a second terminal:

```bash
set -a; . ./.env; set +a; pnpm dev:web
```

Open `http://localhost:3000/auth/pine-connect`, select `Sign in`, and use the
local Keycloak credentials listed below. A successful callback redirects to
`http://localhost:3000/connectors`.

## HTTPS Tunnel Testing

Remote AI-client MCP testing requires a public HTTPS URL.

1. Set `APP_BASE_URL` to the tunnel web host.
2. Set `API_PUBLIC_URL` and `NEXT_PUBLIC_API_BASE_URL` to the tunnel API host when the API is exposed through the tunnel.
3. Set `MCP_PUBLIC_URL` to the tunnel MCP URL, for example `https://your-tunnel-host/mcp`.
4. Add the tunnel host to the Keycloak client valid redirect URIs when the host is not covered by the local realm defaults.

The local realm includes common tunnel URI patterns for ngrok, Cloudflare Tunnel, and localtunnel. Real provider OAuth can be tested locally only when the provider callback allow-list includes the tunnel callback URL.

## Local Keycloak Users

These deterministic credentials are local-only and must not be used outside the local Keycloak realm.

| Username               | Password                   | Realm role            |
| ---------------------- | -------------------------- | --------------------- |
| `local-user`           | `local-password`           | `end_user`            |
| `local-developer`      | `local-developer-password` | `provider_developer`  |
| `local-admin`          | `local-admin-password`     | `pine_admin`          |
| `local-security-admin` | `local-security-password`  | `pine_security_admin` |
| `local-readonly-admin` | `local-readonly-password`  | `pine_readonly_admin` |

## Provider Developer Membership Testing

`provider_developer` is only an identity role. It does not grant ownership of every
provider. Pine Connect resolves provider ownership from the
`provider_developer_memberships` table.

For Slice 35 local testing:

1. Sign in with `local-developer` only to verify the Keycloak role mapping.
2. Create an active provider developer membership through the admin membership
   API or an admin-managed seed/migration flow.
3. Call `GET /developer/session` to verify the developer can see only safe
   provider membership metadata.

Provider developers cannot create or activate their own memberships in Slice 35.
Only Pine admin membership APIs can create, update, or deactivate memberships.
The full developer portal and provider submission workflows are intentionally
deferred to later Phase 4 slices.
