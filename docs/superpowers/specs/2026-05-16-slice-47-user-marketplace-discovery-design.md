# Slice 47 Design: User Marketplace Discovery And Listing Detail

## Context

Phase 5 adds a controlled Pine Connect marketplace on top of the reviewed registry and provider onboarding model. Slice 46 created safe marketplace listing persistence, provider-developer draft submission, and Pine admin review/publish workflows. Slice 47 is the first end-user read surface for that marketplace.

This slice does not replace the existing connector catalog, connector connection, or permission management flows. It adds a marketplace layer that helps authenticated end users discover published listings, understand safe provider-supplied marketplace copy, and then continue through the existing `/connectors/:providerSlug/:mcpServerSlug` connection and permissions pages.

Implementation must follow:

- `docs/product/2026-05-05-pine-connect-product.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/product/2026-05-15-pine-connect-phase-5-marketplace-commercialization.md`
- `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- `docs/engineering/agent-development-process.md`

Phase 5 implementation remains subagent-driven only. Every implementation task must include TDD, spec compliance review, code-quality review, audit review, observability review, and security/masking review before the task is marked complete.

## Goal

Let an authenticated `end_user` browse and inspect published, policy-allowed marketplace listings without exposing provider secrets or unsafe registry details. From each visible listing, the user can:

- view safe listing copy and summary metadata;
- understand whether the listing is currently available in the active Pine Connect environment;
- open the existing connector detail page;
- start the existing connector connection flow;
- manage existing connector permissions.

## Non-Goals

This slice does not add:

- provider analytics;
- verification badges or trust evidence workflows;
- organization marketplace policy templates;
- commercial pricing, billing, usage reporting, payment routing, or x402 support;
- ChatGPT or Claude connector directory submission;
- SDKs;
- hosted provider UI, embedded provider UI, iframe rendering, or MCP app UI;
- public unauthenticated marketplace browsing;
- provider self-publishing or bypass of Pine admin review.

## Actors And Access

### End User

An authenticated Pine Connect user with the `end_user` role can list and read marketplace listings that pass all server-side visibility gates. The UI may hide navigation for unauthenticated users, but the API is the security boundary.

### Non-End User

A signed-in user without `end_user` receives a safe `403 insufficient_role` response. This includes admin-only users unless they also have the `end_user` role.

### Unauthenticated User

Unauthenticated marketplace API requests receive `401 authentication_required`. The web UI renders the existing Pine Connect sign-in call to action.

## Visibility And Availability

A marketplace listing is visible to an end user only when all conditions are true:

- The listing status is `published`.
- The linked provider status is `active`.
- The linked MCP server status is `active`.
- The listing includes the current configured environment in `target_environments`.
- The current user satisfies the marketplace visibility policy for the current organization/user context.

Availability is evaluated after visibility:

- `available`: at least one active MCP endpoint exists in the current environment, at least one active visible tool exists, and no emergency disable or runtime kill-switch state blocks the provider, MCP server, endpoint, or all tools.
- `temporarily_unavailable`: the listing is published and policy-visible, but endpoint availability, visible tools, emergency disable, or runtime safety state prevents connection in the current environment.
- `blocked_by_policy`: reserved for Slice 50 organization policy controls and should not be emitted by Slice 47 except through an explicit policy adapter result.

The marketplace must never present an unavailable listing as connectable. It may show a visible published listing as temporarily unavailable so users understand that the marketplace entry exists but cannot currently be connected.

Slice 50 will add organization marketplace controls and reusable marketplace policy templates. Slice 47 still introduces a `MarketplaceVisibilityPolicy` boundary so later organization controls can plug in cleanly. The initial policy implementation must rely on existing Pine Connect facts: authenticated user, role, configured environment, registry status, active endpoint availability, visible tool availability, and emergency/runtime safety state. It must not hardcode provider-specific or environment-specific allowlists.

If a direct detail request targets a listing that fails visibility because it is unpublished, inactive, blocked, disabled, or outside the current environment, the API returns a safe `404 marketplace_listing_not_found`. This avoids marketplace enumeration. Role and authentication failures remain `401` or `403`.

## Safe Data Model

Slice 47 reads from the Slice 46 `marketplace_listings` record and joins only safe registry facts needed for discovery. User-facing marketplace DTOs may include:

- listing id;
- listing title;
- listing slug;
- provider slug and display name;
- MCP server slug and display name;
- short and long descriptions;
- category slugs and tags;
- target environments;
- documentation, support, terms, and privacy URLs that passed Slice 46 sanitization;
- logo and screenshot asset references that passed Slice 46 sanitization;
- security review required flag;
- published timestamp;
- safe availability status and reason code for the current environment;
- safe counts such as visible tool count and high-risk tool count when the underlying policy permits those counts;
- safe connection entry URLs built from provider and MCP server slugs.

User-facing marketplace DTOs must never include:

- endpoint URLs;
- endpoint auth refs;
- provider access tokens or refresh tokens;
- Pine Connect access tokens;
- auth codes, callback state, session cookies, API keys, or passwords;
- raw admin review notes;
- raw validation evidence;
- raw provider payloads;
- raw tool schemas when those schemas contain sensitive examples;
- internal database constraint details;
- raw organization policy internals.

## API Design

Add user-facing marketplace routes under the authenticated API surface.

### `GET /marketplace/listings`

Lists visible marketplace listings for the current authenticated end user.

Supported query parameters:

- `query`: optional search text. The server may search title, provider display name, MCP server display name, safe short description, category slugs, and tags. Logs must not record the raw query string.
- `categorySlug`: optional safe slug filter.
- `tag`: optional safe slug filter.
- `providerSlug`: optional safe slug filter.
- `environment`: optional endpoint environment filter. If omitted, use the configured runtime environment. If supplied, it must match an allowed endpoint environment and must still pass policy.
- `limit`: optional positive integer with a default of 50 and maximum of 100.
- `offset`: optional non-negative integer with a default of 0.

Response shape:

```json
{
  "listings": [
    {
      "listingId": "uuid",
      "listingSlug": "pinecommerce-swiggy-mock",
      "providerSlug": "pinecommerce",
      "providerDisplayName": "Pinecommerce",
      "mcpServerSlug": "swiggy-mock",
      "mcpServerDisplayName": "Swiggy Mock",
      "title": "Swiggy Mock",
      "shortDescription": "Safe marketplace summary.",
      "categorySlugs": ["quick_commerce"],
      "tags": ["groceries"],
      "targetEnvironments": ["local"],
      "logoAssetRef": "marketplace-assets/pinecommerce/swiggy-mock/logo.svg",
      "availability": {
        "status": "available",
        "reason": "active_endpoint_available"
      },
      "visibleToolCount": 5,
      "connectorHref": "/connectors/pinecommerce/swiggy-mock",
      "connectHref": "/connectors/pinecommerce/swiggy-mock/connect",
      "permissionsHref": "/connectors/pinecommerce/swiggy-mock/permissions"
    }
  ]
}
```

The response includes pagination metadata using `limit`, `offset`, `totalVisible`, and `hasMore`. No unbounded marketplace reads are allowed.

### `GET /marketplace/listings/:providerSlug/:mcpServerSlug`

Reads one visible marketplace listing by registry identity. Provider and MCP server slugs are already user-facing identifiers and avoid requiring globally unique marketing slugs.

Response shape:

```json
{
  "listing": {
    "listingId": "uuid",
    "listingSlug": "pinecommerce-swiggy-mock",
    "providerSlug": "pinecommerce",
    "providerDisplayName": "Pinecommerce",
    "mcpServerSlug": "swiggy-mock",
    "mcpServerDisplayName": "Swiggy Mock",
    "title": "Swiggy Mock",
    "shortDescription": "Safe marketplace summary.",
    "longDescription": "Safe marketplace detail copy.",
    "categorySlugs": ["quick_commerce"],
    "tags": ["groceries"],
    "targetEnvironments": ["local"],
    "documentationUrl": "https://docs.example.test",
    "supportUrl": "https://support.example.test",
    "termsUrl": "https://terms.example.test",
    "privacyUrl": "https://privacy.example.test",
    "logoAssetRef": "marketplace-assets/pinecommerce/swiggy-mock/logo.svg",
    "screenshotAssetRefs": [],
    "securityReviewRequired": false,
    "publishedAt": "2026-05-16T00:00:00.000Z",
    "availability": {
      "status": "available",
      "reason": "active_endpoint_available"
    },
    "toolSummary": {
      "visibleToolCount": 5,
      "highRiskToolCount": 1
    },
    "connectorHref": "/connectors/pinecommerce/swiggy-mock",
    "connectHref": "/connectors/pinecommerce/swiggy-mock/connect",
    "permissionsHref": "/connectors/pinecommerce/swiggy-mock/permissions"
  }
}
```

Availability statuses are safe reason codes, not raw operational evidence. Allowed status values are:

- `available`
- `temporarily_unavailable`
- `blocked_by_policy`

Unpublished or inaccessible listings must not return `blocked_by_policy` detail to direct callers. They return `404` unless a later organization-policy slice explicitly adds an explainable denied state for already-visible listings.

## Repository And Service Boundaries

Add a dedicated user marketplace repository/service path rather than reusing developer or admin listing services.

Preferred dependency direction:

```text
marketplace route
  -> UserMarketplaceService
      -> MarketplaceVisibilityPolicy
      -> UserMarketplaceListingRepository
      -> Registry/runtime safety adapters where needed
```

Responsibilities:

- Routes validate request params/query and map service results to HTTP responses.
- `UserMarketplaceService` owns authenticated end-user decisions, safe result shaping, audit eligibility, and observability fields.
- `MarketplaceVisibilityPolicy` owns user/environment/runtime visibility decisions.
- `UserMarketplaceListingRepository` owns Kysely joins and safe persistence projections.
- Existing connector routes remain the source of truth for connect and permission actions.

The implementation avoids business logic in route handlers and adds TSDoc for exported services, policies, repository interfaces, DTOs, and error types.

## UI Design

Add a customer marketplace surface to the existing full-bleed user portal.

Navigation changes:

- Add `Marketplace` to the top navigation and left workspace navigation.
- Keep `Connectors` as the operational connector catalog for currently available connector flows.
- Keep existing `Connected`, `Permissions`, `Activity`, `Account`, `Developer Portal`, and `Admin Dashboard` links.

Pages:

- `/marketplace`: searchable, paginated marketplace listing grid.
- `/marketplace/:providerSlug/:mcpServerSlug`: listing detail page.

Marketplace list behavior:

- Show a hero panel explaining marketplace discovery.
- Show search and filter controls backed by API query parameters, not hardcoded data.
- Render cards from API data.
- Show safe empty state when no listings are visible.
- Show safe disabled or unavailable states when a published listing is visible but not currently connectable.
- Never show endpoint URLs, auth refs, tokens, raw review notes, raw validation evidence, or raw tool schemas.

Marketplace detail behavior:

- Show safe listing title, provider, MCP server, descriptions, tags, categories, and support/documentation links.
- Show safe availability and tool summary.
- Link to existing connector detail, connect, and permissions routes.
- If the user is not signed in, show the existing sign-in call to action.
- If the listing is not visible, show a safe not-found state.

Styling follows the current customer portal design direction:

- Full-bleed app shell, not a floating app card.
- Sticky left navigation.
- Compact metadata pills.
- No hardcoded provider/MCP examples in runtime UI.
- Text must fit in cards and buttons across desktop and mobile.

## Audit Requirements

Marketplace discovery is read-heavy. The implementation avoids high-volume per-result audit events for ordinary list searches.

Audit is required for:

- denied marketplace access due to insufficient role;
- denied direct detail access when the denial is security-relevant and does not reveal hidden listing existence;
- future policy decisions where organization policy blocks access, when Slice 50 adds that policy.

Audit metadata must include safe values only:

- request id;
- actor user id when authenticated;
- environment;
- decision;
- reason code;
- provider slug and MCP server slug only when the request already included them or the listing is visible to the user.

Audit metadata must not include raw search text, long descriptions, endpoint URLs, auth refs, tokens, auth codes, session cookies, raw review notes, validation evidence, or raw policy internals.

## Observability Requirements

Marketplace list and detail routes are observability-eligible because they are request paths that combine auth, search, policy, registry state, and runtime safety state.

Add safe structured logging or metrics around:

- route name;
- request id;
- environment;
- authenticated/authorized result;
- normalized filter presence, not raw query text;
- result count bucket, not full result payload;
- visibility deny reason code;
- latency;
- repository/query failure reason code.

Logs and metrics must not include raw search text, provider secrets, endpoint URLs, auth refs, tokens, raw validation evidence, or raw review notes.

## OpenAPI And Docs

Add OpenAPI schemas and generated docs for:

- `GET /marketplace/listings`
- `GET /marketplace/listings/:providerSlug/:mcpServerSlug`

Docs must explain:

- published-listing visibility;
- end-user authentication and role requirements;
- environment filtering;
- safe marketplace data boundaries;
- connect/permissions handoff to existing connector routes;
- why unpublished or unavailable listings may return safe not-found states.

## Testing Strategy

Use TDD in implementation.

Repository tests:

- lists only `published` listings;
- hides inactive providers;
- hides inactive MCP servers;
- hides listings outside the current environment;
- returns temporarily unavailable status for published, policy-visible listings without active endpoint or tool availability;
- returns only safe fields;
- supports category, tag, provider, and search filters;
- enforces default and maximum pagination limits.

API tests:

- unauthenticated list/detail returns `401`;
- signed-in non-`end_user` returns `403`;
- end user sees only visible listings;
- unpublished listing does not appear;
- inactive provider/MCP/endpoint listings do not appear as available;
- direct detail for invisible listing returns safe `404`;
- list/detail responses exclude endpoint URLs, auth refs, tokens, raw review notes, raw validation evidence, and raw tool schemas;
- denied access emits safe audit events where required;
- observability hooks receive safe fields only where practical to verify.

Web tests:

- marketplace navigation appears in the customer portal;
- `/marketplace` renders API listings and empty/error states;
- `/marketplace/:providerSlug/:mcpServerSlug` renders safe detail data;
- cards and detail pages link to existing connector, connect, and permissions routes;
- no hardcoded provider/MCP/listing values appear as runtime data;
- metadata remains compact and readable.

Docs/build verification:

- OpenAPI generation includes new endpoints.
- Docusaurus docs build.
- Baseline `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass before merge.

## Release Criteria

Slice 47 is complete only when:

- End users can browse and inspect only published marketplace listings that pass server-side visibility gates.
- Marketplace list/detail APIs never expose unsafe registry, auth, token, review, validation, or provider payload data.
- Marketplace UI uses live API data and links into existing connector connection and permissions flows.
- Disabled, unavailable, and inaccessible listings produce safe states.
- Audit and observability checks pass for each implementation task.
- OpenAPI and docs are reconciled.
- Required verification commands pass in the slice worktree and after local merge.
