# MCP Nexus Phase 5 Marketplace And Commercialization Documentation

**Status:** Draft for product, security, and engineering alignment
**Date:** 2026-05-15
**Product:** MCP Nexus
**Phase:** Phase 5 - Marketplace And Commercialization

## Product Goal

Phase 5 turns MCP Nexus from a controlled registry and developer onboarding platform into a trusted MCP marketplace surface.

The marketplace must preserve the security posture established in earlier phases: MCP Nexus still owns registry approval, runtime policy, user permissions, masking, audit, rate limits, kill switches, high-risk confirmation, and release evidence. Phase 5 adds discoverability, provider trust signals, provider usage visibility, organization controls, and commercial readiness without allowing providers to self-approve production access.

## Product Boundary

In scope:

- User-facing marketplace catalog for approved MCP providers and MCP servers.
- Marketplace listing metadata, categories, screenshots or safe media references, support links, and documentation links.
- Provider verification badges backed by review evidence and status.
- Provider-facing usage analytics using aggregated, non-sensitive events.
- Organization-level marketplace controls for allowed providers, categories, risk classes, and policy templates.
- Marketplace publishing workflow controlled by MCP Nexus admin and security review.
- Commercial readiness model for pricing metadata, plan eligibility, billing-account placeholders, and usage aggregation.
- Marketplace release evidence and operator-owned production rollout gate.

Out of scope:

- Public self-approval by external providers.
- Full payment processing, payment gateway routing, x402 payment execution, or revenue settlement.
- SDK publication for external developers.
- ChatGPT app-store or connector directory distribution.
- Provider-owned embedded UI apps in chat clients.
- Full redesign of all MCP Nexus UI surfaces.
- Hosting third-party MCP runtime code inside MCP Nexus.

Related future ideas remain tracked in `docs/product/2026-05-14-mcp-nexus-future-implementation-ideas.md` until explicitly prioritized.

## Design Principles

### Marketplace Trust Is Earned, Not Self-Declared

Marketplace listings must be based on approved registry and review state. A provider developer can prepare listing metadata, but MCP Nexus admins and security admins decide whether the listing can be published.

Trust labels must be derived from evidence:

- Provider identity and ownership.
- Endpoint validation history.
- Tool discovery review.
- Risk classification.
- Security checklist state.
- Production readiness evidence.
- Operational health.

### User Discovery Must Respect Policy

Marketplace discovery is not a raw public directory. Users should see only listings that are available in the current environment, allowed by organization policy, and safe for the user's account context.

MCP Nexus must continue to hide disabled providers, disabled MCP servers, disabled endpoints, emergency-disabled targets, and tools blocked by runtime policy.

### Provider Analytics Must Be Aggregated And Safe

Providers need enough visibility to improve integrations, but they must not receive user secrets, raw prompts, raw tool arguments, provider tokens, MCP Nexus access tokens, session cookies, authorization codes, or user-level sensitive data.

Provider analytics should start with aggregates:

- Tool call count.
- Allow/deny count by safe reason category.
- Confirmation required count.
- Reconnect required count.
- Validation status.
- Latency/error bands.
- Listing view and connect-start counts when safe.

### Commercial Readiness Before Billing Execution

Phase 5 should prepare MCP Nexus for commercial operations without prematurely becoming a payment processor.

The first commercial model should capture:

- Provider plan metadata.
- Listing eligibility.
- Usage aggregation boundaries.
- Billing account placeholders.
- Exportable usage reports.
- Audit evidence for commercial state changes.

Actual payment collection, settlement, x402 routing, revenue share, and payment gateway integrations are future work unless separately approved.

### Organization Controls Are Policy, Not Cosmetic Filters

Enterprise controls must be enforced server-side and at runtime. UI filters help discovery, but organization allow-lists, category blocks, risk-class limits, and policy templates must be evaluated by MCP Nexus before listing exposure and tool routing.

## Personas

### End User

Discovers trusted MCP services, reviews listing details, connects providers, grants permissions, and uses approved tools through an AI client.

### Organization Admin

Defines which marketplace providers, categories, and risk classes are allowed for the organization. Reviews usage and applies policy templates.

### Provider Developer

Maintains provider profile, MCP submissions, listing draft metadata, documentation links, support links, and provider-facing analytics.

### MCP Nexus Admin

Reviews marketplace listing drafts, publishes approved listings, manages marketplace categories, and owns registry promotion decisions.

### MCP Nexus Security Admin

Reviews verification badge evidence, security posture, risk classification, marketplace policy gates, and production-sensitive listing changes.

### Commercial Operator

Reviews usage aggregates, plan metadata, commercial eligibility, and exportable reports without receiving secrets or user-sensitive payloads.

## Marketplace Lifecycle

```text
Provider onboarding approved
  -> Provider prepares marketplace listing draft
  -> MCP Nexus admin reviews listing completeness
  -> MCP Nexus security admin reviews trust and risk evidence
  -> Listing is published for allowed environments and organizations
  -> Users discover and connect approved MCP services
  -> Provider sees safe aggregated usage and operational analytics
  -> Organization admins tune marketplace policy templates
  -> Commercial operators export safe usage and plan evidence
```

## Core Product Stories

### Publish Approved Marketplace Listings

As a MCP Nexus admin, I want to publish marketplace listings only for approved providers and MCP servers, so that users discover trusted services without bypassing review.

Acceptance criteria:

- Listing drafts can reference only provider and MCP server records the developer owns.
- Listing publish requires approved provider/MCP state.
- Listing publish requires MCP Nexus admin permission.
- Security-sensitive badges require MCP Nexus security review.
- Publish, unpublish, and change-request events are audited with safe metadata.
- Disabled or emergency-disabled registry objects are not user-visible even if a listing exists.

### Discover Marketplace Listings

As an end user, I want to browse approved MCP services by category, provider, risk level, and organization availability, so that I can find safe services to connect.

Acceptance criteria:

- User listing search returns only policy-allowed listings.
- Listing detail shows provider, MCP server, categories, trust badges, tool counts, permission/risk summary, support links, and documentation links.
- Listing detail never shows endpoint URLs, auth refs, secrets, provider tokens, raw validation evidence, or raw review comments.
- Connect actions route through the existing MCP Nexus provider connection and permission flows.

### Manage Organization Marketplace Policy

As an organization admin, I want to define approved categories, providers, and risk templates, so that teams can use marketplace services under organization rules.

Acceptance criteria:

- Organization policy can allow or block providers, categories, and risk classes.
- Policy templates can be applied without duplicating hardcoded rules.
- Runtime tool exposure and listing visibility evaluate organization policy server-side.
- Policy mutations are audit-eligible and masked.

### Show Provider Verification Badges

As an end user, I want visible trust signals for marketplace listings, so that I understand whether a provider has passed MCP Nexus review and what risk posture applies.

Acceptance criteria:

- Verification badges are derived from review and evidence state.
- Badge names, descriptions, and requirements are centrally configured.
- Badge changes require admin or security admin permissions depending on badge sensitivity.
- Badges are environment-aware and do not imply production readiness in lower environments.

### Provide Safe Provider Analytics

As a provider developer, I want aggregated usage and health analytics, so that I can improve my MCP integration without seeing user-sensitive data.

Acceptance criteria:

- Provider analytics are scoped to owned providers.
- Aggregates do not expose raw user IDs by default.
- Metrics are bucketed where needed to reduce re-identification risk.
- Provider dashboards show safe call counts, denial categories, latency bands, validation health, and listing engagement.
- Analytics reads and exports are RBAC protected and audit-eligible where sensitive.

### Prepare Commercial Operations

As a commercial operator, I want usage reports and plan metadata, so that MCP Nexus can support future billing and revenue models.

Acceptance criteria:

- Provider commercial profile captures plan, billing account reference, and commercial status without storing payment secrets.
- Usage exports are generated from safe aggregates.
- Billing-sensitive changes are audited.
- Reports can be produced per environment and period.
- The system does not process payments in Phase 5 unless a later approved slice adds that scope.

## Data Concepts

Phase 5 introduces these product concepts:

- Marketplace listing: approved user-facing catalog entry for a provider MCP server.
- Listing draft: provider-owned editable metadata before MCP Nexus approval.
- Listing review: MCP Nexus admin/security admin decision and feedback trail.
- Verification badge: evidence-backed trust signal displayed on listings.
- Organization marketplace policy: policy rules for listing visibility and tool exposure.
- Policy template: reusable rule set for categories, risk classes, providers, or environments.
- Provider analytics aggregate: safe summarized event-derived metric.
- Commercial profile: billing-readiness metadata without payment execution.
- Usage report: exportable safe aggregate for commercial review.

## Security, Audit, And Observability Requirements

Phase 5 remains audit-heavy because marketplace state affects what users can discover and connect.

Audit-eligible actions include:

- Listing draft create/update/submit.
- Listing approve/reject/change request.
- Listing publish/unpublish.
- Verification badge grant/revoke.
- Organization policy create/update/delete.
- Policy template create/update/delete.
- Commercial profile create/update.
- Usage report export.
- Provider analytics access when sensitive.

Observability-eligible behavior includes:

- Marketplace search and listing detail latency.
- Listing publish failures.
- Policy evaluation failures.
- Analytics aggregation jobs.
- Usage export jobs.
- Badge evidence evaluation.
- Commercial report generation.

Sensitive values must remain masked:

- Provider tokens.
- MCP Nexus access tokens.
- Auth codes and callback state.
- Session cookies.
- Endpoint URLs when not explicitly safe for the target role.
- Raw tool arguments and model prompts.
- Raw provider responses.
- Internal review notes not marked provider-visible.
- Payment credentials or payment secrets if future work introduces them.

## Implementation Process Requirement

All Phase 5 slice implementations must use the subagent-driven development workflow. Inline implementation is not allowed for Phase 5 feature slices unless the user explicitly overrides this phase requirement for a specific slice.

Each slice plan must include:

- Spec compliance review.
- TDD task flow.
- Code-quality and architecture review.
- Audit eligibility and compliance review after each task.
- Observability eligibility and compliance review after each task.
- Security and masking review after each task.
- Final verification before merge.

## Slice Roadmap

Phase 5 should be implemented after Phase 4 is locally complete and production rollout boundaries are explicit.

Recommended slices:

1. Slice 45: Phase 5 Product And Roadmap Foundation.
2. Slice 46: Marketplace Listing Data Model And Admin Review.
3. Slice 47: User Marketplace Discovery And Listing Detail.
4. Slice 48: Provider Analytics Aggregation And Dashboard.
5. Slice 49: Verification Badges And Trust Evidence.
6. Slice 50: Organization Marketplace Controls And Policy Templates.
7. Slice 51: Commercial Readiness And Usage Reporting.
8. Slice 52: Phase 5 Marketplace Release Gate.

## Release Gate

Phase 5 is complete locally only when:

- Marketplace listing workflows are gated by approved registry/review state.
- End users can discover only policy-allowed marketplace listings.
- Provider analytics are aggregated and safe.
- Verification badges are evidence-backed.
- Organization controls affect discovery and runtime exposure server-side.
- Commercial usage reports are sanitized.
- Audit, observability, masking, docs, and OpenAPI evidence are generated.
- Production rollout remains blocked until operator-owned evidence is supplied.
