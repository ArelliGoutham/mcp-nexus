# Slice 42 Provider Documentation And Sandbox Guide Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Follow `docs/engineering/agent-development-process.md`. Implementation is inline-only for this slice unless the user changes that instruction. Treat each task as an isolated “subagent-like” unit: finish the task’s spec check, content-quality check, security review, audit review, observability review, and focused verification before moving to the next task.

**Goal:** Add provider-facing Docusaurus onboarding and sandbox documentation so external provider developers can integrate, validate, and submit MCP servers without ad hoc Pine Connect guidance.

**Architecture:** Create a dedicated provider onboarding docs category under the existing Docusaurus developer guide, split the content by developer workflow stage, link to generated API reference pages, and update roadmap/tracker docs. This slice is documentation-only and must not change runtime behavior, API schemas, generated OpenAPI artifacts, or portal code.

**Tech Stack:** Docusaurus Markdown/MDX, TypeScript sidebar config, existing generated OpenAPI docs, existing Phase 4 developer onboarding docs, `rg` secret scans, `pnpm --filter @pine-connect/docs build`.

---

## Required Process

- Work inside `.worktrees/slice-42-provider-docs-sandbox-guide` on branch `codex/slice-42-provider-docs-sandbox-guide`.
- Follow `docs/engineering/agent-development-process.md`.
- This slice is docs-only. Do not edit API, web, db, config, generated OpenAPI JSON/MDX artifacts, or runtime code.
- Do not use dispatched subagents. Perform the same review checks inline after each task.
- Do not hardcode changing environment values as authoritative production values. Use example domains such as `provider.example`, `pine-connect.example.test`, and `sandbox.provider.example`.
- Do not include real tokens, refresh tokens, auth codes, cookies, passwords, OTPs, API keys, client secrets, callback state, session IDs, raw provider bodies, raw auth metadata, or private provider hostnames.
- Every task is complete only after its own task gate below is checked.

## Per-Task Inline Gate

Every task must end with these completed checks before the next task starts:

- [ ] **Spec check:** Compare the task output against `docs/superpowers/specs/2026-05-15-slice-42-provider-documentation-and-sandbox-guide-design.md` and the Phase 4 roadmap.
- [ ] **Content-quality check:** Confirm docs are concrete, navigable, non-duplicative, and linked to existing pages/API reference where useful.
- [ ] **Security review:** Confirm no docs expose or request secrets, raw auth metadata, raw provider bodies, real credentials, or provider self-approval.
- [ ] **Audit review:** Confirm docs describe audit/evidence boundaries where relevant or record why audit is not applicable.
- [ ] **Observability review:** Confirm docs describe safe support identifiers and do not instruct developers to share raw logs or token-bearing traces.
- [ ] **Focused verification:** Run the task-specific commands listed in that task and record the result.

## Files

Create:

- `apps/docs/docs/developer-guide/provider-onboarding/overview.md`
- `apps/docs/docs/developer-guide/provider-onboarding/submission-lifecycle.md`
- `apps/docs/docs/developer-guide/provider-onboarding/mcp-endpoint-requirements.md`
- `apps/docs/docs/developer-guide/provider-onboarding/oauth-requirements.md`
- `apps/docs/docs/developer-guide/provider-onboarding/tool-metadata-risk.md`
- `apps/docs/docs/developer-guide/provider-onboarding/sandbox-validation.md`
- `apps/docs/docs/developer-guide/provider-onboarding/submission-checklist.md`

Modify:

- `apps/docs/sidebars.ts`
- `apps/docs/docs/developer-guide/provider-developer-membership.md`
- `apps/docs/docs/validation/overview.md`
- `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

Do not modify:

- `apps/docs/docs/api-reference/generated/**`
- `apps/api/**`
- `apps/web/**`
- `packages/**`
- `.env`
- `.env.example`
- `docker-compose.yml`

## Task 1: Provider Onboarding Docs Navigation

- [ ] Create the `apps/docs/docs/developer-guide/provider-onboarding` directory.
- [ ] Add provider onboarding pages to `apps/docs/sidebars.ts` under `Developer Guide` as a nested category after `provider-developer-membership`.
- [ ] Use this sidebar shape:

```ts
{
  type: 'category',
  label: 'Provider Onboarding',
  items: [
    'developer-guide/provider-onboarding/overview',
    'developer-guide/provider-onboarding/submission-lifecycle',
    'developer-guide/provider-onboarding/mcp-endpoint-requirements',
    'developer-guide/provider-onboarding/oauth-requirements',
    'developer-guide/provider-onboarding/tool-metadata-risk',
    'developer-guide/provider-onboarding/sandbox-validation',
    'developer-guide/provider-onboarding/submission-checklist',
  ],
}
```

- [ ] Create `overview.md` with front matter:

```md
---
id: overview
title: Provider onboarding
sidebar_label: Overview
---
```

- [ ] The overview page must state:
  - Pine Connect Phase 4 is controlled onboarding, not a public marketplace.
  - A provider developer needs `provider_developer` plus active provider membership.
  - Developers can submit metadata, run validation, preview tools, and read safe review feedback.
  - Pine admins/security admins retain production approval and final tool decisions.
  - Developers must never submit secrets in text fields, screenshots, docs, tickets, or review comments.
- [ ] Link the overview page to:
  - `/docs/developer-guide/provider-developer-membership`
  - `/docs/developer-guide/provider-onboarding/submission-lifecycle`
  - `/docs/developer-guide/provider-onboarding/sandbox-validation`
  - `/docs/api-reference`
- [ ] Run:

```bash
pnpm --filter @pine-connect/docs build
```

- [ ] Complete the **Per-Task Inline Gate** for Task 1.

Task 1 inline gate:

- [ ] Spec check: navigation and overview match the Slice 42 design and Phase 4 roadmap.
- [ ] Content-quality check: the overview explains actor boundaries and links to next pages without duplicating every implementation detail.
- [ ] Security review: overview states provider developers cannot self-approve and cannot include secrets in submitted text.
- [ ] Audit review: not applicable because this task only creates navigation and overview documentation.
- [ ] Observability review: not applicable because this task does not document validation/support evidence yet.
- [ ] Focused verification: record Docusaurus build result.

## Task 2: Submission Lifecycle Documentation

- [ ] Create `submission-lifecycle.md` with front matter:

```md
---
id: submission-lifecycle
title: Submission lifecycle
sidebar_label: Submission lifecycle
---
```

- [ ] Document the provider profile and MCP server submission states:
  - `draft`
  - `submitted`
  - `changes_requested`
  - `approved`
  - `rejected`
- [ ] Document allowed developer actions:
  - create drafts for owned providers.
  - edit `draft` and `changes_requested` submissions.
  - submit drafts to Pine review.
  - read safe developer-visible review feedback.
- [ ] Document disallowed developer actions:
  - approve submissions.
  - reject submissions.
  - mutate registry records directly.
  - enable runtime tools.
  - bypass validation or security review.
  - view internal reviewer notes.
- [ ] Add a “Generated API reference” section that links to generated pages by route text:
  - `GET /developer/session`
  - `GET /developer/provider-submissions`
  - `POST /developer/provider-submissions`
  - `PATCH /developer/provider-submissions/:submissionId`
  - `POST /developer/provider-submissions/:submissionId/submit`
  - `GET /developer/mcp-server-submissions`
  - `POST /developer/mcp-server-submissions`
  - `PATCH /developer/mcp-server-submissions/:submissionId`
  - `POST /developer/mcp-server-submissions/:submissionId/submit`
- [ ] Use generated MDX links only if the generated page filenames exist in `apps/docs/docs/api-reference/generated`.
- [ ] Run:

```bash
rg -n "GET /developer/session|POST /developer/provider-submissions|POST /developer/mcp-server-submissions" apps/docs/docs/developer-guide/provider-onboarding/submission-lifecycle.md
pnpm --filter @pine-connect/docs build
```

- [ ] Complete the **Per-Task Inline Gate** for Task 2.

Task 2 inline gate:

- [ ] Spec check: lifecycle docs cover developer, admin, and security ownership boundaries.
- [ ] Content-quality check: lifecycle states are concrete and do not conflict with existing `provider-developer-membership.md`.
- [ ] Security review: docs do not suggest provider self-approval or client-side ownership.
- [ ] Audit review: docs mention review decisions are audit-eligible without inventing new event names.
- [ ] Observability review: docs do not ask developers to send raw logs; this task can defer support identifiers to sandbox docs.
- [ ] Focused verification: record route-text scan and docs build result.

## Task 3: MCP Endpoint Requirements Documentation

- [ ] Create `mcp-endpoint-requirements.md` with front matter:

```md
---
id: mcp-endpoint-requirements
title: MCP endpoint requirements
sidebar_label: MCP endpoint requirements
---
```

- [ ] Document that Pine Connect expects partner-hosted MCP servers.
- [ ] Document transport expectations:
  - endpoint accepts MCP JSON-RPC over the declared transport.
  - `initialize` must complete within validation timeout.
  - `tools/list` must return stable, schema-valid tool metadata.
  - endpoints should avoid long-running synchronous work during validation.
- [ ] Document environment expectations:
  - local and sandbox endpoints use fake or sandbox data.
  - production endpoints require auth.
  - production no-auth endpoints are rejected.
- [ ] Document safe write/read boundary:
  - endpoint URL and auth references are write-side sensitive.
  - docs and portal reads expose safe host/path summaries and masking booleans.
- [ ] Include this safe sample only:

```json
{
  "environment": "sandbox",
  "transport": "streamable_http",
  "authType": "oauth2",
  "safeHostSummary": "sandbox.provider.example",
  "pathSummary": "/mcp"
}
```

- [ ] Link to:
  - `/docs/api-reference/mcp-endpoint`
  - generated endpoint submission pages where filenames exist.
  - `/docs/developer-guide/provider-onboarding/sandbox-validation`
- [ ] Run:

```bash
rg -n "production no-auth|initialize|tools/list|safeHostSummary|sandbox.provider.example" apps/docs/docs/developer-guide/provider-onboarding/mcp-endpoint-requirements.md
pnpm --filter @pine-connect/docs build
```

- [ ] Complete the **Per-Task Inline Gate** for Task 3.

Task 3 inline gate:

- [ ] Spec check: endpoint docs cover transport, validation, environment, and safe read/write boundaries.
- [ ] Content-quality check: endpoint examples are concise and copyable without real provider secrets.
- [ ] Security review: docs explicitly reject production no-auth endpoints and keep endpoint/auth details sensitive.
- [ ] Audit review: not applicable because endpoint requirement docs do not add audit behavior.
- [ ] Observability review: docs mention validation timeouts and safe identifiers without raw logs.
- [ ] Focused verification: record endpoint content scan and docs build result.

## Task 4: OAuth Requirements Documentation

- [ ] Create `oauth-requirements.md` with front matter:

```md
---
id: oauth-requirements
title: OAuth requirements
sidebar_label: OAuth requirements
---
```

- [ ] Document the distinction between Pine Connect OAuth and provider OAuth.
- [ ] Document provider auth boundaries:
  - `provider` boundary for shared provider-level auth.
  - `mcp_server` boundary for isolated server-level auth.
- [ ] Document OAuth metadata expectations:
  - protected resource metadata when the MCP endpoint challenges Pine Connect.
  - authorization server metadata where applicable.
  - callback URL registration per environment.
- [ ] Include only fake callback examples:

```text
https://pine-connect.example.test/provider/oauth/callback
https://sandbox.pine-connect.example.test/provider/oauth/callback
```

- [ ] Add a “Never share” list:
  - access tokens.
  - refresh tokens.
  - authorization codes.
  - cookies.
  - passwords.
  - OTPs.
  - API keys.
  - OAuth client secrets.
  - raw auth metadata values.
  - callback state values.
- [ ] Link to generated OAuth API pages where filenames exist.
- [ ] Run:

```bash
rg -n "Pine Connect OAuth|provider OAuth|provider boundary|mcp_server|Never share|pine-connect.example.test" apps/docs/docs/developer-guide/provider-onboarding/oauth-requirements.md
pnpm --filter @pine-connect/docs build
```

- [ ] Complete the **Per-Task Inline Gate** for Task 4.

Task 4 inline gate:

- [ ] Spec check: OAuth docs cover callback, metadata, and auth-boundary requirements.
- [ ] Content-quality check: provider OAuth guidance is clear enough for external developers and does not duplicate the MCP endpoint notes.
- [ ] Security review: docs use fake callbacks and explicitly prohibit sharing tokens, codes, cookies, OTPs, API keys, client secrets, and callback state.
- [ ] Audit review: not applicable because this task documents auth expectations only.
- [ ] Observability review: docs avoid instructing developers to share raw OAuth logs or token-bearing traces.
- [ ] Focused verification: record OAuth content scan and docs build result.

## Task 5: Tool Metadata And Risk Classification Documentation

- [ ] Create `tool-metadata-risk.md` with front matter:

```md
---
id: tool-metadata-risk
title: Tool metadata and risk
sidebar_label: Tool metadata and risk
---
```

- [ ] Document that tool preview is advisory.
- [ ] Document provider developers can suggest:
  - category.
  - risk notes.
  - visibility rationale.
  - schema clarification.
- [ ] Document Pine Connect owns final:
  - category assignment.
  - risk level.
  - default permission.
  - high-risk/restricted classification.
  - runtime enablement.
- [ ] Document high-risk examples:
  - checkout or payment.
  - order placement.
  - irreversible cancellation.
  - user account changes.
  - sensitive data access.
  - external message sending.
- [ ] Document metadata quality expectations:
  - clear descriptions.
  - narrow input schemas.
  - no credentials or private URLs in descriptions.
  - no raw customer data in examples.
- [ ] Link to generated tool preview pages where filenames exist.
- [ ] Run:

```bash
rg -n "advisory|Pine Connect owns final|checkout|payment|order placement|credentials|private URLs" apps/docs/docs/developer-guide/provider-onboarding/tool-metadata-risk.md
pnpm --filter @pine-connect/docs build
```

- [ ] Complete the **Per-Task Inline Gate** for Task 5.

Task 5 inline gate:

- [ ] Spec check: tool docs cover advisory suggestions, risk examples, and Pine final ownership.
- [ ] Content-quality check: guidance is specific enough for providers to improve tool descriptions and schemas.
- [ ] Security review: docs prohibit credentials, private URLs, and raw customer data in tool metadata.
- [ ] Audit review: docs mention final review decisions are Pine-controlled and audit-eligible without requiring developers to access audit logs.
- [ ] Observability review: not applicable because tool metadata docs do not add runtime observability guidance.
- [ ] Focused verification: record tool metadata content scan and docs build result.

## Task 6: Sandbox Validation Documentation

- [ ] Create `sandbox-validation.md` with front matter:

```md
---
id: sandbox-validation
title: Sandbox validation
sidebar_label: Sandbox validation
---
```

- [ ] Document the safe lower-environment flow:
  - create or select provider membership.
  - draft provider profile.
  - draft MCP server and endpoint.
  - run endpoint validation.
  - run tool preview when validation passes.
  - submit to Pine review.
- [ ] Include safe local example:

```text
Provider: local_test
MCP server: echo
Environment: local
Endpoint: http://localhost:4500/mcp
Auth: none
Transport: streamable_http
```

- [ ] State that local no-auth endpoints are valid only for local or sandbox validation and are not acceptable production endpoints.
- [ ] Document safe support evidence:
  - request ID.
  - submission ID.
  - endpoint submission ID.
  - validation run ID.
  - environment.
  - safe failure code.
  - timestamp.
- [ ] Document unsafe evidence:
  - raw logs containing headers.
  - tokens.
  - cookies.
  - auth codes.
  - OTPs.
  - passwords.
  - API keys.
  - client secrets.
  - raw provider responses.
  - raw auth metadata.
- [ ] Link to validation generated API reference pages where filenames exist.
- [ ] Run:

```bash
rg -n "localhost:4500/mcp|local no-auth|request ID|validation run ID|unsafe evidence|raw provider responses" apps/docs/docs/developer-guide/provider-onboarding/sandbox-validation.md
pnpm --filter @pine-connect/docs build
```

- [ ] Complete the **Per-Task Inline Gate** for Task 6.

Task 6 inline gate:

- [ ] Spec check: sandbox docs cover local examples, validation flow, safe evidence, and unsafe evidence.
- [ ] Content-quality check: sandbox flow is actionable without requiring Pine database access.
- [ ] Security review: docs limit no-auth examples to local/sandbox and prohibit sharing secrets or raw provider responses.
- [ ] Audit review: docs explain safe evidence boundaries without exposing audit internals to provider developers.
- [ ] Observability review: docs name safe support identifiers and warn against raw logs or token-bearing traces.
- [ ] Focused verification: record sandbox content scan and docs build result.

## Task 7: Provider Submission Checklist And Cross-Link Pass

- [ ] Create `submission-checklist.md` with front matter:

```md
---
id: submission-checklist
title: Provider submission checklist
sidebar_label: Submission checklist
---
```

- [ ] Add checklist sections:
  - Identity and provider membership.
  - Provider profile readiness.
  - MCP server readiness.
  - Endpoint readiness.
  - OAuth readiness.
  - Tool metadata readiness.
  - Validation readiness.
  - Review readiness.
  - Secret-handling confirmation.
- [ ] Each checklist item must be phrased as a provider developer action, for example:

```md
- [ ] I confirmed the provider profile uses a monitored support email.
- [ ] I confirmed production endpoints use an approved auth type.
- [ ] I removed tokens, cookies, API keys, client secrets, and raw provider responses from all submitted text fields.
```

- [ ] Update `apps/docs/docs/developer-guide/provider-developer-membership.md` to link to the new provider onboarding overview and checklist.
- [ ] Update `apps/docs/docs/validation/overview.md` to link to sandbox validation guidance.
- [ ] Run:

```bash
rg -n "Provider Onboarding|provider-onboarding" apps/docs/sidebars.ts apps/docs/docs/developer-guide/provider-developer-membership.md apps/docs/docs/validation/overview.md
pnpm --filter @pine-connect/docs build
```

- [ ] Complete the **Per-Task Inline Gate** for Task 7.

Task 7 inline gate:

- [ ] Spec check: checklist covers all acceptance criteria and links are placed in existing docs.
- [ ] Content-quality check: checklist items are concrete developer actions, not internal Pine operator steps.
- [ ] Security review: checklist includes explicit secret-handling confirmation.
- [ ] Audit review: not applicable because this task only adds readiness checklist docs.
- [ ] Observability review: checklist references safe evidence and request identifiers through the sandbox page.
- [ ] Focused verification: record cross-link scan and docs build result.

## Task 8: Roadmap, Tracker, Secret Scan, And Final Verification

- [ ] Update `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md` Slice 42 status to completed locally with residual boundary.
- [ ] Update `docs/product/2026-05-05-pine-connect-phase-tracker.md` Phase 4 progress with Slice 42 summary and residual boundary.
- [ ] Run incomplete-marker scan:

```bash
node - <<'NODE'
const { spawnSync } = require('node:child_process');
const patterns = [
  'TO' + 'DO',
  'TB' + 'D',
  'fill ' + 'in details',
  'implement ' + 'later',
  'coming ' + 'soon',
  'lor' + 'em',
  'ip' + 'sum',
].join('|');
const paths = [
  'apps/docs/docs/developer-guide/provider-onboarding',
  'docs/superpowers/plans/2026-05-15-slice-42-provider-documentation-and-sandbox-guide.md',
  'docs/superpowers/specs/2026-05-15-slice-42-provider-documentation-and-sandbox-guide-design.md',
];
const result = spawnSync('rg', ['-n', patterns, ...paths], { stdio: 'inherit' });
process.exit(result.status === 1 ? 0 : result.status ?? 1);
NODE
```

Expected result: no matches.

- [ ] Run secret-risk scan:

```bash
rg -n "Bearer |refresh_token|access_token|authorization_code|client_secret|api[_-]?key|password|cookie|otp|session_id|state=[A-Za-z0-9_-]{8,}|sk_live|xoxb-|AIza|AKIA" apps/docs/docs/developer-guide/provider-onboarding docs/superpowers/plans/2026-05-15-slice-42-provider-documentation-and-sandbox-guide.md docs/superpowers/specs/2026-05-15-slice-42-provider-documentation-and-sandbox-guide-design.md
```

Expected result: no unsafe example secrets. Matches for words in “never share” lists are acceptable only after manual review confirms they are warnings, not actual values.

- [ ] Run final docs build:

```bash
pnpm --filter @pine-connect/docs build
```

- [ ] Run final diff check:

```bash
git diff --check
```

- [ ] Commit with:

```bash
git add apps/docs/sidebars.ts apps/docs/docs/developer-guide/provider-developer-membership.md apps/docs/docs/developer-guide/provider-onboarding apps/docs/docs/validation/overview.md docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md docs/superpowers/plans/2026-05-15-slice-42-provider-documentation-and-sandbox-guide.md docs/superpowers/specs/2026-05-15-slice-42-provider-documentation-and-sandbox-guide-design.md
git commit -m "docs: add provider onboarding sandbox guide"
```

- [ ] Complete the **Per-Task Inline Gate** for Task 8.

Task 8 inline gate:

- [ ] Spec check: all Slice 42 acceptance criteria are covered and Slice 43 remains the release-gate evidence boundary.
- [ ] Content-quality check: docs build passes and navigation is complete.
- [ ] Security review: placeholder and secret-risk scans pass or warning-only matches are manually reviewed.
- [ ] Audit review: docs correctly state audit/evidence boundaries and do not claim provider developers can access internal audit data.
- [ ] Observability review: docs describe safe support identifiers and prohibit raw token-bearing traces.
- [ ] Focused verification: record incomplete-marker scan, secret-risk scan, docs build, and `git diff --check` results.
