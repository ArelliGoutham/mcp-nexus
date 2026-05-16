---
id: provider-analytics
title: Provider analytics
sidebar_label: Provider analytics
---

# Provider analytics

Provider analytics give active provider developers a privacy-safe view of how
their Pine Connect integrations are being used. The dashboard and API expose
aggregate counts only. They are designed for operational review, support
triage, and marketplace readiness, not billing or customer-level reporting.

## Access boundary

Provider analytics are scoped by active provider membership. A developer can
read analytics only for providers where they have an active membership. Pine
Connect returns the same safe denial message whether the provider is missing,
disabled, or not owned by the caller.

The API also enforces the current Pine Connect environment. A local API cannot
read production analytics, and a production API cannot be tricked into reading a
lower-environment analytics window through request parameters.

## Aggregate-only data

Analytics responses contain:

- tool call, allow, deny, error, confirmation, and reconnect counts.
- marketplace listing views and connector start counts.
- latency bands.
- denial categories.
- time buckets.
- validation pass/fail health.
- freshness and retention metadata.

Responses do not include raw user IDs, prompts, tool arguments, provider
responses, endpoint URLs, request IDs, tokens, auth codes, cookies, session
identifiers, provider OAuth material, or raw payloads.

Provider IDs are masked as `provider_<hash>` in analytics payloads. Raw provider
UUIDs remain internal audit targets only.

## Retention and buckets

The API uses environment configuration for retention and bucketing:

- `PROVIDER_ANALYTICS_RETENTION_DAYS`
- `PROVIDER_ANALYTICS_DEFAULT_BUCKET`
- `PROVIDER_ANALYTICS_MAX_BUCKETS`
- `PROVIDER_ANALYTICS_EXPORT_ENABLED`
- `PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD`

Supported bucket values are `hour` and `day`. API responses are bounded by the
configured retention window and maximum bucket count so dashboards cannot pull
unbounded audit history.

## Small-count suppression

Pine Connect suppresses low non-zero counts when a configured small-count
threshold applies. Suppressed rows return `0` with `suppressed: true`; exact
zero counts stay unsuppressed. Counts at or above the threshold are returned as
aggregates.

Suppression can appear on totals, latency bands, denial categories, time
buckets, and validation health. The developer dashboard displays a privacy note
when any part of the response is suppressed.

## Report summary

The report endpoint returns the same aggregate analytics with report metadata:

- `kind: provider_analytics_summary`
- `format: json`
- `generatedBy: provider_developer`
- `containsUserLevelData: false`
- `containsRawPayloads: false`
- `containsSecrets: false`

The report summary is safe for provider operations review, but it is not a
billing statement, settlement report, SLA credit source, or commercial invoice.
Commercial reporting remains a separate future slice.

## API reference

- [Read developer provider analytics](/api-reference/generated/read-developer-provider-analytics)
- [Export developer provider analytics report](/api-reference/generated/export-developer-provider-analytics-report)
