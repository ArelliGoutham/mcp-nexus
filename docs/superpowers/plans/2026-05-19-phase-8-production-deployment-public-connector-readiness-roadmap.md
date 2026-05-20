# Phase 8 Production Deployment And Public Connector Readiness Roadmap

> **For agentic workers:** Phase 8 work must follow `docs/engineering/agent-development-process.md`.
> Use focused implementation slices with explicit write ownership. Every implementation task must
> include spec compliance, code quality, audit eligibility, observability eligibility, security
> review, and final verification before completion. Steps use checkbox (`- [ ]`) syntax for
> tracking.

**Status:** Locally complete. Production rollout remains blocked until operator-owned deployment
evidence is supplied and reviewed.

**Goal:** Make MCP Nexus deployable as a production-grade remote MCP gateway and OAuth resource
server for controlled private connector testing and later public connector distribution.

**Product doc:** `docs/product/2026-05-19-pine-connect-phase-8-production-deployment-public-connector-readiness.md`

**Architecture:** Phase 8 is a deployment and external-client readiness phase. It keeps product
features stable while enforcing environment-driven configuration, public HTTPS OAuth/MCP metadata,
safe health/readiness reporting, managed observability routing, CI/CD promotion evidence, and
private remote MCP client compatibility.

**Tech Stack:** TypeScript, Zod config validation, Fastify health/readiness routes, MCP OAuth
metadata routes, Node smoke scripts, Next.js/Markdoc docs, generated OpenAPI/Scalar docs, Docker
Compose lower-environment references, managed Postgres/Redis/KMS assumptions, Vitest, no-secrets
scans, and sanitized release evidence templates.

---

## Scope Decision

Phase 8 does not deploy production infrastructure by itself. It makes the application and docs
ready for production deployment by contract.

In scope:

- Environment matrix and production fail-fast config validation.
- Public URL and OAuth/MCP metadata consistency checks.
- Production checks for auth mode, KMS, audit sinks, alert sinks, runtime stores, queue adapters,
  rate-limit stores, and no-auth MCP blocks.
- Safe health/readiness routes and release evidence scripts.
- Deployment and rollback runbooks.
- Private remote MCP client testing guidance.
- CI/promotion gate scripts and evidence artifacts.

Out of scope:

- Cloud-provider-specific Terraform or Kubernetes manifests.
- Public app-directory submission.
- Payment execution or x402 routing.
- Provider-owned embedded UI apps.
- Custom Keycloak credential screens.
- Completing Phase 7 manual visual QA.

## Implementation Slices

### Slice 66: Production Deployment Configuration And Environment Contract

Status: Implemented locally in `codex/slice-66-production-deployment-config`. Production rollout
evidence remains blocked by default until operators supply sanitized evidence for the required
production groups.

Goal: Define and enforce the deployment configuration contract before public metadata and readiness
are hardened.

Deliverables:

- [x] Production config policy extracted into a named domain helper.
- [x] Production rejects local-only public URLs, dev auth, no-auth MCP, local/fake KMS, memory-only
  stores, non-durable audit/alert settings, and missing production observability hooks.
- [x] Lower environments keep explicit local/dev allowances.
- [x] `.env.example` separates local defaults from production examples without secrets.
- [x] Docs include a complete environment matrix and operator-owned secret inventory.
- [x] `pnpm smoke:phase8:deployment-config` generates sanitized deployment config evidence.

Verification:

- [x] Config tests cover production rejections and lower-environment allowances.
- [x] Smoke report rejects secret-looking evidence and local production URLs.
- [x] Docs checks pass.
- [x] No raw credentials, callback query strings, database URLs with passwords, Redis URLs with
  passwords, auth codes, cookies, provider secrets, or token values appear in evidence.

Command evidence:

- `pnpm --filter @pine-connect/config test -- config-schema`
- `node --test scripts/smoke/phase-8-deployment-config-report.test.mjs`
- `pnpm smoke:phase8:deployment-config`
- `pnpm --filter @pine-connect/docs check`
- `pnpm --filter @pine-connect/docs typecheck`
- `pnpm --filter @pine-connect/config typecheck`
- `pnpm --filter @pine-connect/config lint`
- `pnpm verify`
- `git diff --check`

### Slice 67: Public OAuth And MCP Metadata Conformance

Status: Complete.

Goal: Ensure public OAuth and MCP metadata is standards-compatible, externally reachable by
configuration, and free of local/internal URLs in production evidence.

Deliverables:

- [x] Metadata builder tests for protected-resource and authorization-server endpoints.
- [x] `WWW-Authenticate` challenge tests for `/mcp`.
- [x] Public resource and issuer consistency checks.
- [x] Remote MCP client metadata smoke script.
- [x] Docs for private ChatGPT/Claude-style remote MCP setup.

Evidence:

- Public HTTPS metadata tests cover protected-resource and authorization-server fields without
  local URL leakage.
- MCP challenge tests cover unauthenticated `POST`, `GET`, and `DELETE /mcp` behavior.
- `pnpm smoke:phase8:metadata` writes blocked-by-default remote MCP evidence to
  `docs/templates/phase-8-metadata-evidence.md`.
- Private remote MCP setup docs describe ChatGPT/Claude-style testing boundaries without live
  tokens, auth codes, callback query strings, provider payloads, prompts, or tool arguments.

### Slice 68: Runtime Health, Readiness, And Deployment Artifacts

Status: Complete.

Goal: Add safe readiness behavior and deployment artifact/runbook foundations.

Deliverables:

- [x] `/ready` endpoint with safe dependency summaries.
- [x] Readiness adapter boundaries for database, Redis, Keycloak discovery, audit/alert sinks, and
  config contract.
- [x] Deployment runbook for local, staging, and production promotion.
- [x] Container/runtime startup checklist.

Evidence:

- `GET /ready` is covered by API tests for local degraded readiness, production-ready
  configuration, blocked probe behavior, OpenAPI registration, and no secret leakage.
- `scripts/smoke/phase-8-readiness-report.mjs` writes blocked-by-default operator evidence to
  `docs/templates/phase-8-readiness-evidence.md`.
- Admin docs include deployment readiness guidance for `/health` versus `/ready`, local/staging/prod
  promotion, container startup, and operator-owned evidence boundaries.

### Slice 69: Managed Observability And Incident Runbooks

Status: Complete.

Goal: Make production diagnostic signals explicit without exposing secrets.

Deliverables:

- [x] Logs/metrics/traces/alerts configuration matrix.
- [x] Safe request/correlation ID guidance across API and MCP paths.
- [x] Incident runbooks for OAuth discovery, MCP auth challenge, token exchange, provider routing,
  emergency disable, and rollback.
- [x] Observability smoke evidence.

Evidence:

- Admin docs include `Observability and incidents` with logs, metrics, traces, alerts, correlation
  ID rules, incident runbooks, and safe evidence boundaries.
- `pnpm smoke:phase8:observability` writes blocked-by-default operator evidence to
  `docs/templates/phase-8-observability-evidence.md`.
- `node --test scripts/smoke/phase-8-observability-report.test.mjs` covers source evidence,
  package script wiring, default blocked evidence, malformed evidence rejection, and no-secrets
  rejection.
- `pnpm --filter @pine-connect/docs check` passes for the updated docs inventory.

### Slice 70: CI/CD Promotion Gates And Release Evidence

Status: Complete.

Goal: Make environment promotion repeatable through CI-friendly commands and sanitized release
artifacts.

Deliverables:

- [x] CI command matrix for typecheck, lint, tests, OpenAPI, docs, smoke, no-secrets, and release
  evidence.
- [x] Promotion evidence template with blocked-by-default production groups.
- [x] Release artifact integrity checks.
- [x] Rollback decision checklist.

Evidence:

- Admin docs include `Release promotion` with CI command matrix, production evidence groups,
  artifact integrity checks, rollback decisions, and safe evidence boundaries.
- `pnpm smoke:phase8:promotion-gates` writes blocked-by-default production promotion evidence to
  `docs/templates/phase-8-promotion-gates-evidence.md`.
- `node --test scripts/smoke/phase-8-promotion-gates-report.test.mjs` covers source evidence,
  package script wiring, default blocked evidence, malformed evidence rejection, and no-secrets
  rejection.
- `pnpm --filter @pine-connect/docs check` passes for the updated docs inventory.

### Slice 71: Private Remote MCP Client Readiness

Status: Complete.

Goal: Prepare MCP Nexus for private remote MCP client testing before public distribution.

Deliverables:

- [x] Private ChatGPT connector testing guide.
- [x] Claude Desktop / `mcp-remote` testing guide.
- [x] Generic remote MCP client conformance checklist.
- [x] Safe evidence template for private client connection tests.

Evidence:

- Private remote MCP client docs include private ChatGPT connector configuration, OAuth discovery,
  PKCE redirect behavior, tool discovery, and private-versus-public submission boundaries.
- Claude Desktop docs include `mcp-remote` command shape, callback expectations, and safe
  tool-list validation steps.
- Generic remote client checklist covers protected-resource metadata, authorization-server
  metadata, dynamic client registration, PKCE, scopes, fail-closed challenges, `tools/list`,
  `tools/call`, and permission filtering.
- `pnpm smoke:phase8:private-remote-client` writes blocked-by-default private client evidence to
  `docs/templates/phase-8-private-remote-client-evidence.md`.
- `node --test scripts/smoke/phase-8-private-remote-client-report.test.mjs` covers source evidence,
  package script wiring, default blocked evidence, malformed evidence rejection, generated output,
  and private-client no-secrets rejection.
- `pnpm --filter @pine-connect/docs check` passes for the updated docs inventory.

### Slice 72: Phase 8 Production Readiness Closure

Status: Complete.

Goal: Close Phase 8 with a sanitized local evidence report and explicit operator-owned production
approval gate.

Deliverables:

- [x] `pnpm smoke:phase8:release-readiness`.
- [x] `docs/templates/phase-8-production-readiness-evidence.md`.
- [x] Phase tracker updates.
- [x] Residual operator-owned production actions list.

Evidence:

- `pnpm smoke:phase8:release-readiness` writes blocked-by-default production readiness evidence to
  `docs/templates/phase-8-production-readiness-evidence.md`.
- `node --test scripts/smoke/phase-8-release-readiness-report.test.mjs` covers source evidence,
  package script wiring, default blocked evidence, generated output, malformed evidence rejection,
  and no-secrets rejection.
- The Phase 8 source checks cover deployment config, public metadata, runtime readiness,
  observability, promotion gates, private remote client readiness, tracker closure, and the release
  readiness smoke script.
- The phase tracker records that Phase 8 is locally complete and that operator-owned production
  actions remain blocked until sanitized pass evidence exists.
- `pnpm --filter @pine-connect/docs check` passes for the updated docs inventory.

## Cross-Slice Gates

Every Phase 8 implementation slice reported:

- [x] Spec compliance against the Phase 8 product doc and active slice plan.
- [x] Code quality and architecture boundary review.
- [x] Audit eligibility and audit compliance result.
- [x] Observability eligibility and observability compliance result.
- [x] Security review for config, secrets, metadata, and evidence.
- [x] Focused tests.
- [x] Relevant broader tests or a clear reason they could not run.
- [x] No-secrets evidence for docs, scripts, generated artifacts, and release templates.

## Completion Rule

Phase 8 local completion does not mean production is live. Phase 8 is locally complete only when the
codebase can prove that a production deployment would fail closed on unsafe config, publish correct
public metadata from environment-only values, expose safe health/readiness signals, and generate
sanitized release evidence. Actual infrastructure provisioning, DNS/TLS, secrets manager setup,
managed observability, live remote client testing, public app directory submission, and Phase 7
manual visual QA remain operator-owned until explicitly completed.
