# Phase 5 Marketplace Release Evidence

Generated at: 2026-05-17T00:00:00.000Z
Local release status: pass
Production rollout status: blocked
Command evidence status: pending

## Local Release Evidence

| Group | Status | Evidence |
| --- | --- | --- |
| marketplace_listing_review | pass | 5 source artifact(s) checked; markers required: marketplace listing, review, publish, audit |
| user_marketplace_discovery | pass | 5 source artifact(s) checked; markers required: marketplace, published, organization_policy_blocked, safe |
| provider_analytics | pass | 5 source artifact(s) checked; markers required: provider analytics, aggregate, privacy, report |
| verification_badges | pass | 5 source artifact(s) checked; markers required: verification badge, evidence, security_sensitive, production_ready |
| organization_policy_enforcement | pass | 6 source artifact(s) checked; markers required: organization marketplace policy, runtime, template, fails closed |
| commercial_usage_reporting | pass | 5 source artifact(s) checked; markers required: commercial, usage report, aggregate, commercial_usage_report_generated |
| audit_observability_masking | pass | 5 source artifact(s) checked; markers required: audit, masked, sensitive, observability |
| docs_openapi | pass | 8 source artifact(s) checked; markers required: openapi, marketplace, analytics, commercial, organization |

## Production Rollout Evidence

| Group | Status | Evidence |
| --- | --- | --- |
| production_marketplace_approval | pending | Operator has not supplied sanitized production marketplace approval evidence for this release gate run. |
| production_policy_validation | pending | Operator has not supplied sanitized production organization policy validation evidence. |
| production_provider_commercial_approval | pending | Operator has not supplied sanitized production provider commercial readiness evidence. |
| production_observability_routing | pending | Operator has not supplied sanitized production observability routing evidence. |
| production_rollout_rollback | pending | Operator has not supplied sanitized production rollout and rollback evidence. |

## Command Evidence

| Check | Status | Evidence |
| --- | --- | --- |
| node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm smoke:phase5:marketplace-release | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm --filter @pine-connect/docs build | pending | Operator has not supplied sanitized command evidence for this release gate run. |

## Local Evidence Details

### Marketplace listing review and publication evidence

- pass: apps/api/src/admin/admin-marketplace-listing-service.ts exists - apps/api/src/admin/admin-marketplace-listing-service.ts source artifact present
- pass: apps/api/src/developer/marketplace-listing-service.ts exists - apps/api/src/developer/marketplace-listing-service.ts source artifact present
- pass: apps/api/src/__tests__/admin-marketplace-listing-route.test.ts exists - apps/api/src/__tests__/admin-marketplace-listing-route.test.ts source artifact present
- pass: apps/api/src/__tests__/developer-marketplace-listing-route.test.ts exists - apps/api/src/__tests__/developer-marketplace-listing-route.test.ts source artifact present
- pass: apps/docs/src/content/docs/admin/marketplace-review.mdoc exists - apps/docs/src/content/docs/admin/marketplace-review.mdoc source artifact present
- pass: marketplace_listing_review marker marketplace listing - marketplace_listing_review marker present: marketplace listing
- pass: marketplace_listing_review marker review - marketplace_listing_review marker present: review
- pass: marketplace_listing_review marker publish - marketplace_listing_review marker present: publish
- pass: marketplace_listing_review marker audit - marketplace_listing_review marker present: audit

### User marketplace discovery evidence

- pass: apps/api/src/marketplace/user-marketplace-service.ts exists - apps/api/src/marketplace/user-marketplace-service.ts source artifact present
- pass: apps/api/src/routes/marketplace-route.ts exists - apps/api/src/routes/marketplace-route.ts source artifact present
- pass: apps/api/src/__tests__/user-marketplace-route.test.ts exists - apps/api/src/__tests__/user-marketplace-route.test.ts source artifact present
- pass: apps/web/src/components/marketplace-listing-grid-view.tsx exists - apps/web/src/components/marketplace-listing-grid-view.tsx source artifact present
- pass: apps/docs/src/content/docs/connectors/marketplace.mdoc exists - apps/docs/src/content/docs/connectors/marketplace.mdoc source artifact present
- pass: user_marketplace_discovery marker marketplace - user_marketplace_discovery marker present: marketplace
- pass: user_marketplace_discovery marker published - user_marketplace_discovery marker present: published
- pass: user_marketplace_discovery marker organization_policy_blocked - user_marketplace_discovery marker present: organization_policy_blocked
- pass: user_marketplace_discovery marker safe - user_marketplace_discovery marker present: safe

### Provider aggregate analytics evidence

- pass: apps/api/src/developer/provider-analytics-service.ts exists - apps/api/src/developer/provider-analytics-service.ts source artifact present
- pass: apps/api/src/__tests__/developer-provider-analytics-route.test.ts exists - apps/api/src/__tests__/developer-provider-analytics-route.test.ts source artifact present
- pass: packages/db/src/developer/kysely-provider-analytics-repository.ts exists - packages/db/src/developer/kysely-provider-analytics-repository.ts source artifact present
- pass: apps/web/src/components/developer/developer-portal-view.tsx exists - apps/web/src/components/developer/developer-portal-view.tsx source artifact present
- pass: apps/docs/src/content/docs/connectors/provider-analytics.mdoc exists - apps/docs/src/content/docs/connectors/provider-analytics.mdoc source artifact present
- pass: provider_analytics marker provider analytics - provider_analytics marker present: provider analytics
- pass: provider_analytics marker aggregate - provider_analytics marker present: aggregate
- pass: provider_analytics marker privacy - provider_analytics marker present: privacy
- pass: provider_analytics marker report - provider_analytics marker present: report

### Marketplace verification badge evidence

- pass: packages/registry/src/marketplace-verification-badges.ts exists - packages/registry/src/marketplace-verification-badges.ts source artifact present
- pass: apps/api/src/admin/admin-marketplace-badge-service.ts exists - apps/api/src/admin/admin-marketplace-badge-service.ts source artifact present
- pass: apps/api/src/__tests__/admin-marketplace-badge-route.test.ts exists - apps/api/src/__tests__/admin-marketplace-badge-route.test.ts source artifact present
- pass: packages/db/src/__tests__/marketplace-verification-badge-repository.test.ts exists - packages/db/src/__tests__/marketplace-verification-badge-repository.test.ts source artifact present
- pass: apps/docs/src/content/docs/connectors/verification-badges.mdoc exists - apps/docs/src/content/docs/connectors/verification-badges.mdoc source artifact present
- pass: verification_badges marker verification badge - verification_badges marker present: verification badge
- pass: verification_badges marker evidence - verification_badges marker present: evidence
- pass: verification_badges marker security_sensitive - verification_badges marker present: security_sensitive
- pass: verification_badges marker production_ready - verification_badges marker present: production_ready

### Organization marketplace policy enforcement evidence

- pass: packages/registry/src/organization-marketplace-policy.ts exists - packages/registry/src/organization-marketplace-policy.ts source artifact present
- pass: apps/api/src/organizations/organization-marketplace-policy-service.ts exists - apps/api/src/organizations/organization-marketplace-policy-service.ts source artifact present
- pass: apps/api/src/__tests__/organization-marketplace-policy-route.test.ts exists - apps/api/src/__tests__/organization-marketplace-policy-route.test.ts source artifact present
- pass: packages/router/src/runtime-policy-service.ts exists - packages/router/src/runtime-policy-service.ts source artifact present
- pass: packages/router/src/__tests__/runtime-policy-service.test.ts exists - packages/router/src/__tests__/runtime-policy-service.test.ts source artifact present
- pass: apps/docs/src/content/docs/admin/organization-policy.mdoc exists - apps/docs/src/content/docs/admin/organization-policy.mdoc source artifact present
- pass: organization_policy_enforcement marker organization marketplace policy - organization_policy_enforcement marker present: organization marketplace policy
- pass: organization_policy_enforcement marker runtime - organization_policy_enforcement marker present: runtime
- pass: organization_policy_enforcement marker template - organization_policy_enforcement marker present: template
- pass: organization_policy_enforcement marker fails closed - organization_policy_enforcement marker present: fails closed

### Commercial usage reporting evidence

- pass: packages/registry/src/commercial-readiness.ts exists - packages/registry/src/commercial-readiness.ts source artifact present
- pass: apps/api/src/admin/admin-commercial-service.ts exists - apps/api/src/admin/admin-commercial-service.ts source artifact present
- pass: apps/api/src/__tests__/admin-commercial-route.test.ts exists - apps/api/src/__tests__/admin-commercial-route.test.ts source artifact present
- pass: packages/db/src/__tests__/commercial-readiness-repository.test.ts exists - packages/db/src/__tests__/commercial-readiness-repository.test.ts source artifact present
- pass: apps/docs/src/content/docs/admin/commercial-readiness.mdoc exists - apps/docs/src/content/docs/admin/commercial-readiness.mdoc source artifact present
- pass: commercial_usage_reporting marker commercial - commercial_usage_reporting marker present: commercial
- pass: commercial_usage_reporting marker usage report - commercial_usage_reporting marker present: usage report
- pass: commercial_usage_reporting marker aggregate - commercial_usage_reporting marker present: aggregate
- pass: commercial_usage_reporting marker commercial_usage_report_generated - commercial_usage_reporting marker present: commercial_usage_report_generated

### Audit, observability, and masking evidence

- pass: packages/audit/src/audit-schemas.ts exists - packages/audit/src/audit-schemas.ts source artifact present
- pass: packages/audit/src/sensitive-metadata.ts exists - packages/audit/src/sensitive-metadata.ts source artifact present
- pass: packages/router/src/masking.ts exists - packages/router/src/masking.ts source artifact present
- pass: packages/router/src/__tests__/masking.test.ts exists - packages/router/src/__tests__/masking.test.ts source artifact present
- pass: docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md exists - docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md source artifact present
- pass: audit_observability_masking marker audit - audit_observability_masking marker present: audit
- pass: audit_observability_masking marker masked - audit_observability_masking marker present: masked
- pass: audit_observability_masking marker sensitive - audit_observability_masking marker present: sensitive
- pass: audit_observability_masking marker observability - audit_observability_masking marker present: observability

### Docs and OpenAPI evidence

- pass: apps/docs/static/openapi/pine-connect-api.json exists - apps/docs/static/openapi/pine-connect-api.json source artifact present
- pass: apps/docs/src/content/api-reference.mdoc exists - apps/docs/src/content/api-reference.mdoc source artifact present
- pass: apps/docs/src/content/docs/changelog/phase-5-marketplace-release-gate.mdoc exists - apps/docs/src/content/docs/changelog/phase-5-marketplace-release-gate.mdoc source artifact present
- pass: apps/docs/src/content/docs/admin/marketplace-review.mdoc exists - apps/docs/src/content/docs/admin/marketplace-review.mdoc source artifact present
- pass: apps/docs/src/content/docs/connectors/marketplace.mdoc exists - apps/docs/src/content/docs/connectors/marketplace.mdoc source artifact present
- pass: apps/docs/src/content/docs/connectors/provider-analytics.mdoc exists - apps/docs/src/content/docs/connectors/provider-analytics.mdoc source artifact present
- pass: apps/docs/src/content/docs/admin/commercial-readiness.mdoc exists - apps/docs/src/content/docs/admin/commercial-readiness.mdoc source artifact present
- pass: apps/docs/src/content/docs/admin/organization-policy.mdoc exists - apps/docs/src/content/docs/admin/organization-policy.mdoc source artifact present
- pass: docs_openapi marker openapi - docs_openapi marker present: openapi
- pass: docs_openapi marker marketplace - docs_openapi marker present: marketplace
- pass: docs_openapi marker analytics - docs_openapi marker present: analytics
- pass: docs_openapi marker commercial - docs_openapi marker present: commercial
- pass: docs_openapi marker organization - docs_openapi marker present: organization

## Production Evidence Details

### Production marketplace launch approval

- pending: Marketplace launch review approval - Pending sanitized approval reference for public marketplace launch readiness.
- pending: Listing publication boundary - Pending sanitized confirmation that providers cannot self-approve production publication.

### Production marketplace policy validation

- pending: Organization policy visibility validation - Pending sanitized evidence that marketplace visibility policy was validated for the target environment.
- pending: Runtime policy validation - Pending sanitized evidence that runtime tool exposure respects organization policy.

### Production provider commercial approval

- pending: Provider commercial readiness review - Pending sanitized approval reference for provider commercial profile and usage reporting readiness.
- pending: Commercial non-payment boundary - Pending sanitized confirmation that production commercial launch does not add payment execution.

### Production observability routing

- pending: Logs, metrics, and audit sinks - Pending sanitized evidence that production marketplace logs, metrics, and audit sinks are configured.
- pending: Alert routing - Pending sanitized evidence that marketplace and commercial alerts route to owned escalation paths.

### Production rollout and rollback evidence

- pending: Staged rollout - Pending sanitized evidence for staged marketplace enablement and launch communications.
- pending: Rollback plan - Pending sanitized rollback criteria and ownership evidence for production marketplace launch.

## Release Boundaries

This report is generated from committed Phase 5 marketplace, commercial, audit, docs, and OpenAPI artifacts plus optional sanitized operator-owned production evidence.

A passing local release status proves source-derived marketplace listing review, user discovery, provider analytics, verification badge, organization policy, commercial reporting, audit, masking, observability, and docs evidence is present.

Production rollout remains blocked until operators supply sanitized evidence for marketplace approval, policy validation, commercial approval, observability routing, and rollout or rollback ownership.

This gate does not perform public launch, provider self-approval, payment execution, settlement, revenue share, live provider calls, or production infrastructure changes.

## Sensitive Evidence Prohibition

Do not include provider access credentials, refresh credentials, auth codes, callback state, identity credential values, authorization header values, cookies, sessions, API keys, client secrets, passwords, private keys, credential references, database URLs, Redis URLs, endpoint URLs with query strings, provider response bodies, raw prompts, raw tool-call arguments, user identifiers, customer identifiers, account identifiers, card numbers, or payment data in this evidence file.
