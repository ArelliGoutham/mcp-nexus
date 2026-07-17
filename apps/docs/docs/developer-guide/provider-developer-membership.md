---
id: provider-developer-membership
title: Provider developer identity
sidebar_label: Provider developer identity
---

# Provider developer identity

Slice 35 introduces the `provider_developer` role and provider membership model
used by controlled external developer onboarding.

`provider_developer` is an identity role only. It lets a signed-in user enter
developer-onboarding checks, but it does not grant ownership of every provider.
MCP Nexus resolves provider ownership from the provider developer membership
table and denies access when the user has no active membership.

## Runtime boundary

- `end_user` cannot access developer onboarding APIs.
- `provider_developer` can read only the current developer session and owned
  provider memberships.
- `pine_admin` can create, update, and deactivate provider developer
  memberships.
- `pine_readonly_admin` and `pine_security_admin` can list memberships but
  cannot mutate them unless they also have `pine_admin`.
- Provider developers cannot create or activate their own memberships in Slice
  35.

## APIs

- `GET /developer/session` returns safe developer capabilities and active
  provider memberships for the signed-in developer.
- `GET /admin/provider-memberships` lists provider developer memberships for
  admin management.
- `POST /admin/provider-memberships` creates a membership after a fail-closed
  audit write.
- `PATCH /admin/provider-memberships/:membershipId` updates role or status after
  a fail-closed audit write.

Generated OpenAPI pages for these routes live under the API Reference section.

## Developer portal

Slice 36 adds the dedicated provider developer portal at:

```text
http://localhost:3000/developer
```

The portal uses `GET /developer/session` as its access gate. Authorized
provider developers can see active provider memberships, switch between owned
providers, review the onboarding checklist, and use safe account/logout
controls. Customer connector management remains under `/connectors`, and MCP Nexus
admin management remains under `/admin`.

Provider onboarding docs start with the
[Provider Onboarding overview](/developer-guide/provider-onboarding/overview).
Use the
[provider submission checklist](/developer-guide/provider-onboarding/submission-checklist)
before submitting provider profile, MCP server, endpoint, validation, or tool
metadata for MCP Nexus review.

## Provider profile submissions

Slice 37 adds provider company profile submissions for active provider
memberships. Provider developers can draft, edit, and submit profile metadata
for providers they own. MCP Nexus admins review the submission before controlled
registry fields are updated.

The provider profile submission lifecycle is:

1. `draft`: a provider developer has started profile metadata for an owned
   provider.
2. `submitted`: the developer has sent the profile to MCP Nexus for review.
3. `changes_requested`: a MCP Nexus admin returned safe review feedback.
4. `approved`: a MCP Nexus admin approved the submission and MCP Nexus updated
   controlled provider registry metadata.
5. `rejected`: a MCP Nexus admin rejected the submission.

Provider developers can edit only `draft` and `changes_requested` submissions.
They cannot approve, reject, publish, or directly mutate production registry
records.

Required profile fields:

- Provider membership and provider ID.
- Display name.
- Support email.

Optional metadata:

- Provider description.
- Support URL.
- Business website URL.
- Documentation URL.
- Category slug.
- Non-secret business metadata.

Provider submissions are metadata-only. Do not put provider tokens, refresh
tokens, auth codes, API keys, passwords, session cookies, endpoint credentials,
or OAuth client secrets into profile submissions. MCP server details, endpoint
auth metadata, endpoint secrets, validation jobs, and tool discovery preview are
handled by later Phase 4 slices.

## MCP server and endpoint submissions

Slice 38 adds MCP server and endpoint submissions for active provider
memberships. Provider developers can draft MCP server metadata and one or more
environment-scoped endpoint definitions for providers they own. MCP Nexus admins
review submitted drafts before MCP Nexus promotes the MCP server and endpoint
records into the internal registry.

The MCP server submission lifecycle uses the same state model as provider
profile submissions:

1. `draft`: a provider developer has started MCP server and endpoint metadata.
2. `submitted`: the developer has sent the MCP server draft to MCP Nexus for review.
3. `changes_requested`: a MCP Nexus admin returned safe review feedback.
4. `approved`: a MCP Nexus admin approved the submission and MCP Nexus promoted
   the server and endpoints into the registry.
5. `rejected`: a MCP Nexus admin rejected the submission.

Provider developers can edit only `draft` and `changes_requested` MCP server
submissions. They cannot publish MCP servers, activate production endpoints, run
tool discovery approval, or mutate registry records directly.

Required MCP server fields:

- Owned provider.
- MCP server slug.
- MCP server display name.
- Auth boundary: `provider` or `mcp_server`.
- At least one endpoint draft.

Required endpoint fields:

- Environment.
- Endpoint URL.
- Transport.
- Auth type.
- Endpoint status.

Endpoint URL and auth configuration references are accepted only as write-side
inputs. API reads and portal views expose safe host/path summaries and boolean
masking flags such as `hasAuthConfigRef`, `hasAuthMetadata`, and
`hasAuthSecret`. Do not put provider access tokens, refresh tokens,
authorization codes, API keys, passwords, session cookies, OAuth client
secrets, or raw auth metadata values into descriptions, review comments, docs,
screenshots, tickets, or logs.

Production no-auth endpoint submissions are rejected before persistence. OAuth
endpoints must reference an auth configuration that matches the selected auth
boundary, for example a provider-level auth config for provider-bound servers or
an MCP-server-level auth config for isolated MCP server auth.

## Submission APIs

Provider developers use:

- `GET /developer/provider-submissions`
- `POST /developer/provider-submissions`
- `PATCH /developer/provider-submissions/:submissionId`
- `POST /developer/provider-submissions/:submissionId/submit`
- `GET /developer/mcp-server-submissions`
- `POST /developer/mcp-server-submissions`
- `PATCH /developer/mcp-server-submissions/:submissionId`
- `POST /developer/mcp-server-submissions/:submissionId/submit`

MCP Nexus admins use:

- `GET /admin/provider-submissions`
- `POST /admin/provider-submissions/:submissionId/review`
- `GET /admin/mcp-server-submissions`
- `POST /admin/mcp-server-submissions/:submissionId/review`

Generated OpenAPI pages for these routes live under the API Reference section.

## Endpoint validation jobs

Slice 39 adds asynchronous MCP endpoint validation for owned MCP server
submissions. Provider developers can request validation for endpoint drafts
before MCP Nexus review, then inspect safe validation history in the developer
portal.

Provider developers use:

- `GET /developer/mcp-server-submissions/:submissionId/validation-runs`
- `POST /developer/mcp-server-submissions/:submissionId/endpoints/:endpointSubmissionId/validation-runs`

Validation jobs run through the configured validation queue. The queue payload
contains only the validation run ID and request ID; raw endpoint URLs, auth
configuration references, endpoint secrets, tokens, cookies, API keys, OAuth
authorization codes, headers, request bodies, and provider response bodies are
not placed on the queue.

Validation checks are intentionally narrow:

- Reachability confirms the endpoint can be contacted within the configured
  timeout.
- MCP `initialize` confirms the endpoint behaves like an MCP server.
- MCP `tools/list` confirms a safe tool count can be discovered when endpoint
  auth policy permits it.
- OAuth endpoints validate authorization challenge and resource metadata rather
  than attempting to store or replay provider credentials.

Validation results store only sanitized evidence: environment, transport, auth
type, safe host/path summary, status, safe failure code/message, check type,
check status, retryability, HTTP status where safe, duration, and timestamps.
They do not store raw upstream bodies, raw OAuth metadata, raw headers, auth
references, endpoint URLs, provider tokens, or provider secrets.

MCP Nexus admins see the same sanitized validation evidence during MCP server
submission review. Approval fails closed when endpoint validation is missing,
failed, blocked, or stale. A security-visible admin can approve with an explicit
validation override reason, but the override is audited and does not bypass the
masked evidence boundary.

## Tool discovery preview and advisory suggestions

Slice 40 lets provider developers request a safe MCP `tools/list` preview for
owned MCP endpoint submissions after endpoint validation has passed. The preview
is for review and metadata discussion only; it does not enable runtime tools,
change MCP Nexus permissions, or publish anything to customers.

Provider developers use:

- `GET /developer/mcp-server-submissions/:submissionId/tool-previews`
- `POST /developer/mcp-server-submissions/:submissionId/endpoints/:endpointSubmissionId/tool-previews`
- `PATCH /developer/tool-preview-items/:previewItemId/suggestion`

Preview requests require the signed-in user to have an active provider
developer membership for the submitted MCP server. Standard preview requests
also require a current passed validation run for the endpoint. Local lower
environments can allow preview without validation only when the configured
`TOOL_PREVIEW_ALLOW_WITHOUT_VALIDATION_IN_LOCAL=true` policy is enabled.

Preview persistence stores only sanitized evidence: tool native name, wire
name, display name, description, sanitized input/output schema shape, schema
fingerprint, masking status, safe warning codes, counts, timestamps, and
developer advisory suggestions. It must not store endpoint URLs, auth config
references, raw auth metadata, tokens, cookies, API keys, OAuth authorization
codes, passwords, raw headers, raw provider response bodies, rejected raw
schemas, or provider credentials.

Developer suggestions can include display name, description, category, risk
level, default permission, and notes within configured size limits. Suggestions
are advisory. MCP Nexus admins and security admins retain final status, risk,
visibility, default permission, and runtime exposure decisions. OAuth-backed
preview calls can return the safe failure `provider_auth_required_for_preview`
until a provider discovery credential model is configured.

## Review feedback from MCP Nexus

Slice 41 adds developer-visible review feedback for owned provider profile and
MCP server submissions. Provider developers can read the latest safe review
state in the developer portal and through:

- `GET /developer/reviews`
- `GET /developer/reviews/:resourceType/:resourceId`

Developer feedback is ownership-scoped. A provider developer can read feedback
only for submissions owned by one of their active provider memberships. The
server enforces ownership before returning any feedback; client-side provider
switching is not the authorization boundary.

MCP Nexus review feedback can include:

- the current review queue status.
- safe validation and tool-preview summaries.
- safe checklist gate status.
- developer-visible comments and change-request messages.
- safe reason codes useful for resubmission.

Internal review notes, security-only comments, endpoint URLs, auth config
references, auth metadata values, provider response bodies, raw rejected
schemas, tokens, cookies, OAuth authorization codes, passwords, API keys, and
OAuth client secrets are not returned in developer review APIs or rendered in
the developer portal.

When MCP Nexus requests changes, update only provider-owned metadata and resubmit the
draft through the provider or MCP server submission APIs. Do not paste provider
credentials, raw endpoint URLs with credentials, tokens, cookies, auth codes,
headers, provider response bodies, or raw validation captures into submission
text, review replies, screenshots, tickets, or docs.

## Local testing

The local Keycloak realm includes a deterministic provider developer user for
role-mapping tests. Membership ownership still requires an admin-created
membership record; do not treat the Keycloak role as provider ownership.

Use the local auth guide in the repository for exact local credentials and setup:

```text
docs/development/auth-local-testing.md
```

## Deferred work

Production provider discovery credentials, live third-party validation,
production allow-listing, managed observability routing, and final production
rollout evidence remain deployment/operator-owned work outside the local
developer onboarding implementation.
