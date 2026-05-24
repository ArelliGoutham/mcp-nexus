# Phase 14 AI Client Connector Distribution Readiness Design

**Date:** 2026-05-24  
**Product:** MCP Nexus  
**Phase:** Phase 14 - AI Client Connector Distribution Readiness  
**Status:** Draft for review

## Design Summary

Phase 14 builds a distribution-readiness layer for ChatGPT, Claude, and portable remote MCP clients.
It does not publish MCP Nexus to any public directory. It produces metadata contracts, setup
runbooks, automated source-level checks, no-secrets evidence, and release gates that make the next
operator-owned validation step clear.

The design keeps MCP Nexus as the gateway and policy source of truth. AI clients discover and call
tools through MCP Nexus; they do not receive provider credentials, bypass permissions, bypass
runtime safety, or own user identity.

## Architecture

Phase 14 adds a small source-owned distribution contract:

```text
distribution profile source
  -> ChatGPT readiness docs
  -> Claude readiness docs
  -> generic remote MCP conformance docs
  -> operator handoff docs
  -> smoke reports
  -> sanitized evidence templates
```

The source contract should live in docs and smoke scripts first. Runtime APIs should change only if
the readiness checks expose a real missing product boundary.

## Profile Model

Profiles are stable IDs used by docs, smoke reports, and future operator evidence:

- `chatgpt_private_connector`
- `chatgpt_workspace_connector`
- `chatgpt_public_review`
- `claude_remote_mcp`
- `claude_desktop_mcp_remote`
- `generic_remote_mcp`

Each profile has:

- display label;
- target AI client;
- distribution level;
- required metadata field IDs;
- required OAuth/MCP capability IDs;
- required manual evidence group IDs;
- status;
- blocked-by-default live validation reason.

## Metadata Model

Metadata is documented and verified as a source-level bundle. It must include:

- app name;
- app display label;
- short description;
- long description;
- support contact;
- privacy policy URL placeholder;
- terms URL placeholder;
- MCP resource URL placeholder;
- OAuth authorization URL placeholder;
- OAuth token URL placeholder;
- scopes;
- dynamic client registration support;
- tool discovery summary;
- permission and high-risk confirmation summary;
- data handling summary;
- audit and observability summary;
- security review summary.

The bundle must reject secrets and live-looking sensitive values. Production hostnames, public URLs,
and support URLs may be supplied later by operator evidence, but local readiness cannot hardcode
customer-specific deployment values.

## ChatGPT Readiness

ChatGPT readiness uses OpenAI Apps SDK and MCP Apps compatibility as the target references. MCP
Nexus remains a remote MCP server. ChatGPT-specific metadata and review expectations are layered on
top of the portable MCP gateway.

Phase 14 must produce:

- private connector setup guide;
- workspace connector setup guide;
- public-review handoff checklist;
- app metadata checklist;
- security and privacy checklist;
- blocked manual validation evidence template;
- smoke report that confirms all required source sections exist.

## Claude Readiness

Claude readiness targets remote MCP connector usage and Claude Desktop or `mcp-remote` style
private testing. It must not claim live validation unless operator-owned evidence exists.

Phase 14 must produce:

- Claude remote MCP setup guide;
- Claude Desktop or `mcp-remote` setup guide;
- callback/OAuth troubleshooting guide;
- safe tool discovery validation guide;
- blocked manual validation evidence template;
- smoke report that confirms required setup sections exist.

## Portable MCP Conformance

The generic profile checks MCP Nexus without assuming a vendor-specific app directory. Required
coverage:

- protected-resource metadata;
- authorization-server metadata;
- bearer challenge on `/mcp`;
- PKCE and dynamic client registration expectations;
- `initialize`;
- `tools/list`;
- `tools/call`;
- permission denied;
- provider reconnect required;
- rate limited;
- kill switch;
- high-risk confirmation required.

## Security And Privacy

Evidence must reject:

- access tokens;
- refresh tokens;
- OAuth callback query parameters;
- cookies;
- private keys;
- passwords;
- API keys;
- database URLs;
- Redis URLs;
- provider credentials;
- raw provider payloads;
- raw prompts;
- raw MCP tool arguments;
- screenshots that include sensitive values.

Readiness docs may use placeholders such as `https://mcp.example.com/mcp`, but any production
operator evidence must be sanitized before it is committed or attached to release notes.

## Audit And Observability

Phase 14 docs must explain which MCP Nexus events are relevant during AI-client validation:

- OAuth discovery;
- client registration;
- authorization start;
- token exchange;
- `initialize`;
- `tools/list`;
- `tools/call`;
- allow/deny decision;
- reconnect required;
- high-risk confirmation required;
- rate-limit or kill-switch block.

Phase 14 should not add new runtime audit events unless a readiness check identifies an existing
gap.

## SDK Impact

Phase 14 is mostly docs and smoke evidence. SDK impact must be checked because connector
distribution affects external developers. SDK docs or examples must be updated only when the
readiness contract changes public SDK usage, API endpoints, or error semantics.

## Testing Strategy

The phase should use Node smoke scripts and focused tests:

- validate profile IDs and statuses;
- validate metadata field coverage;
- validate docs section anchors;
- validate package script wiring;
- validate blocked manual evidence defaults;
- reject malformed evidence;
- reject secret-looking evidence;
- write sanitized evidence templates.

## Non-Goals

Do not implement:

- actual public app submission;
- production deployment;
- DNS/TLS provisioning;
- live ChatGPT UI validation;
- live Claude UI validation;
- provider-owned embedded UI apps;
- payment or x402 flows;
- custom Keycloak credential screens.

## Open Follow-Up

After Phase 14 is locally complete, the next decision is whether to schedule operator-owned private
ChatGPT/Claude validation, public deployment hardening, or async audit pipeline work.
