# Slice 42 Provider Documentation And Sandbox Guide Design

**Status:** Draft for review  
**Date:** 2026-05-15  
**Phase:** Phase 4 External Developer Onboarding  
**Related roadmap:** `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`

## Context

Slices 35-41 establish the external provider developer boundary: developer identity, provider memberships, developer portal shell, provider profile submissions, MCP server and endpoint submissions, validation jobs, tool discovery preview, and MCP Nexus-controlled review approval. The remaining gap before Phase 4 release evidence is developer-facing documentation that lets provider teams integrate without ad hoc MCP Nexus guidance.

Slice 42 creates the provider onboarding documentation and sandbox guidance. It must explain what a provider developer can do, what MCP Nexus still controls, how to shape MCP endpoints for validation, how OAuth expectations work, how tool metadata is reviewed, and how developers can run local or lower-environment validation without exposing secrets.

## Goals

- Add a dedicated Docusaurus provider onboarding guide.
- Document the controlled provider submission lifecycle from membership through MCP Nexus approval.
- Document MCP endpoint transport, health, timeout, auth, and metadata requirements.
- Document OAuth callback, resource metadata, and auth-boundary expectations.
- Document tool metadata, risk classification, advisory suggestions, and final MCP Nexus review ownership.
- Add a sandbox and local MCP validation guide with safe examples.
- Add a provider submission checklist that developers can follow before review.
- Link onboarding pages to generated API reference pages where relevant.
- Ensure docs do not include real credentials, tokens, callback state, provider secrets, raw auth metadata, real OTPs, real API keys, or real user data.

## Non-Goals

- No runtime API changes.
- No Docusaurus plugin migration.
- No generated OpenAPI schema changes.
- No provider SDK.
- No public marketplace docs.
- No billing, settlement, or commercial provider docs.
- No production deployment guide beyond environment and security boundaries relevant to provider onboarding.
- No real third-party provider secrets, access tokens, refresh tokens, auth codes, cookies, passwords, OTPs, client secrets, API keys, or raw provider response bodies.

## Audience

Primary audience:

- External provider developers building partner-hosted MCP servers.
- MCP Nexus operator or solutions engineer helping a provider validate an integration.

Secondary audience:

- MCP Nexus admins and security admins reviewing provider-submitted MCP integrations.
- Internal engineers extending the developer onboarding workflow.

## Documentation Information Architecture

Add a new Docusaurus category under `Developer Guide` named `Provider Onboarding`.

Proposed pages:

- `apps/docs/docs/developer-guide/provider-onboarding/overview.md`
- `apps/docs/docs/developer-guide/provider-onboarding/submission-lifecycle.md`
- `apps/docs/docs/developer-guide/provider-onboarding/mcp-endpoint-requirements.md`
- `apps/docs/docs/developer-guide/provider-onboarding/oauth-requirements.md`
- `apps/docs/docs/developer-guide/provider-onboarding/tool-metadata-risk.md`
- `apps/docs/docs/developer-guide/provider-onboarding/sandbox-validation.md`
- `apps/docs/docs/developer-guide/provider-onboarding/submission-checklist.md`

Update:

- `apps/docs/sidebars.ts`
- `apps/docs/docs/developer-guide/provider-developer-membership.md`
- `apps/docs/docs/validation/overview.md`
- `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
- `docs/product/2026-05-05-mcp-nexus-phase-tracker.md`

## Provider Onboarding Overview

The overview page must explain:

- MCP Nexus is a controlled registry and gateway, not a public marketplace in Phase 4.
- Provider developers need the `provider_developer` role plus active membership to an owned provider.
- Provider developers can draft and submit metadata, run validation, preview tools, and read safe review feedback.
- Provider developers cannot self-approve, enable production endpoints, enable tools for customers, view internal reviewer notes, or access MCP Nexus admin dashboards.
- MCP Nexus admins and security admins retain production approval and final tool classification.

## Submission Lifecycle Guide

The submission lifecycle page must document:

- Provider profile submission states:
  - `draft`
  - `submitted`
  - `changes_requested`
  - `approved`
  - `rejected`
- MCP server submission states use the same lifecycle.
- Developers can edit only `draft` and `changes_requested`.
- MCP Nexus admin approval promotes controlled registry records.
- Production-sensitive approval gates may require security-visible admin capability.
- Review feedback returned to developers is safe and may omit internal notes.

The page must link to generated API reference pages for:

- `GET /developer/session`
- `GET /developer/provider-submissions`
- `POST /developer/provider-submissions`
- `PATCH /developer/provider-submissions/:submissionId`
- `POST /developer/provider-submissions/:submissionId/submit`
- `GET /developer/mcp-server-submissions`
- `POST /developer/mcp-server-submissions`
- `PATCH /developer/mcp-server-submissions/:submissionId`
- `POST /developer/mcp-server-submissions/:submissionId/submit`

## MCP Endpoint Requirements

The endpoint requirements page must document:

- MCP Nexus expects partner-hosted MCP servers.
- Endpoints must support the configured transport declared in the submission.
- Streamable HTTP MCP endpoints must accept MCP JSON-RPC requests at the submitted endpoint.
- Endpoints must respond predictably to `initialize` and `tools/list` validation checks.
- Endpoints must respect timeouts and avoid long-running synchronous responses.
- Lower environments should use sandbox-safe hosts and data.
- Production no-auth endpoints are rejected.
- Reads and portal views expose only safe endpoint summaries; endpoint URLs and auth references are write-side sensitive data.

The page must include safe sample endpoint metadata with fake domains such as:

```json
{
  "environment": "sandbox",
  "transport": "streamable_http",
  "authType": "oauth2",
  "safeHostSummary": "sandbox.provider.example",
  "pathSummary": "/mcp"
}
```

The page must not include real hostnames for private provider systems unless those are already public documentation examples.

## OAuth Requirements

The OAuth page must document:

- Provider OAuth is distinct from MCP Nexus OAuth.
- MCP Nexus authenticates the AI client to MCP Nexus first.
- Provider OAuth is used only when MCP Nexus needs provider-granted access for a user/provider connection.
- OAuth endpoints should present protected resource metadata and authorization server metadata where applicable.
- Callback URLs must be registered per environment and should not be copied between production and sandbox without provider approval.
- Authorization codes, refresh tokens, access tokens, cookies, client secrets, and raw auth metadata must never be pasted into docs, tickets, logs, screenshots, review comments, or metadata fields.
- Provider-level auth boundary means one provider auth configuration can be shared across MCP servers where the provider policy allows it.
- MCP-server-level auth boundary means auth is isolated to one MCP server.

The page must use only fake callback examples:

```text
https://mcp-nexus.example.test/provider/oauth/callback
https://sandbox.mcp-nexus.example.test/provider/oauth/callback
```

## Tool Metadata And Risk Classification

The tool metadata page must document:

- Tool preview is advisory.
- MCP Nexus discovers tool names, descriptions, schemas, and safe counts through validation/preview flows.
- Provider developers can suggest categories, risk notes, and visibility rationale.
- MCP Nexus admins retain final classification and default permission decisions.
- High-risk and restricted tools require extra controls from Phase 3.
- Tool descriptions should be concrete, user-safe, and should not include credentials, private URLs, proprietary request examples, or raw customer data.
- Input schemas should avoid broad untyped payloads where possible.
- Payment, checkout, order placement, irreversible actions, account changes, external message sending, and sensitive data access are high-risk candidates.

## Sandbox And Validation Guide

The sandbox page must document:

- Recommended local and lower-environment testing flow.
- How to use a local mock MCP endpoint without auth for lower-environment validation only.
- How to run validation from the developer portal.
- What validation checks do and do not prove.
- How to interpret safe validation errors.
- What evidence is safe to share.
- What evidence is never safe to share.

Safe local example:

```text
Provider: local_test
MCP server: echo
Environment: local
Endpoint: http://localhost:4500/mcp
Auth: none
Transport: streamable_http
```

The page must clearly state that no-auth local endpoints are not valid production endpoints.

## Submission Checklist

The checklist page must group readiness checks:

- Identity and membership.
- Provider profile metadata.
- MCP server metadata.
- Endpoint metadata.
- OAuth and callback readiness.
- Tool metadata and risk notes.
- Validation evidence.
- Review readiness.
- Secret-handling confirmation.

Each item must be phrased as a concrete developer action. It must not require direct database access or internal MCP Nexus admin tools.

## Security And Masking

All pages must follow these rules:

- Use fake domains, fake IDs, and fake examples.
- Do not show bearer tokens, refresh tokens, provider tokens, auth codes, OTPs, passwords, API keys, cookies, OAuth client secrets, session IDs, or real callback state values.
- Do not show raw provider response bodies.
- Do not instruct developers to paste secrets into metadata, comments, tickets, screenshots, or docs.
- Do not suggest bypassing MCP Nexus admin/security review.
- Explicitly state that production no-auth endpoints are rejected.
- Explicitly state that developer suggestions do not enable tools or publish registry changes.

## Audit And Observability Requirements

This slice is documentation-only. It does not add new audit events, logs, metrics, traces, queue jobs, or runtime paths.

The docs must still explain operational evidence boundaries:

- Validation evidence is sanitized.
- Review events are audit-eligible in the implementation slices that mutate review state.
- Provider documentation must not instruct operators to export raw logs or token-bearing traces.
- Providers should report safe request IDs, environment names, submission IDs, validation run IDs, and safe failure codes when asking for support.

## Acceptance Criteria

- Docusaurus has a clear provider onboarding section.
- The new docs link to generated API reference pages for developer-facing submission, validation, and tool preview APIs where generated pages exist.
- The docs explain the developer/admin/security ownership boundary.
- The docs explain MCP endpoint requirements, OAuth requirements, tool metadata/risk guidance, sandbox validation, and submission checklist.
- The docs avoid real credentials, tokens, auth codes, callback state, cookies, OTPs, provider secrets, raw auth metadata, raw provider response bodies, and real user data.
- `pnpm --filter @mcp-nexus/docs build` passes.
- Secret and placeholder scans over the new docs pass.
- Phase 4 roadmap and phase tracker are updated with Slice 42 status and residual boundary.

## Residual Boundary

Slice 42 does not produce release-gate evidence. Slice 43 owns repeatable Phase 4 release evidence, smoke commands, and sanitized proof that developer onboarding can be released safely.
