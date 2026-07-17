---
title: Validation Overview
hide_title: true
---

<section className="pc-doc-hero">
  <p className="pc-eyebrow">Validation runbooks</p>
  <h1>Validate the MCP Nexus gateway loop</h1>
  <p>Validation covers local no-auth MCP testing, Swiggy/live-gated evidence, OAuth client flow checks, and audit/observability review before demo or release sign-off.</p>
  <div className="pc-doc-actions">
    <a className="pc-doc-primary" href="/validation/phase-1-release-gate">Phase 1 release gate</a>
    <a className="pc-doc-secondary" href="/validation/phase-2-admin-release-gate">Phase 2 admin release gate</a>
    <a className="pc-doc-secondary" href="/validation/phase-3-security-release-gate">Phase 3 security release gate</a>
    <a className="pc-doc-secondary" href="/validation/phase-4-developer-release-gate">Phase 4 developer release gate</a>
    <a className="pc-doc-secondary" href="/validation/phase-4-production-readiness">Phase 4 production readiness</a>
    <a className="pc-doc-secondary" href="/validation/phase-5-marketplace-release-gate">Phase 5 marketplace release gate</a>
    <a className="pc-doc-secondary" href="/validation/phase-10-live-ai-client-validation">Phase 10 AI client validation</a>
    <a className="pc-doc-secondary" href="/validation/demo-readiness">Demo readiness</a>
    <a className="pc-doc-secondary" href="/validation/slice-11b-runbook">Slice 11B runbook</a>
  </div>
</section>

<section className="pc-doc-grid">
  <a className="pc-doc-card" href="/validation/phase-1-release-gate">
    <strong>Phase 1 release gate</strong>
    <span>Separate Codex-owned local evidence from user-owned live Swiggy checks before release sign-off.</span>
  </a>
  <a className="pc-doc-card" href="/validation/phase-2-admin-release-gate">
    <strong>Phase 2 admin release gate</strong>
    <span>Validate admin RBAC, registry management, audit masking, operations summaries, OpenAPI docs, and release evidence.</span>
  </a>
  <a className="pc-doc-card" href="/validation/phase-3-security-release-gate">
    <strong>Phase 3 security release gate</strong>
    <span>Aggregate KMS, token lifecycle, production guardrail, runtime safety, audit, alerting, confirmation, masking, docs, and OpenAPI evidence.</span>
  </a>
  <a className="pc-doc-card" href="/validation/phase-4-developer-release-gate">
    <strong>Phase 4 developer release gate</strong>
    <span>Aggregate developer RBAC, provider submissions, endpoint validation, tool preview handoff, approval control, docs, masking, and OpenAPI evidence.</span>
  </a>
  <a className="pc-doc-card" href="/validation/phase-4-production-readiness">
    <strong>Phase 4 production readiness</strong>
    <span>Close operator-owned live provider validation, allow-listing, credential provisioning, observability routing, and rollout evidence before production exposure.</span>
  </a>
  <a className="pc-doc-card" href="/validation/phase-5-marketplace-release-gate">
    <strong>Phase 5 marketplace release gate</strong>
    <span>Package marketplace listing review, discovery, analytics, badges, policy, commercial usage, docs, OpenAPI, and operator-owned production rollout evidence.</span>
  </a>
  <a className="pc-doc-card" href="/validation/phase-10-live-ai-client-validation">
    <strong>Phase 10 AI client validation</strong>
    <span>Validate OAuth and remote MCP protocol boundaries while keeping hosted ChatGPT and Claude UI acceptance explicitly not validated.</span>
  </a>
  <a className="pc-doc-card" href="/validation/demo-readiness">
    <strong>Demo readiness</strong>
    <span>Use the local presentable demo path to verify Claude, Keycloak, gateway startup, MCP routing, and evidence capture.</span>
  </a>
  <a className="pc-doc-card" href="/validation/slice-11b-runbook">
    <strong>Slice 11B runbook</strong>
    <span>Follow the detailed local MCP and Swiggy validation sequence, including gated live-provider evidence.</span>
  </a>
  <a className="pc-doc-card" href="/validation/customer-mcp-oauth-local-evidence">
    <strong>Customer MCP OAuth evidence</strong>
    <span>Record sanitized Claude, Keycloak, customer portal, and MCP callback validation evidence.</span>
  </a>
  <a className="pc-doc-card" href="/developer-guide/local-setup">
    <strong>Local no-auth MCP</strong>
    <span>Confirm local/dev-only MCP registration and tool calls without introducing production no-auth paths.</span>
  </a>
  <a className="pc-doc-card" href="/developer-guide/provider-onboarding/sandbox-validation">
    <strong>Provider sandbox validation</strong>
    <span>Follow provider onboarding guidance for safe lower-environment MCP endpoint validation evidence.</span>
  </a>
  <a className="pc-doc-card" href="/operations/overview">
    <strong>Audit and observability</strong>
    <span>Check audit eligibility, safe logging, masking, and operational evidence for validation runs.</span>
  </a>
</section>

## Phase 1 Release Gate

Use the [Phase 1 Release Gate](/validation/phase-1-release-gate) to separate automated local evidence from user-owned live Swiggy evidence.

## Phase 2 Admin Release Gate

Use the [Phase 2 Admin Release Gate](/validation/phase-2-admin-release-gate) to validate admin RBAC, registry management, audit masking, operations summaries, generated OpenAPI docs, and sanitized release evidence before local Phase 2 sign-off.

## Phase 3 Security Release Gate

Use the [Phase 3 Security Release Gate](/validation/phase-3-security-release-gate) to validate local production-security evidence before Phase 3 sign-off.

## Phase 4 Developer Release Gate

Use the [Phase 4 Developer Release Gate](/validation/phase-4-developer-release-gate) to validate local controlled external developer onboarding evidence before lower-environment Phase 4 sign-off.

## Phase 4 Production Readiness

Use the [Phase 4 Production Readiness](/validation/phase-4-production-readiness) gate to record sanitized operator-owned production rollout evidence before production exposure.

## Phase 5 Marketplace Release Gate

Use the [Phase 5 Marketplace Release Gate](/validation/phase-5-marketplace-release-gate) to package source-derived local marketplace/commercialization evidence while keeping production marketplace rollout blocked until sanitized operator-owned evidence is supplied.

## Phase 10 AI Client Validation

Use the [Phase 10 Live AI Client Validation](/validation/phase-10-live-ai-client-validation) runbook to validate automated OAuth and remote MCP protocol-boundary evidence while hosted AI-client UI acceptance remains outside local automation.

## Validation coverage

- Local no-auth MCP: verifies the gateway can route to local fixtures in local/dev environments only.
- Provider Onboarding sandbox validation: guides provider developers through
  safe local and sandbox MCP endpoint validation evidence before MCP Nexus review.
- Swiggy/live-gated evidence: captures real-provider validation only when credentials and live access are available.
- OAuth client flow: checks dynamic client registration, protected resource metadata, authorization, token exchange, and MCP access.
- Phase 2 admin validation: checks admin roles, registry mutation boundaries, masked audit and operations read models, generated admin API docs, and evidence packaging.
- Phase 3 security validation: checks KMS-shaped vault evidence, token lifecycle hardening, production guardrails, runtime safety, immutable audit, alerting, high-risk confirmation, masking, docs, and OpenAPI evidence.
- Phase 4 developer validation: checks developer identity and provider membership, portal boundaries, provider submissions, MCP endpoint validation, tool preview handoff, MCP Nexus approval control, provider docs, audit masking, and OpenAPI evidence.
- Phase 4 production readiness: checks operator-owned live provider validation, allow-listing, credential provisioning, managed observability routing, and rollout or rollback evidence.
- Phase 5 marketplace release gate: checks marketplace listing review, user discovery, provider analytics, verification badges, organization policy enforcement, commercial usage reporting, audit/observability masking, docs/OpenAPI coverage, and operator-owned production rollout evidence.
- Phase 10 AI client validation: checks automated OAuth metadata, MCP challenge behavior, dynamic client registration, token endpoint safety, remote MCP initialization, tool discovery, safe tool-call probes, denied paths, and hosted UI not validated boundaries.
- Audit/observability checks: confirms each validation path has an explicit audit and observability eligibility decision.

Use the
[Provider Onboarding sandbox validation guide](/developer-guide/provider-onboarding/sandbox-validation)
for provider-facing lower-environment MCP endpoint validation guidance.
