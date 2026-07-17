---
title: Marketplace Listing Review
---

# Marketplace Listing Review

Marketplace listing review is the MCP Nexus admin workflow for approving safe listing
content and controlling marketplace publish state. Provider developers can draft
and submit listing content, but MCP Nexus admins control review decisions. Publishing
adds an additional eligibility gate before a listing can be exposed by later
marketplace read surfaces.

## Admin actions

MCP Nexus admins can:

- list marketplace listings across review and operations states.
- read safe listing details and publish eligibility.
- approve, request changes, or reject submitted listings.
- publish eligible approved or unpublished listings.
- unpublish published listings.

`pine_readonly_admin` can inspect safe admin views but cannot mutate listing
state. Publishing production-targeted or security-sensitive listings requires a
security-visible admin capability.

## Review states

| Current state | Admin action | Next state |
| --- | --- | --- |
| `submitted` | approve | `approved` |
| `submitted` | request changes | `changes_requested` |
| `submitted` | reject | `rejected` |
| `approved` | publish | `published` |
| `published` | unpublish | `unpublished` |
| `unpublished` | publish | `published` |

Invalid transitions fail with `409` and safe reason metadata. Review summaries
and change-request summaries must be safe, developer-actionable text. Internal
review notes, raw security notes, and raw validation evidence do not belong in
marketplace listing responses.

## Publish gates

A listing can publish only when:

- the listing has completed MCP Nexus admin approval.
- the linked provider is active.
- the linked MCP server belongs to the provider and is active.
- at least one active endpoint exists for the target environment.
- production exposure or security-sensitive claims are approved by a
  security-visible admin.

Publish eligibility responses use safe reason codes and target environment
labels. They do not return endpoint URLs, raw auth references, secrets, raw
validation bodies, or provider payloads.

## Common 403 cases

Admin marketplace listing requests can return `403` when:

- the caller is not a MCP Nexus admin.
- the caller has a readonly admin role and attempts a mutation.
- the caller lacks the security-visible admin capability required for production
  or security-sensitive publish gates.
- the server cannot authorize access to the listing with the required admin
  capability.

Forbidden responses use safe reason codes and do not echo submitted summaries or
unsafe input.

## Common 409 cases

Admin marketplace listing requests can return `409` when:

- review is attempted for a listing that is not `submitted`.
- publish is attempted before approval.
- publish eligibility fails because the linked provider, MCP server, or endpoint
  is inactive or unavailable.
- unpublish is attempted for a listing that is not `published`.

Operators should resolve `409` responses by reading the safe listing detail and
publish eligibility, addressing the reason code, and retrying only after the
listing and linked registry records are eligible.

## Safe-data boundary

Admin marketplace listing APIs return safe listing metadata, state, actor IDs,
timestamps, safe summaries, and publish eligibility reason codes. The admin
review workflow intentionally excludes:

- endpoint URLs.
- raw auth references.
- provider tokens, OAuth tokens, API keys, passwords, cookies, and other secrets.
- raw internal review notes or security notes.
- raw validation request or response bodies.
- raw provider payloads.

Audit metadata and operational logs for review, publish, unpublish, denial, and
invalid-transition paths must use safe identifiers and reason codes only.

## Generated API reference

- [`GET /admin/marketplace-listings`](/api-reference/generated/list-marketplace-listings-for-mcp-nexus-admin-review)
- [`GET /admin/marketplace-listings/:listingId`](/api-reference/generated/read-safe-marketplace-listing-detail-and-publish-eligibility)
- [`POST /admin/marketplace-listings/:listingId/review`](/api-reference/generated/apply-a-mcp-nexus-admin-marketplace-listing-review-decision)
- [`POST /admin/marketplace-listings/:listingId/publish`](/api-reference/generated/publish-an-eligible-approved-marketplace-listing)
- [`POST /admin/marketplace-listings/:listingId/unpublish`](/api-reference/generated/unpublish-a-published-marketplace-listing)
