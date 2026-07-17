# Slice 37 Provider Submission Workflow Design

**Status:** Draft for implementation  
**Date:** 2026-05-14  
**Phase:** Phase 4 controlled external developer onboarding  
**Related roadmap:** `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`

## Goal

Let external provider developers prepare and submit provider company metadata for MCP Nexus review without allowing them to publish directly into the production registry.

## Scope

In scope:

- Provider submission draft persistence.
- Provider profile, support, category, and business metadata capture.
- Submission state machine: `draft`, `submitted`, `changes_requested`, `approved`, `rejected`.
- Developer APIs for owned provider submissions.
- Developer portal submission UI backed by live API data.
- MCP Nexus admin review queue and review actions.
- Approved submissions create or update provider registry records through admin-controlled service logic.
- Audit events for create, update, submit, approve, reject, and request-changes transitions.

Out of scope:

- MCP server submission metadata. This is Slice 38.
- Endpoint auth metadata or provider secrets. This is Slice 38.
- Validation jobs. This is Slice 39.
- Tool discovery preview. This is Slice 40.
- Public marketplace publishing.
- Provider self-approval.

## Actors And Authorization

| Actor | Expected Behavior |
| --- | --- |
| Unauthenticated user | Cannot access developer or admin submission APIs. |
| `end_user` | Cannot access developer submission APIs or admin review APIs. |
| `provider_developer` with inactive or missing membership | Cannot read or mutate submissions. |
| `provider_developer` with active membership | Can create, edit, list, and submit provider submissions for owned providers only. |
| `pine_readonly_admin` | Can view admin review queue, cannot review or mutate registry. |
| `pine_security_admin` | Can view review queue for security context, cannot approve provider profile changes unless also `pine_admin`. |
| `pine_admin` | Can approve, reject, or request changes. Approval creates or updates provider registry records. |

Developer ownership must be enforced server-side through provider developer membership. Browser hiding is not authorization.

## Data Model

Create `provider_submissions`.

Fields:

- `id uuid primary key default gen_random_uuid()`
- `provider_id uuid not null references providers(id) on delete restrict`
- `created_by_user_id uuid not null references pine_users(id) on delete restrict`
- `updated_by_user_id uuid references pine_users(id) on delete set null`
- `submitted_by_user_id uuid references pine_users(id) on delete set null`
- `reviewed_by_user_id uuid references pine_users(id) on delete set null`
- `status text not null check in ('draft', 'submitted', 'changes_requested', 'approved', 'rejected')`
- `provider_slug text not null`
- `provider_display_name text not null`
- `description text`
- `support_email text not null`
- `support_url text`
- `business_website_url text`
- `documentation_url text`
- `category_slug text`
- `business_metadata jsonb not null default '{}'`
- `review_comment text`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- `submitted_at timestamptz`
- `reviewed_at timestamptz`

Indexes:

- `(provider_id, status)`
- `(created_by_user_id, status)`
- `(status, updated_at)`

Constraints:

- Required text fields must be non-empty after trim.
- `support_email` must contain `@`.
- URLs must be either null or start with `http://` or `https://`.
- `business_metadata` must be an object.
- Keep this table metadata-only. It must never store provider tokens, refresh tokens, auth codes, API keys, passwords, session cookies, or endpoint secrets.

One provider can have multiple historical submissions, but only one active draft-like submission should be edited at a time in the UI. The API can return all safe submissions; the UI selects the latest non-terminal submission for edits.

## State Machine

Allowed developer transitions:

- create: none to `draft`
- update: `draft` to `draft`
- update: `changes_requested` to `draft`
- submit: `draft` to `submitted`
- submit: `changes_requested` to `submitted`

Allowed admin transitions:

- `submitted` to `approved`
- `submitted` to `rejected`
- `submitted` to `changes_requested`

Rejected and approved submissions are terminal. Developers cannot update, resubmit, or delete them.

Approval behavior:

- If the referenced provider exists, update controlled profile fields: display name, description, status remains controlled by existing registry policy.
- The provider slug is not changed by approval in this slice.
- If the provider row is unexpectedly missing, return a safe `404` rather than creating a detached provider without membership context.

## API

Developer APIs:

- `GET /developer/provider-submissions`
  - Lists safe submissions for all active provider memberships.
- `POST /developer/provider-submissions`
  - Creates a draft for an owned provider.
- `PATCH /developer/provider-submissions/:submissionId`
  - Updates editable fields for an owned `draft` or `changes_requested` submission.
- `POST /developer/provider-submissions/:submissionId/submit`
  - Submits an owned `draft` or `changes_requested` submission for MCP Nexus review.

Admin APIs:

- `GET /admin/provider-submissions`
  - Lists safe submissions for review.
- `POST /admin/provider-submissions/:submissionId/review`
  - Body: `{ decision: "approve" | "reject" | "request_changes", reviewComment?: string }`.
  - Requires `canMutateRegistry` for all review decisions.

All responses must use safe DTOs only. They must not echo unknown input fields.

## Audit Requirements

Audit events:

- `developer.provider_submission_created`
- `developer.provider_submission_updated`
- `developer.provider_submission_submitted`
- `admin.provider_submission_approved`
- `admin.provider_submission_rejected`
- `admin.provider_submission_changes_requested`

Audit metadata must include:

- `submissionId`
- `providerId`
- `providerSlug`
- `status`
- `changedFields` where applicable
- `decision`
- `reason`

Audit metadata must not include full free-form descriptions, raw business metadata values, provider secrets, auth codes, tokens, cookies, passwords, API keys, or endpoint URLs with credentials.

## Observability Requirements

- API route failures log `requestId` and a safe reason.
- Repository failures fail closed with safe `503` responses.
- Denied developer ownership checks write audit events when practical.
- Admin review approval failures do not partially mutate state silently.

## UI Requirements

Developer portal `/developer/submissions`:

- Load submissions through API client.
- Show provider-scoped draft form.
- Show submission cards grouped by status.
- Allow create/update/submit only through API actions.
- Do not hardcode provider names or changing counts; use session and submission APIs.
- Keep user-facing errors safe.

Admin portal:

- Add provider submission review queue to a relevant admin section.
- Show submitted entries, status, provider, support contact, category, and review comments.
- Provide approve, reject, and request changes controls only when the admin can mutate registry.

## Documentation

Update provider developer docs with:

- Provider submission lifecycle.
- Required profile/support fields.
- Admin review expectations.
- Explicit boundary that provider developers cannot self-approve registry changes.

## Verification

- Developers can create and edit drafts for owned provider organizations.
- Developers cannot create or mutate submissions for unowned providers.
- Developers cannot update approved or rejected submissions.
- Developers cannot approve or directly write production registry.
- MCP Nexus admins can approve, reject, or request changes.
- Read-only admins can view review queue but cannot review.
- Approved submission updates registry provider display name and description through admin service.
- Audit events are written for state changes and contain no secrets.
- UI renders live submission state and safe errors.
