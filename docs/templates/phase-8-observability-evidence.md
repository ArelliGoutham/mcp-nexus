# Phase 8 Observability Evidence

Generated: 2026-05-20T00:00:00.000Z

Phase 8 observability source status: pass
Operator observability evidence status: blocked

## Source Contract Summary

| Evidence group | Status | Evidence |
| --- | --- | --- |
| observability_matrix_docs | pass | 2/2 source checks passed. |
| correlation_id_guidance_docs | pass | 1/1 source checks passed. |
| incident_runbook_docs | pass | 1/1 source checks passed. |
| observability_smoke_script | pass | 3/3 source checks passed. |

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
| Observability signal routing matrix is documented: apps/docs/src/content/docs/admin/observability-and-incidents.mdoc | pass | apps/docs/src/content/docs/admin/observability-and-incidents.mdoc contains required observability markers. |
| Observability signal routing matrix is documented: apps/docs/src/lib/docs-navigation.ts | pass | apps/docs/src/lib/docs-navigation.ts contains required observability markers. |
| Correlation ID guidance is documented: apps/docs/src/content/docs/admin/observability-and-incidents.mdoc | pass | apps/docs/src/content/docs/admin/observability-and-incidents.mdoc contains required observability markers. |
| Incident runbooks are documented: apps/docs/src/content/docs/admin/observability-and-incidents.mdoc | pass | apps/docs/src/content/docs/admin/observability-and-incidents.mdoc contains required observability markers. |
| Observability smoke report is implemented: scripts/smoke/phase-8-observability-report.mjs | pass | scripts/smoke/phase-8-observability-report.mjs contains required observability markers. |
| Observability smoke report is implemented: scripts/smoke/phase-8-observability-report.test.mjs | pass | scripts/smoke/phase-8-observability-report.test.mjs contains required observability markers. |
| Observability smoke report is implemented: package.json | pass | package.json contains required observability markers. |

## Operator Observability Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
| logs_pipeline_routing | pending | Pending sanitized operator-owned observability evidence. |
| metrics_pipeline_routing | pending | Pending sanitized operator-owned observability evidence. |
| traces_pipeline_routing | pending | Pending sanitized operator-owned observability evidence. |
| alert_delivery_routing | pending | Pending sanitized operator-owned observability evidence. |
| dashboard_links | pending | Pending sanitized operator-owned observability evidence. |
| oauth_discovery_incident_drill | pending | Pending sanitized operator-owned observability evidence. |
| mcp_challenge_incident_drill | pending | Pending sanitized operator-owned observability evidence. |
| token_exchange_incident_drill | pending | Pending sanitized operator-owned observability evidence. |
| provider_routing_incident_drill | pending | Pending sanitized operator-owned observability evidence. |
| emergency_disable_incident_drill | pending | Pending sanitized operator-owned observability evidence. |
| rollback_incident_drill | pending | Pending sanitized operator-owned observability evidence. |

## No-Secrets Boundary

Do not commit credential material, callback query details, provider credential material,
unsanitized provider payloads, unsanitized diagnostic streams, prompts, tool argument bodies,
request bodies, response bodies, screenshots containing secrets, database URLs, Redis URLs, KMS key
IDs, private keys, passwords, API keys, stack traces with secrets, or session identifiers.
