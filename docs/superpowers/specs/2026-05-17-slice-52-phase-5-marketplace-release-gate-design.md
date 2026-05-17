# Slice 52 Phase 5 Marketplace Release Gate Design

## Context

Phase 5 added marketplace listing review, user marketplace discovery, provider aggregate analytics, verification badges, organization marketplace policy, and commercial readiness usage reports. Slice 52 packages those features into repeatable release evidence without turning Pine Connect into an open app store, payment processor, SDK host, or production self-approval flow.

This slice must follow `docs/engineering/agent-development-process.md` for planning, TDD, audit/observability/security review, verification, and completion reporting.

## Goals

- Add a deterministic local Phase 5 marketplace release smoke command.
- Generate a sanitized evidence artifact covering every Phase 5 runtime and documentation boundary.
- Keep production marketplace rollout blocked by default unless sanitized operator-owned evidence is supplied.
- Reject secret-like keys and values before rendering or writing evidence.
- Document how to run and interpret the Phase 5 release gate in Docusaurus.
- Update the Phase 5 roadmap and phase tracker with Slice 52 completion status.

## Non-Goals

- Do not execute production rollout.
- Do not approve public marketplace launch automatically.
- Do not add payment gateway routing, x402 execution, settlement, or revenue-share logic.
- Do not call live provider MCPs or require running local services.
- Do not store provider tokens, endpoint URLs with query strings, raw prompts, raw tool arguments, raw provider responses, or production infrastructure values.

## Evidence Model

Slice 52 uses source-derived local evidence plus optional operator-owned production rollout evidence.

Local release evidence is generated from committed files and marker checks:

- `marketplace_listing_review`
- `user_marketplace_discovery`
- `provider_analytics`
- `verification_badges`
- `organization_policy_enforcement`
- `commercial_usage_reporting`
- `audit_observability_masking`
- `docs_openapi`

Production rollout evidence is separate and blocked by default:

- `production_marketplace_approval`
- `production_policy_validation`
- `production_provider_commercial_approval`
- `production_observability_routing`
- `production_rollout_rollback`

The generated report has two independent status fields:

- `localReleaseStatus`: `pass`, `blocked`, or `unsafe`
- `productionRolloutStatus`: `pass`, `blocked`, or `unsafe`

The CLI exits non-zero only when local source-derived release evidence is blocked or unsafe. A default local run may still render production rollout as `blocked`, because production launch evidence remains operator-owned.

## Sensitive Evidence Rejection

The release report rejects sensitive-looking keys and values recursively before writing Markdown.

Sensitive keys include:

- token, access token, refresh token, provider token
- client secret, API key, password, cookie, session
- auth code, callback state, authorization header
- credential reference, database URL, Redis URL, private key
- endpoint URL, provider response body, raw prompt, raw tool arguments
- user ID, customer ID, tenant ID, account ID, payment credential

Sensitive values include:

- bearer/basic authorization values
- database/Redis URLs
- query-string URLs
- common credential assignment strings such as `client_secret=`, `access_token=`, `password=`
- provider response body/raw prompt/raw tool-call argument phrases
- card-like digit sequences

When rejection happens, the CLI prints only a generic safe error message.

## Artifact

Default output:

```text
docs/templates/phase-5-marketplace-release-evidence.md
```

The artifact contains:

- generated timestamp
- local release status
- production rollout status
- local evidence group table
- production rollout evidence table
- command evidence table
- detailed group checks
- release boundaries
- sensitive evidence prohibition

## CLI And Configuration

Package script:

```bash
pnpm smoke:phase5:marketplace-release
```

Environment:

- `PHASE5_MARKETPLACE_RELEASE_GENERATED_AT`: optional deterministic timestamp override.
- `PHASE5_MARKETPLACE_RELEASE_PRODUCTION_EVIDENCE_JSON`: optional sanitized production rollout evidence JSON.

The JSON input must be an array of production evidence groups with `id`, `label`, `status`, `evidence`, and optional `checks`.

## Documentation

Docusaurus adds:

```text
apps/docs/docs/validation/phase-5-marketplace-release-gate.md
```

The validation overview and sidebar link to this page. The page explains local evidence, production rollout evidence, blocked default behavior, and sensitive evidence boundaries.

## Verification Requirements

Focused verification:

```bash
node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs
pnpm smoke:phase5:marketplace-release
pnpm --filter @pine-connect/docs build
```

Broad verification:

```bash
pnpm lint
pnpm typecheck
pnpm test
git diff --check
```

Sensitive scan:

```bash
rg -n "token|refresh_token|authorization code|password|secret|payment credential|card number|raw payload|provider response body|raw prompt|raw tool" docs/templates/phase-5-marketplace-release-evidence.md apps/docs/docs/validation/phase-5-marketplace-release-gate.md docs/superpowers/specs/2026-05-17-slice-52-phase-5-marketplace-release-gate-design.md
```

Expected sensitive scan result: only boundary/prohibition language, never secret values.

## Audit And Observability Eligibility

Audit eligibility: not applicable for runtime audit-event creation because Slice 52 is an offline evidence generator and documentation update. The artifact must verify that Phase 5 audit-sensitive capabilities have evidence coverage and that no audit secrets are stored.

Observability eligibility: applicable because this is a release-gate command. The command must write deterministic status, safe group names, and safe failure messages so local CI/operator logs can diagnose blocked groups without exposing sensitive values.

## Completion Criteria

- Local smoke command exists and writes the evidence artifact.
- Default production rollout evidence is blocked without operator input.
- Safe operator JSON can make production rollout status pass.
- Secret-like evidence is rejected and not echoed.
- Docusaurus validation guide exists and is linked.
- Phase tracker and Phase 5 roadmap mark Slice 52 complete after verification.
- Worktree branch is merged to local `main` and cleaned up after completion.
