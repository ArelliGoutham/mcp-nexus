---
id: submission-checklist
title: Provider submission checklist
sidebar_label: Submission checklist
---

# Provider submission checklist

Use this checklist before sending provider profile, MCP server, endpoint,
validation, or tool metadata submissions to MCP Nexus review. Every item is a
provider developer responsibility for an owned provider.

## Identity and provider membership

- [ ] I signed in with the developer account that has the `provider_developer`
  role.
- [ ] I confirmed the provider I am preparing has an active provider developer
  membership for my account.
- [ ] I selected the correct owned provider before creating or updating profile,
  MCP server, endpoint, validation, or tool preview submissions.
- [ ] I kept customer connector management, MCP Nexus admin review, and security
  review tasks out of the provider developer workflow.

## Provider profile readiness

- [ ] I confirmed the provider display name is accurate, provider-safe, and
  ready for MCP Nexus review.
- [ ] I confirmed the provider profile uses a monitored support email.
- [ ] I checked support, website, documentation, category, and description
  fields for non-secret business metadata only.
- [ ] I removed private infrastructure details, customer examples, raw provider
  responses, and credential material from profile text fields.

## MCP server readiness

- [ ] I created the MCP server submission for the correct owned provider.
- [ ] I confirmed the MCP server slug and display name match the integration
  MCP Nexus should review.
- [ ] I selected the auth boundary that matches the integration design:
  `provider` for shared provider auth or `mcp_server` for isolated MCP server
  auth.
- [ ] I confirmed the MCP server draft includes at least one endpoint draft
  before submitting it for review.

## Endpoint readiness

- [ ] I confirmed each endpoint uses the correct environment, transport, URL,
  auth type, and endpoint status.
- [ ] I confirmed local no-auth endpoints are used only for local or sandbox
  validation.
- [ ] I confirmed production endpoints use an approved auth type and reviewed
  auth configuration.
- [ ] I checked that endpoint descriptions and review notes use safe host/path
  summaries rather than raw private endpoint details.

## OAuth readiness

- [ ] I confirmed OAuth-backed endpoints reference the correct auth
  configuration for the selected provider or MCP server auth boundary.
- [ ] I confirmed redirect, authorization, token, and resource metadata behavior
  has been tested in a lower environment before review.
- [ ] I documented provider OAuth requirements with safe environment names and
  review notes instead of credential values.
- [ ] I avoided submitting provider OAuth tokens, authorization codes, callback
  state, client secrets, session identifiers, or raw auth metadata.

## Tool metadata readiness

- [ ] I ran tool preview only after endpoint validation passed, unless a local
  policy explicitly allows preview without validation.
- [ ] I reviewed discovered tool names, descriptions, input schema summaries,
  and output schema summaries for safe reviewer visibility.
- [ ] I marked any developer suggestions for category, risk, default
  permission, or display text as advisory.
- [ ] I removed credentials, private URLs, customer data, and raw provider
  payloads from tool descriptions, schema examples, and review notes.

## Validation readiness

- [ ] I ran validation against a local or sandbox endpoint that serves fake or
  sandbox data.
- [ ] I confirmed validation reached the endpoint, completed MCP `initialize`,
  and produced safe validation evidence.
- [ ] I fixed failed, blocked, missing, or stale validation runs before asking
  MCP Nexus to review the endpoint.
- [ ] I used safe support evidence such as request ID, submission ID, endpoint
  submission ID, validation run ID, environment, safe failure code, and
  timestamp when asking for help.

## Review readiness

- [ ] I submitted only `draft` or `changes_requested` provider profile and MCP
  server submissions that I am allowed to edit.
- [ ] I checked MCP Nexus review feedback and updated only provider-owned metadata
  fields before resubmitting.
- [ ] I confirmed my submission does not ask MCP Nexus to bypass production
  approval, final tool classification, default permission review, or security
  review.
- [ ] I linked reviewers to sanitized validation and tool preview evidence
  instead of external raw logs or token-bearing traces.

## Secret-handling confirmation

- [ ] I removed tokens, cookies, API keys, client secrets, passwords, session
  identifiers, authorization codes, OTPs, callback state, endpoint credentials,
  and raw auth metadata from all submitted text fields.
- [ ] I removed raw provider responses, raw headers, production customer data,
  and private infrastructure details from docs, screenshots, tickets, metadata
  fields, and review comments.
- [ ] I confirmed every support or review handoff uses safe identifiers and
  sanitized failure codes rather than values that can authenticate requests,
  identify user sessions, or reproduce private provider data.

## Related guidance

- [Provider Onboarding overview](/developer-guide/provider-onboarding/overview)
  explains the provider developer and MCP Nexus review boundary.
- [Sandbox validation](/developer-guide/provider-onboarding/sandbox-validation)
  explains safe lower-environment validation evidence.
- [Tool metadata and risk](/developer-guide/provider-onboarding/tool-metadata-risk)
  explains advisory tool suggestions and final MCP Nexus decisions.
