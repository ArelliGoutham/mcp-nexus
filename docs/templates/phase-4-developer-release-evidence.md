# Phase 4 Developer Release Evidence

Generated at: 2026-05-15T00:00:00.000Z
Phase 4 developer release status: pass
Phase 4 command evidence status: pending

## Required Evidence Groups

| Group | Status | Evidence |
| --- | --- | --- |
| developer_identity_membership | pass | 5 source artifact(s) checked; markers required: provider_developer, active_provider_membership, membership |
| developer_portal_boundary | pass | 4 source artifact(s) checked; markers required: developer, admin, customer |
| provider_submission | pass | 4 source artifact(s) checked; markers required: provider-submissions, draft, review |
| mcp_server_endpoint_submission | pass | 4 source artifact(s) checked; markers required: mcp-server-submissions, endpoint, production |
| endpoint_validation | pass | 6 source artifact(s) checked; markers required: validation, tools/list, initialize |
| tool_preview_handoff | pass | 7 source artifact(s) checked; markers required: tool-preview, masked, import |
| review_approval_control | pass | 5 source artifact(s) checked; markers required: approve, changes_requested, security |
| provider_docs_sandbox | pass | 4 source artifact(s) checked; markers required: provider onboarding, sandbox, production no-auth |
| audit_masking | pass | 6 source artifact(s) checked; markers required: sensitive, masked, audit |
| docs_openapi | pass | 7 source artifact(s) checked; markers required: openapi, developer, validation |

## Group Check Details

### Developer identity and provider membership evidence

- pass: packages/auth/src/developer-authorization-policy.ts exists - packages/auth/src/developer-authorization-policy.ts source artifact present
- pass: packages/auth/src/__tests__/developer-authorization-policy.test.ts exists - packages/auth/src/__tests__/developer-authorization-policy.test.ts source artifact present
- pass: packages/db/src/__tests__/developer-membership-repository.test.ts exists - packages/db/src/__tests__/developer-membership-repository.test.ts source artifact present
- pass: apps/api/src/__tests__/developer-session-route.test.ts exists - apps/api/src/__tests__/developer-session-route.test.ts source artifact present
- pass: apps/api/src/developer/developer-session-service.ts exists - apps/api/src/developer/developer-session-service.ts source artifact present
- pass: developer_identity_membership marker provider_developer - developer_identity_membership marker present: provider_developer
- pass: developer_identity_membership marker active_provider_membership - developer_identity_membership marker present: active_provider_membership
- pass: developer_identity_membership marker membership - developer_identity_membership marker present: membership

### Developer portal boundary evidence

- pass: apps/web/src/components/developer/developer-shell.tsx exists - apps/web/src/components/developer/developer-shell.tsx source artifact present
- pass: apps/web/src/components/developer/developer-shell.test.tsx exists - apps/web/src/components/developer/developer-shell.test.tsx source artifact present
- pass: apps/web/src/app/developer/developer-routes.test.tsx exists - apps/web/src/app/developer/developer-routes.test.tsx source artifact present
- pass: apps/web/src/components/developer/developer-portal-view.test.tsx exists - apps/web/src/components/developer/developer-portal-view.test.tsx source artifact present
- pass: developer_portal_boundary marker developer - developer_portal_boundary marker present: developer
- pass: developer_portal_boundary marker admin - developer_portal_boundary marker present: admin
- pass: developer_portal_boundary marker customer - developer_portal_boundary marker present: customer

### Provider submission workflow evidence

- pass: apps/api/src/developer/provider-submission-service.ts exists - apps/api/src/developer/provider-submission-service.ts source artifact present
- pass: apps/api/src/__tests__/developer-provider-submission-route.test.ts exists - apps/api/src/__tests__/developer-provider-submission-route.test.ts source artifact present
- pass: apps/api/src/__tests__/admin-provider-submission-route.test.ts exists - apps/api/src/__tests__/admin-provider-submission-route.test.ts source artifact present
- pass: packages/db/src/__tests__/provider-submission-repository.test.ts exists - packages/db/src/__tests__/provider-submission-repository.test.ts source artifact present
- pass: provider_submission marker provider-submissions - provider_submission marker present: provider-submissions
- pass: provider_submission marker draft - provider_submission marker present: draft
- pass: provider_submission marker review - provider_submission marker present: review

### MCP server and endpoint submission evidence

- pass: apps/api/src/developer/mcp-server-submission-service.ts exists - apps/api/src/developer/mcp-server-submission-service.ts source artifact present
- pass: apps/api/src/__tests__/developer-mcp-server-submission-route.test.ts exists - apps/api/src/__tests__/developer-mcp-server-submission-route.test.ts source artifact present
- pass: apps/api/src/__tests__/admin-mcp-server-submission-route.test.ts exists - apps/api/src/__tests__/admin-mcp-server-submission-route.test.ts source artifact present
- pass: packages/db/src/__tests__/mcp-server-submission-repository.test.ts exists - packages/db/src/__tests__/mcp-server-submission-repository.test.ts source artifact present
- pass: mcp_server_endpoint_submission marker mcp-server-submissions - mcp_server_endpoint_submission marker present: mcp-server-submissions
- pass: mcp_server_endpoint_submission marker endpoint - mcp_server_endpoint_submission marker present: endpoint
- pass: mcp_server_endpoint_submission marker production - mcp_server_endpoint_submission marker present: production

### Endpoint validation job evidence

- pass: apps/api/src/developer/mcp-endpoint-validation-service.ts exists - apps/api/src/developer/mcp-endpoint-validation-service.ts source artifact present
- pass: apps/api/src/developer/mcp-endpoint-validation-worker.ts exists - apps/api/src/developer/mcp-endpoint-validation-worker.ts source artifact present
- pass: apps/api/src/developer/mcp-endpoint-validation-queue.ts exists - apps/api/src/developer/mcp-endpoint-validation-queue.ts source artifact present
- pass: apps/api/src/__tests__/developer-mcp-endpoint-validation-route.test.ts exists - apps/api/src/__tests__/developer-mcp-endpoint-validation-route.test.ts source artifact present
- pass: apps/api/src/__tests__/mcp-endpoint-validation-worker.test.ts exists - apps/api/src/__tests__/mcp-endpoint-validation-worker.test.ts source artifact present
- pass: packages/db/src/__tests__/mcp-endpoint-validation-repository.test.ts exists - packages/db/src/__tests__/mcp-endpoint-validation-repository.test.ts source artifact present
- pass: endpoint_validation marker validation - endpoint_validation marker present: validation
- pass: endpoint_validation marker tools/list - endpoint_validation marker present: tools/list
- pass: endpoint_validation marker initialize - endpoint_validation marker present: initialize

### Tool preview and review handoff evidence

- pass: apps/api/src/developer/mcp-tool-preview-service.ts exists - apps/api/src/developer/mcp-tool-preview-service.ts source artifact present
- pass: apps/api/src/developer/mcp-tool-preview-sanitizer.ts exists - apps/api/src/developer/mcp-tool-preview-sanitizer.ts source artifact present
- pass: apps/api/src/developer/__tests__/mcp-tool-preview-sanitizer.test.ts exists - apps/api/src/developer/__tests__/mcp-tool-preview-sanitizer.test.ts source artifact present
- pass: apps/api/src/__tests__/developer-mcp-tool-preview-route.test.ts exists - apps/api/src/__tests__/developer-mcp-tool-preview-route.test.ts source artifact present
- pass: apps/api/src/__tests__/admin-mcp-tool-preview-route.test.ts exists - apps/api/src/__tests__/admin-mcp-tool-preview-route.test.ts source artifact present
- pass: apps/api/src/admin/admin-mcp-tool-preview-import-service.ts exists - apps/api/src/admin/admin-mcp-tool-preview-import-service.ts source artifact present
- pass: packages/db/src/__tests__/mcp-tool-preview-repository.test.ts exists - packages/db/src/__tests__/mcp-tool-preview-repository.test.ts source artifact present
- pass: tool_preview_handoff marker tool-preview - tool_preview_handoff marker present: tool-preview
- pass: tool_preview_handoff marker masked - tool_preview_handoff marker present: masked
- pass: tool_preview_handoff marker import - tool_preview_handoff marker present: import

### Pine review and approval control evidence

- pass: apps/api/src/admin/admin-provider-submission-review-service.ts exists - apps/api/src/admin/admin-provider-submission-review-service.ts source artifact present
- pass: apps/api/src/admin/admin-mcp-server-submission-review-service.ts exists - apps/api/src/admin/admin-mcp-server-submission-review-service.ts source artifact present
- pass: apps/api/src/__tests__/admin-provider-submission-route.test.ts exists - apps/api/src/__tests__/admin-provider-submission-route.test.ts source artifact present
- pass: apps/api/src/__tests__/admin-mcp-server-submission-route.test.ts exists - apps/api/src/__tests__/admin-mcp-server-submission-route.test.ts source artifact present
- pass: docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md exists - docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md source artifact present
- pass: review_approval_control marker approve - review_approval_control marker present: approve
- pass: review_approval_control marker changes_requested - review_approval_control marker present: changes_requested
- pass: review_approval_control marker security - review_approval_control marker present: security

### Provider documentation and sandbox evidence

- pass: apps/docs/src/content/docs/connectors/provider-onboarding.mdoc exists - apps/docs/src/content/docs/connectors/provider-onboarding.mdoc source artifact present
- pass: apps/docs/src/content/docs/connectors/sandbox-validation.mdoc exists - apps/docs/src/content/docs/connectors/sandbox-validation.mdoc source artifact present
- pass: apps/docs/src/content/docs/connectors/submission-checklist.mdoc exists - apps/docs/src/content/docs/connectors/submission-checklist.mdoc source artifact present
- pass: docs/superpowers/plans/2026-05-15-slice-42-provider-documentation-and-sandbox-guide.md exists - docs/superpowers/plans/2026-05-15-slice-42-provider-documentation-and-sandbox-guide.md source artifact present
- pass: provider_docs_sandbox marker provider onboarding - provider_docs_sandbox marker present: provider onboarding
- pass: provider_docs_sandbox marker sandbox - provider_docs_sandbox marker present: sandbox
- pass: provider_docs_sandbox marker production no-auth - provider_docs_sandbox marker present: production no-auth

### Audit and masking evidence

- pass: packages/audit/src/audit-schemas.ts exists - packages/audit/src/audit-schemas.ts source artifact present
- pass: packages/audit/src/audit-read-schemas.ts exists - packages/audit/src/audit-read-schemas.ts source artifact present
- pass: packages/audit/src/sensitive-metadata.ts exists - packages/audit/src/sensitive-metadata.ts source artifact present
- pass: packages/audit/src/__tests__/audit-schemas.test.ts exists - packages/audit/src/__tests__/audit-schemas.test.ts source artifact present
- pass: packages/router/src/__tests__/masking.test.ts exists - packages/router/src/__tests__/masking.test.ts source artifact present
- pass: apps/api/src/developer/mcp-tool-preview-sanitizer.ts exists - apps/api/src/developer/mcp-tool-preview-sanitizer.ts source artifact present
- pass: audit_masking marker sensitive - audit_masking marker present: sensitive
- pass: audit_masking marker masked - audit_masking marker present: masked
- pass: audit_masking marker audit - audit_masking marker present: audit

### Docs and OpenAPI evidence

- pass: apps/docs/static/openapi/pine-connect-api.json exists - apps/docs/static/openapi/pine-connect-api.json source artifact present
- pass: apps/docs/src/lib/docs-routes.json exists - apps/docs/src/lib/docs-routes.json source artifact present
- pass: apps/docs/src/content/docs/changelog/overview.mdoc exists - apps/docs/src/content/docs/changelog/overview.mdoc source artifact present
- pass: apps/docs/src/content/docs/changelog/phase-4-developer-release-gate.mdoc exists - apps/docs/src/content/docs/changelog/phase-4-developer-release-gate.mdoc source artifact present
- pass: apps/docs/src/content/docs/connectors/provider-onboarding.mdoc exists - apps/docs/src/content/docs/connectors/provider-onboarding.mdoc source artifact present
- pass: apps/docs/src/content/docs/connectors/sandbox-validation.mdoc exists - apps/docs/src/content/docs/connectors/sandbox-validation.mdoc source artifact present
- pass: docs/product/2026-05-05-pine-connect-phase-tracker.md exists - docs/product/2026-05-05-pine-connect-phase-tracker.md source artifact present
- pass: docs_openapi marker openapi - docs_openapi marker present: openapi
- pass: docs_openapi marker developer - docs_openapi marker present: developer
- pass: docs_openapi marker validation - docs_openapi marker present: validation

## Command Evidence

| Check | Status | Evidence |
| --- | --- | --- |
| pnpm smoke:phase4:developer-release | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm --filter @pine-connect/docs build | pending | Operator has not supplied sanitized command evidence for this release gate run. |

## Evidence Boundary

This report is generated from committed Phase 4 source, tests, docs, generated OpenAPI output, and local smoke-report boundaries. It does not require live provider credentials, running services, or production infrastructure.

The gate proves local and lower-environment readiness for controlled external developer onboarding. External provider developers still cannot approve provider submissions, promote production endpoints, enable runtime tools, or bypass Pine admin/security review.

Live provider validation, production allow-listing, managed secret storage, SIEM or PagerDuty routing, and production credential provisioning remain operator-owned deployment evidence.

## Sensitive Evidence Prohibition

Do not include provider access credentials, refresh credentials, auth codes, callback state, identity token values, authorization header values, cookies, sessions, API keys, client secrets, passwords, private keys, database URLs, Redis URLs, endpoint URLs with query strings, provider response bodies, raw prompts, or raw tool-call arguments in this evidence file.
