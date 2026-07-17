---
id: verification-badges
title: Verification badges
sidebar_label: Verification badges
---

# Verification badges

Verification badges are MCP Nexus-reviewed trust signals for marketplace listings.
They summarize completed checks without exposing raw evidence, provider
payloads, endpoint details, private reviewer notes, or credential material.

Badges are scoped to an environment. A lower-environment badge means MCP Nexus
reviewed evidence for that local, development, or UAT scope only. It does not
mean the production listing is approved, published, or ready for customer use.

## Badge catalog

MCP Nexus owns the badge catalog in code. Provider developers can read badge
status for owned marketplace listings, but they cannot create new badge types or
grant badges.

| Badge key | Label | Meaning | Grant scope |
| --- | --- | --- | --- |
| `identity_verified` | Identity verified | MCP Nexus verified the provider identity for the scoped environment. | Approved or published listings in local, development, UAT, or production. |
| `oauth_verified` | OAuth verified | MCP Nexus verified the provider OAuth setup for the scoped environment. | Approved or published listings in local, development, UAT, or production. |
| `security_reviewed` | Security reviewed | MCP Nexus security reviewed the listing for the scoped environment. | Published listings in local, development, UAT, or production. |
| `production_ready` | Production ready | MCP Nexus security approved production marketplace readiness. | Published production listings only. |
| `data_handling_reviewed` | Data handling reviewed | MCP Nexus reviewed safe data handling for the scoped environment. | Published listings in local, development, UAT, or production. |

## Role requirements

Provider developers need the `provider_developer` role plus active provider
membership to read badge status for an owned marketplace listing.

MCP Nexus admins can read badge history and grant standard badges. Security-sensitive
badges require `mcp_nexus_security_admin` capability. Provider developers cannot
self-approve badge evidence, grant badges, revoke badges, or bypass listing
status and environment eligibility checks.

## Evidence guidance

Badge evidence should be a short, safe summary that lets MCP Nexus reviewers and
provider developers understand what was reviewed. Use stable operational
identifiers, environments, dates, review checklist names, validation result
states, and sanitized support references.

Do not include secrets, tokens, refresh_token values, authorization code values,
passwords, API keys, cookies, session identifiers, endpoint credentials, private
hostnames, raw provider payloads, raw logs, customer data, prompt text, or
internal security notes in badge evidence summaries, screenshots, tickets,
review comments, docs, or support messages.

Provider-facing badge status can be:

- `active`: MCP Nexus has granted the badge for the listed environment.
- `missing`: the listing does not yet have that badge for the environment.
- `blocked`: the listing status or environment is not eligible for that badge.

Missing or blocked badge guidance is advisory. It does not replace MCP Nexus review,
production approval, security classification, or runtime enablement.

## Lower-environment scope

Local, development, and UAT badge evidence is useful for provider readiness and
review preparation. It must stay clearly labeled with its environment and must
not be reused as production evidence unless MCP Nexus explicitly repeats or accepts
the review for production.

The `production_ready` badge is intentionally production-only. Other badges can
exist in lower environments, but those badges do not imply production trust,
customer availability, billing readiness, or enterprise approval.

## API reference

- [List developer-visible badge status for an owned marketplace listing](/api-reference/generated/list-developer-visible-badge-status-for-an-owned-marketplace-listing)
- [List marketplace verification badge history for MCP Nexus admin review](/api-reference/generated/list-marketplace-verification-badge-history-for-mcp-nexus-admin-review)
- [Grant an MCP Nexus-reviewed marketplace verification badge](/api-reference/generated/grant-a-mcp-nexus-reviewed-marketplace-verification-badge)
- [Revoke an active marketplace verification badge](/api-reference/generated/revoke-an-active-marketplace-verification-badge)
