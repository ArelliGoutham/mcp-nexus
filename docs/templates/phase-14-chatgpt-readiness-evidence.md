# Phase 14 ChatGPT Connector Readiness Evidence

Generated: 2026-05-24T00:00:00.000Z

Phase 14 ChatGPT source status: pass
Manual validation evidence status: blocked
Public review status: public_submission_blocked

## Source Checks

| Check | Status | Evidence |
| --- | --- | --- |
| Private and workspace ChatGPT connector readiness guide exists: apps/docs/src/content/docs/ai-client-distribution/chatgpt-connector-readiness.mdoc | pass | apps/docs/src/content/docs/ai-client-distribution/chatgpt-connector-readiness.mdoc contains required Phase 14 ChatGPT readiness markers. |
| ChatGPT public-review handoff checklist exists: apps/docs/src/content/docs/ai-client-distribution/chatgpt-public-review-handoff.mdoc | pass | apps/docs/src/content/docs/ai-client-distribution/chatgpt-public-review-handoff.mdoc contains required Phase 14 ChatGPT readiness markers. |
| Blocked-by-default ChatGPT evidence template exists: docs/templates/phase-14-chatgpt-readiness-evidence.md | pass | docs/templates/phase-14-chatgpt-readiness-evidence.md contains required Phase 14 ChatGPT readiness markers. |
| Phase 14 ChatGPT smoke report is wired: scripts/smoke/phase-14-chatgpt-readiness-report.mjs | pass | scripts/smoke/phase-14-chatgpt-readiness-report.mjs contains required Phase 14 ChatGPT readiness markers. |
| Phase 14 ChatGPT smoke report is wired: scripts/smoke/phase-14-chatgpt-readiness-report.test.mjs | pass | scripts/smoke/phase-14-chatgpt-readiness-report.test.mjs contains required Phase 14 ChatGPT readiness markers. |
| Phase 14 ChatGPT smoke report is wired: package.json | pass | package.json contains required Phase 14 ChatGPT readiness markers. |

## ChatGPT Distribution Profiles

| Profile | Status | Evidence |
| --- | --- | --- |
| chatgpt_private_connector | operator_blocked | Private ChatGPT setup is source-ready and blocked until sanitized operator evidence exists. |
| chatgpt_workspace_connector | operator_blocked | Workspace distribution is source-ready and blocked until sanitized operator evidence exists. |
| chatgpt_public_review | public_submission_blocked | Public review remains blocked until private and workspace validation evidence exists. |

## Metadata Field IDs

| Field ID | Status | Evidence |
| --- | --- | --- |
| app_name | documented | Operator-approved app name is documented without environment secrets. |
| app_display_label | documented | Display label is documented separately from the stable app name. |
| short_description | documented | Short description explains MCP Nexus as a controlled MCP gateway. |
| long_description | documented | Long description covers setup boundary, permissions, and safety. |
| support_contact | documented | Support contact uses an operator-owned channel placeholder. |
| privacy_policy_url | documented | Privacy policy URL is a placeholder until operator evidence supplies it. |
| terms_of_service_url | documented | Terms URL is a placeholder until operator evidence supplies it. |
| oauth_authorization_url | documented | OAuth authorization endpoint is documented as an HTTPS placeholder. |
| oauth_token_url | documented | OAuth token endpoint is documented as an HTTPS placeholder. |
| dynamic_client_registration | documented | DCR expectation is documented for public PKCE clients. |
| mcp_resource_url | documented | Public MCP resource URL placeholder is documented. |
| requested_scopes | documented | Requested scopes are limited to read and call tool access. |
| tool_discovery | documented | MCP tools/list discovery through MCP Nexus is documented. |
| permission_and_high_risk_confirmation | documented | Permission review and high-risk confirmation behavior stay with MCP Nexus. |
| data_handling | documented | Data handling and retention summary is documented. |
| audit_observability | documented | Audit and observability events relevant to validation are documented. |
| security_review | documented | Security review summary and no-secrets boundary are documented. |

## Manual Validation Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
| private_connector_setup | blocked | Blocked until sanitized operator-owned Phase 14 ChatGPT readiness evidence exists. |
| workspace_connector_distribution | blocked | Blocked until sanitized operator-owned Phase 14 ChatGPT readiness evidence exists. |
| oauth_callback_completion | blocked | Blocked until sanitized operator-owned Phase 14 ChatGPT readiness evidence exists. |
| mcp_resource_discovery | blocked | Blocked until sanitized operator-owned Phase 14 ChatGPT readiness evidence exists. |
| tools_list_discovery | blocked | Blocked until sanitized operator-owned Phase 14 ChatGPT readiness evidence exists. |
| approved_tools_call | blocked | Blocked until sanitized operator-owned Phase 14 ChatGPT readiness evidence exists. |
| safe_denied_path | blocked | Blocked until sanitized operator-owned Phase 14 ChatGPT readiness evidence exists. |
| public_review_handoff | blocked | Blocked until sanitized operator-owned Phase 14 ChatGPT readiness evidence exists. |

## Manual Validation Boundary

This readiness report is source-level only. Live ChatGPT private connector validation, workspace
distribution validation, OAuth callback completion, MCP resource discovery, tool discovery, tool
call proof, denied-path proof, and public-review readiness remain blocked until sanitized
operator-owned evidence exists. Public submission is not automated by this report. The boundary is:
manual validation remains operator-owned.

## No-Secrets Boundary

Do not commit tokens, OAuth callback query parameters, cookies, provider payloads, unsanitized
prompt text, unsanitized MCP tool argument bodies, database URLs, Redis URLs, private keys,
passwords, credentials, or screenshots that contain sensitive values.
