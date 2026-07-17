---
id: sandbox-validation
title: Sandbox validation
sidebar_label: Sandbox validation
---

# Sandbox validation

Use sandbox validation to prove that an owned provider submission can reach a
safe MCP endpoint, complete the validation checks, and produce developer-visible
evidence for MCP Nexus review. Local and sandbox runs are integration checks. They
do not approve production endpoints, classify tools, or grant customer runtime
access.

## Lower-environment flow

Follow this flow for local or sandbox validation:

1. Create or select provider membership for the provider you are testing. The
   developer account must have `provider_developer` plus active membership for
   that provider.
2. Draft the provider profile with provider-safe names, descriptions, support
   contacts, and environment notes. Do not paste credentials, tokens, private
   hostnames, raw auth metadata, or raw provider responses into profile fields.
3. Draft the MCP server and endpoint. Use a local or sandbox endpoint that
   serves fake or sandbox data, declares the expected transport, and keeps
   production customer data out of the validation path.
4. Run endpoint validation from the developer portal. Validation checks that
   MCP Nexus can reach the submitted endpoint, complete `initialize`, and
   receive predictable MCP responses within the validation timeout.
5. Run tool preview only when endpoint validation passes. Tool preview calls
   the validated endpoint to collect safe tool metadata for review; it remains
   advisory and does not publish or enable tools.
6. Submit the provider profile and MCP server submission to MCP Nexus review after
   the lower-environment evidence is clean and the metadata is safe to review.

Validation can prove that a specific lower-environment endpoint responds to the
expected MCP checks. It does not prove production readiness, provider OAuth
approval, final risk classification, default permission decisions, or runtime
enablement.

## Safe local example

This local no-auth example is valid only for local or sandbox validation:

```text
Provider: local_test
MCP server: echo
Environment: local
Endpoint: http://localhost:4500/mcp
Auth: none
Transport: streamable_http
```

Local no-auth endpoints are not acceptable production endpoints. Production
endpoints require reviewed auth configuration, environment-appropriate provider
data handling, and MCP Nexus approval before runtime use.

## Reading validation results

Developer-visible validation results are intentionally safe summaries. Use the
status, safe failure code, environment, submission ID, endpoint submission ID,
validation run ID, and timestamp to decide the next action.

Common outcomes:

- Reachability or timeout failures mean MCP Nexus could not complete the
  lower-environment endpoint check in time. Confirm the endpoint is running,
  reachable from the validation environment, and not doing long-running
  synchronous work during `initialize` or `tools/list`.
- Schema or protocol failures mean the endpoint responded, but the MCP response
  did not match the expected shape. Fix the local or sandbox MCP server before
  requesting tool preview.
- Tool preview failures mean endpoint validation passed, but discovered tool
  metadata could not be safely summarized. Review tool names, descriptions, and
  input schemas for unsupported shapes or unsafe content.

Do not work around validation by moving secrets, raw responses, private hosts,
or production customer examples into metadata fields. Fix the lower-environment
endpoint or submit safe review notes that describe the failure without exposing
private material.

## Safe support evidence

When asking MCP Nexus for support, share only evidence that is safe for provider
developers and MCP Nexus reviewers to handle:

- request ID.
- submission ID.
- endpoint submission ID.
- validation run ID.
- environment.
- safe failure code.
- timestamp.

Safe support evidence should be enough for MCP Nexus to find the relevant validation
or review records without receiving secrets, raw logs, or raw provider payloads
from the provider team.

## Unsafe evidence

Never share unsafe evidence in docs, tickets, screenshots, review comments,
metadata fields, logs, traces, or support messages:

- raw logs containing headers.
- tokens.
- cookies.
- auth codes.
- OTPs.
- passwords.
- API keys.
- client secrets.
- raw provider responses.
- raw auth metadata.

If a value can authenticate a request, identify a user session, reveal provider
infrastructure, expose customer data, or reproduce a private provider response,
keep it out of provider onboarding evidence.

## Audit and observability boundary

Validation and review flows create operational evidence inside MCP Nexus, but
provider onboarding docs should not require developers to access MCP Nexus audit logs
or export raw traces. Review decisions and registry promotions are
MCP Nexus-controlled and audit-eligible in the implementation paths that mutate those
states.

For debugging, use safe identifiers such as request ID, validation run ID,
submission ID, endpoint submission ID, environment, safe failure code, and
timestamp. Do not attach raw logs with headers, token-bearing traces, raw auth
metadata, raw provider responses, or production customer data.

## Generated API reference

Generated validation and tool preview pages are linked only where the
corresponding generated MDX file exists in this repository.

Endpoint validation:

- [`POST /developer/mcp-server-submissions/:submissionId/endpoints/:endpointSubmissionId/validation-runs`](/api-reference/generated/request-safe-mcp-endpoint-validation-for-a-developer-submission)
- [`GET /developer/mcp-server-submissions/:submissionId/validation-runs`](/api-reference/generated/list-safe-mcp-endpoint-validation-runs-for-a-developer-submission)

Tool preview after validation passes:

- [`POST /developer/mcp-server-submissions/:submissionId/endpoints/:endpointSubmissionId/tool-previews`](/api-reference/generated/request-a-safe-mcp-tools-list-preview-for-a-developer-submission)
- [`GET /developer/mcp-server-submissions/:submissionId/tool-previews`](/api-reference/generated/list-safe-mcp-tool-preview-runs-for-a-developer-submission)

MCP Nexus review evidence handoff:

- [`GET /admin/mcp-server-submissions/:submissionId/endpoint-validation-evidence`](/api-reference/generated/list-safe-mcp-endpoint-validation-evidence-for-admin-review)
- [`GET /admin/mcp-server-submissions/:submissionId/tool-preview-evidence`](/api-reference/generated/list-safe-mcp-tool-preview-evidence-for-admin-review)

Provider developers normally use the developer portal rather than calling
developer validation routes directly. Admin review evidence routes are linked
only to show where MCP Nexus review consumes sanitized validation evidence; provider
developers should not expect access to admin routes.
