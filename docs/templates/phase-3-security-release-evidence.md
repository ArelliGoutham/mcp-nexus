# Phase 3 Security Release Evidence

Generated at: 2026-05-18T04:13:06.142Z
Phase 3 security release status: pass
Phase 3 command evidence status: pending

## Required Evidence Groups

| Group | Status | Evidence |
| --- | --- | --- |
| kms_vault | pass | 5 source artifact(s) checked; markers required: kms, key, vault, production |
| token_lifecycle | pass | 6 source artifact(s) checked; markers required: refresh, revoke, disconnect, reconnect |
| production_guardrails | pass | 3 source artifact(s) checked; markers required: production, no-auth, guardrail |
| runtime_safety | pass | 4 source artifact(s) checked; markers required: rate, kill, deny |
| immutable_audit | pass | 4 source artifact(s) checked; markers required: hash, chain, immutable |
| alerting | pass | 4 source artifact(s) checked; markers required: alert, security, sink |
| high_risk_confirmation | pass | 4 source artifact(s) checked; markers required: confirmation, high, risk |
| masking | pass | 5 source artifact(s) checked; markers required: sensitive, masked, token |
| docs_openapi | pass | 5 source artifact(s) checked; markers required: openapi, validation, phase |

## Group Check Details

### KMS vault encryption evidence

- pass: packages/vault/src/fake-kms-token-cipher.ts exists - packages/vault/src/fake-kms-token-cipher.ts source artifact present
- pass: packages/vault/src/vault-token-service.ts exists - packages/vault/src/vault-token-service.ts source artifact present
- pass: packages/config/src/config-schema.ts exists - packages/config/src/config-schema.ts source artifact present
- pass: packages/config/src/__tests__/config-schema.test.ts exists - packages/config/src/__tests__/config-schema.test.ts source artifact present
- pass: docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md exists - docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md source artifact present
- pass: kms_vault marker kms - kms_vault marker present: kms
- pass: kms_vault marker key - kms_vault marker present: key
- pass: kms_vault marker vault - kms_vault marker present: vault
- pass: kms_vault marker production - kms_vault marker present: production

### Provider token lifecycle evidence

- pass: apps/api/src/provider-oauth/provider-token-refresh-service.ts exists - apps/api/src/provider-oauth/provider-token-refresh-service.ts source artifact present
- pass: apps/api/src/provider-oauth/provider-token-revoke-service.ts exists - apps/api/src/provider-oauth/provider-token-revoke-service.ts source artifact present
- pass: packages/vault/src/vault-token-service.ts exists - packages/vault/src/vault-token-service.ts source artifact present
- pass: apps/api/src/__tests__/provider-token-refresh-service.test.ts exists - apps/api/src/__tests__/provider-token-refresh-service.test.ts source artifact present
- pass: apps/api/src/__tests__/provider-token-revoke-service.test.ts exists - apps/api/src/__tests__/provider-token-revoke-service.test.ts source artifact present
- pass: packages/vault/src/__tests__/vault-token-service.test.ts exists - packages/vault/src/__tests__/vault-token-service.test.ts source artifact present
- pass: token_lifecycle marker refresh - token_lifecycle marker present: refresh
- pass: token_lifecycle marker revoke - token_lifecycle marker present: revoke
- pass: token_lifecycle marker disconnect - token_lifecycle marker present: disconnect
- pass: token_lifecycle marker reconnect - token_lifecycle marker present: reconnect

### Production no-auth guardrail evidence

- pass: scripts/smoke/phase-3-production-guardrails-report.mjs exists - scripts/smoke/phase-3-production-guardrails-report.mjs source artifact present
- pass: scripts/smoke/phase-3-production-guardrails-report.test.mjs exists - scripts/smoke/phase-3-production-guardrails-report.test.mjs source artifact present
- pass: docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md exists - docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md source artifact present
- pass: production_guardrails marker production - production_guardrails marker present: production
- pass: production_guardrails marker no-auth - production_guardrails marker present: no-auth
- pass: production_guardrails marker guardrail - production_guardrails marker present: guardrail

### Rate limit and kill switch evidence

- pass: scripts/smoke/phase-3-runtime-safety-report.mjs exists - scripts/smoke/phase-3-runtime-safety-report.mjs source artifact present
- pass: scripts/smoke/phase-3-runtime-safety-report.test.mjs exists - scripts/smoke/phase-3-runtime-safety-report.test.mjs source artifact present
- pass: packages/security/src/runtime-safety-policy-service.ts exists - packages/security/src/runtime-safety-policy-service.ts source artifact present
- pass: packages/router/src/runtime-router-service.ts exists - packages/router/src/runtime-router-service.ts source artifact present
- pass: runtime_safety marker rate - runtime_safety marker present: rate
- pass: runtime_safety marker kill - runtime_safety marker present: kill
- pass: runtime_safety marker deny - runtime_safety marker present: deny

### Immutable audit evidence

- pass: scripts/smoke/phase-3-audit-alerting-report.mjs exists - scripts/smoke/phase-3-audit-alerting-report.mjs source artifact present
- pass: scripts/smoke/phase-3-audit-alerting-report.test.mjs exists - scripts/smoke/phase-3-audit-alerting-report.test.mjs source artifact present
- pass: packages/audit/src/immutable-audit-sink.ts exists - packages/audit/src/immutable-audit-sink.ts source artifact present
- pass: packages/audit/src/__tests__/immutable-audit-sink.test.ts exists - packages/audit/src/__tests__/immutable-audit-sink.test.ts source artifact present
- pass: immutable_audit marker hash - immutable_audit marker present: hash
- pass: immutable_audit marker chain - immutable_audit marker present: chain
- pass: immutable_audit marker immutable - immutable_audit marker present: immutable

### Security alerting evidence

- pass: scripts/smoke/phase-3-audit-alerting-report.mjs exists - scripts/smoke/phase-3-audit-alerting-report.mjs source artifact present
- pass: scripts/smoke/phase-3-audit-alerting-report.test.mjs exists - scripts/smoke/phase-3-audit-alerting-report.test.mjs source artifact present
- pass: packages/audit/src/alert-sink.ts exists - packages/audit/src/alert-sink.ts source artifact present
- pass: packages/audit/src/__tests__/alert-sink.test.ts exists - packages/audit/src/__tests__/alert-sink.test.ts source artifact present
- pass: alerting marker alert - alerting marker present: alert
- pass: alerting marker security - alerting marker present: security
- pass: alerting marker sink - alerting marker present: sink

### High-risk tool confirmation evidence

- pass: scripts/smoke/phase-3-high-risk-confirmation-report.mjs exists - scripts/smoke/phase-3-high-risk-confirmation-report.mjs source artifact present
- pass: scripts/smoke/phase-3-high-risk-confirmation-report.test.mjs exists - scripts/smoke/phase-3-high-risk-confirmation-report.test.mjs source artifact present
- pass: packages/security/src/high-risk-confirmation-service.ts exists - packages/security/src/high-risk-confirmation-service.ts source artifact present
- pass: apps/web/src/components/high-risk-confirmation-view.tsx exists - apps/web/src/components/high-risk-confirmation-view.tsx source artifact present
- pass: high_risk_confirmation marker confirmation - high_risk_confirmation marker present: confirmation
- pass: high_risk_confirmation marker high - high_risk_confirmation marker present: high
- pass: high_risk_confirmation marker risk - high_risk_confirmation marker present: risk

### Masking and sensitive evidence rejection

- pass: scripts/smoke/phase-2-admin-release-report.mjs exists - scripts/smoke/phase-2-admin-release-report.mjs source artifact present
- pass: scripts/smoke/phase-3-production-guardrails-report.mjs exists - scripts/smoke/phase-3-production-guardrails-report.mjs source artifact present
- pass: scripts/smoke/phase-3-runtime-safety-report.mjs exists - scripts/smoke/phase-3-runtime-safety-report.mjs source artifact present
- pass: scripts/smoke/phase-3-audit-alerting-report.mjs exists - scripts/smoke/phase-3-audit-alerting-report.mjs source artifact present
- pass: scripts/smoke/phase-3-high-risk-confirmation-report.mjs exists - scripts/smoke/phase-3-high-risk-confirmation-report.mjs source artifact present
- pass: masking marker sensitive - masking marker present: sensitive
- pass: masking marker masked - masking marker present: masked
- pass: masking marker token - masking marker present: token

### Docs and OpenAPI evidence

- pass: apps/docs/static/openapi/pine-connect-api.json exists - apps/docs/static/openapi/pine-connect-api.json source artifact present
- pass: apps/docs/src/lib/docs-routes.json exists - apps/docs/src/lib/docs-routes.json source artifact present
- pass: apps/docs/src/content/docs/changelog/overview.mdoc exists - apps/docs/src/content/docs/changelog/overview.mdoc source artifact present
- pass: apps/docs/src/content/docs/changelog/phase-3-security-release-gate.mdoc exists - apps/docs/src/content/docs/changelog/phase-3-security-release-gate.mdoc source artifact present
- pass: docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md exists - docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md source artifact present
- pass: docs_openapi marker openapi - docs_openapi marker present: openapi
- pass: docs_openapi marker validation - docs_openapi marker present: validation
- pass: docs_openapi marker phase - docs_openapi marker present: phase

## Command Evidence

| Check | Status | Evidence |
| --- | --- | --- |
| pnpm smoke:phase3:guardrails | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm smoke:phase3:runtime-safety | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm smoke:phase3:audit-alerting | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm smoke:phase3:high-risk-confirmation | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm --filter @pine-connect/docs build | pending | Operator has not supplied sanitized command evidence for this release gate run. |

## Evidence Boundary

This report is generated from committed source, tests, docs, generated OpenAPI output, and local smoke-report boundaries. It does not require live provider credentials, running services, or production infrastructure.

Live provider validation, managed cloud KMS configuration, object-lock storage, SIEM or PagerDuty routing, and production credential provisioning remain operator-owned deployment evidence.

## Sensitive Evidence Prohibition

Do not include provider access credentials, refresh credentials, auth codes, callback state, identity token values, authorization header values, cookies, sessions, API keys, client secrets, passwords, KMS plaintext, KMS key material, ciphertext payloads, database URLs, Redis URLs, endpoint URLs with query strings, provider response bodies, raw prompts, or raw tool-call arguments in this evidence file.
