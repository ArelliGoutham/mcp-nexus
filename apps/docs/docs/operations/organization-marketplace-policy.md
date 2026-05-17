---
id: organization-marketplace-policy
title: Organization marketplace policy
sidebar_label: Organization marketplace policy
---

# Organization marketplace policy

Organization marketplace policy lets authorized organization admins control
which marketplace listings and runtime MCP tools are available to their users.
The policy is enforced by Pine Connect services before marketplace results,
listing detail pages, connector handoffs, and MCP runtime tool exposure are
returned to the caller.

The policy surface is intentionally narrow. Organization admins can select
code-owned templates or maintain bounded allow/block rules for provider
categories, provider slugs, MCP server slugs, and tool risk classes. Pine
Connect still owns provider approval, marketplace publication, tool review,
runtime safety controls, and emergency disables.

## Control model

An organization marketplace policy is scoped to one organization and one
environment. Policy evaluation happens after baseline marketplace eligibility
checks and before the response is returned.

The evaluation order is:

1. reject inactive providers, inactive MCP servers, unpublished listings, and
   lower-environment mismatches.
2. apply organization policy explicit block rules.
3. apply allow rules when the policy default is block.
4. apply risk-class controls to listing availability and runtime tool exposure.
5. return safe availability reasons such as `organization_policy_blocked`.

Explicit block rules win over allow rules. If the policy cannot be loaded for
an organization-scoped request, runtime behavior fails closed.

## Templates

Templates are code-owned policy presets. They are returned by the admin API and
copied into the organization's active policy when applied.

The current template catalog is:

| Template | Use when |
| --- | --- |
| `balanced_marketplace` | The organization wants reviewed marketplace listings with normal risk balancing. |
| `low_risk_only` | The organization wants to block higher-risk tools by default. |
| `approved_quick_commerce` | The organization wants quick-commerce listings while keeping other categories unavailable. |
| `provider_allowlist` | The organization wants to start from an explicit provider allowlist. |
| `category_allowlist` | The organization wants to start from an explicit category allowlist. |

Templates are not editable runtime data. Changing the template catalog requires
a code change and review. Applying a template is audited as a policy change.

## Local testing

Use the admin portal organization policy page for local validation:

1. sign in with an account that has organization-admin capability.
2. open `/admin/organization-policy`.
3. load an organization ID from the local database or the test fixture you are
   validating against.
4. apply a template or edit allow/block rules.
5. verify the customer marketplace list and detail views reflect the decision.
6. verify MCP `tools/list` excludes tools blocked by organization policy.

The UI is only a management surface. The API and runtime policies enforce the
same decision server-side, so users cannot bypass policy by typing direct
marketplace, connector, or MCP URLs.

## Runtime enforcement

Marketplace list and detail APIs call the organization policy evaluator before
returning listings. Blocked detail requests use the same safe hidden/not-found
shape as unknown listings so Pine Connect does not reveal blocked inventory.

MCP runtime exposure applies the same organization policy when marketplace
policy affects tools. Tool exposure respects provider, MCP server, category,
risk-class, and explicit block decisions before `tools/list` and before tool
calls can proceed.

Runtime decisions are evaluated with the authenticated user, organization,
environment, provider, MCP server, and tool context available to the server.
Client-side filtering is never treated as authorization.

## Audit and masking boundaries

Policy reads, policy updates, template application, and runtime denies are
security-sensitive. Policy changes and denies are audited with safe metadata:
organization ID, environment, provider slug, MCP server slug, risk class,
template ID, decision, reason, actor user ID when available, and request ID
when available.

Never copy MCP access tokens, refresh tokens, authorization codes, session
cookies, provider secrets, endpoint authentication references, provider
endpoint URLs, raw provider responses, raw tool arguments, or raw payload bodies
into policy text, docs, tickets, screenshots, logs, traces, or audit metadata.

Browser DTOs expose safe summaries only. Admin clients reject unsafe keys and
sanitize policy responses before rendering.

## Out of scope

Organization marketplace policy does not implement billing, revenue share,
payment routing, checkout, provider self-publication, ChatGPT connector
directory submission, SDK publication, or provider-owned embedded chat UI.
Commercial usage reporting is tracked separately in Slice 51.

## Generated API reference

- [`GET /admin/organizations/marketplace-policy/templates`](/api-reference/generated/list-code-owned-organization-marketplace-policy-templates)
- [`GET /admin/organizations/:organizationId/marketplace-policy`](/api-reference/generated/read-an-organization-marketplace-policy)
- [`PUT /admin/organizations/:organizationId/marketplace-policy`](/api-reference/generated/update-an-organization-marketplace-policy)
- [`POST /admin/organizations/:organizationId/marketplace-policy/apply-template`](/api-reference/generated/apply-a-code-owned-organization-marketplace-policy-template)
