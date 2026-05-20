# Phase 8 Promotion Gates Evidence

Generated: 2026-05-20T00:00:00.000Z

Phase 8 promotion gates source status: pass
Production promotion evidence status: blocked

## Source Contract Summary

| Evidence group | Status | Evidence |
| --- | --- | --- |
| ci_command_matrix_docs | pass | 2/2 source checks passed. |
| promotion_evidence_template | pass | 1/1 source checks passed. |
| release_artifact_integrity_checks | pass | 1/1 source checks passed. |
| rollback_decision_checklist | pass | 1/1 source checks passed. |
| promotion_gate_smoke_script | pass | 3/3 source checks passed. |

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
| CI command matrix is documented: apps/docs/src/content/docs/admin/release-promotion.mdoc | pass | apps/docs/src/content/docs/admin/release-promotion.mdoc contains required promotion gate markers. |
| CI command matrix is documented: apps/docs/src/lib/docs-navigation.ts | pass | apps/docs/src/lib/docs-navigation.ts contains required promotion gate markers. |
| Promotion evidence groups are documented: apps/docs/src/content/docs/admin/release-promotion.mdoc | pass | apps/docs/src/content/docs/admin/release-promotion.mdoc contains required promotion gate markers. |
| Release artifact integrity checks are documented: apps/docs/src/content/docs/admin/release-promotion.mdoc | pass | apps/docs/src/content/docs/admin/release-promotion.mdoc contains required promotion gate markers. |
| Rollback decision checklist is documented: apps/docs/src/content/docs/admin/release-promotion.mdoc | pass | apps/docs/src/content/docs/admin/release-promotion.mdoc contains required promotion gate markers. |
| Promotion gates smoke report is implemented: scripts/smoke/phase-8-promotion-gates-report.mjs | pass | scripts/smoke/phase-8-promotion-gates-report.mjs contains required promotion gate markers. |
| Promotion gates smoke report is implemented: scripts/smoke/phase-8-promotion-gates-report.test.mjs | pass | scripts/smoke/phase-8-promotion-gates-report.test.mjs contains required promotion gate markers. |
| Promotion gates smoke report is implemented: package.json | pass | package.json contains required promotion gate markers. |

## Production Promotion Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
| ci_typecheck_lint_tests | pending | Pending sanitized operator-owned production promotion evidence. |
| ci_openapi_docs_build | pending | Pending sanitized operator-owned production promotion evidence. |
| ci_phase8_smoke_suite | pending | Pending sanitized operator-owned production promotion evidence. |
| ci_no_secrets_scan | pending | Pending sanitized operator-owned production promotion evidence. |
| release_artifact_checksums | pending | Pending sanitized operator-owned production promotion evidence. |
| migration_plan_review | pending | Pending sanitized operator-owned production promotion evidence. |
| pre_promotion_readiness | pending | Pending sanitized operator-owned production promotion evidence. |
| post_promotion_metadata_probe | pending | Pending sanitized operator-owned production promotion evidence. |
| post_promotion_remote_client_probe | pending | Pending sanitized operator-owned production promotion evidence. |
| rollback_rehearsal | pending | Pending sanitized operator-owned production promotion evidence. |

## No-Secrets Boundary

Do not commit credential material, callback query details, provider credential material,
unsanitized provider payloads, unsanitized diagnostic streams, prompts, tool argument bodies,
request bodies, response bodies, screenshots containing secrets, database URLs, Redis URLs, KMS key
IDs, private keys, passwords, API keys, stack traces with secrets, or session identifiers.
