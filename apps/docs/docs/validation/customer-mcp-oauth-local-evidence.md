---
title: Customer MCP OAuth Local Evidence
---

Use this page to capture sanitized evidence when a local Pine Connect customer
portal flow is validated with Claude Desktop through `mcp-remote`.

## 2026-05-10 Local Validation

Target environment:

- Pine Connect API: `http://localhost:4000`
- Pine Connect web: `http://localhost:3000`
- Pine Connect MCP resource: `http://localhost:4000/mcp`
- Identity provider: local Keycloak
- MCP client: Claude Desktop through `mcp-remote`

Validated flow:

1. Direct customer portal opened at `/connectors`.
2. User signed in through Pine Connect and local Keycloak.
3. Customer portal showed authenticated account state, connector catalog,
   connector details, connection state, and permission controls.
4. Account page **Sign out** cleared the Pine Connect browser session.
5. Account page **Reset login session** cleared Pine Connect session state and
   redirected through Keycloak logout so the next login can show the Keycloak
   login challenge.
6. Claude Desktop started Pine Connect MCP OAuth through `mcp-remote`.
7. Pine Connect returned an OAuth challenge for the remote MCP resource.
8. Browser opened the Pine Connect login screen, then local Keycloak.
9. After successful Keycloak login, Pine Connect redirected to the temporary
   `mcp-remote` callback on `localhost`.
10. The callback page reported authorization success.

Observed safe callback shape:

```text
http://localhost:<mcp-remote-callback-port>/oauth/callback?code=<redacted>&state=<redacted>
```

Expected browser message:

```text
Authorization successful! You may close this window and return to the CLI.
```

Evidence status:

```text
PASS
```

## Interpretation

The temporary callback URL belongs to `mcp-remote`, not to Pine Connect. It
receives the short-lived Pine Connect OAuth authorization code and verifies the
OAuth `state` value generated for the client request. `mcp-remote` then exchanges
the code with Pine Connect's `/oauth/token` endpoint and reconnects to
`POST /mcp` with the issued MCP access token.

The callback authorization code and `state` value are sensitive evidence and
must not be copied into docs, tickets, screenshots, or logs.

## Local Keycloak QA Controls

Use **Sign out** when validating only Pine Connect browser session behavior. This
clears the Pine Connect session cookie but may keep the local Keycloak SSO
session active.

Use **Reset login session** when validating the full first-login path. This clears
Pine Connect session state, opens the Keycloak end-session URL, and returns to
`/auth/pine-connect?force_login=true`. The next Pine Connect sign-in passes
`prompt=login` only for login mode so Keycloak should show the login challenge
instead of silently reusing SSO.

Do not use real user credentials or tokens in evidence. Record only that the
Keycloak screen was shown and that authentication completed.

## MCP OAuth Metadata Compatibility

Pine Connect serves the canonical OAuth metadata URLs and local client
compatibility aliases with the same non-sensitive metadata:

- `/.well-known/oauth-protected-resource`
- `/.well-known/oauth-protected-resource/mcp`
- `/mcp/.well-known/oauth-protected-resource`
- `/.well-known/oauth-authorization-server`
- `/.well-known/oauth-authorization-server/mcp`
- `/mcp/.well-known/oauth-authorization-server`

These routes are safe to cite in evidence by path only. Do not copy full
authorization request URLs because those can contain client-specific state.

## Evidence Rules

Capture only:

- target environment
- local URLs without query strings
- client name
- pass/fail status
- sanitized step labels
- date

Do not capture:

- OAuth authorization codes
- OAuth `state`
- MCP bearer tokens
- browser session cookies
- provider access tokens
- provider refresh tokens
- Keycloak session cookies
- raw provider response bodies
- database URLs
- Redis URLs
- ciphertext

## Reset Notes

If Claude Desktop or `mcp-remote` hangs before showing the authorization browser
flow, clear stale local client state for this test resource and restart Claude:

```bash
rm ~/.mcp-auth/mcp-remote-0.1.37/*_lock.json
```

If the cached OAuth client or token state is invalid for the current local
database, also remove the matching cached files under
`~/.mcp-auth/mcp-remote-0.1.37/`. Do not copy cached token file contents into
evidence.

After clearing cache files, restart Claude Desktop and wait for `mcp-remote` to
open the Pine Connect authorization browser flow again. If the browser reuses an
existing Keycloak SSO session, use **Reset login session** from the customer
portal and retry the Claude connection.
