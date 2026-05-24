# MCP Nexus Phase 14 AI Client Connector Distribution Readiness

**Status:** Planned  
**Date:** 2026-05-24  
**Product:** MCP Nexus  
**Phase:** Phase 14 - AI Client Connector Distribution Readiness

## Product Goal

Phase 14 prepares MCP Nexus to be distributed as a connector or app in ChatGPT, Claude, and portable
remote MCP clients without claiming live public validation before operator-owned public URL,
DNS/TLS, app-review, and client-side validation evidence exists.

The phase turns the work from Phase 8, Phase 9, and Phase 10 into a concrete distribution package:
profile-specific readiness checks, connector metadata bundles, AI-client setup guides, blocked
manual validation gates, and sanitized evidence that an operator can use when moving from local
readiness to private workspace testing and later public review.

## Product Boundary

In scope:

- ChatGPT/OpenAI Apps SDK readiness package for private, workspace, and later public-review flows.
- Claude remote MCP connector readiness package for local, private, and managed client setup.
- Portable remote MCP connector conformance checklist.
- Connector/app metadata bundles for name, description, icons, privacy, terms, support, OAuth
  endpoints, MCP resource URL, scopes, and evidence links.
- Operator-owned setup and validation runbooks.
- Automated source-level smoke evidence that validates profile completeness, metadata shape,
  no-secrets policy, OAuth/MCP endpoint documentation, and blocked manual evidence groups.
- Explicit separation between automated readiness and live AI-client validation.

Out of scope:

- Actual public app submission to OpenAI, Anthropic, Claude, ChatGPT, or any marketplace.
- Hosting or provisioning public DNS/TLS/production infrastructure.
- Claiming a live ChatGPT or Claude connector validation has passed.
- Provider-owned embedded UI apps.
- Payment, checkout, x402, settlement, or revenue-share execution.
- Replacing Keycloak, collecting credentials, or bypassing MCP Nexus OAuth and gateway controls.

## Relationship To Previous Phases

Phase 8 made MCP Nexus deployable by contract. Phase 9 added AI-client profile vocabulary and SDK
foundation. Phase 10 added automated local validation for the live-AI-client boundary. Phase 14
packages those capabilities into distribution readiness artifacts that an operator can use for
private ChatGPT/Claude setup and later public review.

Phase 14 does not repeat SDK publication readiness from Phase 11 and Phase 12, and it does not
continue the Playground work from Phase 13.

## Distribution Targets

Phase 14 uses explicit target profiles:

- `chatgpt_private_connector`: private ChatGPT/OpenAI Apps SDK setup for controlled testing.
- `chatgpt_workspace_connector`: workspace-level ChatGPT distribution readiness.
- `chatgpt_public_review`: public review package readiness, blocked until live private/workspace
  evidence exists.
- `claude_remote_mcp`: Claude remote MCP connector readiness.
- `claude_desktop_mcp_remote`: Claude Desktop or `mcp-remote` setup readiness.
- `generic_remote_mcp`: portable remote MCP client compatibility.

Profile statuses:

- `not_started`: no readiness package exists.
- `source_ready`: source docs, metadata, and local checks exist.
- `operator_blocked`: operator-owned public URL, DNS/TLS, client UI, or production validation is
  required.
- `manual_validation_passed`: sanitized operator evidence proves the live client validation passed.
- `public_submission_blocked`: public review cannot proceed yet.
- `public_submission_ready`: public review evidence is complete and approved for operator action.

## Required Connector Metadata

Every profile must describe, without sensitive values:

- Product/app name and display label.
- Short and long description.
- Support contact.
- Privacy policy URL.
- Terms of service URL.
- Public MCP resource URL.
- OAuth authorization URL.
- OAuth token URL.
- Dynamic client registration support, when applicable.
- Requested scopes.
- Tool discovery behavior.
- Permission review and high-risk confirmation behavior.
- Data handling and retention summary.
- Audit and observability summary.
- Security review summary.
- Manual validation evidence requirements.

Environment-specific values must come from configuration or operator evidence. Readiness docs may
use placeholders, but they must not hardcode production hostnames, credentials, tokens, callback
query parameters, provider payloads, raw prompts, or raw MCP tool arguments.

## Product Stories

### Prepare A ChatGPT Connector Readiness Package

As an operator, I need a ChatGPT connector readiness package so I can move from MCP Nexus local
readiness to private or workspace ChatGPT testing without rediscovering metadata, security, or
validation requirements.

Acceptance criteria:

- The package explains private, workspace, and public-review boundaries.
- The package identifies all metadata fields needed before ChatGPT testing.
- The package keeps public submission blocked until live private/workspace evidence exists.
- Automated checks prove the readiness package is complete and contains no sensitive values.

### Prepare A Claude Remote MCP Readiness Package

As an operator, I need a Claude remote MCP readiness package so I can validate MCP Nexus with Claude
or Claude Desktop style clients using safe setup instructions.

Acceptance criteria:

- The package documents remote MCP endpoint, OAuth, scopes, and expected client flow.
- Claude Desktop or `mcp-remote` setup remains a private validation path, not public proof.
- Automated checks prove setup docs do not include tokens, OAuth callback query parameters, or
  cookies.

### Provide A Portable Remote MCP Conformance Package

As a release owner, I need a client-agnostic MCP package so MCP Nexus remains portable beyond one AI
client vendor.

Acceptance criteria:

- The package checks protected-resource metadata, authorization-server metadata, OAuth challenge,
  PKCE, dynamic client registration expectations, `initialize`, `tools/list`, and `tools/call`.
- It defines denied-path expectations for missing auth, missing permissions, disabled connector,
  rate limit, kill switch, reconnect required, and high-risk confirmation required.

### Keep Manual Validation Honest

As a security reviewer, I need manual validation to stay blocked until operator-owned evidence
exists, so the product does not claim unsupported ChatGPT or Claude readiness.

Acceptance criteria:

- Smoke reports default live client validation to blocked.
- Evidence templates identify required screenshots/log summaries without asking for sensitive
  values.
- Release notes state exactly which readiness is automated and which remains operator-owned.

## Completion Criteria

Phase 14 can be called locally complete when:

- Product, design, and implementation roadmap docs are complete.
- ChatGPT connector readiness docs and metadata bundle checks exist.
- Claude remote MCP readiness docs and metadata bundle checks exist.
- Portable remote MCP conformance docs and checks exist.
- Operator handoff docs and evidence templates exist.
- The release-gate smoke report passes locally.
- Live ChatGPT, Claude, production DNS/TLS, app-review, and public submission evidence remain
  blocked unless an operator supplies sanitized evidence.

## Reference Context

- OpenAI Apps SDK: https://developers.openai.com/apps-sdk
- OpenAI MCP Apps in ChatGPT: https://developers.openai.com/apps-sdk/mcp-apps-in-chatgpt
- OpenAI Apps SDK MCP server concept: https://developers.openai.com/apps-sdk/concepts/mcp-server
- OpenAI Apps SDK security and privacy: https://developers.openai.com/apps-sdk/guides/security-privacy
- Anthropic MCP connector: https://docs.anthropic.com/en/docs/agents-and-tools/mcp-connector
- Claude Code MCP docs: https://docs.anthropic.com/en/docs/claude-code/mcp
- MCP Apps overview: https://modelcontextprotocol.io/extensions/apps/overview
