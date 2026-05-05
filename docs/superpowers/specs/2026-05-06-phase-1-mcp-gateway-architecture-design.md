# Phase 1 MCP Gateway Architecture Design

**Status:** Draft for review  
**Date:** 2026-05-06  
**Product:** Pine Connect  
**Phase:** Phase 1 - Controlled Secure Gateway MVP

## Summary

Pine Connect Phase 1 builds a secure MCP gateway and registry that lets an end user connect Pine Connect once from ChatGPT, Claude, or another MCP-capable client, then use approved tools from partner-hosted external MCP servers such as Swiggy Food, Swiggy Instamart, or Swiggy Dineout.

Pine Connect does not host third-party MCP servers in Phase 1. External providers host their own MCP endpoints. Pine Connect owns the remote MCP gateway, user auth, registry metadata, provider account connection flow, token vault, per-tool permissions, masking, logging, audit, and routing.

## Approved Product Decisions

- Pine Connect is the single remote MCP server the AI client connects to.
- Registered external MCPs are partner-hosted only in Phase 1.
- One provider company can register multiple MCP servers.
- Provider authentication can be company-level or MCP-server-level.
- Pine Connect exposes external MCP tools only after checking user auth, connection state, provider token state, registry status, MCP server status, environment, and user-granted tool permissions.
- Pine Connect has a public web app for connector management.
- Users can enter connector management through three paths: AI client MCP setup, chat-triggered secure deep links, and direct Pine Connect web app access.
- Chat can start a connector flow, but provider OAuth and permission grants complete in Pine Connect's web UI.
- New users can register during the Pine Connect OAuth flow or through the direct Pine Connect web app.
- Local ChatGPT or Claude integration testing must use a public HTTPS tunnel and dev-auth mode so the full Pine Connect OAuth flow can be tested before dev or UAT deployment.
- ChatGPT is the first validation target, while the MCP gateway remains Claude-compatible.

## External References

- OpenAI remote MCP docs: `https://platform.openai.com/docs/mcp/`
- OpenAI remote MCP tools guide: `https://platform.openai.com/docs/guides/tools-remote-mcp`
- OpenAI Developer Mode guide: `https://platform.openai.com/docs/guides/developer-mode`
- Anthropic MCP connector docs: `https://docs.anthropic.com/en/docs/agents-and-tools/mcp-connector`
- MCP authorization specification: `https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization`

## Phase 1 System Boundary

Phase 1 includes:

- Pine Connect remote MCP gateway.
- Pine Connect user auth for AI client connection.
- Public Pine Connect web app for end-user connector management.
- Admin-managed MCP registry.
- Provider company and MCP server categories.
- Multiple MCP servers under one provider company.
- Company-level and MCP-server-level auth configuration.
- Partner-hosted MCP endpoint registration.
- Local no-auth MCP registration for local/dev testing only.
- Live Swiggy MCP registration.
- MCP tool discovery or admin-managed tool import.
- External provider auth flow orchestration.
- Encrypted provider token vault.
- Provider token expiry, refresh, reconnect-required, and revocation handling.
- Per-user, per-provider, per-tool permissions.
- Runtime permission enforcement.
- Structured logs with environment controls.
- Audit events for auth, connection, permission, and tool-call decisions.
- Data masking before logs and operational views.
- Local, dev, UAT, and prod environment separation.

Phase 1 excludes:

- Public marketplace.
- External developer self-serve onboarding.
- Pine Connect hosted third-party MCP runtime.
- Billing and revenue sharing.
- Enterprise organization management.
- Fully automated provider review.
- Payment execution without additional confirmation controls.

## Architecture Overview

```text
ChatGPT / Claude
   |
   | OAuth to Pine Connect
   v
Pine Connect Remote MCP Gateway
   |
   +-- User Auth
   +-- Registry Resolver
   +-- User Provider Connections
   +-- Tool Permission Engine
   +-- Token Vault
   +-- Masking Layer
   +-- Audit Logger
   +-- MCP Proxy Router
          |
          +-- Partner-hosted Swiggy Food MCP
          +-- Partner-hosted Swiggy Instamart MCP
          +-- Partner-hosted Swiggy Dineout MCP
          +-- Local no-auth MCP for local/dev
          +-- Future partner-hosted MCPs

Pine Connect Web App
   |
   +-- End-user connector catalog
   +-- Provider connection pages
   +-- Tool permission screens
   +-- User revocation screens
   +-- Admin registry management
```

Phase 1 should be implemented as a modular monolith unless deployment requirements force separation. The codebase should still preserve clear module boundaries so individual services can be split later.

Recommended modules:

```text
gateway/
  Remote MCP endpoint, tools/list, tools/call, AI-client request handling.

auth/
  Pine Connect login, OAuth, AI-client session identity.

web/
  End-user connector catalog, provider connection screens, permission screens.

admin/
  Provider registration, environment settings, tool review, provider status.

registry/
  Provider company records, MCP server records, endpoint records, category records, tool metadata.

connections/
  User-to-provider or user-to-MCP-server connection state and provider auth lifecycle.

vault/
  Provider token encryption, storage, refresh, revoke, deletion.

permissions/
  Per-user, per-provider, per-tool grants and runtime decisions.

router/
  Downstream partner-hosted MCP calls.

observability/
  Structured logs, audit events, masking, request IDs, environment policy.
```

## End User Entry Points

### Entry Point 1: AI Client MCP Setup

The user adds Pine Connect as a remote MCP server inside ChatGPT, Claude, or another MCP-capable client. The AI client opens Pine Connect's OAuth and consent page in a browser.

Flow:

```text
User adds Pine Connect MCP in AI client
   -> AI client opens Pine Connect OAuth page
   -> User logs into Pine Connect
   -> User approves AI client access to Pine Connect MCP
   -> Pine Connect issues/records AI-client connection state
   -> AI client can call Pine Connect MCP for that user
```

After setup, Pine Connect may show a post-auth onboarding page with available providers. The user can skip this and return later through chat or direct dashboard access.

### New User Registration During MCP Setup

If the AI client opens Pine Connect OAuth and the user does not already have a Pine Connect account, Pine Connect must offer registration from the same OAuth screen.

Flow:

```text
User adds Pine Connect MCP in AI client
   -> AI client opens Pine Connect OAuth page
   -> Pine Connect detects no active user session
   -> User selects create account or continue with a supported identity provider
   -> Pine Connect creates the user account
   -> Pine Connect verifies the user when required
   -> Pine Connect shows AI-client consent
   -> User approves AI-client access
   -> Pine Connect completes OAuth back to the AI client
```

Pine Connect uses one user identity across the web app, AI-client connections, provider-company connections, MCP-server connections, permissions, vault records, and audit events. There is no separate dashboard user and MCP user.

### Entry Point 2: Chat-Triggered Secure Deep Links

After Pine Connect MCP is connected, the user can ask the AI client to list, connect, or manage providers. Pine Connect exposes MCP tools that return secure deep links into the Pine Connect web app.

Example chat prompts:

```text
Show available connectors.
Connect my Swiggy account.
Manage my Swiggy permissions.
Disconnect Swiggy.
```

Example MCP helper tools:

```text
list_connectors
get_connector_details
start_connector_connection
manage_connector_permissions
get_connected_connectors
```

These tools do not complete provider OAuth inside chat. They create a short-lived, user-scoped management session and return a link such as:

```text
https://app.pineconnect.com/connectors/swiggy/connect?session=<opaque-token>
```

The link must:

- Be scoped to the authenticated Pine Connect user.
- Expire after a configured time.
- Be single-use for sensitive actions where practical.
- Not contain provider access tokens.
- Not expose raw internal IDs where opaque IDs are reasonable.

### Entry Point 3: Direct Pine Connect Web App

The user can directly visit:

```text
https://app.pineconnect.com
```

The web app is the canonical surface for:

- Browsing registered external MCP servers by provider company or category.
- Seeing connection status per provider.
- Starting provider auth.
- Reviewing provider tool lists.
- Granting and revoking per-tool permissions.
- Disconnecting provider accounts.
- Reviewing connected AI clients.

This keeps Pine Connect portable across ChatGPT, Claude, and future MCP clients.

## Main User Flow

```text
1. User adds Pine Connect MCP in ChatGPT or Claude.
2. Pine Connect OAuth opens in a browser.
3. User logs into Pine Connect.
4. User approves the AI client connection.
5. User returns to the AI client.
6. User asks "show available connectors" or visits app.pineconnect.com.
7. Pine Connect shows provider companies and MCP servers by category.
8. User selects a Swiggy MCP server such as Swiggy Food.
9. Pine Connect starts the required Swiggy company-level or Swiggy MCP-server-level auth flow.
10. User completes Swiggy auth.
11. Pine Connect stores Swiggy credentials in the vault.
12. Pine Connect shows tool permissions for the selected Swiggy MCP server.
13. User grants selected tools.
14. AI client lists tools exposed by Pine Connect for that user.
15. User asks the AI client to use an approved Swiggy capability.
16. Pine Connect validates auth, registry status, token state, and tool permission.
17. Pine Connect routes the allowed call to the correct partner-hosted Swiggy MCP server.
18. Pine Connect masks and returns the result to the AI client.
```

## Admin Flow

```text
1. Pine Connect admin logs into management dashboard.
2. Admin creates provider company registry entry.
3. Admin creates one or more MCP server entries under the provider company.
4. Admin sets MCP server display name, category, environment, endpoint URL, auth type, auth boundary, and status.
5. Pine Connect discovers or imports the MCP server tool list.
6. Admin reviews tool names, descriptions, schemas, and auth requirements.
7. Admin assigns risk level and default visibility to each tool.
8. Admin approves the MCP server and selected tools for the target environment.
9. End users can discover the MCP server and grant permissions.
```

Admin registration supports:

- `auth_type = none` for local/dev testing.
- `auth_type = oauth2` for production-like provider integrations.
- Environment-specific endpoints.
- Provider-company-level auth shared by multiple MCP servers.
- MCP-server-level auth isolated to one MCP server.
- Provider company disable, MCP server disable, and tool disable controls.

No-auth providers cannot be available in prod in Phase 1.

## Runtime Tool Call Flow

Every tool call from ChatGPT or Claude must pass through this sequence:

```text
MCP tools/call request
   -> Assign request ID
   -> Authenticate Pine Connect user
   -> Resolve provider company, MCP server, and tool from registry
   -> Check provider company enabled in current environment
   -> Check MCP server enabled in current environment
   -> Check tool enabled in current environment
   -> Check user has connected the required provider-company or MCP-server account
   -> Load provider token from vault when required
   -> Check user granted this tool
   -> Mask request payload for logs and traces
   -> Write audit decision
   -> Route call to partner-hosted MCP
   -> Mask response payload for logs and model-visible response where required
   -> Write completion audit event
   -> Return result to AI client
```

Denied calls must not reach the partner-hosted MCP.

Denial reasons include:

- User not authenticated.
- Provider not registered.
- Provider disabled.
- MCP server not registered.
- MCP server disabled.
- Provider unavailable in environment.
- Tool not registered.
- Tool disabled.
- Provider account not connected.
- MCP server account not connected where MCP-server-level auth is required.
- Provider token expired and refresh failed.
- Tool permission not granted.
- Tool blocked by environment policy.

## Auth And Token Lifecycle

Pine Connect has three separate auth layers. These layers must not be mixed.

### Layer 1: Pine Connect User Auth

This is the user's identity inside Pine Connect. A user can register or sign in through Pine Connect's OAuth screen during AI-client setup, or through the direct Pine Connect web app.

This layer answers:

```text
Who is the Pine Connect user?
```

It creates or resolves:

```text
User
```

### Layer 2: AI Client To Pine Connect Auth

This is the token ChatGPT, Claude, or another MCP-capable client uses to call Pine Connect's remote MCP gateway.

This layer answers:

```text
Is this AI client allowed to call Pine Connect MCP for this Pine Connect user?
```

It creates or resolves:

```text
AiClientConnection
```

This token must never contain external provider tokens such as Swiggy access tokens or refresh tokens.

### Layer 3: Pine Connect To External Provider Auth

This is the provider auth completed when the user connects a provider company or MCP server, such as Swiggy Instamart.

This layer answers:

```text
Can Pine Connect call this provider company or MCP server on behalf of this user?
```

It creates or updates:

```text
UserConnection
VaultToken
```

Pine Connect stores provider access tokens and refresh tokens only in the backend token vault. Raw provider tokens must never be exposed to ChatGPT, Claude, browser JavaScript, logs, traces, audit metadata, or tool responses.

## Provider Scopes And Pine Connect Tool Permissions

Provider OAuth scopes and Pine Connect tool permissions are separate checks. Both must pass before Pine Connect routes a tool call.

Provider scopes are granted by the external provider OAuth flow. Pine Connect tool permissions are granted by the user inside Pine Connect.

Example allowed decision:

```text
Tool: swiggy_instamart__search_products
Required provider scope: products.read
Provider token scopes: products.read
Pine Connect permission: allowed
Decision: allow
```

Example blocked decision:

```text
Tool: swiggy_instamart__place_order
Required provider scope: orders.write
Provider token scopes: orders.write
Pine Connect permission: denied
Decision: block before calling Swiggy
```

Example missing-scope decision:

```text
Tool: swiggy_instamart__add_to_cart
Required provider scope: cart.write
Provider token scopes: products.read
Pine Connect permission: allowed
Decision: block because provider scope is missing
```

Pine Connect permissions are an extra safety layer above provider OAuth scopes. A provider token with a broad scope does not automatically allow every Pine Connect tool.

## Default Tool Permission Policy

MCP tools can have configurable default permission behavior.

Recommended Phase 1 defaults:

```text
low-risk read tools
  default_permission: allow_after_connection

medium-risk tools
  default_permission: ask_user

high-risk write tools
  default_permission: deny
```

Examples:

```text
search_products
  risk_level: low
  default_permission: allow_after_connection

view_cart
  risk_level: medium
  default_permission: ask_user

place_order
  risk_level: high
  default_permission: deny
```

Payment, purchase, cancellation, destructive, or irreversible tools should not be auto-enabled. Later phases can add per-action confirmation for high-risk tools.

## Provider Token Expiry And Refresh

Provider access tokens can expire. Pine Connect must handle expiry server-side.

If the provider access token is still valid:

```text
1. Load encrypted token from vault.
2. Decrypt token in backend runtime only.
3. Route approved tool call to partner-hosted MCP server.
```

If the provider access token is expired and a refresh token is available:

```text
1. Detect expired access token.
2. Use encrypted refresh token from vault.
3. Call provider token refresh endpoint.
4. Store new encrypted access token and refresh token if rotated.
5. Update expires_at and scopes if changed.
6. Continue the tool call.
```

The user does not need to reconnect when refresh succeeds.

If refresh is missing, expired, revoked, or fails:

```text
1. Mark UserConnection as reconnect_required.
2. Block the tool call.
3. Write an audit event with decision = blocked and reason = provider_reconnect_required.
4. Return a secure reconnect link to Pine Connect web UI.
```

Example user-facing response:

```text
Your Swiggy Instamart connection has expired. Reconnect it in Pine Connect:
https://app.pineconnect.com/connectors/swiggy-instamart/reconnect?session=<opaque-token>
```

Pine Connect should preserve existing tool permissions after reconnect. Runtime still must check the newly granted provider scopes before each tool call.

## Connection States

`UserConnection.status` should support:

```text
active
token_expired
refresh_failed
reconnect_required
revoked_by_user
revoked_by_provider
disabled_by_admin
```

State behavior:

- `active`: connection can be used if scopes and tool permissions pass.
- `token_expired`: access token expired; refresh should be attempted before blocking.
- `refresh_failed`: refresh attempt failed; connection should become `reconnect_required`.
- `reconnect_required`: user must complete provider auth again.
- `revoked_by_user`: user disconnected the provider or MCP server in Pine Connect.
- `revoked_by_provider`: provider rejected token refresh or revocation was detected.
- `disabled_by_admin`: Pine Connect admin disabled the connection, provider company, MCP server, or tool.

## Reconnect Behavior

Reconnect should replace provider tokens but should not erase Pine Connect tool permissions by default.

Reconnect flow:

```text
1. User opens reconnect link.
2. Pine Connect starts provider OAuth again.
3. User completes provider auth.
4. Pine Connect stores new provider tokens in vault.
5. Pine Connect updates scopes and expires_at.
6. Pine Connect sets connection status to active.
7. Pine Connect keeps existing tool permissions.
8. Runtime blocks any tools whose required provider scopes are missing from the new token.
```

If the provider auth boundary is company-level, reconnect updates the company-level `UserConnection`. If the provider auth boundary is MCP-server-level, reconnect updates only that MCP server's `UserConnection`.

## Tool Exposure Model

Pine Connect should expose tools to the AI client based on the authenticated user.

Phase 1 should include two classes of tools:

### Management Helper Tools

These tools help the user discover and start connector management:

- `list_connectors`
- `get_connector_details`
- `get_connected_connectors`
- `start_connector_connection`
- `manage_connector_permissions`

These tools return connector metadata and secure Pine Connect web app links. They do not expose provider tokens.

### Provider Proxy Tools

These are tools derived from registered external MCPs and exposed only when:

- Provider company is active in the environment.
- MCP server is active in the environment.
- Tool is active in the environment.
- User has connected the required provider-company or MCP-server account.
- User granted permission for that tool.

Tool names should be namespaced to avoid collisions:

```text
swiggy_food.search_restaurants
swiggy_instamart.search_products
swiggy_dineout.book_table
local_test.echo
```

Phase 1 uses double-underscore tool identifiers on the MCP wire to avoid client-specific issues with dotted tool names. Pine Connect still stores the provider and native tool name separately in the registry.

```text
swiggy_food__search_restaurants
swiggy_instamart__search_products
swiggy_dineout__book_table
local_test__echo
```

## Data Model

Phase 1 needs the following core records.

### User

```text
id
email
display_name
status
created_at
updated_at
```

### AiClientConnection

```text
id
user_id
client_type
client_subject
status
created_at
last_used_at
revoked_at
```

### Provider

Represents the company, brand, parent company, or owning organization.

```text
id
slug
display_name
description
status
created_at
updated_at
```

Examples:

```text
swiggy
shopify
zomato
```

### McpServer

Represents one registered MCP server under a provider company.

```text
id
provider_id
slug
display_name
description
category_id
auth_boundary
status
created_at
updated_at
```

Examples:

```text
swiggy_food
swiggy_instamart
swiggy_dineout
shopify_storefront
shopify_checkout
```

`auth_boundary` is either `provider` or `mcp_server`. If it is `provider`, one company-level connection can authorize tools across multiple MCP servers when scopes allow it. If it is `mcp_server`, the user must connect that MCP server separately.

### McpEndpoint

Represents how this Pine Connect deployment reaches a specific MCP server for an environment.

```text
id
mcp_server_id
environment
endpoint_url
transport
auth_type
auth_config_ref
status
created_at
updated_at
```

### McpTool

Represents one tool exposed by a specific MCP server.

```text
id
mcp_server_id
name
wire_name
display_name
description
input_schema
output_schema
required_scopes
risk_level
default_permission
default_visibility
status
created_at
updated_at
```

### UserConnection

Represents the user's authenticated connection to a provider company or one MCP server.

```text
id
user_id
provider_id
mcp_server_id
auth_boundary
environment
external_account_ref
status
scopes
created_at
updated_at
revoked_at
```

If `auth_boundary` is `provider`, `mcp_server_id` is empty and the connection can be reused by MCP servers under the provider when scopes allow it. If `auth_boundary` is `mcp_server`, `mcp_server_id` is set and the connection is valid only for that MCP server.

### VaultToken

```text
id
user_connection_id
token_type
ciphertext
key_version
expires_at
scopes
created_at
updated_at
rotated_at
```

### UserToolPermission

```text
id
user_id
mcp_tool_id
permission
source
created_at
updated_at
revoked_at
```

### AuditEvent

```text
id
request_id
event_type
user_id
provider_id
mcp_server_id
mcp_tool_id
environment
decision
reason
masked_metadata
created_at
```

## Environment Policy

### Local

- Local database is allowed.
- Local no-auth MCP is allowed.
- Logging can be disabled.
- Audit writes to local store or console.
- Fake provider auth is allowed for development.
- Dev-auth mode is allowed and should support a seeded local user, console magic links, or a "continue as local test user" flow.
- Local ChatGPT or Claude integration testing uses a public HTTPS tunnel to the local app because remote MCP clients must be able to reach the MCP server from the internet.
- Local OAuth URLs and deep links must derive from `APP_BASE_URL`, not hardcoded localhost URLs.
- Real provider OAuth can be tested locally only when the provider allows the tunneled callback URL.

Example local integration configuration:

```text
PINE_ENV=local
AUTH_MODE=dev
APP_BASE_URL=https://pine-local.example-tunnel.dev
MCP_PUBLIC_URL=https://pine-local.example-tunnel.dev/mcp
LOGGING_ENABLED=false
```

Example local provider callback:

```text
https://pine-local.example-tunnel.dev/provider-auth/swiggy/callback
```

### Dev

- Shared lower environment.
- No-auth MCP is allowed only for internal test providers.
- Debug logs are allowed after masking.
- Audit is enabled but can use lower-environment storage.

### UAT

- Production-like auth is required for real providers.
- Audit is mandatory.
- Masking is mandatory.
- No-auth providers are blocked unless an explicit admin-only test exception exists.

### Prod

- Real auth is required for all external providers.
- Audit is mandatory and cannot be disabled.
- Masking is mandatory.
- No-auth providers are blocked.
- Provider and tool approval is required before exposure.

## Logging, Audit, And Masking

Logs and audit events are separate.

Logs are operational diagnostics. They can be reduced or disabled in local. Logs must not contain raw provider tokens, refresh tokens, auth codes, secrets, or unmasked sensitive user data.

Audit events are security records. They track authentication, connection, permission, and tool-call decisions. Audit is mandatory in UAT and prod.

Masking must run before data enters:

- Application logs.
- Traces.
- Audit metadata.
- Admin views that do not require raw data.
- Error responses.

Fields to always mask:

- Access tokens.
- Refresh tokens.
- OAuth authorization codes.
- API keys.
- Session tokens.
- Passwords.
- Phone numbers.
- Email addresses where raw email is not required.
- Addresses.
- Payment identifiers.

## Error Handling

Pine Connect should return user-actionable errors where possible.

Examples:

- If the user has not connected Swiggy, return a message with a secure link to connect Swiggy.
- If the user has not granted a tool, return a message with a secure link to manage permissions.
- If the provider is disabled, state that the connector is currently unavailable.
- If provider auth expired and refresh fails, return a reconnect link.
- If the partner-hosted MCP server times out, return a safe temporary failure message and record the failure.

Internal errors must include a request ID and must not expose secrets or raw provider responses.

## Testing Strategy

Phase 1 verification should cover:

- Pine Connect MCP auth flow.
- New user registration from the Pine Connect OAuth screen.
- Local dev-auth flow through a public HTTPS tunnel.
- External provider token storage never exposes raw provider tokens outside the backend vault path.
- Expired provider access token refresh succeeds without user reconnect when a valid refresh token exists.
- Failed provider token refresh marks the connection as `reconnect_required`.
- Existing Pine Connect tool permissions survive provider reconnect.
- Missing provider OAuth scope blocks a tool even when Pine Connect permission is allowed.
- `tools/list` returns management tools for authenticated users.
- `tools/list` returns MCP server tools only after the required provider-company or MCP-server connection and permission grant.
- `tools/call` blocks missing permissions.
- `tools/call` blocks missing provider-company connection.
- `tools/call` blocks missing MCP-server connection where MCP-server-level auth is required.
- `tools/call` routes approved local no-auth MCP calls in local/dev.
- `tools/call` routes approved Swiggy MCP calls in the target test environment.
- One provider company can expose multiple MCP servers with separate tool lists.
- Provider-level auth can be shared across multiple MCP servers when scopes allow it.
- MCP-server-level auth can be isolated to one MCP server.
- No-auth providers are blocked in prod.
- Logs mask sensitive fields.
- Audit events are written for allow and deny decisions.
- Deep links are user-scoped and expire.
- Revoked permissions remove tools from future tool discovery.

## Acceptance Criteria

Phase 1 is complete when:

- A user can connect Pine Connect once from ChatGPT.
- A new user can register during Pine Connect MCP OAuth setup.
- A developer can test Pine Connect OAuth locally through a public HTTPS tunnel and dev-auth mode.
- The user can open connector management through MCP setup, chat-triggered deep links, or direct dashboard URL.
- The user can browse registered provider companies and MCP servers by category.
- One provider company can expose multiple MCP servers.
- The user can connect a Swiggy MCP server through Pine Connect.
- Pine Connect stores Swiggy credentials in the vault.
- Pine Connect refreshes expired Swiggy tokens when possible.
- Pine Connect returns a reconnect link when Swiggy refresh fails.
- The user can grant selected Swiggy tool permissions.
- ChatGPT can call allowed Swiggy tools through Pine Connect.
- Pine Connect blocks ungranted tools before they reach Swiggy.
- A local no-auth MCP can be registered and tested in local/dev.
- A local no-auth MCP cannot be exposed in prod.
- Structured logs, audit events, and masking are active according to environment policy.

## Spec Review Notes

This spec is intentionally Phase 1 focused. It avoids public marketplace, provider self-serve onboarding, and Pine Connect hosted MCP runtimes so the first build can prove the secure gateway loop end to end.
