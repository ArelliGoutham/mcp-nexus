---
title: Demo Readiness
---

Use this page to run a local Pine Connect demo without live provider credentials.

## Local Demo Command

Start local infrastructure, migrations, seed data, API, and web as described in
the local runtime guide. Then run:

```bash
set -a; . ./.env; set +a; pnpm smoke:demo:local
```

Expected final line:

```text
Pine Connect demo readiness passed
```

## Demo Narrative

The demo proves:

- Pine Connect API is healthy.
- Local dev-auth creates a Pine Connect user session.
- Connector catalog includes `local_test/echo`.
- Pine Connect management MCP tools are available.
- External provider tools are hidden before connection and permission allow.
- Connector deep links can be created and consumed.
- Local connection completion activates the connector.
- Tool permission allow exposes `local_test_echo__echo`.
- An allowed echo call routes through Pine Connect to the local downstream MCP fixture.
- Tool permission deny blocks a direct external tool call before downstream execution.
- Permission revoke returns the connector to its default effective decision.

## Evidence Rules

Capture only:

- command used
- pass/fail status
- sanitized step labels
- date
- operator name or internal initials
- target environment

Do not capture:

- cookies
- bearer tokens
- provider access tokens
- provider refresh tokens
- authorization codes
- callback `state`
- deep-link session values
- database URLs
- Redis URLs
- ciphertext
- raw provider response bodies

## Live Swiggy Boundary

The local demo command proves Pine Connect routing and policy behavior with the
local MCP fixture. It does not prove live Swiggy. Before any live Swiggy run,
execute `pnpm smoke:swiggy:preflight` in the approved target environment and
store only sanitized evidence.

Live Swiggy connection setup uses the provider OAuth flow added in Slice 14:
Pine Connect opens the provider challenge page, the provider redirects to
`${API_PUBLIC_URL}/provider-oauth/callback`, and Pine Connect returns the user to
the connector detail page. Do not capture provider challenge URL query values,
callback `code`, callback `state`, provider tokens, or credential JSON in demo
evidence.

Provider token refresh and reconnect behavior are also live-provider validation
concerns, not local demo claims. Runtime refresh happens server-side only:
refresh tokens are read only inside the backend runtime, a successful refresh
rotates vault tokens and continues the MCP tool call, and a missing or failed
refresh marks the connection `reconnect_required`. Reconnect repeats provider
OAuth against the existing Pine Connect connection, so previously granted Pine
Connect tool permissions remain in place unless provider scopes no longer cover
the tool.

Demo or live-provider evidence must not include raw access tokens, refresh
tokens, auth config values, callback codes, callback `state`, ciphertext, or
provider response bodies.

## Browser Walkthrough

Use this after `pnpm smoke:demo:local` passes:

1. Open `http://localhost:3000/auth/pine-connect`.
2. Continue as local test user.
3. Open `http://localhost:3000/connectors`.
4. Select `local_test/echo`.
5. Complete the local connection flow.
6. Open permissions.
7. Allow the echo tool.
8. Deny or revoke the echo tool after the demonstration.

The browser walkthrough is a product demo aid. The scripted smoke remains the
source of truth for deterministic validation.

## Keycloak QA Logout

For local Keycloak testing, use **Reset login session** on the Account page when
you need the next sign-in to show the Keycloak login page. **Sign out** clears
only the Pine Connect browser session and may keep Keycloak SSO active.

Use the reset action before recording first-login or Claude Desktop
authorization evidence. Do not capture Keycloak cookies, callback query values,
authorization codes, OAuth `state`, or MCP bearer tokens.
