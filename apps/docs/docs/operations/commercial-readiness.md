---
id: commercial-readiness
title: Commercial readiness
sidebar_label: Commercial readiness
---

# Commercial readiness

Commercial readiness lets Pine Connect operators maintain provider commercial
metadata and generate safe aggregate usage reports. It prepares the marketplace
for later billing workflows without turning Pine Connect into a payment
processor.

The commercial surface is intentionally narrow. Pine Connect stores provider
plan/status metadata, opaque billing references, effective dates, and safe
operator notes. It does not store checkout credentials, card details, settlement
instructions, invoices, payment gateway payloads, or revenue-share records.

## Access model

Commercial APIs are admin-only and server-side RBAC is the source of truth.

| Role | Commercial profile read | Commercial profile update | Usage report generate | Usage report read |
| --- | --- | --- | --- | --- |
| `pine_commercial_operator` | Yes | Yes | Yes | Yes |
| `pine_admin` | Yes | No | No | Yes |
| `pine_readonly_admin` | Yes | No | No | Yes |
| `end_user` | No | No | No | No |
| `provider_developer` | No | No | No | No |
| `organization_admin` | No | No | No | No |

The admin UI exposes `/admin/commercial`, but UI navigation is not an
authorization boundary. Non-commercial operators receive safe denied states from
the API.

## Commercial profile metadata

A provider commercial profile is scoped to one provider and one environment.
The profile records:

- commercial plan key: `sandbox`, `pilot`, `growth`, or `enterprise`.
- commercial status: `not_configured`, `evaluation`, `active`, `suspended`, or
  `retired`.
- opaque billing account and billing contact references.
- effective date window.
- safe operator notes.

Billing references are identifiers only. They must be lowercase opaque strings
that point to a future billing-system record. They must not contain endpoint
URLs, emails, phone numbers, UPI IDs, card-like values, provider payloads,
secrets, access material, or human-readable payment instructions.

Safe notes are short operator summaries. They are not a place to paste provider
contracts, checkout data, customer identifiers, request bodies, provider
responses, or support transcripts.

## Usage reports

Commercial usage reports are generated from existing safe provider analytics
aggregates. They are scoped by provider, environment, and period.

Report artifacts contain only:

- report identifiers and period bounds.
- aggregate provider totals.
- aggregate MCP server and tool counts.
- explicit safety flags proving the artifact has no user-level rows, provider
  responses, checkout data, or sensitive access material.

Reports deliberately avoid raw audit event metadata. Operators should use the
masked audit UI for security investigation and the commercial report for
aggregate usage evidence.

## Local workflow

1. Sign in as a user with `pine_commercial_operator`.
2. Open `/admin/commercial`.
3. Select the target provider profile and environment.
4. Set the plan, commercial status, effective dates, and safe references.
5. Generate a usage report for a bounded period.
6. Verify the preview shows aggregate counts and safety flags only.
7. Use the generated API reference for request and response shapes.

Report periods are bounded by server configuration and provider analytics
retention. Requests outside the allowed window return safe validation errors.

## Audit and masking boundaries

Commercial profile updates, denied commercial access, usage report generation,
and report reads are auditable. Audit metadata uses safe identifiers, request
IDs, environment, decision codes, period bounds, and report IDs.

Never copy MCP access tokens, refresh tokens, authorization codes, session
cookies, provider secrets, endpoint URLs, billing provider payloads, payment
credentials, card numbers, raw provider responses, raw tool arguments, or raw
payload bodies into commercial profiles, reports, docs, tickets, screenshots,
logs, traces, or audit metadata.

Browser DTOs and admin clients perform an additional masking pass before
rendering commercial data. Server-side validation remains the security boundary.

## Out of scope

Commercial readiness does not implement billing checkout, payment gateway
routing, x402 payment execution, invoices, settlement, revenue share, provider
self-publishing, ChatGPT connector directory submission, SDK publication, or
provider-owned embedded chat UI.

## Generated API reference

- [`GET /admin/commercial/profiles`](/api-reference/generated/list-safe-commercial-provider-profiles)
- [`GET /admin/commercial/providers/:providerId/profile`](/api-reference/generated/read-a-safe-provider-commercial-profile)
- [`PUT /admin/commercial/providers/:providerId/profile`](/api-reference/generated/upsert-safe-provider-commercial-metadata)
- [`POST /admin/commercial/providers/:providerId/usage-reports`](/api-reference/generated/generate-a-safe-aggregate-provider-commercial-usage-report)
- [`GET /admin/commercial/usage-reports/:reportId`](/api-reference/generated/read-a-safe-aggregate-provider-commercial-usage-report)
