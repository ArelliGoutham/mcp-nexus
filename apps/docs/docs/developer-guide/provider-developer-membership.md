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
Pine Connect resolves provider ownership from the provider developer membership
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
controls. Customer connector management remains under `/connectors`, and Pine
admin management remains under `/admin`.

## Provider profile submissions

Slice 37 adds provider company profile submissions for active provider
memberships. Provider developers can draft, edit, and submit profile metadata
for providers they own. Pine admins review the submission before controlled
registry fields are updated.

The provider profile submission lifecycle is:

1. `draft`: a provider developer has started profile metadata for an owned
   provider.
2. `submitted`: the developer has sent the profile to Pine for review.
3. `changes_requested`: a Pine admin returned safe review feedback.
4. `approved`: a Pine admin approved the submission and Pine Connect updated
   controlled provider registry metadata.
5. `rejected`: a Pine admin rejected the submission.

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

## Submission APIs

Provider developers use:

- `GET /developer/provider-submissions`
- `POST /developer/provider-submissions`
- `PATCH /developer/provider-submissions/:submissionId`
- `POST /developer/provider-submissions/:submissionId/submit`

Pine admins use:

- `GET /admin/provider-submissions`
- `POST /admin/provider-submissions/:submissionId/review`

Generated OpenAPI pages for these routes live under the API Reference section.

## Local testing

The local Keycloak realm includes a deterministic provider developer user for
role-mapping tests. Membership ownership still requires an admin-created
membership record; do not treat the Keycloak role as provider ownership.

Use the local auth guide in the repository for exact local credentials and setup:

```text
docs/development/auth-local-testing.md
```

## Deferred work

MCP server submission forms, endpoint validation jobs, tool discovery preview,
and full provider self-service workflows are intentionally deferred to later
Phase 4 slices.
