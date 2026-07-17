---
id: mcp-endpoint-requirements
title: MCP endpoint requirements
sidebar_label: MCP endpoint requirements
---

# MCP endpoint requirements

MCP Nexus expects partner-hosted MCP servers. Provider teams host the MCP
server, own the endpoint implementation, and submit endpoint metadata for MCP Nexus
Connect validation and review. MCP Nexus validates the submitted endpoint
and, after approval, routes runtime MCP traffic to the partner-hosted server.

## Transport and validation contract

Declare the transport that the endpoint supports in the MCP server submission.
The endpoint must accept MCP JSON-RPC requests over the declared transport. For
`streamable_http`, the submitted endpoint must accept MCP JSON-RPC requests at
the submitted host and path.

Validation opens the declared transport and calls `initialize`. The
`initialize` response must complete within the validation timeout and return a
schema-valid MCP response. After initialization, validation calls `tools/list`.
`tools/list` must return stable, schema-valid tool metadata, including tool
names, descriptions, and input schemas that do not change unpredictably between
validation runs.

Avoid long-running synchronous validation work. Endpoint validation should not
trigger live production workflows, slow backfills, bulk discovery jobs, or
unbounded downstream calls. Cache or precompute safe tool metadata where
practical, and return a bounded safe error when a dependency is unavailable
instead of waiting indefinitely.

## Environment expectations

Local and sandbox endpoints must use fake or sandbox data. They can model the
shape of production tools, but they must not expose production customer data,
production credentials, private production hosts, or raw provider response
bodies.

Production endpoints require auth. Submit production endpoints with an auth
configuration that MCP Nexus can review and validate for the production
environment. MCP Nexus rejects production no-auth endpoints, even if a lower
environment endpoint was allowed to run without auth for local or sandbox
validation.

Keep environment endpoints separate. Do not reuse sandbox callback metadata,
sandbox credentials, or fake-data endpoints as production evidence.

## Safe write and read boundary

Endpoint URLs and auth references are write-side sensitive. Submit them only
through the provider onboarding write workflow or MCP Nexus admin review workflow.
Do not paste raw endpoint URLs, private hostnames, auth reference values,
headers, credentials, tokens, raw auth metadata, raw logs, traces, or provider
response bodies into docs, tickets, screenshots, review comments, or support
threads.

Read-side docs and portal views expose safe summaries only. Developer-visible
and admin-visible reads should use safe host and path summaries, masking
booleans, environment names, submission IDs, validation run IDs, and safe
failure codes. Fields such as `safeHostSummary` and `pathSummary` are safe
review aids; they are not substitutes for the write-side endpoint URL or auth
references.

## Safe sample

```json
{
  "environment": "sandbox",
  "transport": "streamable_http",
  "authType": "oauth2",
  "safeHostSummary": "sandbox.provider.example",
  "pathSummary": "/mcp"
}
```

## Generated API reference

Start with the [MCP endpoint notes](/api-reference/mcp-endpoint) for the
runtime HTTP boundary.

Generated endpoint and MCP server submission pages are linked only where the
corresponding generated MDX file exists in this repository.

- [`POST /developer/mcp-server-submissions`](/api-reference/generated/create-an-mcp-server-submission-draft)
- [`PATCH /developer/mcp-server-submissions/:submissionId`](/api-reference/generated/update-a-developer-owned-mcp-server-submission-draft)
- [`POST /developer/mcp-server-submissions/:submissionId/submit`](/api-reference/generated/submit-a-developer-owned-mcp-server-submission-for-mcp-nexus-review)
- [`POST /developer/mcp-server-submissions/:submissionId/endpoints/:endpointSubmissionId/validation-runs`](/api-reference/generated/request-safe-mcp-endpoint-validation-for-a-developer-submission)
- [`GET /developer/mcp-server-submissions/:submissionId/validation-runs`](/api-reference/generated/list-safe-mcp-endpoint-validation-runs-for-a-developer-submission)
- [`POST /developer/mcp-server-submissions/:submissionId/endpoints/:endpointSubmissionId/tool-previews`](/api-reference/generated/request-a-safe-mcp-tools-list-preview-for-a-developer-submission)

For local and lower-environment testing guidance, see
[sandbox validation](/developer-guide/provider-onboarding/sandbox-validation).
