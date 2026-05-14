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

Submission forms, endpoint validation jobs, tool discovery preview, and review
workflow are intentionally deferred to later Phase 4 slices.

## Local testing

The local Keycloak realm includes a deterministic provider developer user for
role-mapping tests. Membership ownership still requires an admin-created
membership record; do not treat the Keycloak role as provider ownership.

Use the local auth guide in the repository for exact local credentials and setup:

```text
docs/development/auth-local-testing.md
```

## Deferred work

Provider submission forms, validation jobs, tool discovery preview, and provider
self-service workflows are intentionally deferred to later Phase 4 slices.
