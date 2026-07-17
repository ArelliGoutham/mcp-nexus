---
id: marketplace-listing-workflow
title: Marketplace listing workflow
sidebar_label: Marketplace listing workflow
---

# Marketplace listing workflow

Marketplace listings are provider-owned drafts that describe how an approved MCP
server should appear in MCP Nexus marketplace surfaces. Provider developers
can create, update, and submit listing content for providers where they have
active membership. MCP Nexus admins own review, publish, and unpublish decisions.

End-user marketplace browsing is not part of this slice. Published listings are
prepared for later marketplace read surfaces.

## State model

| State | Meaning | Developer actions |
| --- | --- | --- |
| `draft` | Editable listing content that has not entered MCP Nexus review. | Update listing metadata and submit it. |
| `submitted` | Locked listing awaiting MCP Nexus admin review. | Read safe listing status only. |
| `changes_requested` | MCP Nexus requested safe developer-visible changes. | Update listing content and resubmit it. |
| `approved` | MCP Nexus approved the listing for publish eligibility checks. | Read safe listing status only. |
| `published` | MCP Nexus published the listing for future marketplace read surfaces. | Read safe listing status only. |
| `unpublished` | MCP Nexus removed a previously published listing from marketplace exposure. | Update listing content into a new draft revision. |
| `rejected` | MCP Nexus rejected the submitted listing. | Update listing content into a new draft revision when the provider path remains active. |

Developers can update only `draft`, `changes_requested`, `rejected`, and
`unpublished` listings. Updates from `changes_requested`, `rejected`, or
`unpublished` reset the listing to `draft`. Developers cannot approve, publish,
or unpublish marketplace listings.

## Draft, update, submit

Use the developer marketplace listing APIs in this order:

1. List existing developer-owned listings.
2. Create a draft for an owned provider MCP server when no listing exists for
   that provider and MCP server pair.
3. Update editable listing fields until the content is ready for MCP Nexus review.
4. Submit the listing for MCP Nexus review.
5. Wait for MCP Nexus review status and safe developer-visible summaries.

MCP Nexus enforces provider membership server-side. UI access and client-side
state are not authorization boundaries.

## Common 403 cases

Developer marketplace listing requests can return `403` when:

- the signed-in user is not an active member of the provider that owns the MCP
  server.
- the listing belongs to another provider.
- the request tries to manage a provider or MCP server that the developer cannot
  access.
- the request attempts a developer action that is reserved for MCP Nexus admins.

These responses use safe reason codes and do not reveal private listing content
for providers the caller cannot access.

## Common 409 cases

Developer marketplace listing requests can return `409` when:

- a listing already exists for the same provider MCP server.
- the listing is in a state that cannot be edited by a developer.
- the listing cannot be submitted from its current state.

Resolve conflicts by reading the current safe listing status, updating only
editable drafts, or waiting for MCP Nexus review to return a developer-editable
state.

## Safe-data boundary

Marketplace listing request and response fields are safe listing metadata only.
They may include display names, slugs, descriptions, categories, tags, target
environment labels, safe documentation/support policy links, asset references,
review status, and safe developer-visible summaries.

Marketplace listing responses and docs intentionally exclude:

- endpoint URLs.
- raw auth references.
- provider tokens, OAuth tokens, API keys, passwords, cookies, and other secrets.
- raw MCP Nexus review notes or internal security notes.
- raw validation request or response bodies.
- raw provider payloads.

Do not paste secret-bearing values, endpoint URLs with credentials, raw auth
metadata, raw provider responses, raw validation captures, or internal review
notes into listing copy, summaries, screenshots, tickets, or documentation.

## Generated API reference

- [`GET /developer/marketplace-listings`](/api-reference/generated/list-developer-owned-marketplace-listings)
- [`POST /developer/marketplace-listings`](/api-reference/generated/create-a-developer-owned-marketplace-listing-draft)
- [`PATCH /developer/marketplace-listings/:listingId`](/api-reference/generated/update-a-developer-owned-marketplace-listing-draft)
- [`POST /developer/marketplace-listings/:listingId/submit`](/api-reference/generated/submit-a-developer-owned-marketplace-listing-for-mcp-nexus-review)
