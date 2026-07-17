# Slice 50 Design: Organization Marketplace Controls And Policy Templates

**Status:** Draft for implementation  
**Date:** 2026-05-16  
**Phase:** Phase 5 - Marketplace And Commercialization Readiness

## Context

MCP Nexus now has approved marketplace listings, user marketplace discovery, provider analytics, and verification badges. Marketplace discovery already exposes safe availability reasons such as `organization_policy_blocked`, but there is no persisted organization policy model yet.

Slice 50 turns organization marketplace policy from a placeholder into a server-enforced product boundary. Organization controls must affect both discovery and runtime MCP tool exposure. UI filters are only presentation; the API and MCP runtime must fail closed when policy blocks a category, provider, MCP server, or risk class.

All implementation must follow `docs/engineering/agent-development-process.md` and Phase 5's required `superpowers:subagent-driven-development` workflow.

## Goals

- Persist organization marketplace policy and organization membership state.
- Provide code-owned reusable policy templates for category, provider, MCP server, and risk-class controls.
- Add organization admin read/write APIs for policy inspection and template application.
- Enforce policy in marketplace search/detail APIs.
- Enforce policy in runtime MCP external tool listing and tool calls.
- Show policy state in customer and admin UI.
- Audit all policy mutation and deny decisions with safe metadata.

## Non-Goals

Slice 50 does not add:

- multi-tenant billing or commercial accounts;
- custom policy scripting;
- policy inheritance across nested organizations;
- public organization self-signup;
- payment execution;
- provider-owned override rules;
- client-side-only marketplace filters;
- per-user exceptions beyond organization membership.

## Actors And Authorization

### End User

`end_user` can browse and use only marketplace entries and runtime tools allowed by their organization policy.

End users cannot read or mutate policy templates or policy records. Denied listings should look safely unavailable or not found and must not reveal sensitive internal policy metadata.

### Organization Admin

`organization_admin` can read and update policy only for organizations where they have an active admin membership.

Organization admins can:

- read current policy;
- list code-owned templates;
- apply a template;
- update allow/block rules for categories, providers, MCP servers, and risk classes.

Organization admins cannot:

- mutate MCP Nexus registry objects;
- bypass MCP Nexus admin/security review;
- mutate policy for another organization;
- access provider secrets, endpoint URLs, auth refs, or raw runtime payloads.

### MCP Nexus Admin And Security Admin

`pine_admin` and `pine_security_admin` can read organization policy for support and review. Mutations should remain organization-scoped and audited. MCP Nexus admins may seed local/demo policy but should not silently override organization-owned policy without audit.

### Readonly Admin

`pine_readonly_admin` can read policy state but cannot mutate.

## Role Model

Add a first-class role:

- `organization_admin`

Keycloak local realm fixtures must include a local organization admin user. The local organization admin user must still have an organization membership row before policy mutation is allowed.

## Organization Model

Slice 50 introduces minimal organization persistence:

- `pine_organizations`
- `pine_organization_memberships`
- `organization_marketplace_policies`

Organizations are not billing accounts. They are a policy owner boundary for marketplace and runtime tool exposure.

### Organization

Fields:

- `id`;
- `slug`;
- `display_name`;
- `status`: `active` or `disabled`;
- timestamps.

### Organization Membership

Fields:

- `id`;
- `organization_id`;
- `user_id`;
- `role`: `member` or `admin`;
- `status`: `active` or `inactive`;
- timestamps.

Memberships are server-side. A role claim alone must not grant access to an organization policy.

### Organization Marketplace Policy

Fields:

- `id`;
- `organization_id`;
- `environment`;
- `status`: `active` or `inactive`;
- `template_key`, nullable;
- `default_listing_availability`: `allow` or `block`;
- allowed and blocked category slugs;
- allowed and blocked provider slugs;
- allowed and blocked MCP server refs;
- allowed and blocked risk classes;
- safe summary;
- created/updated actor IDs;
- timestamps.

Only one active policy should exist per organization and environment.

## Policy Evaluation

Policy evaluation returns a safe decision:

```ts
type OrganizationMarketplacePolicyDecision =
  | { allowed: true; reason: 'organization_policy_allowed' }
  | {
      allowed: false;
      reason:
        | 'organization_policy_default_block'
        | 'organization_policy_category_blocked'
        | 'organization_policy_provider_blocked'
        | 'organization_policy_mcp_server_blocked'
        | 'organization_policy_risk_class_blocked';
    };
```

Evaluation order:

1. Disabled or missing organization policy fails closed for runtime and blocks marketplace availability.
2. Explicit block wins over explicit allow.
3. If default is `block`, a target must match at least one allowed category/provider/MCP server/risk class where that dimension is configured.
4. If default is `allow`, blocked dimensions deny and all other targets are allowed.
5. Runtime evaluates the resolved tool's risk class, provider slug, MCP server slug, and category slug.

Policy decisions must not include raw query strings, endpoint URLs, tool arguments, provider responses, tokens, auth codes, cookies, or user emails in metadata.

## Policy Templates

Templates are code-owned and environment-safe. Templates are not arbitrary JSON uploaded by admins.

Initial templates:

| Key | Name | Default | Rules |
| --- | --- | --- | --- |
| `balanced_marketplace` | Balanced marketplace | allow | blocks restricted risk class |
| `low_risk_only` | Low risk only | block | allows low risk class |
| `approved_quick_commerce` | Approved quick commerce | block | allows `quick-commerce`, blocks high and restricted |
| `provider_allowlist` | Provider allowlist starter | block | no provider preselected; admin must add providers |
| `category_allowlist` | Category allowlist starter | block | no category preselected; admin must add categories |

Template application writes a policy record, not a mutable copy of catalog code. The response must include the resolved persisted policy.

## Marketplace API Integration

`GET /marketplace/listings` must return only listings whose organization policy allows the listing target.

`GET /marketplace/listings/:providerSlug/:mcpServerSlug` must return safe not-found for policy-blocked listing detail. It must audit the deny with safe reason code and target slugs.

If organization resolution fails for an authenticated user, marketplace APIs must fail closed with a safe 403/503 response depending on whether it is authorization or operational failure.

## Runtime Integration

Runtime external tool exposure must use the same policy boundary:

- `tools/list` must omit policy-blocked tools.
- `tools/call` must deny policy-blocked tool calls before provider token resolution and before provider calls.
- Runtime deny reason should be safe and stable: `organization_policy_blocked`.
- Audit metadata should include provider/MCP/tool identifiers and the safe organization policy reason only.

Policy evaluation must happen server-side in `RuntimePolicyService`, not in the MCP gateway or UI.

## Admin APIs

Add organization policy APIs under admin routes:

- `GET /admin/organizations/marketplace-policy/templates`
- `GET /admin/organizations/:organizationId/marketplace-policy`
- `PUT /admin/organizations/:organizationId/marketplace-policy`
- `POST /admin/organizations/:organizationId/marketplace-policy/apply-template`

Responses must include:

- organization;
- environment;
- effective policy;
- template catalog where relevant;
- safe update summary.

Errors must be safe:

- invalid input;
- organization not found;
- insufficient role;
- membership missing;
- policy unavailable.

## Customer UI

Customer marketplace cards and detail should show a concise policy state:

- available;
- blocked by organization policy;
- unavailable due to runtime safety or registry status.

Policy-blocked direct detail links should show a safe not-found or blocked state without internal rule details.

## Admin UI

Add an organization policy workspace to the admin shell:

- list templates;
- show current policy summary;
- apply a template;
- edit allow/block category, provider, MCP server, and risk-class lists;
- show save/audit-friendly status.

Mutation buttons must be disabled unless server capabilities indicate mutation is allowed.

## Audit

Add audit events:

- `organization.marketplace_policy_updated`
- `organization.marketplace_policy_template_applied`
- `organization.marketplace_policy_access_denied`
- `organization.marketplace_policy_runtime_denied`

Metadata must include:

- organization ID/slug;
- environment;
- template key when applicable;
- decision;
- safe reason;
- provider slug when applicable;
- MCP server slug when applicable;
- risk class when applicable.

Metadata must not include:

- endpoint URL;
- auth config refs;
- provider tokens;
- MCP Nexus tokens;
- auth codes;
- cookies;
- user email;
- raw tool arguments;
- raw provider responses;
- raw listing descriptions.

## Observability

Policy evaluation is observability-eligible because it gates marketplace and runtime exposure.

Implementation should preserve:

- request IDs in audit and safe logs;
- safe denial reasons;
- bounded DB queries and indexed policy lookups;
- failure modes distinguish authorization denied from repository unavailable without leaking internals.

## OpenAPI And Documentation

OpenAPI must include the admin organization policy routes.

Docusaurus must document:

- policy concepts;
- templates;
- runtime enforcement;
- how to test local org admin flows;
- secret-handling boundaries.

## Acceptance Criteria

- Organization policies are persisted and environment-scoped.
- Policy templates are code-owned and can be applied.
- Organization admins can mutate only organizations where they have active admin membership.
- Marketplace list/detail are server-side policy filtered.
- Runtime `tools/list` and `tools/call` respect organization policy.
- Policy-blocked direct links cannot bypass policy.
- Policy mutation and deny decisions are audited with safe metadata.
- UI surfaces show policy state without exposing internal sensitive details.
- Tests cover persistence, APIs, runtime policy, marketplace policy, UI, audit, and docs generation.
