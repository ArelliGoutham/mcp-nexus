# Phase 8 Private Remote MCP Client Evidence

Generated: 2026-05-20T00:00:00.000Z

Phase 8 private remote client source status: pass
Private remote MCP client evidence status: blocked

## Source Contract Summary

| Evidence group | Status | Evidence |
| --- | --- | --- |
| private_chatgpt_connector_testing_guide | pass | 1/1 source checks passed. |
| claude_desktop_mcp_remote_testing_guide | pass | 1/1 source checks passed. |
| generic_remote_mcp_client_conformance_checklist | pass | 1/1 source checks passed. |
| safe_private_client_evidence_template | pass | 1/1 source checks passed. |
| private_remote_client_smoke_script | pass | 3/3 source checks passed. |

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
| Private ChatGPT connector testing guide is documented: apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc | pass | apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc contains required private remote client markers. |
| Claude Desktop and mcp-remote testing guide is documented: apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc | pass | apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc contains required private remote client markers. |
| Generic remote MCP client conformance checklist is documented: apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc | pass | apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc contains required private remote client markers. |
| Safe private client evidence boundaries are documented: apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc | pass | apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc contains required private remote client markers. |
| Private remote client smoke report is implemented: scripts/smoke/phase-8-private-remote-client-report.mjs | pass | scripts/smoke/phase-8-private-remote-client-report.mjs contains required private remote client markers. |
| Private remote client smoke report is implemented: scripts/smoke/phase-8-private-remote-client-report.test.mjs | pass | scripts/smoke/phase-8-private-remote-client-report.test.mjs contains required private remote client markers. |
| Private remote client smoke report is implemented: package.json | pass | package.json contains required private remote client markers. |

## Private Remote MCP Client Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
| chatgpt_private_connector_configuration | pending | Pending sanitized private remote MCP client testing evidence. |
| chatgpt_oauth_redirect_probe | pending | Pending sanitized private remote MCP client testing evidence. |
| chatgpt_tools_list_probe | pending | Pending sanitized private remote MCP client testing evidence. |
| claude_mcp_remote_configuration | pending | Pending sanitized private remote MCP client testing evidence. |
| claude_oauth_callback_probe | pending | Pending sanitized private remote MCP client testing evidence. |
| claude_tools_list_probe | pending | Pending sanitized private remote MCP client testing evidence. |
| generic_client_metadata_discovery | pending | Pending sanitized private remote MCP client testing evidence. |
| generic_client_pkce_authorization | pending | Pending sanitized private remote MCP client testing evidence. |
| generic_client_tool_call_probe | pending | Pending sanitized private remote MCP client testing evidence. |

## No-Secrets Boundary

Do not commit remote MCP credential material, callback query details, provider credential material,
unsanitized provider payloads, unsanitized diagnostic streams, prompts, tool argument bodies,
request bodies, response bodies, screenshots containing secrets, database URLs, Redis URLs, private
keys, passwords, API keys, stack traces with secrets, cookies, auth codes, or session identifiers.
