# Phase 14 Remote MCP Conformance Evidence

Generated: 2026-05-24T00:00:00.000Z

Phase 14 remote MCP conformance source status: pass
Manual validation evidence status: blocked

## Source Checks

| Check | Status | Evidence |
| --- | --- | --- |
| Generic remote MCP conformance guide exists: apps/docs/src/content/docs/ai-client-distribution/remote-mcp-conformance.mdoc | pass | apps/docs/src/content/docs/ai-client-distribution/remote-mcp-conformance.mdoc contains required Phase 14 remote MCP conformance markers. |
| Blocked-by-default generic remote MCP evidence template exists: docs/templates/phase-14-remote-mcp-conformance-evidence.md | pass | docs/templates/phase-14-remote-mcp-conformance-evidence.md contains required Phase 14 remote MCP conformance markers. |
| Phase 14 remote MCP conformance smoke report is wired: scripts/smoke/phase-14-remote-mcp-conformance-report.mjs | pass | scripts/smoke/phase-14-remote-mcp-conformance-report.mjs contains required Phase 14 remote MCP conformance markers. |
| Phase 14 remote MCP conformance smoke report is wired: scripts/smoke/phase-14-remote-mcp-conformance-report.test.mjs | pass | scripts/smoke/phase-14-remote-mcp-conformance-report.test.mjs contains required Phase 14 remote MCP conformance markers. |
| Phase 14 remote MCP conformance smoke report is wired: package.json | pass | package.json contains required Phase 14 remote MCP conformance markers. |

## Remote MCP Distribution Profiles

| Profile | Status | Evidence |
| --- | --- | --- |
| generic_remote_mcp | operator_blocked | Portable remote MCP conformance is source-ready and blocked until sanitized operator evidence exists. |

## Conformance Field IDs

| Field ID | Status | Evidence |
| --- | --- | --- |
| protected_resource_metadata | documented | Protected-resource metadata expectations are documented. |
| authorization_server_metadata | documented | Authorization-server metadata expectations are documented. |
| mcp_bearer_challenge | documented | The /mcp bearer challenge expectation is documented. |
| pkce_authorization | documented | PKCE authorization expectations are documented for public clients. |
| dynamic_client_registration | documented | Dynamic client registration expectations are documented. |
| mcp_initialize | documented | MCP initialize behavior is documented. |
| tools_list_discovery | documented | MCP tools/list discovery behavior is documented. |
| safe_tools_call | documented | Safe MCP tools/call validation behavior is documented. |
| permission_denied | documented | Missing-permission denied-path behavior is documented. |
| provider_reconnect_required | documented | Provider reconnect-required denied-path behavior is documented. |
| rate_limited | documented | Rate-limit denied-path behavior is documented. |
| kill_switch_blocked | documented | Kill-switch denied-path behavior is documented. |
| high_risk_confirmation_required | documented | High-risk confirmation denied-path behavior is documented. |
| data_handling | documented | Data handling and retention summary is documented. |
| audit_observability | documented | Audit and observability events relevant to conformance are documented. |
| security_review | documented | Security review summary and no-secrets boundary are documented. |

## Manual Validation Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
| protected_resource_metadata | blocked | Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists. |
| authorization_server_metadata | blocked | Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists. |
| mcp_bearer_challenge | blocked | Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists. |
| pkce_authorization | blocked | Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists. |
| dynamic_client_registration | blocked | Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists. |
| mcp_initialize | blocked | Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists. |
| tools_list_discovery | blocked | Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists. |
| safe_tools_call | blocked | Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists. |
| permission_denied | blocked | Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists. |
| provider_reconnect_required | blocked | Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists. |
| rate_limited | blocked | Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists. |
| kill_switch_blocked | blocked | Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists. |
| high_risk_confirmation_required | blocked | Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists. |

## Manual Validation Boundary

This readiness report is source-level only. Live remote MCP validation, public URL reachability,
protected-resource metadata fetches, authorization-server metadata fetches, bearer challenge proof,
PKCE authorization, dynamic client registration, initialize, tools/list, safe tools/call, and
denied-path proof remain blocked until sanitized operator-owned evidence exists. The boundary is:
manual validation remains operator-owned. No live remote MCP validation is claimed.

## No-Secrets Boundary

Do not commit tokens, OAuth callback query parameters, authorization codes, callback state, cookies,
provider credentials, provider payloads, unsanitized prompt text, unsanitized MCP tool argument
bodies, database URLs, Redis URLs, private keys, passwords, API keys, or screenshots that contain
sensitive values.
