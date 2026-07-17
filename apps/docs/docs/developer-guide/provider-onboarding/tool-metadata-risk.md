---
id: tool-metadata-risk
title: Tool metadata and risk
sidebar_label: Tool metadata and risk
---

# Tool metadata and risk

Tool preview is advisory. It helps provider developers and MCP Nexus reviewers see
the tools that a submitted MCP endpoint exposes, but it does not classify,
publish, enable, or grant access to those tools.

MCP Nexus discovers tool names, descriptions, input schemas, output schema
shapes, masking status, warning codes, and safe counts through validation and
tool preview flows. Preview data is review evidence. It is not a registry
write, a customer permission grant, or proof that a tool is safe for runtime
use.

## Developer suggestions

Provider developers can improve the review packet by suggesting:

- category.
- risk notes.
- visibility rationale.
- schema clarification.

Suggestions should explain what the tool does, what user action it represents,
what data it reads or changes, and whether the schema has constraints that are
not obvious from the discovered shape. Keep the notes concrete and short enough
for MCP Nexus reviewers to compare against the actual MCP tool behavior.

Developer suggestions are advisory only. Do not describe a suggestion as
approved, enabled, customer-visible, production-ready, or safe by default.

## MCP Nexus review ownership

MCP Nexus owns final:

- category assignment.
- risk level.
- default permission.
- high-risk/restricted classification.
- runtime enablement.

MCP Nexus admins and security admins can accept, revise, or reject developer
suggestions during review. Final decisions can account for Phase 3 controls,
provider risk review, endpoint validation, security policy, production
readiness, and customer permission boundaries. Provider developers cannot enable
tools for users, set final default permissions, bypass high-risk confirmation,
or publish reviewed metadata directly to the runtime registry.

Final review decisions that classify tools, change default permission, or
enable runtime exposure are MCP Nexus-controlled and audit-eligible in the
implementation paths that perform those decisions. Provider developers do not
need audit log access to submit useful metadata suggestions.

## High-risk candidates

Treat a tool as a high-risk or restricted candidate when it can create external
effects, change account state, or expose sensitive information. Examples
include:

- checkout or payment.
- order placement.
- irreversible cancellation.
- user account changes.
- sensitive data access.
- external message sending.

These examples are not exhaustive. A tool can also need stricter review when it
can transfer funds, disclose private records, modify entitlements, send data to
third parties, or perform an action that a user cannot easily undo.

## Metadata quality expectations

Good tool metadata helps MCP Nexus reviewers understand the user-visible action and
apply the right permission boundary.

Use clear descriptions:

- Describe the real user outcome, not only the internal endpoint or function
  name.
- Identify whether the tool reads data, writes data, sends data externally, or
  starts a workflow that another system completes.
- State important limits, such as sandbox-only behavior, read-only behavior, or
  confirmation requirements.

Use narrow input schemas:

- Prefer typed fields with clear names over broad untyped payloads.
- Mark required fields accurately.
- Use enums, minimums, maximums, and bounded string descriptions where they
  reflect real provider behavior.
- Avoid catch-all objects unless the provider endpoint genuinely requires them
  and the risk notes explain why.

Keep metadata safe:

- Do not put credentials in tool names, descriptions, schemas, examples,
  developer notes, screenshots, tickets, docs, or review comments.
- Do not put private URLs, private hostnames, endpoint paths with internal
  identifiers, auth reference values, headers, or raw auth metadata in tool
  metadata.
- Do not include raw customer data in examples, descriptions, request samples,
  response samples, schema examples, screenshots, tickets, docs, or review
  comments.
- Do not include provider tokens, refresh tokens, authorization codes, cookies,
  passwords, OTPs, API keys, OAuth client secrets, callback state values,
  session identifiers, raw provider response bodies, or rejected raw schemas.

Use safe placeholders such as `provider.example`, `customer_example_id`, and
`order_example_id` when an example needs a shape. If a value could authenticate
a request, identify a private system, disclose a real customer, or reveal raw
provider behavior, keep it out of metadata.

## Generated API reference

Generated tool preview pages are linked only where the corresponding generated
MDX file exists in this repository.

Developer tool preview and advisory suggestions:

- [`POST /developer/mcp-server-submissions/:submissionId/endpoints/:endpointSubmissionId/tool-previews`](/api-reference/generated/request-a-safe-mcp-tools-list-preview-for-a-developer-submission)
- [`GET /developer/mcp-server-submissions/:submissionId/tool-previews`](/api-reference/generated/list-safe-mcp-tool-preview-runs-for-a-developer-submission)
- [`PATCH /developer/tool-preview-items/:previewItemId/suggestion`](/api-reference/generated/update-advisory-metadata-for-a-developer-owned-mcp-tool-preview-item)

MCP Nexus admin review handoff:

- [`GET /admin/mcp-server-submissions/:submissionId/tool-previews`](/api-reference/generated/list-safe-mcp-tool-preview-evidence-for-admin-review)
- [`POST /admin/tool-preview-runs/:previewRunId/import`](/api-reference/generated/import-safe-mcp-tool-preview-evidence-into-admin-tool-review)
