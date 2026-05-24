# Phase 14 Connector Metadata Bundle Evidence

Generated: 2026-05-24T00:00:00.000Z

Phase 14 connector metadata bundle source status: pass
Manual validation evidence status: blocked
Public submission status: public_submission_blocked

## Source Checks

| Check | Status | Evidence |
| --- | --- | --- |
| Blocked-by-default connector metadata bundle evidence template exists: docs/templates/phase-14-connector-metadata-bundle-evidence.md | pass | docs/templates/phase-14-connector-metadata-bundle-evidence.md contains required Phase 14 connector metadata bundle markers. |
| Operator handoff runbook exists: docs/operations/ai-client-connector-distribution-operator-handoff.md | pass | docs/operations/ai-client-connector-distribution-operator-handoff.md contains required Phase 14 connector metadata bundle markers. |
| Phase 14 connector metadata bundle smoke report is wired: scripts/smoke/phase-14-connector-metadata-bundle-report.mjs | pass | scripts/smoke/phase-14-connector-metadata-bundle-report.mjs contains required Phase 14 connector metadata bundle markers. |
| Phase 14 connector metadata bundle smoke report is wired: scripts/smoke/phase-14-connector-metadata-bundle-report.test.mjs | pass | scripts/smoke/phase-14-connector-metadata-bundle-report.test.mjs contains required Phase 14 connector metadata bundle markers. |
| Phase 14 connector metadata bundle smoke report is wired: package.json | pass | package.json contains required Phase 14 connector metadata bundle markers. |

## Profile Completeness

| Profile | AI client | Distribution level | Status | Completeness | Evidence |
| --- | --- | --- | --- | --- | --- |
| chatgpt_private_connector | ChatGPT | private | operator_blocked | complete | Private ChatGPT validation requires operator-owned client setup evidence. |
| chatgpt_workspace_connector | ChatGPT | workspace | operator_blocked | complete | Workspace ChatGPT validation requires operator-owned workspace evidence. |
| chatgpt_public_review | ChatGPT | public_review | public_submission_blocked | complete | Public review is blocked until private and workspace evidence exists. |
| claude_remote_mcp | Claude | private | operator_blocked | complete | Claude remote MCP validation requires operator-owned client evidence. |
| claude_desktop_mcp_remote | Claude Desktop or mcp-remote | private | operator_blocked | complete | Desktop remote MCP validation requires operator-owned local client evidence. |
| generic_remote_mcp | Portable remote MCP clients | portable | operator_blocked | complete | Portable validation requires operator-owned client evidence. |

## Metadata Bundle Fields

| Field ID | Status | Evidence |
| --- | --- | --- |
| app_name | documented | MCP Nexus |
| app_display_label | documented | MCP Nexus connector |
| short_description | documented | Connect approved AI clients to MCP Nexus through a governed remote MCP gateway. |
| long_description | documented | MCP Nexus routes ChatGPT, Claude, and portable remote MCP clients through existing OAuth, permissions, audit, and runtime safety controls. |
| support_contact | documented | Operator-owned support channel placeholder. |
| privacy_policy_url | documented | Operator-owned HTTPS privacy policy URL placeholder. |
| terms_of_service_url | documented | Operator-owned HTTPS terms of service URL placeholder. |
| mcp_resource_url | documented | Operator-owned HTTPS MCP resource URL placeholder. |
| oauth_authorization_url | documented | Operator-owned HTTPS OAuth authorization endpoint placeholder. |
| oauth_token_url | documented | Operator-owned HTTPS OAuth token endpoint placeholder. |
| dynamic_client_registration | documented | Documented as supported when the target AI client requires public PKCE client registration. |
| requested_scopes | documented | Limited to MCP Nexus read and tool-call scopes required by the selected profile. |
| tool_discovery | documented | AI clients discover tools through MCP Nexus tools/list after authorization. |
| permission_and_high_risk_confirmation | documented | Permission review and high-risk confirmation remain enforced by MCP Nexus runtime policy. |
| data_handling | documented | Data handling and retention summary is source-documented for operator review. |
| audit_observability | documented | OAuth, MCP, allow/deny, reconnect, rate-limit, and kill-switch events are summarized. |
| security_review | documented | No-secrets, OAuth, provider credential, and public submission boundaries are documented. |
| manual_validation_evidence_requirements | documented | Public URL, DNS/TLS, OAuth callback, private/workspace validation, public-review readiness, and evidence attachment remain operator-owned. |

## Manual Validation Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
| public_url | blocked | Blocked until sanitized operator-owned Phase 14 connector metadata bundle evidence exists. |
| dns_tls | blocked | Blocked until sanitized operator-owned Phase 14 connector metadata bundle evidence exists. |
| oauth_callback | blocked | Blocked until sanitized operator-owned Phase 14 connector metadata bundle evidence exists. |
| support_privacy_terms | blocked | Blocked until sanitized operator-owned Phase 14 connector metadata bundle evidence exists. |
| private_validation | blocked | Blocked until sanitized operator-owned Phase 14 connector metadata bundle evidence exists. |
| workspace_validation | blocked | Blocked until sanitized operator-owned Phase 14 connector metadata bundle evidence exists. |
| public_review_readiness | blocked | Blocked until sanitized operator-owned Phase 14 connector metadata bundle evidence exists. |
| evidence_attachment | blocked | Blocked until sanitized operator-owned Phase 14 connector metadata bundle evidence exists. |

## Manual Validation Boundary

This metadata bundle is source-level only. Public URL provisioning, DNS/TLS setup, OAuth callback
registration, private AI-client validation, workspace AI-client validation, public-review readiness,
and final evidence attachment remain blocked until sanitized operator-owned evidence exists. The
boundary is: manual validation remains operator-owned. No public distribution is claimed.

## No-Secrets Boundary

Do not commit tokens, cookies, OAuth callback query URLs or query parameters, authorization codes,
callback verifier values, provider credential material, unsanitized provider response bodies,
unsanitized prompt text, unsanitized MCP tool argument bodies, JWTs, API keys, database URLs, Redis
URLs, private keys, passwords, client secrets, set-cookie values, or screenshots that contain
sensitive values.
