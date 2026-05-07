# Slice 9 Router, Policy, Audit, And Masking Design

**Status:** Draft for implementation  
**Date:** 2026-05-07  
**Phase:** Phase 1 - Controlled Secure Gateway MVP  
**Depends on:** Slice 8 durable connections, vault metadata, and permissions

## Goal

Slice 9 turns Pine Connect from a connector-management gateway into a runtime enforcement gateway. After this slice, Pine Connect can expose registered external MCP tools only when the authenticated user has an active connection, valid required scopes, and an effective allow permission. Denied tool calls must never reach the partner-hosted MCP endpoint.

## Boundary

Included:

- Runtime router package for external MCP tool-call decisions.
- Runtime policy checks for registry status, endpoint environment, endpoint auth type, connection state, required scopes, user permission, and no-auth environment policy.
- Vault token read path for backend-only provider access-token use.
- Provider MCP client port and HTTP JSON-RPC adapter with timeout/retry controls.
- Safe request/response masking helpers for router logs and audit metadata.
- MCP gateway integration so allowed external tools can be listed and called.
- Audit events for runtime allow, deny, and provider error decisions.
- Config for provider-call timeout, retry, and no-auth exposure policy.

Excluded:

- Live Swiggy validation and provider-specific OAuth token exchange.
- Local no-auth fixture server implementation.
- Full production KMS adapter implementation.
- BullMQ async audit fan-out implementation.
- Redis policy cache implementation beyond a typed cache/rate-limit port and no-op local adapter.

These excluded items remain in Slice 10 or Phase 3.

## Runtime Flow

```text
MCP tools/list
  -> authenticate Pine Connect user
  -> list management tools
  -> resolve visible external tools
  -> include only tools whose runtime exposure decision is allow

MCP tools/call
  -> authenticate Pine Connect user
  -> if management tool, dispatch existing management handler
  -> if external wire tool, resolve provider/MCP/tool from registry
  -> check provider, MCP server, endpoint, and tool are active for environment
  -> block no-auth endpoints when environment policy disallows them
  -> resolve user connection for provider-level or MCP-server-level boundary
  -> resolve effective tool permission and required provider scopes
  -> for oauth2 endpoints, decrypt backend-only access token
  -> write runtime allow audit event
  -> call partner-hosted MCP with timeout/retry
  -> mask response for logs
  -> write completion audit event
  -> return provider result to the MCP client
```

## Denial Reasons

Runtime decisions use stable reason codes:

- `unknown_tool`
- `provider_not_registered`
- `provider_disabled`
- `mcp_server_not_registered`
- `mcp_server_disabled`
- `endpoint_unavailable`
- `tool_not_registered`
- `tool_disabled`
- `no_auth_mcp_blocked`
- `missing_connection`
- `inactive_connection`
- `missing_required_scope`
- `permission_not_granted`
- `missing_provider_token`
- `provider_token_expired`
- `provider_call_failed`

Audit event reasons must use these codes or a more specific safe subtype that does not reveal secrets.

## Package Boundary

Create `packages/router` as the runtime policy and routing module.

Dependency direction:

```text
apps/api
  -> packages/mcp-gateway
  -> packages/router
  -> packages/registry
  -> packages/connections
  -> packages/permissions
  -> packages/vault
  -> packages/audit
```

Routes must not own runtime policy. `apps/api` wires concrete adapters only.

## Security Rules

- Provider tokens are decrypted only inside backend router execution.
- Provider tokens are never returned in structured content, browser responses, logs, or audit metadata.
- Audit metadata may include provider slug, MCP server slug, tool wire name, endpoint auth type, auth boundary, decision reason, retry count, duration bucket, and status family.
- Audit metadata must not include raw provider request bodies when they may contain user or provider secrets.
- Logs use request IDs and masked, bounded metadata.
- Denied runtime calls return safe MCP errors and do not call downstream providers.

## Local Testing Contract

Local runtime remains usable without real provider OAuth:

- `local_test/echo` can be connected through the Slice 8 local completion path.
- In `PINE_ENV=local`, no-auth MCP routing is allowed only when `ALLOW_NO_AUTH_MCP=true`.
- In `PINE_ENV=prod`, config validation rejects `ALLOW_NO_AUTH_MCP=true`.
- Slice 9 tests use mocked provider clients. Slice 10 adds the local fixture server and live Swiggy validation.

## Agent Process

All implementation agents and review agents must follow:

- `docs/engineering/agent-development-process.md`
- TDD red/green/refactor workflow.
- Spec compliance review before code quality review.
- Audit compliance eligibility check.
- Observability compliance eligibility check.
- Final `pnpm verify` before completion.

