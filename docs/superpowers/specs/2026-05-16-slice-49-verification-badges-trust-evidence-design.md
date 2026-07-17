# Slice 49 Design: Verification Badges And Trust Evidence

**Status:** Draft for implementation  
**Date:** 2026-05-16  
**Phase:** Phase 5 - Marketplace And Commercialization Readiness

## Context

Phase 5 adds a reviewed marketplace on top of MCP Nexus's registry, provider onboarding, security, audit, and runtime controls. Slices 46 and 47 added marketplace listing review and authenticated end-user discovery. Slice 48 added provider-owned aggregate analytics.

Slice 49 adds verification badges that summarize MCP Nexus-reviewed trust evidence for marketplace listings. Badges help users understand which listings have completed identity, OAuth, security, production, or data-handling checks without exposing raw evidence, provider payloads, endpoint URLs, token material, or private review notes.

Badges are not provider self-assertions. They are MCP Nexus trust records granted and revoked by authorized MCP Nexus admins. Security-sensitive badges require `pine_security_admin`.

## Required Process

Phase 5 implementation remains subagent-driven only. Every implementation task must include:

- TDD with a red test before implementation.
- Spec compliance review.
- Code quality and architecture review.
- Audit eligibility review.
- Observability eligibility review.
- Security and masking review.
- Focused verification before the task is marked complete.

All work must follow `docs/engineering/agent-development-process.md`.

## Goals

Add a safe, evidence-backed badge model that answers:

- Which trust badges can MCP Nexus grant to marketplace listings?
- Which published listing badges are visible to end users?
- Which badges are active, revoked, missing, or blocked for provider developers?
- Which admin role is required to grant or revoke a sensitive badge?
- What safe evidence summary explains a badge without leaking secrets?
- How are badge grants and revokes audited?
- How does an environment-scoped badge avoid implying production trust?

## Non-Goals

Slice 49 does not add:

- automatic external certification ingestion;
- provider self-service badge grant;
- third-party attestation verification;
- payment/commercial status badges;
- organization policy decisions;
- billing reports;
- public marketplace production launch workflow;
- free-form marketing claims.

## Actors And Authorization

### End User

Authenticated end users can see only active, public-safe badges attached to published marketplace listings visible to them.

End users never see:

- raw evidence summaries containing sensitive material;
- revoked badge history;
- internal reviewer IDs;
- raw provider payloads;
- endpoint URLs or auth refs;
- security admin notes.

### Provider Developer

Authenticated provider developers can see badge status and missing evidence guidance only for listings owned by active provider memberships.

Provider developers cannot grant, revoke, or edit badges. Provider-facing badge guidance must be safe and non-secret.

### MCP Nexus Admin

`pine_admin` can grant or revoke standard badges when listing policy allows it.

### MCP Nexus Security Admin

`pine_security_admin` is required for sensitive badges. Security admin can grant or revoke every badge, subject to listing state and environment-scope policy.

### Readonly Admin

`pine_readonly_admin` can read badge status but cannot mutate badges.

## Badge Catalog

The badge catalog is code-owned and stable. Badge keys are not free-form database values from the UI.

Initial badge keys:

| Key | Label | Sensitivity | Listing Requirement | Public Meaning |
| --- | --- | --- | --- | --- |
| `identity_verified` | Identity verified | standard | approved or published | MCP Nexus verified the provider identity for the scoped environment. |
| `oauth_verified` | OAuth verified | standard | approved or published | MCP Nexus verified the provider OAuth setup for the scoped environment. |
| `security_reviewed` | Security reviewed | security-sensitive | published | MCP Nexus security reviewed the listing for the scoped environment. |
| `production_ready` | Production ready | security-sensitive | published and `prod` scope | MCP Nexus security approved production marketplace readiness. |
| `data_handling_reviewed` | Data handling reviewed | security-sensitive | published | MCP Nexus reviewed safe data handling for the scoped environment. |

Badge records must include an explicit environment scope. Lower-environment scopes (`local`, `dev`, `uat`) must never be rendered or described as production trust. `production_ready` can only be granted for `prod`.

## Persistence

Add badge assignment persistence separate from listing status.

Each persisted badge record contains:

- stable ID;
- marketplace listing ID;
- badge key;
- environment scope;
- safe evidence summary;
- status: `active` or `revoked`;
- grant actor ID;
- revoke actor ID, nullable;
- grant timestamp;
- revoke timestamp, nullable;
- update timestamp.

Persistence rules:

- only one active badge can exist per listing, badge key, and environment scope;
- historical revoked rows are retained for auditability;
- active badge rows are returned to user-facing marketplace reads;
- revoked badge rows are visible only to admin reads;
- provider developer reads receive safe status summaries, not raw grant/revoke actor IDs.

## Evidence Summary Safety

Badge evidence summaries are admin-supplied but must be normalized and screened before storage.

Evidence summaries must:

- be short, plain text, and bounded;
- explain only safe validation outcome;
- not include endpoint URLs, access tokens, refresh tokens, auth codes, API keys, passwords, cookies, session IDs, phone numbers, email addresses unless already part of a public provider support identity, raw provider responses, raw payloads, prompt text, or internal incident notes;
- reject values flagged by `isSensitiveMetadataStringValue`;
- reject likely URL-bearing, token-bearing, or JSON-payload evidence.

User-facing and provider-facing DTOs include evidence summary only after the same sanitizer has accepted it. Admin reads may show the safe summary but never raw unsafe input.

## Listing State Policy

Badge grants are blocked when listing state does not meet the catalog requirement:

- `identity_verified` and `oauth_verified`: listing must be `approved` or `published`.
- `security_reviewed` and `data_handling_reviewed`: listing must be `published`.
- `production_ready`: listing must be `published` and environment scope must be `prod`.

Badges cannot be granted to listings whose provider or MCP server is inactive. The grant service must read the listing through the admin marketplace repository boundary and must not trust UI-provided provider/MCP state.

Revocation is allowed for active badges when the actor has the required capability for that badge.

## API

### Admin APIs

Add badge APIs under the admin marketplace surface:

- `GET /admin/marketplace/listings/:listingId/badges`
- `POST /admin/marketplace/listings/:listingId/badges`
- `POST /admin/marketplace/listings/:listingId/badges/:badgeId/revoke`

Grant payload:

```json
{
  "badgeKey": "identity_verified",
  "environment": "local",
  "evidenceSummary": "Provider identity verified against MCP Nexus local registry evidence."
}
```

Revoke payload:

```json
{
  "reason": "Evidence expired for this environment."
}
```

Admin responses return:

- active and revoked badge records;
- catalog entries and requirements;
- safe status reasons for blocked grant attempts.

### Developer APIs

Add provider-owned badge status under the developer marketplace surface:

- `GET /developer/marketplace-listings/:listingId/badges`

Response returns:

- active badge summaries;
- catalog entries;
- missing evidence guidance;
- blocked state reasons;
- no raw internal reviewer notes;
- no actor IDs.

### User Marketplace APIs

Existing user marketplace list/detail responses include active public-safe badge summaries:

```json
{
  "badges": [
    {
      "key": "identity_verified",
      "label": "Identity verified",
      "environment": "local",
      "summary": "Provider identity verified for local testing.",
      "grantedAt": "2026-05-16T00:00:00.000Z"
    }
  ]
}
```

The UI must make environment scope visible. Lower-environment badges must not use production-language labels.

## Audit

Add strict audit events:

- `MARKETPLACE_BADGE_GRANTED`
- `MARKETPLACE_BADGE_REVOKED`
- `MARKETPLACE_BADGE_ACCESS_DENIED`

Metadata must include only safe fields:

- listing ID;
- provider ID and slug;
- MCP server ID and slug;
- badge key;
- environment;
- status transition or action;
- reason code.

Audit metadata must not include raw evidence summaries, actor email, endpoint URLs, auth refs, tokens, provider payloads, raw review comments, or UI form input.

## Observability

Badge mutations are security-sensitive admin operations. Routes/services must preserve request IDs through audit events and safe errors.

Operationally useful observations:

- badge grant denied because role is insufficient;
- badge grant denied because listing state is ineligible;
- badge grant denied because evidence summary is unsafe;
- badge revoke denied because record is missing or already revoked.

The implementation should use existing request/audit boundaries rather than adding new logging sinks.

## UI

### End-User Marketplace

Marketplace listing cards and details show concise badge chips:

- label;
- environment scope;
- optional safe summary on detail pages.

Cards must not become cluttered. Badge display is secondary to listing title and connect action.

### Developer Portal

Developer marketplace listing rows show:

- active badge count;
- missing required badge guidance;
- environment-scoped status.

Developer copy must make clear that MCP Nexus grants badges after review.

### Admin Portal

Admin marketplace review cards show:

- current badges;
- grant controls from the code-owned catalog;
- revoke controls for active badges;
- blocked/eligible state reasons;
- security-sensitive labels for badges requiring `pine_security_admin`.

## Security And Masking Requirements

- No provider token, refresh token, auth code, password, API key, cookie, or session ID in badge DTOs, audit metadata, logs, docs examples, or generated OpenAPI examples.
- No endpoint URLs or auth refs in badge DTOs.
- No raw provider payloads or raw validation evidence.
- No lower-environment badge can imply production readiness.
- UI hiding is not authorization; all mutation gates are server-side.
- Generated docs must use synthetic examples.

## Verification

Required verification:

- DB tests for grant/revoke persistence and active-only user projections.
- Service tests for admin/security admin capability gates.
- Service tests for listing state policy.
- Service tests for evidence summary masking/rejection.
- Route tests for admin grant/revoke, developer badge status, user marketplace badge projection.
- Web client/component tests for badge rendering and lower-environment labels.
- OpenAPI generation test for new routes and absence of sensitive schema fields.
- Full lint, typecheck, test, docs build, and whitespace checks before merge.

## Residual Boundary

Slice 50 adds organization marketplace policy controls and runtime exposure policy integration. Slice 49 must not implement org policy templates, billing, or commercial reports.
