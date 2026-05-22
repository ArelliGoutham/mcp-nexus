# Phase 11 SDK Publication Release Gate Evidence

Generated: <generated_at>
Source commit: <source_commit>
Node version: <node_version>
pnpm version: <pnpm_version>
npm version: <npm_version>

publication_ready: <publication_ready_status>
published_to_npm: blocked_operator_owned
Actual npm publication: not performed

## Child Smoke Results

| Evidence | Status | Command | Evidence source |
| --- | --- | --- | --- |
| sdk_pack_dry_run | <status> | `pnpm smoke:phase11:sdk-pack-dry-run` | <evidence_path> |
| sdk_install_from_tarball | <status> | `pnpm smoke:phase11:sdk-install-from-tarball` | <evidence_path> |

## Package Metadata Checks

| Package | Version | Status | Files |
| --- | --- | --- | --- |
| @pine-connect/client | <version> | <status> | <files> |
| @pine-connect/provider | <version> | <status> | <files> |
| @pine-connect/sdk-safety | <version> | <status> | <files> |

## Docs Checks

| Check | Status | File |
| --- | --- | --- |
| sdk_installation_handoff | <status> | <file> |
| sdk_overview | <status> | <file> |
| phase11_roadmap | <status> | <file> |
| phase_tracker | <status> | <file> |

## Tarball Commit Policy

- Status: <status>
- Tracked tarballs or outputs: <status>
- Generated tarball directory ignored: <status>
- Generated tarball directory: outputs/phase-11-sdk-install-from-tarball/tarballs
- Unsafe source/test/env/cache/internal/source-map packed files: <result>

## No-Secrets Result

- Status: <status>
- Evidence: <sanitized_evidence_summary>

## CI Commands

- `node --test scripts/smoke/phase-11-sdk-publication-release-gate-report.test.mjs`
- `pnpm smoke:phase11:sdk-publication-release-gate`
- `pnpm --filter @pine-connect/docs check`
- `pnpm --filter @pine-connect/docs test`
- `pnpm smoke:phase11:sdk-pack-dry-run`
- `pnpm smoke:phase11:sdk-install-from-tarball`
- `git diff --check`
- `git ls-files '*.tgz' '*.tar.gz' 'outputs/**'`

## Audit And Observability Eligibility

- Audit eligibility: <audit_eligibility>
- Observability eligibility: <observability_eligibility>

## Operator-Owned Publication Checklist

- npm org access approved for the @pine-connect scope: <operator_evidence>
- Trusted publishing/provenance configured or explicit non-provenance exception approved: <operator_evidence>
- 2FA/token handling completed outside repository evidence: <operator_evidence>
- Manual npm publish execution performed by release owner only: <operator_evidence>
- Registry package visibility verified after publication: <operator_evidence>
- Post-publication install check performed from the public registry: <operator_evidence>
- Sanitized publication evidence attached to a separate operator-owned release record: <operator_evidence>
