# Slice 8 Connections, Vault, And Permissions Design

**Status:** Draft for review  
**Date:** 2026-05-07  
**Product:** Pine Connect  
**Phase:** Phase 1 - Controlled Secure Gateway MVP  
**Slice:** Slice 8 - Connections, Vault, And Permissions

## Summary

Slice 8 adds Pine Connect's durable provider-connection, token-vault, and per-tool permission foundation. It creates the storage models, service boundaries, encryption adapter interface, local encryption implementation, and user-facing API behavior needed before the router can safely expose partner-hosted MCP tools.

This slice does not implement external provider OAuth callbacks or downstream MCP routing. Provider OAuth callback completion, token refresh calls to a real provider, runtime route enforcement, and Swiggy validation remain follow-up work in later slices.

## Goals

- Store user connections at either provider-company level or MCP-server level.
- Store external provider token material only as encrypted backend vault records.
- Support local development encryption without blocking later KMS-backed production encryption.
- Store per-user, per-tool Pine Connect permissions.
- Expose safe APIs for connection status and permission grant/revoke workflows.
- Preserve the current local demo path while replacing deferred connection and permission persistence behavior where possible.
- Add audit events for connection and permission mutations without leaking tokens or session values.

## Non-Goals

- Full provider OAuth callback handling.
- Calling Swiggy or any external provider OAuth token endpoint.
- Automatic provider token refresh execution.
- Partner-hosted MCP tool proxy routing.
- Runtime provider-tool allow/deny enforcement before downstream routing.
- Admin screens for registry mutation.
- Production KMS integration implementation.
- Browser or API responses that return raw provider tokens.

## Architecture

Slice 8 keeps Pine Connect as a modular monolith and adds three focused domain packages:

```text
packages/connections
  Connection DTOs, connection status policy, connection service, repository ports.

packages/vault
  Token encryption interfaces, local encryption provider, vault token service, repository ports.

packages/permissions
  Tool permission DTOs, grant/revoke policy, effective permission calculation, repository ports.
```

`packages/db` owns persistence adapters and migrations. `apps/api` owns HTTP route wiring and audit integration. `apps/web` can continue consuming connector detail and action APIs, but React components do not own authorization or persistence rules.

Preferred dependency direction:

```text
apps/api route
  -> application service in connections/permissions/vault
      -> policy/domain function
          -> repository or encryption adapter port
```

## Data Model

### User Connections

`user_connections` stores the user's connected provider company or connected MCP server.

```text
id uuid primary key
user_id uuid references pine_users(id)
provider_id uuid references providers(id)
mcp_server_id uuid null references mcp_servers(id)
auth_boundary text check ('provider', 'mcp_server')
environment text check ('local', 'dev', 'uat', 'prod')
external_account_ref text null
status text check ('active', 'token_expired', 'refresh_failed', 'reconnect_required', 'revoked_by_user', 'revoked_by_provider', 'disabled_by_admin')
scopes jsonb array
connected_at timestamptz
created_at timestamptz
updated_at timestamptz
revoked_at timestamptz null
```

Rules:

- `auth_boundary='provider'` requires `mcp_server_id is null`.
- `auth_boundary='mcp_server'` requires `mcp_server_id is not null`.
- A user can have one active connection for the same environment and target boundary.
- Revoked historical rows can remain for auditability.
- Provider-level connections can authorize multiple MCP servers under the provider when registry auth boundary and scopes allow it.
- MCP-server-level connections authorize only that MCP server.

### Vault Tokens

`vault_tokens` stores encrypted token material for a `user_connection`.

```text
id uuid primary key
user_connection_id uuid references user_connections(id)
token_type text check ('access_token', 'refresh_token')
ciphertext text
key_version text
expires_at timestamptz null
scopes jsonb array
created_at timestamptz
updated_at timestamptz
rotated_at timestamptz null
```

Rules:

- Raw tokens are accepted only by backend application services.
- Raw tokens are encrypted before repository writes.
- Repositories return ciphertext and metadata, not decrypted tokens.
- Public API responses never include ciphertext or raw token material.
- Redis must not store raw provider tokens.

### User Tool Permissions

`user_tool_permissions` stores the user's Pine Connect permission decision for one registry tool.

```text
id uuid primary key
user_id uuid references pine_users(id)
mcp_tool_id uuid references mcp_tools(id)
permission text check ('allow', 'deny')
source text check ('user', 'default_allow_after_connection', 'admin_override')
created_at timestamptz
updated_at timestamptz
revoked_at timestamptz null
```

Rules:

- One current permission decision exists per user and tool.
- Revocation sets `revoked_at`; it does not hard-delete the record.
- Tool permissions are scoped to the selected MCP server's tools, even when auth is provider-level.
- Default registry permission behavior remains separate from explicit user grants.

## Vault Encryption

Slice 8 introduces an encryption port:

```text
TokenCipher
  encrypt(plaintext, context) -> { ciphertext, keyVersion }
  decrypt(ciphertext, context) -> plaintext
```

Local development uses a config-driven authenticated local cipher configured by environment variables. The local cipher is only for local and dev testing. The production adapter is an interface boundary for KMS-backed encryption and must fail closed until configured.

Required properties:

- Encryption context includes user connection ID and token type.
- Key version is stored with each token.
- Decryption happens only inside backend runtime services.
- Errors are safe and do not include plaintext, ciphertext, keys, or token fragments.

## API Surface

Slice 8 should expose end-user APIs behind authenticated session checks.

### Connection Status

```text
GET /connectors/:providerSlug/:mcpServerSlug/connection
```

Returns safe connection status for the authenticated user and selected connector:

```json
{
  "connected": true,
  "status": "active",
  "authBoundary": "provider",
  "scopes": ["products.read"],
  "connectedAt": "2026-05-07T00:00:00.000Z"
}
```

No token fields are returned.

### Local Connection Completion

For local/dev testing only, Slice 8 can add a safe local completion endpoint that simulates a provider auth result for seeded no-auth/local connectors:

```text
POST /connectors/:providerSlug/:mcpServerSlug/connection/local-complete
```

This endpoint is allowed only when `PINE_ENV=local` and `AUTH_MODE=dev`. It creates an active connection and vault token using fake local-only token values that still pass through the encryption path. This gives developers a way to test connection persistence without a real provider OAuth callback.

### Disconnect

```text
POST /connectors/:providerSlug/:mcpServerSlug/disconnect
```

Marks the connection `revoked_by_user` and revokes current permissions from runtime exposure. Token deletion/revocation with real providers remains a later provider integration concern, but local vault records should no longer be usable after disconnect.

### Permission Read

```text
GET /connectors/:providerSlug/:mcpServerSlug/permissions
```

Returns tools for the selected MCP server with effective permission state:

```json
{
  "providerSlug": "local_test",
  "mcpServerSlug": "echo",
  "tools": [
    {
      "toolId": "uuid",
      "name": "echo",
      "wireName": "local_test__echo",
      "riskLevel": "low",
      "defaultPermission": "allow_after_connection",
      "permission": "allow",
      "source": "default_allow_after_connection"
    }
  ]
}
```

### Permission Grant/Revoke

```text
PUT /connectors/:providerSlug/:mcpServerSlug/permissions/:toolId
DELETE /connectors/:providerSlug/:mcpServerSlug/permissions/:toolId
```

`PUT` accepts:

```json
{ "permission": "allow" }
```

or:

```json
{ "permission": "deny" }
```

`DELETE` revokes the explicit user decision and returns the effective default state.

## Permission Semantics

Effective permission uses this order:

1. If the connection is missing, revoked, disabled, or reconnect-required, provider tools are not exposed.
2. If an explicit non-revoked user permission exists, use it.
3. If no explicit permission exists:
   - `allow_after_connection` becomes `allow` only when connection is active.
   - `ask_user` remains not granted until the user explicitly allows it.
   - `deny` remains denied.

This slice stores and reports effective permission state. Slice 9 uses it to filter MCP `tools/list` and block `tools/call`.

## Audit And Observability

Audit events are required for:

- Local connection completion.
- Disconnect.
- Permission grant.
- Permission revoke.
- Token vault create, rotate, or revoke metadata events.

Audit metadata must include request ID, actor user ID, target provider/MCP/tool identifiers, environment, decision, and reason. Audit metadata must not include raw provider tokens, refresh tokens, authorization codes, session cookies, deep-link sessions, ciphertext, encryption keys, or key material.

Observability requirements:

- Routes preserve request IDs through services.
- Logs are structured and use existing redaction.
- Token encryption/decryption errors are safe.
- Connection and permission services return typed errors that routes map to safe HTTP responses.
- No sensitive token material appears in logs, traces, test snapshots, or thrown messages.

## Local Testing

Slice 8 should keep the Slice 7 local demo working and add a local persistence path:

1. User signs in as local test user.
2. User opens `local_test/echo`.
3. User completes local-only connection persistence.
4. User views permissions for `local_test/echo`.
5. User grants and revokes tool permissions.
6. Smoke or API tests prove tokens are encrypted at rest and never returned.

The local-only connection completion endpoint is not a substitute for real provider OAuth. It exists to test the durable storage and permission foundation before external provider-specific auth is wired.

## Security Boundaries

- Browser JavaScript never receives raw provider tokens or ciphertext.
- MCP responses never include raw provider tokens or ciphertext.
- Audit metadata never includes raw provider tokens or ciphertext.
- Logs never include raw provider tokens, ciphertext, key refs, session cookies, auth codes, or deep-link session tokens.
- Local encryption is not production encryption.
- Production startup should fail closed if a production vault adapter is required but unavailable.

## Acceptance Criteria

- A connection can be persisted for provider-level auth.
- A connection can be persisted for MCP-server-level auth.
- Provider-level connection lookup can satisfy multiple MCP servers under the same provider when scopes allow.
- MCP-server-level connection lookup satisfies only the selected MCP server.
- Vault tokens are encrypted before storage.
- Public APIs never return raw tokens or ciphertext.
- Permission grant, deny, and revoke persist per user and MCP tool.
- Effective permission respects explicit user decisions before registry defaults.
- Audit events are written for connection, token, and permission mutations.
- Existing Slice 7 smoke path remains operational.

## Follow-Up Slices

- Slice 9 consumes these records in the runtime policy pipeline before downstream MCP routing.
- Slice 9 owns provider tool exposure filtering and route-time allow/deny decisions.
- Slice 10 validates the local no-auth MCP and live Swiggy MCP end to end.
- Full provider OAuth callback persistence can be implemented as a focused follow-up if needed before or during Slice 10.
