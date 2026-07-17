---
id: submission-lifecycle
title: Submission lifecycle
sidebar_label: Submission lifecycle
---

# Submission lifecycle

Provider profile submissions and MCP server submissions use the same controlled
review lifecycle. A provider developer can prepare metadata for providers they
own, but MCP Nexus keeps registry promotion, production-sensitive approvals,
and final tool exposure decisions under MCP Nexus admin and security admin control.

## States

| State | Meaning | Developer actions |
| --- | --- | --- |
| `draft` | The submission is being prepared for an owned provider and has not entered MCP Nexus review. | Edit metadata, add required details, and submit to MCP Nexus review. |
| `submitted` | The submission is locked for MCP Nexus review. | Read safe developer-visible status and feedback only. |
| `changes_requested` | MCP Nexus returned safe review feedback and needs the developer to revise the submission. | Edit the submission and resubmit it for review. |
| `approved` | MCP Nexus approved the submission and promoted controlled registry records. | Read the final developer-visible status; do not mutate the promoted registry record directly. |
| `rejected` | MCP Nexus rejected the submission. | Read safe developer-visible feedback; create a new draft only when the provider still has an active onboarding path. |

Provider profile approvals promote controlled provider registry metadata. MCP
server approvals promote controlled MCP server and endpoint registry records.
Production-sensitive approval gates may require a security-visible admin
capability before MCP Nexus accepts the decision.

## Allowed developer actions

Provider developers can:

- create drafts for providers where they have active provider membership.
- edit `draft` and `changes_requested` provider profile submissions.
- edit `draft` and `changes_requested` MCP server submissions.
- submit drafts to MCP Nexus review.
- resubmit after safe review feedback is addressed.
- read safe developer-visible review feedback.

Safe review feedback is written for developer action. It may omit internal
reviewer notes, security notes, audit details, or operational context that is
visible only to MCP Nexus admins or security admins.

## Disallowed developer actions

Provider developers cannot:

- approve submissions.
- reject submissions.
- mutate provider, MCP server, endpoint, or tool registry records directly.
- enable runtime tools or set default tool permissions.
- enable production endpoints.
- bypass endpoint validation, tool review, MCP Nexus admin review, or required
  security review.
- view internal reviewer notes or masked admin/security evidence.
- use client-side state or portal UI access as proof of provider ownership.

MCP Nexus enforces ownership and review transitions server-side. Developer
portal controls are convenience workflows, not authorization boundaries.

## Review and evidence boundaries

Review decisions are audit-eligible in the implementation paths that change
submission state or promote registry records. These docs do not define new audit
event names.

Do not paste provider tokens, refresh tokens, authorization codes, API keys,
passwords, cookies, OAuth client secrets, callback state, endpoint credentials,
raw auth metadata, raw logs, traces, or raw provider response bodies into
submission metadata, review comments, screenshots, tickets, or docs. Use only
safe developer-visible feedback and sanitized validation evidence when
discussing a submission.

## Generated API reference

Generated pages are linked only where the corresponding generated MDX file
exists in this repository.

- [`GET /developer/session`](/api-reference/generated/read-current-developer-session-and-provider-memberships)
- [`GET /developer/provider-submissions`](/api-reference/generated/list-developer-owned-provider-submissions)
- [`POST /developer/provider-submissions`](/api-reference/generated/create-a-provider-submission-draft)
- [`PATCH /developer/provider-submissions/:submissionId`](/api-reference/generated/update-a-developer-owned-provider-submission-draft)
- [`POST /developer/provider-submissions/:submissionId/submit`](/api-reference/generated/submit-a-developer-owned-provider-submission-for-mcp-nexus-review)
- [`GET /developer/mcp-server-submissions`](/api-reference/generated/list-developer-owned-mcp-server-submissions)
- [`POST /developer/mcp-server-submissions`](/api-reference/generated/create-an-mcp-server-submission-draft)
- [`PATCH /developer/mcp-server-submissions/:submissionId`](/api-reference/generated/update-a-developer-owned-mcp-server-submission-draft)
- [`POST /developer/mcp-server-submissions/:submissionId/submit`](/api-reference/generated/submit-a-developer-owned-mcp-server-submission-for-mcp-nexus-review)
