# Slice 48 Design: Provider Analytics Aggregation And Dashboard

**Status:** Draft for implementation  
**Date:** 2026-05-16  
**Phase:** Phase 5 - Marketplace And Commercialization Readiness

## Context

Phase 5 adds marketplace and commercialization foundations on top of the controlled registry, provider onboarding, security, audit, and runtime policy work from earlier phases. Slice 46 added reviewed marketplace listing persistence and MCP Nexus admin publishing. Slice 47 added the authenticated end-user marketplace discovery surface.

Slice 48 adds the first provider-facing analytics surface. Provider developers need enough aggregate usage and operational visibility to improve their MCP integrations, but they must never receive user-sensitive data, prompt contents, raw tool arguments, provider responses, tokens, authorization codes, cookies, session identifiers, endpoint URLs, or raw audit metadata.

This slice is intentionally not a billing system. Slice 51 owns commercial usage reports and commercial profile metadata.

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

Give active provider developers a safe provider-owned analytics dashboard and API that answers:

- How many provider tool calls happened in a bounded time window?
- How many calls were allowed, denied, failed, or required confirmation/reconnect?
- Which safe denial categories are trending?
- What latency bands are visible from already-masked audit events?
- What listing engagement counts can be shown safely?
- What validation health applies to the provider's MCP submissions/endpoints?
- When were analytics generated, and how fresh is the source data?

## Non-Goals

Slice 48 does not add:

- billing, pricing, or revenue reports;
- payment execution;
- raw audit event export;
- user-level drill-down;
- prompt, tool argument, or provider response inspection;
- organization marketplace policy controls;
- public marketplace analytics;
- provider self-service production approval;
- long-running asynchronous rollup workers unless needed by a later scale requirement.

## Actors And Authorization

### Provider Developer

An authenticated user with an active provider developer membership can read analytics only for the provider they belong to.

Allowed roles:

- `developer`
- `owner`

Required membership state:

- `active`

### MCP Nexus Admins

MCP Nexus admin views are out of scope for Slice 48. Admin operational summaries already exist through admin operations and audit views. Slice 48 is provider-facing.

### End Users

End users cannot access provider analytics unless they also have an active provider developer membership.

## Ownership Rules

Provider analytics are scoped by provider ID from the active developer membership. The API must never accept provider slug alone as an authority. Slug may appear in route labels and safe DTOs, but server-side authorization checks must resolve and enforce active membership against provider ID.

Direct requests for an unowned provider return `403 provider_analytics_forbidden` or a safe `404 provider_analytics_not_found` when the service cannot distinguish missing vs unowned without leaking existence. The route must not call the analytics repository until membership is validated.

## Data Sources

Slice 48 reads only existing lower-risk sources:

- `audit_events` for runtime/tool/listing engagement aggregates.
- `providers`, `mcp_servers`, `mcp_tools`, and active endpoint metadata for safe provider and tool counts.
- `mcp_endpoint_validation_runs` for latest validation status by provider-owned MCP submission.
- `marketplace_listings` for listing status and published state counts.
- `provider_developer_memberships` for provider ownership.

No raw provider MCP response body, prompt, token, session cookie, authorization code, endpoint URL, auth config ref, or raw validation body may be exposed.

## Aggregation Strategy

Slice 48 uses a bounded query-layer projection over existing audit/runtime events instead of introducing a persistent rollup table. This keeps scope small while preserving a clean port for a later asynchronous rollup worker.

The query layer must be constrained by:

- configured runtime environment;
- active provider membership;
- requested time range clamped to configured retention;
- configured bucket size;
- maximum bucket count.

Indexes should be added where needed for production-grade read performance over the current audit table:

- environment, created_at;
- target_type, target_id, created_at;
- metadata provider identifiers where practical for PostgreSQL JSONB queries.

If the database cannot efficiently support the metadata expression in a portable test environment, the repository must keep query shapes bounded and covered by tests that prove it does not perform unbounded reads.

## Configuration

New configuration must be environment-driven and have conservative defaults:

- `PROVIDER_ANALYTICS_RETENTION_DAYS`: default `30`, minimum `1`, maximum `366`.
- `PROVIDER_ANALYTICS_DEFAULT_BUCKET`: default `day`; allowed `hour`, `day`.
- `PROVIDER_ANALYTICS_MAX_BUCKETS`: default `90`, minimum `1`, maximum `744`.
- `PROVIDER_ANALYTICS_EXPORT_ENABLED`: default `true` for local/dev, still RBAC protected.
- `PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD`: default `3`, minimum `0`, maximum `20`.

The implementation must not hardcode provider names, MCP server names, business categories, or environment-specific values.

Small-count suppression is part of the safety boundary. Counts below
`PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD` must be returned as suppressed counts, not exact raw values,
unless the configured threshold is `0` for explicitly lower-risk local development. Suppression applies
to top-level totals, latency band counts, validation health counts, bucketed trend rows, and category
breakdown rows. A positive count below the configured threshold must be returned as `0` and marked suppressed
through the nearest containing object. Exact `0` counts may be returned with `"suppressed": false`. Counts
equal to or greater than the threshold may be returned with `"suppressed": false`.

Suppressed category rows must use the shape
`{ "category": "<safe_category>", "count": 0, "suppressed": true }`. Suppressed bucket rows must set every
suppressed count field to `0` and set `"suppressed": true`. Suppressed top-level totals, latency bands, and
validation health objects must set suppressed positive count fields to `0` and set `"suppressed": true`.
The top-level `privacy.suppressed` value must be `true` if any response field was suppressed.

## API

Add provider-owned analytics routes under the existing authenticated developer API surface.

### `GET /developer/providers/:providerId/analytics`

Returns a safe aggregate analytics summary for one provider.

Query parameters:

- `environment`: optional, defaults to configured runtime environment. Requests outside the configured environment are rejected.
- `from`: optional ISO UTC datetime. Defaults to `to - retention`.
- `to`: optional ISO UTC datetime. Defaults to now.
- `bucket`: optional `hour` or `day`. Defaults from config.

Response shape:

```json
{
  "provider": {
    "id": "provider_123456789abc",
    "slug": "pinecommerce",
    "displayName": "Pinecommerce"
  },
  "environment": "local",
  "window": {
    "from": "2026-05-01T00:00:00.000Z",
    "to": "2026-05-16T00:00:00.000Z",
    "bucket": "day",
    "retentionDays": 30
  },
  "generatedAt": "2026-05-16T00:00:00.000Z",
  "freshness": {
    "lastEventAt": "2026-05-15T18:00:00.000Z",
    "stalenessSeconds": 21600
  },
  "privacy": {
    "smallCountThreshold": 3,
    "suppressed": false
  },
  "totals": {
    "toolCallCount": 42,
    "allowedCount": 32,
    "deniedCount": 6,
    "errorCount": 4,
    "confirmationRequiredCount": 3,
    "reconnectRequiredCount": 3,
    "listingViewCount": 0,
    "connectStartCount": 0,
    "validationPassCount": 3,
    "validationFailCount": 3
  },
  "latencyBands": {
    "under250Ms": 12,
    "under1000Ms": 18,
    "under5000Ms": 8,
    "over5000Ms": 4,
    "unknown": 0
  },
  "denialReasons": [
    { "category": "permission_denied", "count": 3, "suppressed": false },
    { "category": "rate_limited", "count": 3, "suppressed": false }
  ],
  "buckets": [
    {
      "start": "2026-05-15T00:00:00.000Z",
      "end": "2026-05-16T00:00:00.000Z",
      "toolCallCount": 12,
      "allowedCount": 6,
      "deniedCount": 3,
      "errorCount": 3,
      "confirmationRequiredCount": 3,
      "reconnectRequiredCount": 0,
      "listingViewCount": 0,
      "connectStartCount": 0,
      "suppressed": false
    }
  ],
  "validationHealth": {
    "latestStatus": "passed",
    "passedCount": 3,
    "failedCount": 3,
    "suppressed": false,
    "lastRunAt": "2026-05-15T12:00:00.000Z"
  }
}
```

### `GET /developer/providers/:providerId/analytics/report`

Returns the same safe aggregate model plus export metadata for a provider-owned report summary. It is not a billing report and must be clearly labeled as a provider analytics report.

Additional response fields:

```json
{
  "report": {
    "kind": "provider_analytics_summary",
    "format": "json",
    "generatedBy": "provider_developer",
    "containsUserLevelData": false,
    "containsRawPayloads": false,
    "containsSecrets": false
  }
}
```

## Safe Metric Definitions

### Tool Calls

Count from:

- `mcp.tool_call_completed`
- `mcp.tool_call_failed`
- `mcp.tool_call_decision`
- `runtime.tool_call_denied`
- `runtime.kill_switch_denied`
- `runtime.rate_limit_denied`

The provider is identified by safe audit metadata such as `providerId` or `providerSlug` already written by runtime router decisions. If provider identity cannot be resolved safely, the event is excluded.

### Listing Engagement

Count from safe marketplace audit events only when they already exist and contain a safe provider/listing target:

- `MARKETPLACE_LISTING_ACCESS_DENIED` can contribute to denied marketplace access counts.

Slice 48 must not invent browser tracking, cookies, user-level marketplace analytics, or synthetic connect-start events. Until a later slice adds explicit safe listing-view or connect-start audit events, `listingViewCount` and `connectStartCount` must be returned as `0` with no attempt to infer them from page requests, connector URLs, or raw logs. Repository and API tests must lock this behavior.

### Validation Health

Read latest `mcp_endpoint_validation_runs` for provider-owned MCP submissions. Return counts and latest status only; do not return raw check output or endpoint URLs.

### Latency Bands

Use numeric `durationMs` in audit metadata only when it is finite and non-negative. Never expose exact per-call latency rows. Bucket into:

- `<250ms`
- `250ms-999ms`
- `1000ms-4999ms`
- `>=5000ms`
- `unknown`

### Denial Categories

Map low-level reasons into safe categories:

- `permission_denied`
- `policy_denied`
- `confirmation_required`
- `reconnect_required`
- `rate_limited`
- `runtime_safety_blocked`
- `provider_unavailable`
- `not_found_or_disabled`
- `unknown`

Do not expose raw provider error codes unless they are already part of a safe enum.

## DTO Safety Rules

Provider analytics DTOs may include:

- provider masked ID, slug, display name;
- environment;
- date range and bucket;
- aggregate counts;
- safe categories;
- validation status enum;
- generated/freshness timestamps.
- privacy suppression metadata.

Provider analytics DTOs must not include:

- raw user IDs or masked per-user identifiers;
- request IDs;
- session IDs;
- auth state IDs;
- endpoint URLs;
- auth config refs;
- token references;
- raw tool arguments;
- raw provider responses;
- raw prompt or user message text;
- raw audit metadata;
- raw validation check output;
- raw review comments.

## Audit Requirements

Analytics read/export is audit-eligible because it gives a provider usage visibility.

Add explicit safe audit event types:

- `developer.provider_analytics_accessed`
- `developer.provider_analytics_exported`

Audit metadata must be strict and safe:

- `providerId`
- `providerSlug`
- `environment`
- `bucket`
- `windowDays`
- `reportKind` for report export
- `reasonCode`

No raw query strings, request IDs in metadata, user-level counts keyed by user, or payload fragments.

## Observability Requirements

Analytics read/export is observability-eligible because it touches request handling, database aggregation, and operational dashboard behavior.

The API should log safe structured diagnostics through existing request logging boundaries:

- route name;
- environment;
- provider slug when membership is validated;
- bucket size;
- window day count;
- result count size;
- repository failure category.

Logs must not include raw `from`, `to`, search text, tokens, endpoint URLs, raw metadata, or user-specific details beyond existing request correlation.

## Web UX

Add a provider analytics tab to the developer portal:

- Navigation label: `Analytics`
- Route: `/developer/analytics`

Dashboard requirements:

- Provider selector based on active memberships.
- Summary cards for total calls, allow/deny/error counts, confirmation/reconnect counts, and validation health.
- Trend section using bucketed data.
- Denial category list.
- Safe report summary action that calls the report endpoint and renders export metadata.
- Empty state when no events exist.
- Denied/sign-in states reuse existing developer portal behavior.

The UI must not render raw IDs except masked provider identifiers returned by the API. It must not construct links to endpoint URLs or expose raw audit metadata.

## Raw Versus Masked Provider IDs

The route path accepts the raw provider UUID because the server must compare it against active
`provider_developer_memberships.provider_id`. The raw UUID is an input authority token only inside the
authenticated API boundary and repository query layer. The response must never echo that raw UUID. API and web
DTOs must return the provider ID transformed by `maskAuditProviderId`, along with safe slug/display name fields.
OpenAPI and web tests must assert that response provider IDs match the `provider_[a-f0-9]{12}` pattern.

## Documentation And OpenAPI

Add generated OpenAPI entries for:

- `GET /developer/providers/:providerId/analytics`
- `GET /developer/providers/:providerId/analytics/report`

Add Docusaurus provider onboarding documentation that explains:

- analytics are aggregated;
- no user-level or raw payload data is exposed;
- time windows and retention are environment-configured;
- report summaries are not billing reports.

## Acceptance Criteria

Slice 48 is complete only when:

- Provider developers can read analytics only for active provider memberships.
- Analytics are bounded by environment, retention, and bucket limits.
- Analytics DTOs contain only safe aggregate data.
- Report summaries are safe, RBAC protected, and audited.
- Analytics access/export writes masked audit events.
- Aggregation failures produce safe errors and observable diagnostics.
- Developer portal includes analytics navigation and dashboard states.
- OpenAPI and docs are generated/updated.
- TDD, spec, code quality, audit, observability, and security reviews are completed after each task.
- Final verification passes before merge.

## Residual Boundary

Commercial usage reports, plan metadata, billing-account references, and commercial operator APIs remain Slice 51. A future async timeseries/rollup architecture may replace the query-layer projection when production volume requires it, but Slice 48 must keep a repository/service boundary that allows that replacement without changing API contracts.
