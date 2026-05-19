# Phase 8 Deployment Config Evidence

Generated: 2026-05-19T00:00:00.000Z

Phase 8 deployment config source status: pass
Production rollout evidence status: blocked

## Source Contract Summary

| Evidence group | Status | Evidence |
| --- | --- | --- |
| production_url_validation_markers | pass | 1/1 source checks passed. |
| production_rejection_tests | pass | 1/1 source checks passed. |
| env_example_production_placeholder_checklist | pass | 1/1 source checks passed. |
| phase8_product_readiness_doc | pass | 1/1 source checks passed. |
| phase8_roadmap_doc | pass | 1/1 source checks passed. |

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
| Production URL validation markers exist in config schema: packages/config/src/config-schema.ts | pass | packages/config/src/config-schema.ts contains required markers: must use a public production hostname, must use https in production, MCP_PUBLIC_URL must end with /mcp in production, must not use local or container-only hosts in prod, PROVIDER_OAUTH_CONFIGS_JSON URLs must use public production hostnames. |
| Production rejection tests exist in config schema tests: packages/config/src/__tests__/config-schema.test.ts | pass | packages/config/src/__tests__/config-schema.test.ts contains required markers: accepts safe production deployment configuration, accepts safe UAT deployment public URLs with lower-environment adapters, rejects unsafe production config: $name, rejects unsafe UAT public URL config: $name, rejects private provider OAuth runtime URLs in production, keeps local dev-auth and local public URLs available for local development. |
| .env.example includes production placeholder/checklist guidance: .env.example | pass | .env.example contains required markers: Production operator checklist:, PINE_ENV=prod, NODE_ENV=production, AUTH_MODE=keycloak, API_PUBLIC_URL=https://<api-host>, APP_BASE_URL=https://<app-host>, MCP_PUBLIC_URL=https://<api-host>/mcp, DATABASE_URL and REDIS_URL must use managed non-local hosts., TOKEN_ENCRYPTION_MODE=kms, TOKEN_ENCRYPTION_KMS_PROVIDER=<aws\|gcp\|azure>, TOKEN_ENCRYPTION_KMS_KEY_ID=<secret-manager-reference-or-key-alias>, PROVIDER_OAUTH_CONFIGS_JSON must use HTTPS public provider URLs and managed client secrets., RUNTIME_SAFETY_POLICY_SOURCE=database, RUNTIME_SAFETY_COUNTER_ADAPTER=redis, HIGH_RISK_CONFIRMATION_STORE=redis, MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER=bullmq, IMMUTABLE_AUDIT_SINK=file, IMMUTABLE_AUDIT_FAIL_CLOSED=true, ALERT_SINK=file, Production must use configured file paths or deployment-provided immutable/alert adapters.. |
| Phase 8 product deployment readiness document exists: docs/product/2026-05-19-pine-connect-phase-8-production-deployment-public-connector-readiness.md | pass | docs/product/2026-05-19-pine-connect-phase-8-production-deployment-public-connector-readiness.md contains required markers: Phase 8 Production Deployment And Public Connector Readiness. |
| Phase 8 roadmap document exists: docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md | pass | docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md contains required markers: Slice 66: Production Deployment Configuration And Environment Contract. |

## Production Rollout Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
| production_public_urls | pending | Pending operator-supplied sanitized production rollout evidence. |
| production_identity_provider | pending | Pending operator-supplied sanitized production rollout evidence. |
| production_secrets_manager | pending | Pending operator-supplied sanitized production rollout evidence. |
| production_database_redis | pending | Pending operator-supplied sanitized production rollout evidence. |
| production_kms_audit_alerts | pending | Pending operator-supplied sanitized production rollout evidence. |
| production_observability | pending | Pending operator-supplied sanitized production rollout evidence. |
| production_rollout_rollback | pending | Pending operator-supplied sanitized production rollout evidence. |

## No-Secrets Boundary

No production secrets or credential-like values may be committed. Do not include tokens, auth
codes, callback query strings, database/Redis URLs, passwords, private keys, session identifiers,
or card-like values in this template.
