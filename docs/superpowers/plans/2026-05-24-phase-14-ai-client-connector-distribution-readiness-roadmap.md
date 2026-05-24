# Phase 14 AI Client Connector Distribution Readiness Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Strictly follow
> `docs/engineering/agent-development-process.md`. REQUIRED SUB-SKILL: Use
> `superpowers:subagent-driven-development` only. Execute independent tasks in parallel subagents
> only when their write sets do not overlap. Each task must include spec compliance, code quality,
> security, SDK impact, audit eligibility, observability eligibility, focused verification, and
> no-secrets evidence before completion. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prepare MCP Nexus for ChatGPT, Claude, and portable remote MCP connector distribution
without performing public submission or claiming live client validation.

**Architecture:** Phase 14 adds profile-driven distribution readiness artifacts: docs, metadata
bundles, smoke reports, and blocked-by-default operator evidence templates. Runtime APIs remain
unchanged unless readiness checks expose a real missing contract.

**Tech Stack:** TypeScript, Node smoke scripts, Markdoc docs, Docusaurus docs inventory, MCP OAuth
metadata, generated evidence templates, no-secrets scans, pnpm scripts, and existing MCP Nexus
security/release-gate conventions.

---

## Scope Decision

Phase 14 is distribution readiness, not public distribution execution.

In scope:

- ChatGPT/OpenAI Apps SDK connector readiness.
- Claude remote MCP connector readiness.
- Portable remote MCP conformance package.
- Connector metadata bundles and operator handoff docs.
- Automated source-level evidence and release gate.

Out of scope:

- public app-directory submission;
- live ChatGPT or Claude UI validation;
- production DNS/TLS provisioning;
- provider-owned embedded UI apps;
- payment or x402 flows;
- custom Keycloak credential screens;
- continuing Playground implementation.

## Required Process

- [ ] Use a dedicated worktree per slice.
- [ ] Use subagent-driven implementation only.
- [ ] Run independent slices in parallel only if their owned files do not overlap.
- [ ] Run shared docs/sidebar/package-script changes sequentially.
- [ ] Run spec review after each slice against the Phase 14 product doc and design spec.
- [ ] Run code quality review after each slice.
- [ ] Run security/no-secrets review after each slice.
- [ ] Run SDK impact review after each slice.
- [ ] Run audit and observability eligibility review after each slice.
- [ ] Run focused verification before committing each slice.
- [ ] Do not commit operator evidence that includes tokens, OAuth callback query parameters,
      cookies, provider payloads, raw prompts, raw MCP tool arguments, database URLs, Redis URLs,
      private keys, or credentials.

## Implementation Slices

### Slice 104: Phase 14 Distribution Contract Foundation

Goal: Establish the product contract, design spec, profile vocabulary, and readiness status model.

Owned files:

- `docs/product/2026-05-24-mcp-nexus-phase-14-ai-client-connector-distribution-readiness.md`
- `docs/superpowers/specs/2026-05-24-phase-14-ai-client-connector-distribution-readiness-design.md`
- `docs/superpowers/plans/2026-05-24-phase-14-ai-client-connector-distribution-readiness-roadmap.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

Tasks:

- [ ] Add Phase 14 product doc.
- [ ] Add Phase 14 design spec.
- [ ] Add Phase 14 implementation roadmap.
- [ ] Update phase tracker with Phase 14 scope and active tracker note.
- [ ] Verify docs contain no placeholders, contradictions, live secrets, or unsupported public
      validation claims.

Verification:

```bash
rg -n "TO[D]O|TB[D]|Bearer[ ]|client[_-]secret|password[=]|postgres[:][/][/]|postgresql[:][/][/]|redis[:][/][/]" docs/product/2026-05-24-mcp-nexus-phase-14-ai-client-connector-distribution-readiness.md docs/superpowers/specs/2026-05-24-phase-14-ai-client-connector-distribution-readiness-design.md docs/superpowers/plans/2026-05-24-phase-14-ai-client-connector-distribution-readiness-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md
git diff --check
```

### Slice 105: ChatGPT Connector Readiness Package

Goal: Add ChatGPT/OpenAI Apps SDK readiness docs, metadata checklist, and source-level smoke
evidence.

Owned files:

- `apps/docs/src/content/ai-client-distribution/chatgpt-connector-readiness.md`
- `apps/docs/src/content/ai-client-distribution/chatgpt-public-review-handoff.md`
- `scripts/smoke/phase-14-chatgpt-readiness-report.mjs`
- `scripts/smoke/phase-14-chatgpt-readiness-report.test.mjs`
- `docs/templates/phase-14-chatgpt-readiness-evidence.md`
- `package.json`

Tasks:

- [ ] Add private ChatGPT connector setup docs.
- [ ] Add workspace and public-review handoff checklist.
- [ ] Define metadata field IDs for app name, description, support, privacy, terms, OAuth, MCP
      resource, scopes, data handling, audit, and security.
- [ ] Add smoke report with blocked manual validation groups by default.
- [ ] Add no-secrets rejection for generated evidence.
- [ ] Add package script `smoke:phase14:chatgpt-readiness`.

Verification:

```bash
node --test scripts/smoke/phase-14-chatgpt-readiness-report.test.mjs
pnpm smoke:phase14:chatgpt-readiness
pnpm --filter @pine-connect/docs check
git diff --check
```

### Slice 106: Claude Remote MCP Readiness Package

Goal: Add Claude remote MCP and Claude Desktop-style private validation docs with smoke evidence.

Owned files:

- `apps/docs/src/content/ai-client-distribution/claude-remote-mcp-readiness.md`
- `apps/docs/src/content/ai-client-distribution/claude-desktop-mcp-remote-readiness.md`
- `scripts/smoke/phase-14-claude-readiness-report.mjs`
- `scripts/smoke/phase-14-claude-readiness-report.test.mjs`
- `docs/templates/phase-14-claude-readiness-evidence.md`
- `package.json`

Tasks:

- [ ] Add Claude remote MCP connector setup guide.
- [ ] Add Claude Desktop or `mcp-remote` private validation guide.
- [ ] Document OAuth callback, DCR, scopes, `tools/list`, and safe `tools/call` checks.
- [ ] Add smoke report with blocked manual validation groups by default.
- [ ] Add no-secrets rejection for generated evidence.
- [ ] Add package script `smoke:phase14:claude-readiness`.

Verification:

```bash
node --test scripts/smoke/phase-14-claude-readiness-report.test.mjs
pnpm smoke:phase14:claude-readiness
pnpm --filter @pine-connect/docs check
git diff --check
```

### Slice 107: Portable Remote MCP Conformance Package

Goal: Add generic remote MCP conformance docs and smoke evidence that are not vendor-specific.

Owned files:

- `apps/docs/src/content/ai-client-distribution/remote-mcp-conformance.md`
- `scripts/smoke/phase-14-remote-mcp-conformance-report.mjs`
- `scripts/smoke/phase-14-remote-mcp-conformance-report.test.mjs`
- `docs/templates/phase-14-remote-mcp-conformance-evidence.md`
- `package.json`

Tasks:

- [ ] Document protected-resource metadata expectations.
- [ ] Document authorization-server metadata expectations.
- [ ] Document `/mcp` bearer challenge expectations.
- [ ] Document `initialize`, `tools/list`, and `tools/call` checks.
- [ ] Document denied-path expectations for permissions, reconnect, rate limit, kill switch, and
      high-risk confirmation.
- [ ] Add smoke report and no-secrets rejection.
- [ ] Add package script `smoke:phase14:remote-mcp-conformance`.

Verification:

```bash
node --test scripts/smoke/phase-14-remote-mcp-conformance-report.test.mjs
pnpm smoke:phase14:remote-mcp-conformance
pnpm --filter @pine-connect/docs check
git diff --check
```

### Slice 108: Connector Metadata Bundle And Operator Handoff

Goal: Add a safe source-owned connector metadata bundle generator and operator handoff docs.

Owned files:

- `scripts/smoke/phase-14-connector-metadata-bundle-report.mjs`
- `scripts/smoke/phase-14-connector-metadata-bundle-report.test.mjs`
- `docs/templates/phase-14-connector-metadata-bundle-evidence.md`
- `docs/operations/ai-client-connector-distribution-operator-handoff.md`
- `package.json`

Tasks:

- [ ] Add metadata bundle source model for all Phase 14 profiles.
- [ ] Generate sanitized Markdown evidence listing profile completeness.
- [ ] Add operator handoff docs for public URL, DNS/TLS, OAuth callback, support/privacy/terms,
      private validation, workspace validation, public-review readiness, and evidence attachment.
- [ ] Reject secret-looking evidence.
- [ ] Add package script `smoke:phase14:connector-metadata`.

Verification:

```bash
node --test scripts/smoke/phase-14-connector-metadata-bundle-report.test.mjs
pnpm smoke:phase14:connector-metadata
git diff --check
```

### Slice 109: Phase 14 Release Gate

Goal: Produce final local readiness evidence that all Phase 14 packages are complete and manual
validation remains blocked until operator evidence exists.

Owned files:

- `scripts/smoke/phase-14-ai-client-distribution-release-report.mjs`
- `scripts/smoke/phase-14-ai-client-distribution-release-report.test.mjs`
- `docs/templates/phase-14-ai-client-distribution-release-evidence.md`
- `apps/docs/src/content/validation/phase-14-ai-client-distribution-release-gate.md`
- `package.json`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

Tasks:

- [ ] Add release-gate smoke that runs or reads Slice 105-108 evidence.
- [ ] Validate ChatGPT, Claude, generic remote MCP, metadata, operator handoff, and docs coverage.
- [ ] Keep live ChatGPT, Claude, public URL, DNS/TLS, app-review, and public submission evidence
      blocked by default.
- [ ] Reject secret-like generated evidence.
- [ ] Add docs validation page.
- [ ] Update phase tracker with local completion notes when complete.

Verification:

```bash
node --test scripts/smoke/phase-14-ai-client-distribution-release-report.test.mjs
pnpm smoke:phase14:ai-client-distribution-release
pnpm --filter @pine-connect/docs check
git diff --check
```

## Release Boundary

Phase 14 local completion means MCP Nexus has source-level readiness and operator handoff artifacts.
It does not mean MCP Nexus is published to ChatGPT, Claude, Anthropic, OpenAI, or any public app
directory. Public distribution remains a separate operator-owned action with sanitized evidence.
