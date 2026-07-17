# Slice 41 Review And Approval Workflow Design

**Status:** Draft for review  
**Date:** 2026-05-15  
**Phase:** Phase 4 External Developer Onboarding  
**Related roadmap:** `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`

## Context

Slices 35-40 added external provider developer identity, developer portal navigation, provider profile submissions, MCP server and endpoint submissions, validation evidence, and sanitized MCP tool preview handoff. The current admin dashboard can review provider and MCP server submissions, but the review experience is fragmented by resource type and lacks a unified operator trail for reviewer comments, change requests, security checklist decisions, and promotion readiness.

Slice 41 adds a unified review and approval workflow for MCP Nexus operators. It must consolidate reviewable provider, MCP server, endpoint, validation, and tool preview evidence while keeping production approval controlled by MCP Nexus admin and security policy. This slice should not relax any Phase 3 production control, should not let developers self-approve, and should not automatically enable runtime tools.

## Goals

- Provide a unified admin review queue for provider profile submissions and MCP server submissions.
- Attach immutable review activity events and safe reviewer comments to reviewable resources.
- Support admin review comments, change requests, approval, and rejection through one workflow boundary.
- Surface validation evidence, tool preview evidence, and security checklist status in the review detail.
- Require security-visible admin capability for production-sensitive or high-risk approval gates.
- Promote approved provider/MCP/endpoint configuration through existing Phase 2 registry management services.
- Keep tool preview import and final tool runtime enablement separate from submission approval.
- Provide developer-visible safe review feedback and status history without exposing internal notes or secrets.
- Preserve existing provider and MCP review endpoints during migration, but route their business logic through the unified review service where practical.

## Non-Goals

- No public marketplace.
- No provider self-approval.
- No billing or commercial review workflow.
- No replacement of Phase 2 runtime tool status controls.
- No automatic production exposure without MCP Nexus admin/security approval.
- No raw provider response bodies, endpoint secrets, auth config refs, auth metadata values, tokens, cookies, auth codes, passwords, API keys, OAuth client secrets, or raw rejected schemas in review comments, audit metadata, UI, docs, or logs.

## Actor Model

| Actor | Expected Behavior |
| --- | --- |
| Unauthenticated user | Cannot access review APIs. |
| `end_user` | Cannot access review APIs. |
| `provider_developer` | Can see safe developer-facing review feedback for owned submissions only. Cannot approve, reject, or see internal reviewer notes. |
| `pine_readonly_admin` | Can view unified review queue, review detail, evidence, and public/safe comments. Cannot approve, reject, request changes, or add internal comments. |
| `pine_admin` | Can request changes, reject, and approve standard submissions when validation and policy gates pass. |
| `pine_security_admin` or security-visible admin | Required for production endpoint approval, validation override, restricted/high-risk tool preview import, provider risk checklist override, or any configured production-sensitive approval gate. |

All authorization must be server-side. React component hiding is not authorization.

## Scope

In scope:

- Review activity persistence for provider and MCP server submissions.
- Unified admin queue DTOs.
- Unified admin review detail DTOs.
- Reviewer comments and change-request messages.
- Internal-only versus developer-visible comment visibility.
- Unified approval/rejection/change-request APIs.
- Security checklist status inputs and enforcement hooks.
- Developer-visible review feedback/history for owned submissions.
- Admin UI queue/detail polish.
- Generated OpenAPI and Docusaurus guidance.

Out of scope:

- Provider documentation build-out. Slice 42 owns full docs.
- Phase 4 release evidence automation. Slice 43 owns release gate evidence.
- Live third-party provider validation evidence.
- Marketplace listing and commercial workflows.

## Data Model

Add review tables that reference existing submission resources. Review data must be append-only for activity history. Existing submission status columns remain the source of truth for current lifecycle state.

### `submission_review_events`

One immutable event per review action, evidence note, or state transition.

Important columns:

- `id uuid primary key default gen_random_uuid()`
- `resource_type text not null check in ('provider_submission', 'mcp_server_submission')`
- `resource_id uuid not null`
- `provider_id uuid not null references providers(id) on delete restrict`
- `actor_user_id uuid references pine_users(id) on delete set null`
- `event_type text not null`
- `decision text check in ('allow', 'deny', 'none')`
- `visibility text not null check in ('internal', 'developer_visible')`
- `safe_message text`
- `safe_reason_code text`
- `metadata jsonb not null default '{}'::jsonb`
- `request_id text`
- `created_at timestamptz not null default now()`

Rules:

- `metadata` must contain safe IDs, status names, counts, checklist booleans, reason codes, and field names only.
- `safe_message` and `metadata` must be scrubbed before persistence.
- Internal notes are never returned to provider developers.
- Developer-visible comments must be safe to render to the provider developer who owns the resource.

### `submission_review_checklists`

One current checklist state per reviewable resource.

Important columns:

- `id uuid primary key default gen_random_uuid()`
- `resource_type text not null check in ('provider_submission', 'mcp_server_submission')`
- `resource_id uuid not null`
- `provider_id uuid not null references providers(id) on delete restrict`
- `security_review_status text not null check in ('not_required', 'required', 'passed', 'blocked')`
- `validation_review_status text not null check in ('not_required', 'required', 'passed', 'blocked', 'overridden')`
- `tool_preview_review_status text not null check in ('not_required', 'required', 'passed', 'blocked')`
- `risk_review_status text not null check in ('not_required', 'required', 'passed', 'blocked')`
- `production_gate_status text not null check in ('not_required', 'required', 'passed', 'blocked')`
- `safe_summary text`
- `updated_by_user_id uuid references pine_users(id) on delete set null`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

Rules:

- The checklist helps explain gates; it does not bypass existing validation, security, or registry promotion policy.
- Security-visible admin capability is required to mark security-sensitive checklist items as passed, overridden, or blocked.
- Checklist data must not include raw provider secrets or endpoint auth details.

## Review State Model

Existing submission states stay unchanged:

```text
draft -> submitted -> changes_requested -> submitted -> approved
draft -> submitted -> rejected
```

Slice 41 adds review activity around the state model:

```text
submitted -> comment_added
submitted -> checklist_updated
submitted -> changes_requested
submitted -> rejected
submitted -> approved
```

Rules:

- Only `submitted` resources can be approved, rejected, or moved to `changes_requested`.
- Provider developers can edit and resubmit resources after `changes_requested` through existing developer APIs.
- Terminal `approved` and `rejected` resources cannot receive mutating review decisions.
- Read-only admins can never mutate review state.
- Security checklist completion is required where configured by the existing production/risk/validation gates.

## API Boundary

Admin APIs:

- `GET /admin/reviews`
  - Lists unified review queue items for provider and MCP server submissions.
- `GET /admin/reviews/:resourceType/:resourceId`
  - Reads unified review detail, safe evidence summary, checklist state, and review events.
- `POST /admin/reviews/:resourceType/:resourceId/comments`
  - Adds an internal or developer-visible safe review comment.
- `PATCH /admin/reviews/:resourceType/:resourceId/checklist`
  - Updates safe checklist state subject to RBAC.
- `POST /admin/reviews/:resourceType/:resourceId/decision`
  - Applies `approve`, `reject`, or `request_changes`.

Developer APIs:

- `GET /developer/reviews`
  - Lists safe developer-visible review feedback for owned provider/MCP submissions.
- `GET /developer/reviews/:resourceType/:resourceId`
  - Reads developer-visible review events for an owned resource.

Existing APIs:

- Existing provider and MCP submission review endpoints may remain as compatibility wrappers.
- New logic should converge through the unified review service so authorization, audit, checklist, and safe metadata behavior are not duplicated.

## Unified Review DTO

Admin queue item:

```json
{
  "resourceType": "mcp_server_submission",
  "resourceId": "00000000-0000-4000-8000-000000000410",
  "providerId": "00000000-0000-4000-8000-000000000411",
  "providerSlug": "swiggy",
  "title": "Swiggy Instamart MCP",
  "status": "submitted",
  "environmentSummary": ["dev", "uat"],
  "riskSummary": "production_gate_required",
  "validationStatus": "passed",
  "toolPreviewStatus": "completed",
  "securityReviewStatus": "required",
  "lastActivityAt": "2026-05-15T10:00:00.000Z"
}
```

Admin review detail includes:

- queue item fields.
- safe submission summary.
- safe endpoint summary.
- validation status summary.
- tool preview status summary.
- checklist state.
- internal and developer-visible review events.

Developer review detail includes only:

- owned resource safe identity fields.
- current status.
- developer-visible comments and change-request messages.
- safe reason codes.
- timestamps.

## Security And Masking

Review APIs must never expose:

- endpoint URLs to provider developers beyond their own submitted safe host/path fields already exposed by developer submission APIs.
- auth config refs.
- auth metadata values.
- auth secrets.
- provider access tokens or refresh tokens.
- OAuth callback state, authorization codes, client secrets, or cookies.
- raw provider validation response bodies.
- raw rejected schemas.
- internal-only admin comments to provider developers.

Review comments must be scrubbed server-side before persistence. If unsafe content is detected, the API must reject the comment with a safe validation error instead of storing a masked-but-ambiguous reviewer note.

## Audit Requirements

Add or reuse audit events:

- `admin.review_comment_added`
- `admin.review_checklist_updated`
- `admin.review_decision_denied`
- `admin.provider_submission_approved`
- `admin.provider_submission_changes_requested`
- `admin.provider_submission_rejected`
- `admin.mcp_server_submission_approved`
- `admin.mcp_server_submission_changes_requested`
- `admin.mcp_server_submission_rejected`
- `developer.review_feedback_accessed`
- `developer.review_feedback_access_denied`

Audit metadata may include:

- `resourceType`
- `resourceId`
- `providerId`
- `providerSlug`
- `submissionStatus`
- `reviewStatus`
- `checklistStatuses`
- `changedFields`
- `commentVisibility`
- `safeReasonCode`
- `validationOverride`
- `toolPreviewRunCount`
- `requestId`

Audit metadata must not include review comment bodies, raw endpoint/auth fields, provider secrets, tokens, cookies, API keys, auth codes, passwords, raw provider bodies, or raw schemas.

## Observability Requirements

Structured logs should include:

- `requestId`
- `resourceType`
- `resourceId`
- `providerId`
- `actorUserId`
- `decision`
- `safeReasonCode`
- `checklistStatuses`
- `durationMs`

Structured logs must not include:

- raw review comment bodies.
- endpoint URL.
- auth config refs or auth metadata.
- provider secrets or raw provider responses.

## UI Requirements

Admin UI:

- Add a unified review queue view.
- Add review detail sections for provider submission, MCP submission, validation evidence, tool preview evidence, checklist, comments, and decisions.
- Make read-only admin mode visibly read-only.
- Make security-required gates explicit and disabled until a security-visible admin supplies the required checklist/override input.
- Preserve existing admin registry management views.

Developer UI:

- Surface developer-visible review feedback on provider/MCP submission cards or detail panels.
- Show change-request comments with safe reason codes.
- Do not show internal reviewer notes.

## Implementation Task Sheet Requirement

The implementation plan for this slice must run inline, not with dispatched subagents. Each task must behave like an isolated inline worker and explicitly include:

- spec check against this design and the Phase 4 roadmap.
- code quality review against `docs/engineering/agent-development-process.md`.
- security review for RBAC, ownership, masking, and secret handling.
- audit review for eligible events and safe metadata.
- observability review for safe request/resource/status logging.
- focused verification for that task before starting the next task.

These gates are required after each task, not only at the end of the slice.

## Acceptance Criteria

- MCP Nexus admins have one queue for provider and MCP server submissions.
- Read-only admins cannot mutate review comments, checklists, or decisions.
- Provider developers can read only developer-visible feedback for owned submissions.
- Provider developers cannot see internal reviewer notes.
- Standard MCP Nexus admins can approve standard submissions only when validation and checklist gates pass.
- Security-visible admins are required for production endpoint approval, validation overrides, and high-risk/restricted evidence gates.
- Approval uses existing registry promotion paths.
- Rejection and change requests write review events and safe audit metadata.
- Review comments and metadata cannot store secrets.
- Generated OpenAPI docs document the review APIs without credentials or raw provider data.
