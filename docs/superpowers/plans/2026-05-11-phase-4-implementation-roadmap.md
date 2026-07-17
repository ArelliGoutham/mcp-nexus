# Phase 4 Implementation Roadmap

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build controlled external developer onboarding so provider teams can submit, validate, and track partner-hosted MCP integrations without MCP Nexus admins manually collecting every registry detail.

**Architecture:** Extend the modular monolith with a provider/developer-facing onboarding surface that remains separate from the customer portal and internal admin dashboard. External developers submit provider and MCP metadata into a review workflow; MCP Nexus validates endpoints and tool discovery in lower environments, but production approval remains an internal admin/security decision.

**Tech Stack:** TypeScript, Fastify, Next.js, Keycloak roles/groups, PostgreSQL/Kysely, Redis/BullMQ for validation jobs, Zod DTO validation, Docusaurus provider docs, OpenAPI, Vitest, Playwright where UI smoke coverage is useful.

---

## Scope Decision

Phase 4 is controlled external developer onboarding. It does not create a public marketplace and it does not allow providers to self-approve production exposure.

Phase 4 should be started after the core production security controls from Phase 3 are either complete or explicitly accepted as prerequisites for production onboarding. Development can begin locally before every Phase 3 release gate is complete, but production onboarding must depend on Phase 3 controls.

## Product Boundary

In scope:

- Developer account and provider membership model.
- Decision on provider/developer dashboard boundary.
- Provider submission workflow.
- MCP server submission workflow.
- Endpoint validation and lower-environment test runs.
- Tool discovery preview for provider developers.
- Review and approval workflow for MCP Nexus admins/security admins.
- Provider-facing documentation and integration guide.
- Provider sandbox/test environment visibility.
- Provider status, validation error, and review feedback visibility.

Out of scope:

- Public marketplace listing.
- Billing, revenue sharing, and commercial provider analytics.
- Provider self-approval for production.
- Organization-wide enterprise policy templates.
- End-user marketplace discovery.

## Implementation Slices

### Slice 35: Developer Identity And Provider Membership

Goal: Add the minimum account model for external provider developers without weakening MCP Nexus admin RBAC.

Status: Completed locally in `docs/superpowers/plans/2026-05-14-slice-35-developer-identity-provider-membership.md`.

Deliverables:

- [x] Keycloak role/group model for `provider_developer`.
- [x] Provider organization membership data model.
- [x] Developer session capability API.
- [x] Server-side authorization policy for provider-owned resources.
- [x] Developer access-denied states.
- [x] MCP Nexus admin membership management API primitives.
- [x] Audit events for membership changes and denied developer access.

Verification:

- [x] `provider_developer` cannot access internal admin routes.
- [x] `provider_developer` can access only owned provider onboarding resources.
- [x] `end_user` cannot access developer onboarding routes.
- [x] `pine_admin` can view and manage developer/provider membership.

Residual boundary:

- Provider self-service membership, provider submission forms, and full developer
  portal UI remain deferred to later Phase 4 slices.

### Slice 36: Developer Portal Shell And Navigation

Goal: Create the provider/developer-facing portal surface with clear separation from customer and admin portals.

Status: Completed locally in `docs/superpowers/plans/2026-05-14-slice-36-developer-portal-shell-navigation.md`.

Deliverables:

- [x] Developer portal route group.
- [x] Provider switcher for developers with multiple provider memberships.
- [x] Onboarding checklist view.
- [x] Submission status overview.
- [x] Safe account/logout controls.
- [x] Link boundaries between customer, admin, and developer portals.

Verification:

- [x] Developer portal loads for authorized provider developers.
- [x] Internal admin dashboard remains separate.
- [x] Customer portal remains separate.
- [x] Unauthorized users see safe access-denied or sign-in flows.

Residual boundary:

- Provider submission forms, endpoint validation jobs, tool discovery preview,
  and admin review workflows remain deferred to later Phase 4 slices.

### Slice 37: Provider Submission Workflow

Goal: Let external developers submit provider company metadata for MCP Nexus review.

Status: Completed locally in `docs/superpowers/plans/2026-05-14-slice-37-provider-submission-workflow.md`.

Deliverables:

- [x] Provider submission draft model.
- [x] Provider profile form.
- [x] Support/contact metadata.
- [x] Category and business metadata capture.
- [x] Submission state machine: draft, submitted, changes_requested, approved, rejected.
- [x] MCP Nexus admin review queue for provider submissions.
- [x] Audit events for submission state changes.

Verification:

- [x] Developers can create and edit drafts for owned provider organizations.
- [x] Developers cannot publish directly into production registry.
- [x] MCP Nexus admins can approve, reject, or request changes.
- [x] Approved submissions create or update controlled registry records through admin policy.

Residual boundary:

- MCP server submissions, endpoint auth metadata, validation jobs, and tool
  discovery preview remain deferred to Slices 38-40.

### Slice 38: MCP Server And Endpoint Submission Workflow

Goal: Let developers submit MCP server metadata and lower-environment endpoint details under an approved or reviewable provider profile.

Status: Completed locally in `docs/superpowers/plans/2026-05-14-slice-38-mcp-server-endpoint-submission-workflow.md`.

Deliverables:

- [x] MCP server submission model.
- [x] Endpoint submission model with environment targeting.
- [x] Auth boundary selection: provider-level or MCP-server-level.
- [x] Endpoint auth metadata capture without exposing secrets in reads.
- [x] Production endpoint submission requires admin/security review.
- [x] Production no-auth endpoint submissions are rejected.

Verification:

- [x] Developers can submit lower-environment endpoint metadata for owned providers.
- [x] Endpoint secrets are write-only and masked in all reads.
- [x] Developers cannot submit no-auth production endpoints.
- [x] MCP Nexus admins can approve endpoint promotion into registry.

Residual boundary:

- Endpoint validation jobs, provider-visible validation history, tool discovery
  preview, and unified review queues are completed by Slices 39-41.

### Slice 39: Provider-Side Validation Jobs

Goal: Let developers run safe validation against submitted MCP endpoints before MCP Nexus approval.

Status: Completed locally in `docs/superpowers/plans/2026-05-14-slice-39-provider-side-validation-jobs.md`.

Deliverables:

- [x] Validation run and check persistence with safe read models.
- [x] Validation job queue abstraction with deterministic memory adapter and Redis/BullMQ production adapter.
- [x] Endpoint reachability validation.
- [x] MCP `initialize` and `tools/list` validation.
- [x] OAuth challenge/resource metadata validation when auth is configured.
- [x] Safe validation result storage.
- [x] Provider-visible validation history and retry action.
- [x] Admin-visible validation evidence.
- [x] Sanitized failure reasons.
- [x] Approval gate that blocks missing, failed, blocked, running, queued, or stale validation.
- [x] Explicit security-visible validation override with safe audit metadata.

Verification:

- [x] Validation jobs never store raw provider response bodies or secrets.
- [x] Queue payloads contain only validation run ID and request ID.
- [x] Developers see actionable safe validation errors.
- [x] MCP Nexus admins can see validation evidence during review.
- [x] Failed validation blocks approval until resolved or explicitly overridden by MCP Nexus security policy.
- [x] Production configuration cannot silently use the memory validation queue.
- [x] Focused db/config/api/web validation tests cover persistence, queue config, worker behavior, developer routes, admin routes, developer UI, and admin UI evidence.

Residual boundary:

- Tool discovery preview and review handoff remain Slice 40.
- Unified provider/MCP submission review queues are completed in Slice 41.
- Provider-facing documentation and sandbox polish remain Slice 42.
- Repeatable release-gate evidence remains Slice 43.
- Live third-party provider validation still depends on approved provider endpoints, allow-lists, credentials, and sanitized operator evidence.

### Slice 40: Tool Discovery Preview And Review Handoff

Goal: Let developers preview discovered tools while MCP Nexus still owns final tool classification and approval.

Status: Completed locally in `docs/superpowers/plans/2026-05-15-slice-40-tool-discovery-preview-and-review-handoff.md`.

Deliverables:

- [x] Developer-visible discovered tool preview.
- [x] Tool schema and description preview with masking.
- [x] Developer suggested categories and risk notes.
- [x] Admin review handoff that imports suggestions into existing Phase 2 tool review workflows.
- [x] Audit events for tool preview and suggestion changes.

Verification:

- [x] Developers can preview tools for owned submissions only.
- [x] Developers cannot enable tools for users.
- [x] MCP Nexus admins retain final risk, status, and default permission decisions.
- [x] Tool preview data is sanitized before display.

Residual boundary:

- Unified provider/MCP submission review queues are completed in Slice 41.
- Provider-auth discovery credentials for OAuth-backed preview calls remain a later production credential model.
- Live third-party provider promotion still requires approved endpoints, operator-owned credentials, and sanitized release evidence.

### Slice 41: Review And Approval Workflow

Goal: Provide MCP Nexus admin/security admin workflows for reviewing external submissions and promoting approved configuration.

Status: Completed locally in `docs/superpowers/plans/2026-05-15-slice-41-review-and-approval-workflow.md`.

Deliverables:

- [x] Unified review queue for provider profile and MCP server submissions.
- [x] Safe review comments and change requests with internal or developer-visible visibility.
- [x] Approval/rejection/change-request actions with server-side RBAC.
- [x] Checklist gates for standard review, production-sensitive review, validation evidence, and tool preview evidence.
- [x] Promotion into existing Phase 2 registry management records through the existing provider/MCP review services.
- [x] Audit-eligible review events with safe metadata.
- [x] Developer-visible review feedback APIs and portal rendering for owned submissions.

Verification:

- [x] Read-only admins cannot approve or reject.
- [x] MCP Nexus admins can approve standard submissions.
- [x] Security-visible admins are required for production-sensitive approval gates, validation override gates, and high-risk/restricted checklist gates where policy requires it.
- [x] Review comments reject secret-like values before persistence.
- [x] Developer APIs and UI expose only developer-visible feedback for provider-owned submissions.
- [x] Internal notes, endpoint URLs, auth refs, auth metadata, provider response bodies, raw rejected schemas, tokens, cookies, auth codes, passwords, and API keys are not returned in developer-visible surfaces.

Residual boundary:

- Slice 41 unifies provider profile and MCP server submission review. Endpoint validation and tool preview evidence are included as safe summaries on MCP server review details, but endpoint-level and tool-level standalone submission queues remain out of scope until a future product decision requires them.
- Live third-party provider validation, production allow-listing, production credential provisioning, managed observability routing, and final production rollout remain operator-owned deployment evidence.

### Slice 42: Provider Documentation And Sandbox Guide

Goal: Give external developers enough documentation to integrate without ad hoc MCP Nexus guidance.

Status: Completed locally in `docs/superpowers/plans/2026-05-15-slice-42-provider-documentation-and-sandbox-guide.md`.

Deliverables:

- [x] Provider onboarding docs in Docusaurus.
- [x] MCP endpoint requirements.
- [x] OAuth requirements and callback URL guidance.
- [x] Tool metadata and risk classification guidance.
- [x] Validation runbook.
- [x] Sandbox/local test examples.
- [x] Provider submission checklist.

Verification:

- [x] Docs build passes.
- [x] Onboarding docs link to relevant API reference pages.
- [x] Docs avoid real credentials, tokens, callback state, and provider secrets.

Residual boundary:

- Repeatable Phase 4 release-gate evidence remains Slice 43.

### Slice 43: Phase 4 External Developer Release Gate

Goal: Produce repeatable evidence that controlled developer onboarding is safe to release locally or in lower environments.

Status: Completed locally in `docs/superpowers/plans/2026-05-15-slice-43-phase-4-external-developer-release-gate.md`.

Deliverables:

- [x] Developer onboarding smoke command.
- [x] Developer RBAC matrix evidence.
- [x] Submission workflow evidence.
- [x] Endpoint validation evidence.
- [x] Tool preview/review handoff evidence.
- [x] Masking and audit evidence.
- [x] Phase 4 release-gate documentation.

Verification:

- [x] Release evidence is sanitized.
- [x] External developers cannot bypass MCP Nexus approval.
- [x] Developer-owned resource isolation is proven.
- [x] Production approval remains controlled by MCP Nexus admin/security policy.

Residual boundary:

- The Phase 4 release gate is deterministic local evidence. Live third-party
  provider validation, production allow-listing, production credential
  provisioning, managed observability routing, and final production rollout
  remain operator-owned deployment evidence.

### Slice 44: Phase 4 Production Readiness Closure

Goal: Make the remaining Phase 4 production rollout boundary explicit, sanitized, repeatable, and release-gated before Phase 5 begins.

Status: Completed locally in `docs/superpowers/plans/2026-05-15-slice-44-phase-4-production-readiness-closure.md`.

Deliverables:

- [x] Production-readiness smoke command.
- [x] Default blocked production evidence artifact.
- [x] Sanitized operator evidence input contract.
- [x] Secret and unsafe evidence rejection.
- [x] Production-readiness Docusaurus validation guidance.
- [x] Roadmap and product tracker closure notes.

Verification:

- [x] Default run fails closed without operator evidence.
- [x] Safe operator-owned evidence can produce a passing report.
- [x] Sensitive evidence is rejected before writing unsafe output.
- [x] Production rollout remains Pine/operator-owned and does not become provider self-approval.

Residual boundary:

- Actual live provider validation, production allow-list changes, production
  credential provisioning, managed observability routing, and rollout or
  rollback execution remain operator-owned production activities. Slice 44
  packages their required evidence without storing secrets or environment
  details in git.

## Current Focus

Phase 4 is locally complete through Slice 44. Phase 5 may start with the
production rollout boundary explicit and gated, while live provider execution
and production environment changes remain operator-owned.

## Cross-Slice Requirements

Every Phase 4 slice must follow:

- `docs/engineering/agent-development-process.md`
- TDD for authorization and submission state behavior.
- Spec compliance review.
- Code-quality review.
- Audit eligibility review.
- Observability eligibility review.
- Masking review.
- Final verification before merge.

Every Phase 4 implementation plan must explicitly identify:

- Which actor can perform the action.
- Which provider organization owns the resource.
- Which state transitions are allowed.
- Which fields are write-only or masked.
- Which admin/security approval gates are required.
- Which production behavior remains blocked until approval.

## Dependency Notes

Phase 4 depends on several earlier capabilities:

- Phase 1 gateway, registry, provider connection, vault, permission, routing, and audit foundations.
- Phase 2 admin registry management, tool discovery/review, status controls, audit viewer, and operations views.
- Phase 3 production security controls for KMS, immutable audit, alerting, rate limits, kill switches, and provider risk review before production onboarding is enabled.

Lower-environment Phase 4 development can start before full production rollout, but production provider onboarding must not be enabled until the relevant Phase 3 release gates pass.
