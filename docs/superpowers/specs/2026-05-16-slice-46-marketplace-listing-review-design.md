# Slice 46 Design: Marketplace Listing Data Model And Admin Review

## Context

Phase 5 turns MCP Nexus from a private connector gateway into a controlled marketplace. Slice 45 created the Phase 5 roadmap and fixed the process rule: all Phase 5 feature slices use subagent-driven development with TDD, spec review, code-quality review, audit review, observability review, and security/masking review after each task.

Slice 46 is the first implementation slice for that marketplace. It adds the internal listing record that developers can draft and submit, and MCP Nexus admins can review, approve, publish, unpublish, or reject. End-user marketplace discovery is intentionally not included here; Slice 47 will expose published listings to customers.

The design follows these existing boundaries:

- `packages/db` owns persistence and Kysely repositories.
- `packages/audit` owns audit event schemas and masking.
- `apps/api` owns HTTP routing, auth/RBAC, OpenAPI schemas, and service orchestration.
- `apps/web` owns customer/admin/developer UI surfaces.
- `apps/docs` owns generated API docs and operator/developer runbooks.

## Product Behavior

### Actors

- Provider developer: creates and maintains marketplace listing drafts for providers they belong to.
- MCP Nexus admin: reviews submitted listings and can approve, reject, request changes, publish, and unpublish.
- MCP Nexus security admin: required when a listing publish request includes security-sensitive claims or production-marketplace exposure.
- End user: not in this slice. End users only see marketplace listings after Slice 47.

### Listing State Machine

Marketplace listing states:

- `draft`: developer-editable working copy.
- `submitted`: locked developer submission awaiting MCP Nexus review.
- `changes_requested`: developer-editable after MCP Nexus review asks for changes.
- `approved`: reviewed by MCP Nexus and eligible for publish if provider/MCP records remain active.
- `published`: visible to marketplace read surfaces added later.
- `unpublished`: removed from marketplace read surfaces but still editable/resubmittable.
- `rejected`: not published; developer can revise into a new draft revision.

Allowed transitions:

| Current state | Actor | Action | Next state |
| --- | --- | --- | --- |
| `draft` | developer | update | `draft` |
| `draft` | developer | submit | `submitted` |
| `changes_requested` | developer | update | `draft` |
| `changes_requested` | developer | submit | `submitted` |
| `rejected` | developer | update | `draft` |
| `rejected` | developer | submit | `submitted` |
| `unpublished` | developer | update | `draft` |
| `submitted` | MCP Nexus admin | request changes | `changes_requested` |
| `submitted` | MCP Nexus admin | reject | `rejected` |
| `submitted` | MCP Nexus admin | approve | `approved` |
| `approved` | MCP Nexus admin/security admin | publish | `published` |
| `published` | MCP Nexus admin | unpublish | `unpublished` |
| `unpublished` | MCP Nexus admin/security admin | publish | `published` |

Invalid transitions fail with typed 409 responses and safe audit records.

### Publish Eligibility

A listing can publish only when:

- The linked provider exists and is active.
- The linked MCP server exists, belongs to the provider, and is active.
- At least one active endpoint exists for the MCP server in the target environment.
- The listing has completed MCP Nexus admin approval.
- If the listing includes security-sensitive claims or production exposure, the caller has MCP Nexus security admin capability.

Security-sensitive claims are detected through safe listing fields only. Endpoint URLs, auth refs, secrets, raw provider validation output, and raw review notes are never used as publishable listing content.

## Data Model

Add a `marketplace_listings` table.

Required columns:

- `id`: UUID primary key.
- `provider_id`: FK to `providers.id`.
- `mcp_server_id`: FK to `mcp_servers.id`.
- `status`: one of the state-machine values above.
- `title`: display title, non-empty.
- `slug`: stable marketplace slug, unique.
- `short_description`: card summary, non-empty.
- `long_description`: detail-page copy, non-empty.
- `category_slugs`: string array for marketplace grouping.
- `tags`: string array for search/filter display.
- `target_environments`: string array, default `["local"]`.
- `documentation_url`: nullable safe URL.
- `support_url`: nullable safe URL.
- `terms_url`: nullable safe URL.
- `privacy_url`: nullable safe URL.
- `logo_asset_ref`: nullable asset reference, not raw binary.
- `screenshot_asset_refs`: string array, not raw binary.
- `security_review_required`: boolean.
- `created_by_user_id`: user id.
- `updated_by_user_id`: nullable user id.
- `submitted_by_user_id`: nullable user id.
- `reviewed_by_user_id`: nullable user id.
- `published_by_user_id`: nullable user id.
- `unpublished_by_user_id`: nullable user id.
- `review_summary`: nullable safe admin summary.
- `change_request_summary`: nullable safe admin summary.
- `created_at`, `updated_at`, `submitted_at`, `reviewed_at`, `published_at`, `unpublished_at`.

Indexes and constraints:

- Unique `slug`.
- Unique active row per `(provider_id, mcp_server_id)`. This keeps one current marketplace listing per MCP server.
- Index `(status, updated_at)`.
- Index `(provider_id, status)`.
- Index `(mcp_server_id)`.
- FK constraints cascade restrict deletes in production-safe fashion.

Repository outputs must expose only safe fields. They must never include endpoint URLs, auth refs, tokens, secret names, raw validation payloads, or raw internal review bodies.

## API Design

### Developer APIs

All developer APIs require authenticated MCP Nexus user session and provider membership.

- `GET /developer/marketplace-listings`
  - Lists listing drafts for providers the developer belongs to.
  - Supports optional `providerSlug`, `mcpServerSlug`, and `status`.

- `POST /developer/marketplace-listings`
  - Creates a draft listing for an owned provider and MCP server.
  - Rejects duplicate listing rows for the same provider/MCP server.
  - Rejects inactive or cross-provider MCP servers.

- `PATCH /developer/marketplace-listings/:listingId`
  - Updates only developer-editable states.
  - Moving from `changes_requested`, `rejected`, or `unpublished` to edited content resets state to `draft`.

- `POST /developer/marketplace-listings/:listingId/submit`
  - Submits a developer-editable listing.
  - Validates minimum required content and safe URLs.

### Admin APIs

All admin APIs require MCP Nexus admin capability unless stated otherwise.

- `GET /admin/marketplace-listings`
  - Lists listings for review and operations.
  - Supports `status`, `providerSlug`, `mcpServerSlug`, and `environment`.

- `GET /admin/marketplace-listings/:listingId`
  - Returns safe listing detail and publish eligibility.

- `POST /admin/marketplace-listings/:listingId/review`
  - Body includes `decision: "approve" | "request_changes" | "reject"` and a safe summary.
  - Approve transitions `submitted -> approved`.
  - Request changes transitions `submitted -> changes_requested`.
  - Reject transitions `submitted -> rejected`.

- `POST /admin/marketplace-listings/:listingId/publish`
  - Publishes `approved` or `unpublished` listings after eligibility checks.
  - Requires MCP Nexus security admin when `security_review_required=true` or `target_environments` includes `prod`.

- `POST /admin/marketplace-listings/:listingId/unpublish`
  - Unpublishes `published` listings.
  - Records safe reason summary.

### Error Model

Use existing API error response conventions:

- `400` for invalid input.
- `401` for unauthenticated requests.
- `403` for insufficient role/provider ownership/security capability.
- `404` for inaccessible listing records.
- `409` for invalid state transitions, duplicate listing conflicts, or publish eligibility failures.

Errors must not reveal whether a non-owned provider listing exists.

## Audit Requirements

Add explicit audit events for:

- `MARKETPLACE_LISTING_CREATED`
- `MARKETPLACE_LISTING_UPDATED`
- `MARKETPLACE_LISTING_SUBMITTED`
- `MARKETPLACE_LISTING_REVIEWED`
- `MARKETPLACE_LISTING_PUBLISHED`
- `MARKETPLACE_LISTING_UNPUBLISHED`
- `MARKETPLACE_LISTING_ACCESS_DENIED`
- `MARKETPLACE_LISTING_PUBLISH_DENIED`

Audit metadata must include only safe identifiers:

- listing id
- provider slug/id
- MCP server slug/id
- from/to status
- decision
- environment slugs
- reason category

Audit metadata must not include:

- endpoint URLs
- auth refs
- tokens or secrets
- raw review comments
- raw validation payloads
- raw user-entered long description

## Observability Requirements

Add counters or structured log fields around:

- listing create/update/submit/review/publish/unpublish attempts
- denied publish attempts
- invalid state transition attempts
- security-admin gate denials
- publish eligibility failure reason

Logs must use safe ids and reason codes only.

## UI Design

### Developer UI

Add a provider developer marketplace-listing workflow surface. It should:

- Show listing draft status for provider-owned MCP servers.
- Allow creating/editing a draft.
- Allow submitting editable listings.
- Show MCP Nexus review result summaries safely.
- Never show internal admin notes, endpoint URLs, auth refs, or provider secrets.

### Admin UI

Add marketplace listing review UI to the admin portal. It should:

- Show listing review queues by status.
- Show safe listing details and publish eligibility.
- Support approve, request changes, reject, publish, and unpublish actions.
- Indicate when MCP Nexus security admin is required.
- Keep metadata compact and readable.

End-user marketplace browsing is excluded until Slice 47.

## OpenAPI And Docs

Add OpenAPI coverage for all new developer/admin endpoints. Generated docs must describe:

- state machine
- publish eligibility
- RBAC requirements
- masking boundaries
- common 403/409 cases

Add developer/admin docs describing how a listing moves from draft to published.

## Non-Goals

- No public marketplace catalog for end users.
- No payment, monetization, marketplace billing, or x402 support.
- No embedded provider UI.
- No SDK changes.
- No third-party marketplace submission portal outside the existing web app.
- No raw asset upload/storage implementation; use asset references only.

## Verification Matrix

- Provider developer can create, update, and submit listings only for owned providers.
- Provider developer cannot see or mutate another provider's listings.
- Developer cannot publish or unpublish listings.
- Admin cannot publish a listing before approval.
- Admin cannot publish when provider, MCP server, or endpoint is inactive.
- Non-security admin cannot publish production or security-sensitive listings.
- Publish/unpublish/review decisions emit safe audit events.
- API responses never expose endpoint URLs, auth refs, tokens, secrets, raw review notes, or raw validation bodies.
- OpenAPI generation includes all new endpoints.
- Admin UI displays only the requested page content for listing review and keeps metadata compact.
- Developer UI uses live API data and no hardcoded changing values.
