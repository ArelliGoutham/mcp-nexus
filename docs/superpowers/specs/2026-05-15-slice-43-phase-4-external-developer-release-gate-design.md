# Slice 43 Phase 4 External Developer Release Gate Design

**Status:** Draft for implementation  
**Date:** 2026-05-15  
**Phase:** Phase 4 External Developer Onboarding  
**Related roadmap:** `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`

## Context

Phase 4 added the controlled external developer onboarding path: developer identity and provider membership, the developer portal, provider and MCP server submissions, endpoint validation jobs, tool discovery preview, review handoff, MCP Nexus approval workflows, and provider-facing sandbox documentation.

Slice 43 closes Phase 4 with a deterministic local release gate. It must prove, from committed source, tests, docs, and smoke-report boundaries, that controlled external developer onboarding is safe to release in local or lower environments. It does not replace live provider testing or production operator evidence.

## Goals

- Add a repeatable Phase 4 release-gate smoke command.
- Produce a sanitized Markdown evidence artifact under `docs/templates`.
- Verify source-derived evidence for developer RBAC, provider ownership isolation, submission workflows, endpoint validation, tool preview/review handoff, MCP Nexus approval control, provider docs, and audit/masking boundaries.
- Add focused tests that fail closed for missing evidence groups, blocked evidence groups, unexpected groups, and sensitive evidence.
- Document how to run and interpret the Phase 4 release gate in Docusaurus.
- Update Phase 4 roadmap and phase tracker status.

## Non-Goals

- No runtime API changes.
- No database schema changes.
- No new provider onboarding behavior.
- No live Swiggy/provider validation.
- No production enablement decision.
- No generated OpenAPI schema regeneration unless an existing docs build requires it.
- No secrets, raw tokens, provider response bodies, private provider URLs, customer data, or raw auth metadata in evidence.

## Release Gate Shape

Add a local smoke command:

```bash
pnpm smoke:phase4:developer-release
```

The command writes:

```text
docs/templates/phase-4-developer-release-evidence.md
```

The command must be deterministic and not require Docker, Postgres, Redis, Keycloak, a browser, a running API server, provider credentials, or live third-party endpoints.

## Required Evidence Groups

The release gate must require these evidence groups:

- `developer_identity_membership`
- `developer_portal_boundary`
- `provider_submission`
- `mcp_server_endpoint_submission`
- `endpoint_validation`
- `tool_preview_handoff`
- `review_approval_control`
- `provider_docs_sandbox`
- `audit_masking`
- `docs_openapi`

Each group must include:

- stable `id`
- human-readable `label`
- `status` of `pass`, `blocked`, or `unsafe`
- sanitized evidence summary
- one or more source checks with status and evidence

## Source-Derived Evidence

The default source manifest should inspect committed files from Slices 35-42:

- Developer identity and provider membership: auth policy, developer session route tests, developer membership repository tests.
- Developer portal boundary: developer shell and route tests.
- Provider submission: API route tests, repository tests, developer service, admin review service.
- MCP server and endpoint submission: API route tests, repository tests, developer service, admin review service.
- Endpoint validation: validation route tests, worker tests, queue/client/service files, validation docs.
- Tool preview and review handoff: developer/admin preview route tests, sanitizer tests, preview repository and import service.
- Review approval control: admin submission review services/tests and Phase 4 roadmap.
- Provider docs and sandbox: provider onboarding docs and Slice 42 plan.
- Audit and masking: audit package schemas/sensitive metadata, router masking tests, audit writer/reader tests.
- Docs and OpenAPI: validation overview, sidebar, generated OpenAPI/static docs.

## Status Rules

- Overall status is `pass` only when every required evidence group exists, no unexpected group exists, and every required group status is `pass`.
- Overall status is `blocked` for missing groups, unexpected groups, or non-pass group status.
- Command status is `pass`, `blocked`, `unsafe`, or `pending` based on supplied command-check statuses.
- Sensitive evidence must fail closed before Markdown is rendered or written.

## Sensitive Evidence Boundary

The sanitizer must reject sensitive-looking keys or values including:

- bearer tokens, access tokens, refresh tokens, provider tokens, auth codes, callback state, sessions, cookies, passwords, API keys, client secrets, authorization headers, database URLs, Redis URLs, private keys, raw OAuth metadata, and raw provider response bodies.
- query-string callback URLs containing token-like values.
- keys such as `token`, `refresh_token`, `client_secret`, `session_id`, `provider_token`, `auth_code`, `callback_state`, `api_key`, `password`, and similar variants.

The safe error message must not echo unsafe content.

## Docusaurus Documentation

Add:

```text
apps/docs/docs/validation/phase-4-developer-release-gate.md
```

The page must explain:

- how to run the release gate.
- what artifact is written.
- what `pass`, `blocked`, and `unsafe` mean.
- which checks are automated local evidence.
- which checks remain operator-owned.
- that external developers cannot self-approve production exposure.
- that evidence must remain sanitized.

Update:

- `apps/docs/sidebars.ts`
- `apps/docs/docs/validation/overview.md`

## Verification Requirements

Focused verification must include:

- `node --test scripts/smoke/phase-4-developer-release-report.test.mjs`
- `pnpm smoke:phase4:developer-release`
- `rg -n "Bearer|refresh_token|access_token|client_secret|password=|session=|state=|code=" docs/templates/phase-4-developer-release-evidence.md` returns no matches.
- `pnpm --filter @mcp-nexus/docs build`

## Completion Criteria

- Release report command exists and writes sanitized evidence.
- Tests prove pass, blocked, unexpected group, sensitive evidence rejection, safe error formatting, package script, and docs sidebar behavior.
- Docusaurus validation docs link to the Phase 4 release gate.
- Phase 4 roadmap marks Slice 43 completed locally.
- Phase tracker references the Phase 4 release gate artifact.
- Worktree is clean except intended committed changes.
