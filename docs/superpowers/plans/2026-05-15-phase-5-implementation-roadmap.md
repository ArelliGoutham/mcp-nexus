# Phase 5 Implementation Roadmap

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development only for Phase 5 slice implementation. Inline execution is not allowed unless the user explicitly overrides this phase requirement for a specific slice. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Pine Connect marketplace and commercialization foundations while preserving the controlled registry, security, audit, and review boundaries from Phases 1-4.

**Architecture:** Phase 5 layers marketplace listing, organization policy, provider analytics, verification, and commercial readiness features on top of the approved registry and provider onboarding model. Provider developers can prepare marketplace and analytics-facing data, but Pine Connect admin/security review remains the publishing and production approval boundary.

**Tech Stack:** TypeScript, Fastify, Next.js, Keycloak roles/groups, PostgreSQL/Kysely, Redis/BullMQ for async analytics/reporting where needed, Zod DTO validation, OpenAPI, Docusaurus, Vitest, Playwright where UI smoke coverage is useful, structured audit/logging/metrics with masking.

---

## Scope Decision

Phase 5 is marketplace and commercialization readiness. It does not turn Pine Connect into an open self-publishing app store, payment processor, SDK platform, or embedded UI host.

In scope:

- Approved marketplace listings.
- User-facing marketplace discovery.
- Provider verification badges.
- Provider-facing aggregate analytics.
- Organization marketplace policy and reusable policy templates.
- Commercial profile metadata and safe usage reporting.
- Marketplace release evidence.

Out of scope:

- Public provider self-approval.
- SDK publication.
- ChatGPT connector directory submission.
- Provider-owned embedded UI apps.
- Payment gateway routing, x402 payment execution, or revenue settlement.
- Hosting external MCP runtime code.

## Implementation Slices

### Slice 45: Phase 5 Product And Roadmap Foundation

Goal: Create the product and implementation planning baseline for Phase 5.

Status: Completed and merged to local `main` at `78424a4`.

Deliverables:

- [x] Phase 5 product documentation.
- [x] Phase 5 implementation roadmap.
- [x] Slice 45 design spec.
- [x] Phase tracker updates.

Verification:

- [x] Product doc and roadmap define marketplace scope and non-goals.
- [x] Future ideas remain outside Phase 5 unless explicitly prioritized later.
- [x] Documentation diff has no whitespace errors.

Residual boundary:

- Runtime implementation begins in Slice 46.

### Slice 46: Marketplace Listing Data Model And Admin Review

Status: Implemented, verified, and merged to local `main` at `1d698b5`.

Goal: Add marketplace listing persistence and Pine admin/security review workflows.

Deliverables:

- [x] Marketplace listing and listing draft persistence.
- [x] Listing review state machine: draft, submitted, changes_requested, approved, published, unpublished, rejected.
- [x] Provider developer draft/list/update/submit APIs scoped to owned providers.
- [x] Pine admin listing review APIs.
- [x] Pine security admin gate for security-sensitive trust claims.
- [x] Safe audit events for listing state changes.
- [x] Generated OpenAPI docs.
- [x] Admin review UI for marketplace listing drafts.

Verification:

- [x] Developers can manage only owned listing drafts.
- [x] Developers cannot publish listings.
- [x] Listings cannot publish for unapproved provider/MCP records.
- [x] Publish/unpublish decisions are audited with safe metadata.
- [x] Listing reads never expose endpoint URLs, auth refs, tokens, secrets, raw review notes, or raw validation bodies.
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test`, focused package tests, and `pnpm --filter @pine-connect/docs build` passed locally.

Residual boundary:

- End-user discovery and listing detail are Slice 47.

### Slice 47: User Marketplace Discovery And Listing Detail

Status: Completed locally in `docs/superpowers/plans/2026-05-16-slice-47-user-marketplace-discovery.md` and merged to local main at `635045a`.

Goal: Let end users browse policy-allowed approved marketplace listings and connect through existing Pine Connect flows.

Deliverables:

- [x] Marketplace search/list API filtered by environment, user, registry status, emergency status, and organization policy.
- [x] Marketplace listing detail API with safe trust/risk summaries.
- [x] Customer portal marketplace navigation.
- [x] Listing cards and detail views.
- [x] Connect/manage permission entry points wired to existing connector flows.
- [x] Safe empty, denied, disabled, and emergency-disabled states.
- [x] OpenAPI docs and UI tests.

Verification:

- [x] End users see only published and policy-allowed listings.
- [x] Disabled or emergency-disabled providers/MCP servers/endpoints/tools are not discoverable as available.
- [x] Listing detail never exposes provider secrets, endpoint auth refs, endpoint URLs where unsafe, raw validation evidence, or raw review comments.
- [x] Existing connector connection and permission flows still work from listing detail.

Residual boundary:

- Provider analytics were deferred to Slice 48 and are now locally complete.

### Slice 48: Provider Analytics Aggregation And Dashboard

Status: Implemented, verified, and merged to local `main` at `c9b2dd3`.

Goal: Provide provider-owned safe aggregate usage and health analytics without exposing user-sensitive data.

Deliverables:

- [x] Analytics event projection model from existing audit/runtime events.
- [x] Aggregation job or query layer with environment-driven retention and bucket size.
- [x] Provider analytics API scoped by provider membership.
- [x] Provider dashboard analytics cards and trend views.
- [x] Safe export or report summary for provider-owned aggregate data.
- [x] Audit events for sensitive analytics access or export.
- [x] Metrics/logging for aggregation freshness and failures.

Verification:

- [x] Provider developers can read analytics only for owned providers.
- [x] Analytics do not expose raw user IDs by default.
- [x] Analytics do not expose prompts, raw tool arguments, provider responses, tokens, auth codes, cookies, or session identifiers.
- [x] Aggregation failures are observable and safe.

Residual boundary:

- Commercial reporting remains Slice 51.

### Slice 49: Verification Badges And Trust Evidence

Status: Implemented, verified, and merged to local `main` at `eaed9b2`.

Goal: Add evidence-backed provider/listing verification badges.

Deliverables:

- [x] Verification badge type and requirement catalog.
- [x] Badge assignment persistence.
- [x] Admin/security admin badge grant/revoke APIs.
- [x] Listing badge rendering for users.
- [x] Provider-visible badge status and missing evidence guidance.
- [x] Safe badge evidence summaries.
- [x] Audit events for badge changes.

Verification:

- [x] Sensitive badges require security admin capability.
- [x] Badges cannot be granted to unpublished or unapproved records where policy forbids it.
- [x] Badge evidence summaries do not expose secrets or raw provider payloads.
- [x] Lower-environment badges do not imply production trust.

Residual boundary:

- Organization policy templates remain Slice 50.

### Slice 50: Organization Marketplace Controls And Policy Templates

Status: Implemented, verified, and merged to local `main` in merge commit `0040fde`.

Goal: Add server-enforced organization controls for marketplace availability and tool exposure.

Deliverables:

- [x] Organization marketplace policy persistence.
- [x] Policy templates for category, provider, MCP server, and risk-class controls.
- [x] Organization admin policy read/write APIs.
- [x] Marketplace search/detail policy integration.
- [x] Runtime exposure policy integration where marketplace policy affects tools.
- [x] Customer and admin UI surfaces for policy state.
- [x] Audit events for policy changes.

Verification:

- [x] Policy is enforced server-side, not only through UI filters.
- [x] Organization admins can manage only authorized organization policy.
- [x] End users cannot bypass policy through direct listing or connector URLs.
- [x] Runtime tool exposure respects policy decisions.

Residual boundary:

- Commercial usage reports remain Slice 51.

### Slice 51: Commercial Readiness And Usage Reporting

Status: Implemented, verified, and merged to local `main` at `73e7e26`.

Goal: Prepare Pine Connect for billing and commercial operations without executing payments.

Deliverables:

- [x] Provider commercial profile persistence.
- [x] Plan and commercial status metadata.
- [x] Billing account reference placeholders without payment secrets.
- [x] Usage report generation from safe aggregates.
- [x] Commercial operator APIs gated by server-side RBAC.
- [x] Safe report export artifact.
- [x] Audit events for commercial profile changes and report exports.
- [x] Admin commercial UI, generated OpenAPI docs, and operations guidance.

Verification:

- [x] Payment credentials are not stored.
- [x] Usage reports contain only safe aggregates.
- [x] Commercial reports are scoped by environment and period.
- [x] Commercial state changes and exports are audited.

Residual boundary:

- Payment gateway routing, x402, settlement, and revenue share remain future ideas.
- Commercial launch approval, payment gateway routing, x402, settlement, and revenue share remain future ideas/operator-owned decisions.

### Slice 52: Phase 5 Marketplace Release Gate

Status: Implemented, verified, and merged to local `main` in merge commit `a6bd281`.

Goal: Produce repeatable local and operator-owned evidence that marketplace and commercial readiness can be safely released.

Deliverables:

- [x] Marketplace release smoke command.
- [x] Listing publish and discovery evidence.
- [x] Provider analytics safety evidence.
- [x] Verification badge evidence.
- [x] Organization policy enforcement evidence.
- [x] Commercial usage report evidence.
- [x] Masking, audit, and observability evidence.
- [x] Docusaurus validation guide.
- [x] Production rollout evidence template.

Verification:

- [x] Default production rollout evidence fails closed without operator input.
- [x] Local evidence is sanitized.
- [x] Secret-like values are rejected from evidence artifacts.
- [x] Marketplace cannot expose unapproved providers or policy-blocked listings.

Residual boundary:

- Actual marketplace production rollout, public listing operations, and commercial launch approvals remain operator-owned.

## Cross-Slice Requirements

Every Phase 5 slice must follow:

- `docs/engineering/agent-development-process.md`
- `superpowers:subagent-driven-development` as the required execution workflow.
- Fresh implementation workers for task execution where the task has a clear owner and write scope.
- Independent review after each task before the next task starts.
- TDD for feature and bugfix behavior.
- Spec compliance review after each task.
- Code-quality and architecture review after each task.
- Audit eligibility review after each task.
- Observability eligibility review after each task.
- Security and masking review after each task.
- Final verification before merge.

Every Phase 5 implementation plan must explicitly identify:

- Which actor can perform the action.
- Which provider, organization, or listing owns the resource.
- Which state transitions are allowed.
- Which fields are provider-visible, user-visible, admin-only, write-only, or masked.
- Which admin/security approval gates are required.
- Which production behavior remains blocked until operator-owned evidence exists.

## Dependency Notes

Phase 5 depends on:

- Phase 1 gateway, auth, vault, permissions, routing, and customer portal foundations.
- Phase 2 admin registry management, status controls, audit views, and operations views.
- Phase 3 production security controls including KMS, rate limits, kill switches, high-risk confirmation, immutable audit, and alerting.
- Phase 4 provider developer onboarding, submissions, validation, review, documentation, and production readiness gates.

Lower-environment Phase 5 development can proceed locally. Production marketplace rollout must remain gated by Phase 3 and Phase 4 production evidence plus Slice 52 release evidence.

## Next Phase

Phase 6 is the complete UI/UX and docs modernization phase. It is tracked separately in
`docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`.

Phase 6 should use the approved MCP Nexus prototype and design system to redesign the customer UI,
admin console, profile/account flows, Keycloak theme, mobile agent-entry flows, and documentation.
The docs direction for Phase 6 is Markdoc for authored docs and Scalar for the generated OpenAPI/API
reference. Phase 6 should begin only after current Phase 5 worktrees are merged or explicitly
stabilized, because it will touch broad UI and docs surfaces.
