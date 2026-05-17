# Slice 51 Commercial Readiness And Usage Reporting Design

## Goal

Prepare Pine Connect for commercial operations by adding provider commercial profiles and safe usage reports that can support future billing workflows without storing payment credentials or executing payments.

## Product Boundary

Slice 51 is not a payment slice. It does not add payment gateway routing, x402 payment execution, subscriptions, invoices, settlement, revenue share, or checkout flows. It stores only commercial metadata and safe aggregate usage report artifacts.

Commercial metadata is operator-facing:

- provider commercial status
- plan key
- billing account reference as an opaque non-secret reference
- billing contact reference as an opaque non-secret reference
- environment-specific effective dates
- safe operator notes summary

Usage reports are aggregate-only. They must not include raw user IDs, prompts, tool arguments, provider responses, tokens, auth codes, cookies, endpoint URLs, payment credentials, or raw audit metadata.

## Roles And Access

Add `pine_commercial_operator` as a Pine Connect role. This role can read and mutate commercial profile metadata and generate/read safe usage report artifacts.

`pine_admin` can read commercial profile/report state, but mutation and report generation are reserved for `pine_commercial_operator`. `pine_readonly_admin` can read only if the API response is already safe aggregate metadata. `end_user`, `provider_developer`, and `organization_admin` cannot access commercial APIs.

Server-side RBAC is the source of truth. UI navigation does not grant access.

## Data Model

Add two tables:

`provider_commercial_profiles`

- `id`
- `provider_id`
- `environment`
- `plan_key`
- `commercial_status`
- `billing_account_ref`
- `billing_contact_ref`
- `effective_from`
- `effective_until`
- `safe_notes`
- `created_by_user_id`
- `updated_by_user_id`
- `created_at`
- `updated_at`

`commercial_usage_reports`

- `id`
- `provider_id`
- `environment`
- `period_start`
- `period_end`
- `report_kind`
- `format`
- `artifact`
- `generated_by_user_id`
- `generated_at`
- `created_at`

`artifact` stores only validated aggregate JSON. It must include metadata proving it is safe:

- `containsUserLevelData: false`
- `containsRawPayloads: false`
- `containsSecrets: false`
- `containsPaymentCredentials: false`

Uniqueness:

- one active commercial profile per provider/environment
- one usage report per provider/environment/period/report kind unless regeneration explicitly replaces the artifact

Indexes:

- profile lookup by provider/environment
- profile list by environment/status
- report list by provider/environment/period

## Domain Schemas

Commercial plan keys:

- `sandbox`
- `pilot`
- `growth`
- `enterprise`

Commercial statuses:

- `not_configured`
- `evaluation`
- `active`
- `suspended`
- `retired`

Report kinds:

- `provider_usage_summary`

Report format:

- `json`

Billing references are opaque references, not credentials. They may identify a row in a future billing provider, but they cannot contain URLs, tokens, secrets, API keys, card data, UPI IDs, emails, phone numbers, or raw payment metadata.

## Usage Report Generation

Usage reports are generated from existing safe aggregate provider analytics. The commercial service asks the provider analytics repository for one provider/environment/period window and copies only safe aggregate fields into the commercial report artifact.

Report period rules:

- `periodStart` and `periodEnd` are required ISO datetimes.
- `periodEnd` must be after `periodStart`.
- The maximum report window is environment-configured.
- Reports are scoped to one environment.
- Reports cannot include data outside configured provider analytics retention.

The first implementation uses synchronous generation from the safe aggregate query layer. It does not introduce a payment or invoice queue. A later slice may move report generation to BullMQ if report generation becomes expensive.

## API Surface

All routes live under `/admin/commercial` and require an authenticated admin session.

- `GET /admin/commercial/profiles?environment=&status=`
  Lists safe commercial profile rows.
- `GET /admin/commercial/providers/:providerId/profile?environment=`
  Reads one provider commercial profile.
- `PUT /admin/commercial/providers/:providerId/profile`
  Upserts commercial metadata.
- `POST /admin/commercial/providers/:providerId/usage-reports`
  Generates a safe usage report artifact.
- `GET /admin/commercial/usage-reports/:reportId`
  Reads one safe usage report artifact.

Responses must never return payment credentials, endpoint URLs, auth refs, raw billing provider payloads, raw audit metadata, raw analytics events, or user-level data.

## UI Surface

Add an admin `Commercial` page. It provides:

- commercial profile overview by provider/environment
- safe profile edit controls for commercial operators
- usage report generation controls
- report artifact preview with explicit safety flags
- denied state for non-commercial operators

The UI uses existing admin shell patterns and API client masking checks. UI state is not an authorization boundary.

## Audit

Add strict safe audit metadata for:

- `commercial.provider_profile_access_denied`
- `commercial.provider_profile_updated`
- `commercial.usage_report_generated`
- `commercial.usage_report_exported`

Audit metadata includes request ID, actor user ID when available, provider ID/slug, environment, report ID when applicable, report kind, period, decision, and safe reason code.

Audit metadata must reject:

- tokens, API keys, cookies, passwords, secrets
- payment credentials
- authorization codes or OAuth state
- endpoint URLs
- raw billing provider payloads
- raw report JSON outside safe aggregate identifiers
- raw user identifiers in report detail

## Observability

Route logs and audit events must carry request IDs. Errors return safe user-actionable messages and do not include secrets or raw payloads. Report generation failures return a generic unavailable response and are auditable when access was authorized.

The repository uses bounded queries and does not scan raw audit events directly in route handlers.

## Documentation

Add generated OpenAPI docs and a Docusaurus operations guide explaining:

- commercial profile purpose
- billing reference boundary
- usage report safety model
- how to generate local reports
- what is deliberately out of scope

## Acceptance Criteria

- Payment credentials are not stored.
- Usage reports contain only safe aggregates.
- Commercial APIs are server-side RBAC gated.
- Commercial reports are scoped by environment and period.
- Commercial profile changes and report exports are audited.
- Admin UI shows safe profile/report state without exposing hidden payment or provider data.
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, focused DB/API/web/audit tests, and docs build pass.

