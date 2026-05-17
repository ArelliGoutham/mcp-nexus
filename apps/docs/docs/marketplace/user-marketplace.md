---
id: user-marketplace
title: User marketplace discovery
sidebar_label: User marketplace
---

# User marketplace discovery

The user marketplace lets authenticated `end_user` accounts browse published
MCP listings that Pine Connect has approved for marketplace exposure. The list
view and detail view are read-only discovery surfaces. Connector setup,
connection status, provider OAuth, and tool permissions continue through the
existing connector routes.

Use the marketplace APIs when the customer portal needs:

- a catalog of published listings for the current environment.
- safe filtering by provider, category, tag, and search query.
- one safe listing detail page identified by provider slug and MCP server slug.
- connector, connect, and permissions links for the existing handoff flow.

## Visibility rules

A marketplace listing is visible to an end user only when all of these gates
pass:

- the caller has an authenticated Pine Connect session.
- the caller has the `end_user` role.
- the caller satisfies the server-side marketplace visibility policy for the
  current organization, user, and environment context.
- the listing status is `published`.
- the linked provider is active.
- the linked MCP server is active.
- the listing targets the requested environment.

Direct detail requests for listings that fail any visibility gate return the
same safe not-found shape as unknown listings. Pine Connect does not reveal
whether a hidden listing exists.

Organization marketplace policy is a server-side visibility gate. The customer
portal can display blocked or unavailable states when the API returns them, but
the browser never owns the allow/deny decision. Direct connector links and MCP
runtime requests are checked again by the API and runtime policy layer.

## Availability states

Visibility decides whether a listing can be shown. Availability decides whether
the shown listing can start a connection flow.

| State | Meaning | Expected UI behavior |
| --- | --- | --- |
| `available` | At least one active endpoint and one visible tool are available for the requested environment, and no emergency disable or runtime safety control blocks the provider, MCP server, endpoint, or tools. | Show normal connect actions. |
| `temporarily_unavailable` | The listing is published and visible, but the requested environment has no active endpoint, has no visible tools, or is currently blocked by emergency disable or runtime safety controls. | Show the listing with connect actions disabled or de-emphasized. |
| `blocked_by_policy` | A policy boundary blocks connection even though the listing is otherwise visible. | Show a safe blocked state and keep connector handoff unavailable. |

Availability reasons are safe reason codes such as
`active_endpoint_available`, `no_active_endpoint_for_environment`,
`no_visible_tools_for_environment`, `runtime_safety_blocked`, and
`organization_policy_blocked`.

When an organization policy blocks a listing, the user-facing response should
avoid exposing the blocked rule details. Use the safe availability reason and,
where needed, ask the user to contact their organization admin.

## Safe marketplace fields

Marketplace responses contain display metadata, safe identifiers, and handoff
links only. Safe listing fields include provider and MCP server slugs, display
names, title, descriptions, category slugs, tags, target environments, safe
documentation/support/policy links, asset references, publication timestamp,
availability, connectability, and safe tool counts.

Marketplace APIs never return provider tokens, Pine Connect tokens, auth codes,
callback state, session cookies, endpoint auth refs, raw review notes, raw
validation evidence, raw provider payloads, or endpoint URLs.

Do not treat marketplace responses as runtime provider configuration. Runtime
connection and tool-call decisions remain server-side connector and MCP
gateway responsibilities.

## Connector handoff

Marketplace listings include safe links for the existing connector workflow:

- `connectorHref` opens the connector detail and status surface.
- `connectHref` starts the connector connection flow when the listing is
  available.
- `permissionsHref` opens tool permission management after the connector exists.

The marketplace does not create provider tokens, grant tool permissions, or
call provider MCP endpoints. It only hands the user to connector surfaces that
already enforce session, ownership, provider OAuth, permission, and runtime
safety rules.

## Troubleshooting empty marketplace states

An empty marketplace can be expected when no published listing passes the
current visibility gates. Check these safe causes first:

- The user is not signed in or does not have the `end_user` role.
- No listings are published for the selected environment.
- The provider or MCP server behind a listing is inactive.
- The active filters are too narrow for the available published listings.
- Listings are visible but unavailable because the environment has no active
  endpoint or no visible tools.

Operators should use the admin marketplace review and registry views to inspect
publish state, provider status, MCP server status, and endpoint availability.
Do not copy raw provider configuration, endpoint URLs, raw validation captures,
or internal review notes into support replies.

If an organization policy is involved, operators should inspect the organization
marketplace policy page and audit events rather than attempting to reproduce the
decision from client-side data.

## Generated API reference

- [`GET /marketplace/listings`](/api-reference/generated/list-marketplace-listings-visible-to-the-authenticated-end-user)
- [`GET /marketplace/listings/:providerSlug/:mcpServerSlug`](/api-reference/generated/read-marketplace-listing-details-visible-to-the-authenticated-end-user)
