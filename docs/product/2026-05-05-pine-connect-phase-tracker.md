# Pine Connect Phase Tracker

**Status:** Draft
**Date:** 2026-05-05

## Phase 1: Controlled Secure Gateway MVP

Goal: Prove that one Pine Connect MCP connection can securely expose registered partner-hosted MCPs to an authenticated user through ChatGPT or Claude.

Scope:

- Pine Connect remote MCP gateway.
- One-time Pine Connect user auth from AI client.
- New user registration during Pine Connect OAuth.
- Local OAuth testing through public HTTPS tunnel and dev-auth mode.
- Public Pine Connect web app for connector management.
- Chat-triggered secure deep links into the Pine Connect web app.
- Private/admin-managed MCP registry.
- One provider company can register multiple MCP servers.
- Provider auth can be company-level or MCP-server-level.
- Partner-hosted MCP endpoint registration.
- Local no-auth MCP registration for local/dev testing.
- Live Swiggy MCP registration.
- Provider categories.
- Tool discovery or admin-managed tool import.
- End-user provider connection flow.
- External provider auth token storage in Pine Connect vault.
- External provider token refresh and reconnect-required handling.
- Runtime checks for provider OAuth scopes and Pine Connect tool permissions.
- Per-user, per-provider, per-tool permissions.
- Runtime permission checks before routing.
- Keycloak-backed Pine Connect user auth.
- Dashboard RBAC with Keycloak roles and Pine Connect server-side authorization policies.
- Zod-based config and DTO validation with compiled Fastify validation on hot HTTP paths when useful.
- PostgreSQL plus Kysely runtime data access.
- Redis-backed cache, rate limit, deep-link sessions, and BullMQ jobs.
- Clean code implementation with SOLID, LLD patterns, module boundaries, and TSDoc for exported APIs.
- Structured logging with environment controls.
- Audit events for auth, connection, permission, and tool-call decisions.
- Data masking before logs and operational views.
- Local, dev, UAT, and prod environment separation.

Success criteria:

- A user connects Pine Connect to ChatGPT or Claude once.
- A new user can register during the Pine Connect OAuth flow.
- A developer can test Pine Connect OAuth locally through an HTTPS tunnel.
- A user can open connector management through MCP setup, chat-triggered deep links, or direct dashboard URL.
- The user can browse multiple MCP servers under one provider company.
- The user connects a Swiggy MCP server through Pine Connect.
- Pine Connect stores the Swiggy token securely.
- Pine Connect refreshes Swiggy tokens when possible.
- Pine Connect asks the user to reconnect Swiggy only when refresh is unavailable or fails.
- The user grants selected Swiggy tool permissions.
- ChatGPT or Claude can call allowed Swiggy tools through Pine Connect.
- Pine Connect blocks tools that were not granted.
- Pine Connect records audit events for the flow.
- A local no-auth MCP can be registered and tested in local/dev only.

## Phase 2: Management Dashboard Hardening

Goal: Make Pine Connect manageable by internal admins without direct database or config changes.

Scope:

- Admin login and role-based access.
- Provider registry management UI.
- Environment-specific endpoint management.
- Tool list discovery and refresh.
- Tool metadata editing.
- Provider status controls.
- Tool enable/disable controls.
- Audit event viewer with masked sensitive data.
- Safe operational logs viewer.
- Provider health checks.
- Manual promotion flow from dev to UAT to prod.

Success criteria:

- Pine Connect management can register and manage external MCPs from the dashboard.
- Admins can see all tools exposed by a registered MCP.
- Admins can classify tools before users grant permissions.
- Admins can disable a provider or tool without deployment.

## Phase 3: Production Security And Compliance Controls

Goal: Make Pine Connect production-ready for sensitive user and provider integrations.

Scope:

- KMS-backed token encryption.
- Refresh token rotation support.
- Provider token revoke/delete handling.
- Immutable audit storage.
- Alerting for suspicious tool calls or provider failures.
- Strict production block for no-auth MCPs.
- Required masking policies for logs, traces, and audit views.
- Provider risk review checklist.
- High-risk tool confirmation implementation and sanitized evidence.
- Runtime rate limiting per user, provider, MCP server, endpoint, and tool, with environment/risk-configured limits rather than hardcoded production values.
- Emergency kill switch per provider, MCP server, endpoint, and tool.

Success criteria:

- Production audit cannot be disabled.
- No-auth MCPs cannot be promoted to production.
- Sensitive tokens and PII do not appear in logs.
- Production runtime safety policy fails closed when policy storage or rate-limit counters are unavailable.
- Admins can respond quickly to unsafe provider, MCP server, endpoint, or tool behavior.
- High-risk and restricted tool calls require explicit user confirmation with one-time approval consumption.

## Phase 4: External Developer Onboarding

Goal: Move from internal/admin-managed provider onboarding toward a controlled developer onboarding flow.

Scope:

- Decide whether self-serve onboarding belongs in the same management portal or a separate developer dashboard.
- Developer account model.
- Provider submission flow.
- MCP endpoint validation.
- Tool discovery preview.
- Review and approval workflow.
- Provider documentation.
- Provider test environment.
- Provider status and error visibility.

Success criteria:

- External developers can submit hosted MCPs without Pine Connect manually collecting all metadata.
- Pine Connect management still controls production approval.
- Providers can test their integrations before production exposure.
- Provider developer identity is separate from customer and internal Pine admin identity.
- Provider ownership is resolved from Pine Connect memberships, not from client-side UI state.

## Phase 5: Marketplace And Commercialization

Goal: Turn Pine Connect from a controlled registry into a broader marketplace platform.

Scope:

- Public provider listing.
- User-facing marketplace experience.
- Provider verification badges.
- Usage analytics for providers.
- Billing and revenue models.
- Enterprise controls.
- Organization-level permissions.
- Policy templates for categories and tool risk.

Success criteria:

- Users can discover trusted external MCPs at scale.
- Providers can measure and manage their integrations.
- Pine Connect can support commercial marketplace operations.

## Phase 13: Playground And Simulation Service

Goal: Build MCP Nexus Playground as a separate deployable service for safe MCP simulation, provider
validation rehearsal, permission-policy exploration, sandbox-only local/mock execution, and
sanitized evidence generation.

Scope:

- Standalone `apps/playground` deployable with its own future image, pod, hostname, and URL.
- New `packages/playground` domain package for scenario catalog, MCP simulation, policy-decision
  tracing, sandbox gates, and evidence sanitization.
- No runtime imports from `apps/api`, `apps/web`, `apps/docs`, or existing portals into playground
  code.
- Playground talks to MCP Nexus APIs over HTTP when runtime data is needed.
- Environment-driven configuration for playground enablement, API base URL, auth mode, execution
  mode, production execution block, run limits, and evidence limits.
- Simulation-first MCP client flows for OAuth start, `initialize`, `tools/list`, and `tools/call`.
- Permission, high-risk confirmation, rate-limit, kill-switch, reconnect-required, and denied-call
  simulation.
- Optional sandbox execution only for explicit local/mock safe targets.
- Sanitized evidence export and release smoke gate.

Success criteria:

- Playground is independently runnable and independently buildable.
- Playground has a separate deployment boundary, while Dockerfile/image creation is deferred to the
  final project deployment phase.
- Existing API/web/docs runtime packages do not depend on playground code.
- Production provider execution is blocked by default.
- Sandbox execution is limited to safe local/mock targets.
- Playground evidence contains no secrets, unsanitized prompt text, unsanitized tool inputs,
  provider payloads, auth codes, cookies, tokens, database URLs, Redis URLs, or private keys.
- Phase 13 release smoke proves service separation and safety boundaries.

## Phase 14: AI Client Connector Distribution Readiness

Goal: Prepare MCP Nexus to be distributed as a connector or app in ChatGPT, Claude, and portable
remote MCP clients without performing public submission or claiming live public validation before
operator-owned evidence exists.

Scope:

- ChatGPT/OpenAI Apps SDK connector readiness for private, workspace, and later public-review
  flows.
- Claude remote MCP and Claude Desktop-style private validation readiness.
- Portable remote MCP conformance package.
- Connector/app metadata bundles for name, description, support, privacy, terms, OAuth, MCP
  resource, scopes, data handling, audit, observability, and security review.
- Operator-owned public URL, DNS/TLS, app-review, and manual validation handoff.
- Source-level smoke reports and sanitized evidence templates.

Success criteria:

- ChatGPT connector readiness docs and smoke evidence exist.
- Claude remote MCP readiness docs and smoke evidence exist.
- Generic remote MCP conformance docs and smoke evidence exist.
- Connector metadata bundle and operator handoff docs exist.
- Phase 14 release gate passes locally.
- Live ChatGPT, Claude, public URL, DNS/TLS, app-review, and public submission evidence remain
  blocked until an operator supplies sanitized validation evidence.

## Phase 15: Local Compose Observability

Goal: Make Docker Compose the default local MCP Nexus runtime and produce
sanitized local observability evidence from the same containerized API, web, and
supporting services developers use for smoke validation.

Scope:

- Containerized local API and web runtime, including a
  containerized local API and web runtime for the default developer path.
- Fixed local ports for API, web, and Grafana.
- One-shot migration and seed jobs.
- Grafana, Loki, Prometheus, Tempo, and Alloy.
- Docker stdout logs to Loki.
- Audit and alert JSONL to Loki.
- Service probes for local runtime health.
- Smoke report for sanitized local evidence.

Success criteria:

- `pnpm docker:up` starts the default local runtime.
- API, web, and Grafana are available on fixed local ports.
- Local dashboards show development logs, service probes, audit evidence, and
  alert evidence.
- Phase 15 local smoke report passes.

## Current Decisions

- Product name: Pine Connect.
- First product type: Secure MCP gateway and registry.
- External MCP hosting model: Partner-hosted only.
- Pine Connect role: Registry, gateway, auth orchestration, token vault, permissions, audit, logging, masking, and routing.
- Registry hierarchy: provider company, MCP server, MCP endpoint, MCP tools.
- Provider companies can register multiple MCP servers.
- Provider auth can be shared at company level or isolated at MCP-server level.
- Provider OAuth scopes and Pine Connect tool permissions are separate runtime checks.
- Expired provider access tokens are refreshed server-side when refresh tokens are available.
- Existing Pine Connect tool permissions survive provider reconnect, but missing provider scopes still block tools.
- Keycloak is the default Pine Connect OAuth/OIDC identity provider.
- Runtime data access uses PostgreSQL with Kysely.
- Redis and BullMQ support cache, rate limiting, short-lived sessions, and async jobs.
- Zod is the preferred app-level validation library; compiled Fastify JSON Schema/AJV can be used on hot HTTP paths.
- Implementation must follow modular boundaries, SOLID principles, LLD patterns, and TSDoc documentation standards.
- Implementation agents must follow the documented TDD, spec compliance, code review, verification, and final confirmation process.
- Docker Compose is now the default local runtime while focused `pnpm dev:*` commands remain available.
- New user registration happens through Pine Connect OAuth or direct dashboard signup.
- Local integration testing uses dev-auth mode plus a public HTTPS tunnel.
- First real integration target: Live Swiggy MCP.
- First lower-environment test target: Local no-auth MCP.
- First management model: Pine Connect admin-managed registry.
- End user entry points: AI client MCP setup, chat-triggered secure deep links, and direct Pine Connect web app.
- Canonical connector management surface: Pine Connect web app.
- Self-serve provider onboarding: Deferred.
- End-user connector management and Pine Connect admin management are separate portal responsibilities.
- Initial deployment should use separate web surfaces for the user portal and admin portal while sharing the same Keycloak realm and Pine Connect API.
- Same portal versus separate developer dashboard for external provider self-serve onboarding: Deferred.

## Active Tracker

Implementation status note:

- The original Phase 1 roadmap listed ten slices, with local MCP and Swiggy validation as the final Slice 10.
- During execution, full Keycloak callback persistence was split out as an inserted Slice 10 because Slice 3 had intentionally deferred callback persistence.
- The remaining original validation work is now tracked as Slice 11 to avoid duplicate Slice 10 meanings.
- Slice 11 is split into Slice 11A documentation/OpenAPI foundation and Slice 11B local MCP plus Swiggy end-to-end validation.
- Slice 12 prepares a presentable local demo and live Swiggy evidence workflow without marking live Swiggy validation complete.
- Slice 13 adds a live Swiggy preflight and sanitized evidence harness. It does not mark live Swiggy validation complete until an approved target environment produces sanitized pass evidence.
- Slice 14 adds the generic external provider OAuth connection start/callback path. It enables Swiggy account connection once the approved target environment has provider OAuth config and callback allow-lists, but it does not mark live Swiggy execution complete.
- Slice 15 adds provider token refresh and reconnect-required behavior. It completes the Phase 1 token lifecycle promise while still not marking live Swiggy execution complete.
- Slice 16 hardens the MCP OAuth/security protocol boundary before production-like client testing.
- Slice 17 applies the Pine Connect customer/admin/docs design system foundation.
- Slice 18 completes the customer portal surfaces needed for Keycloak login/logout, direct connector management, connected connectors, and permission entry points.
- Slice 19 adds local Keycloak QA logout, force-login support, and MCP OAuth metadata aliases for Claude/`mcp-remote` compatibility.
- Slice 20 captures local validation evidence and defines the final Phase 1 release gate. Local validation can be completed by Codex automation. Live Swiggy validation remains user/operator-owned because it requires approved Swiggy credentials, OTP/provider challenge completion, callback allow-list confirmation, and sanitized runtime evidence.
- Phase 2 starts with internal management dashboard hardening. The Phase 2 product document is `docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md`.
- Live Swiggy validation is intentionally deferred and can be resumed later without blocking Phase 2 local/admin development.
- Phase 3 starts with production security and compliance controls. The Phase 3 product document is `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`.
- Phase 4 moves Pine Connect toward controlled external developer onboarding. The Phase 4 implementation roadmap is `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`.
- Slice 35 adds the external `provider_developer` role, provider developer membership persistence, developer session capability API, admin membership management APIs, and masked audit coverage for membership changes and denied developer access. Provider self-service submission remains deferred to later Phase 4 slices.
- Slice 36 adds the separate `/developer` portal route group, provider membership switcher, onboarding checklist, submission/validation zero states, safe developer account/logout controls, and explicit customer/admin/developer portal boundary links. Provider submissions and validation jobs remain deferred to later Phase 4 slices.
- Slice 37 adds provider company profile submissions for owned provider developer memberships, developer draft/edit/submit APIs, Pine admin review APIs, registry promotion on approval, safe audit events, generated OpenAPI docs, developer portal submission UI, and admin review queue UI. MCP server submissions, endpoint auth metadata, validation jobs, and tool discovery preview remain deferred to Slices 38-40.
- Slice 38 adds MCP server and endpoint submissions for owned provider developer memberships, write-side endpoint/auth metadata capture, safe masked reads, developer draft/edit/submit APIs, Pine admin review APIs, registry promotion on approval, safe audit events, generated OpenAPI docs, developer portal MCP submission UI, and admin MCP submission review queue UI. Endpoint validation jobs, tool discovery preview, and unified review workflows are completed by Slices 39-41.
- Slice 39 adds provider-side MCP endpoint validation jobs with persisted sanitized run/check evidence, environment-configured memory or Redis/BullMQ queueing, safe reachability/MCP/OAuth validation, developer validation history and retry actions, admin validation evidence, and an approval gate that fails closed unless validation is current and passed or a security-visible admin supplies an audited override. Tool discovery preview and unified review workflows are completed by Slices 40-41.
- Slice 40 adds sanitized MCP `tools/list` preview persistence, developer-owned preview and advisory suggestion APIs, developer preview UI, admin preview evidence review, and admin import handoff into the existing tool review workflow. Preview evidence stores sanitized names, schema shapes, fingerprints, masking status, warnings, counts, and timestamps only; it does not store or render endpoint URLs, auth refs, auth metadata, tokens, cookies, API keys, auth codes, passwords, raw provider bodies, or raw rejected schemas. Developers still cannot enable tools for users. Pine admins retain final runtime status, risk, default visibility, and default permission decisions. Unified provider/MCP submission review is completed in Slice 41.
- Slice 41 adds unified provider profile and MCP server submission review persistence, Pine admin/security admin queue/detail APIs, safe internal and developer-visible comments, checklist gates, audited decisions through existing approval services, developer review-feedback APIs, generated OpenAPI docs, admin review UI, and developer feedback UI. Endpoint validation and tool preview evidence are included as safe summaries on MCP review detail; endpoint-level and tool-level standalone review queues remain a future product decision.
- Slice 42 adds Docusaurus provider onboarding documentation, submission lifecycle guidance, MCP endpoint requirements, OAuth boundary guidance, tool metadata and risk classification guidance, sandbox validation instructions, and a provider submission checklist. Docs link into generated API reference pages and avoid real credentials, tokens, callback state, provider secrets, and raw provider evidence. Repeatable Phase 4 release-gate evidence remains Slice 43.
- Slice 43 adds `pnpm smoke:phase4:developer-release`, sanitized local release evidence at `docs/templates/phase-4-developer-release-evidence.md`, Docusaurus validation guidance, docs/OpenAPI evidence checks, and explicit local-versus-operator-owned evidence boundaries for controlled external developer onboarding. Residual risk: live third-party provider validation, production allow-listing, production credential provisioning, managed observability routing, and production rollout evidence remain deployment/operator-owned.
- Slice 44 adds `pnpm smoke:phase4:production-readiness`, sanitized production readiness evidence at `docs/templates/phase-4-production-readiness-evidence.md`, Docusaurus validation guidance, and an explicit operator-owned production rollout gate. Phase 4 is locally complete; live provider validation, allow-list changes, production credential provisioning, managed observability routing, and rollout/rollback execution remain operator-owned production activities.
- Phase 5 starts with marketplace and commercialization planning. The Phase 5 product document is `docs/product/2026-05-15-pine-connect-phase-5-marketplace-commercialization.md`; the implementation roadmap is `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`.
- Slice 45 creates the Phase 5 product and roadmap foundation. Phase 5 implementation begins with marketplace listing data model and admin review in Slice 46.
- Slice 46 now has a design spec and subagent-only implementation plan for marketplace listing persistence, developer draft submission, Pine admin review/publish gates, safe audit events, OpenAPI docs, and admin/developer UI.
- Slice 47 adds authenticated end-user marketplace discovery, safe listing detail,
  visibility and availability boundaries, connector handoff links, generated
  OpenAPI docs, and Docusaurus user marketplace guidance. Residual boundary:
  provider analytics aggregation and dashboard reporting were deferred to Slice
  48 and are now complete locally.
- Phase 13 starts MCP Nexus Playground as a standalone deployable service. The Phase 13 product
  document is `docs/product/2026-05-22-pine-connect-phase-13-playground-service.md`; the
  implementation roadmap is `docs/superpowers/plans/2026-05-22-phase-13-playground-service-roadmap.md`.
  Playground code must stay isolated from existing API/web/docs runtime packages and deploy through
  its own image, pod, hostname, and URL.
- Slice 95 adds the standalone `apps/playground` workspace app, isolated `packages/playground`
  config package, environment-driven playground defaults, lockfile workspace metadata, and
  `pnpm smoke:phase13:playground-boundary`. Local evidence proves the foundation has no
  Dockerfiles, no production image definitions, no portal links, and no reverse runtime imports
  from existing apps or non-playground runtime packages. Later Phase 13 slices add scenarios, MCP
  simulation, policy simulation, server routes, sandbox execution, and sanitized evidence export.
- Slice 102 adds `pnpm smoke:phase13:playground-release`, a sanitized local release gate that writes
  runtime evidence only to ignored `.tmp/phase-13-playground-release-evidence.md`. The gate covers
  standalone playground app/package presence, no playground Docker/image/deployment artifacts, no
  reverse runtime imports from existing API/web/docs/non-playground runtime packages, no forbidden
  API/web/docs imports from playground source, simulation-first runtime defaults, sandbox target
  default closure, public sandbox API boundary checks, tracked generated artifact checks, and
  sensitive evidence rejection. This is local readiness evidence only, not public deployment.
  Future Dockerfile/image creation, public hostname and deployment configuration, production
  environment secret/config provisioning, and live/public verification remain operator-owned.
- Slice 103 wires the standalone playground workbench UI to the existing playground-owned API
  routes. Enabled local playground sessions can select a scenario and client profile, create a
  bounded run, simulate the next deterministic step, render a safe run timeline, and fetch
  sanitized evidence from the browser. Connector/tool targets remain read-only, production execution
  remains server-blocked, API errors render only safe server-provided messages, and the playground
  still has no portal links or reverse dependencies from existing runtime apps.
- Phase 14 starts AI-client connector distribution readiness. The product document is
  `docs/product/2026-05-24-mcp-nexus-phase-14-ai-client-connector-distribution-readiness.md`; the
  design spec is
  `docs/superpowers/specs/2026-05-24-phase-14-ai-client-connector-distribution-readiness-design.md`;
  the implementation roadmap is
  `docs/superpowers/plans/2026-05-24-phase-14-ai-client-connector-distribution-readiness-roadmap.md`.
  Phase 14 prepares ChatGPT, Claude, and generic remote MCP distribution packages while keeping live
  public validation and app submission operator-owned.
- Slice 109 completes Phase 14 local release-gate evidence. The release smoke
  `pnpm smoke:phase14:ai-client-distribution-release` reads Slice 105 through Slice 108 readiness
  packages, confirms ChatGPT, Claude, generic remote MCP, connector metadata, operator handoff, and
  docs coverage, and writes
  `docs/templates/phase-14-ai-client-distribution-release-evidence.md`. Local readiness can pass,
  but live ChatGPT validation, live Claude validation, public URL, DNS/TLS, app-review, and public
  submission evidence remain blocked until sanitized operator-owned evidence exists.

### Slice 14: Provider OAuth Connections

Goal: Complete external provider OAuth connection start and callback persistence for registered `oauth2` MCP endpoints.

### Slice 15: Provider Token Refresh And Reconnect

Goal: Refresh expired provider access tokens server-side when possible and mark connections reconnect-required when refresh is unavailable or fails.

- [x] Finalize first product boundary.
- [x] Document user stories and phase tracker.
- [x] Finalize end user entry point model.
- [x] Finalize multi-MCP-per-provider model.
- [x] Finalize local auth testing model.
- [x] Finalize provider token lifecycle model.
- [x] Finalize phase 1 architecture.
- [x] Write Superpowers design spec.
- [x] Review Phase 1 architecture spec.
- [x] Create Phase 1 implementation roadmap.
- [x] Define dashboard RBAC and agent development process.
- [x] Create Slice 1 detailed implementation plan.
- [x] Build phase 1 foundation.
- [x] Complete Pine Connect auth and local dev-auth foundation. Slice 3 completed user/session foundations, local dev-auth, Keycloak start URL generation, auth audit foundations, and the OAuth-facing auth page.
- [x] Complete Slice 5 connector portal and deep links. Slice 5 completed the user connector portal, authenticated catalog/detail APIs, Redis-backed deep links, MCP management tool links, and safe deferred states for later provider OAuth/token-vault work.
- [x] Add remote MCP OAuth registration foundation for ChatGPT-style clients. Slice 6 added OAuth metadata, dynamic client registration, PKCE authorization-code exchange, Pine Connect MCP access tokens, `/mcp` bearer validation, and tool security metadata. External provider OAuth, token vault, durable provider connections, and per-tool grants remain an upcoming provider-integration area.
- [x] Create Slice 7 local E2E demo stabilization plan.
- [x] Stabilize local E2E demo path.
- [x] Add durable connection, vault, and permission foundation. Slice 8 added user provider/MCP connection records, encrypted local vault token storage, permission persistence, and local-only connection/permission testing. External provider OAuth callbacks, runtime routing enforcement, and Swiggy validation remain follow-up work.
- [x] Complete Slice 9 router, policy enforcement, audit, and masking.
- [x] Complete inserted Slice 10 full Keycloak callback persistence. This completed Pine Connect Keycloak browser login, callback persistence, session cookie creation, and MCP OAuth authorize resume with safe audit and callback handling.
- [x] Complete Slice 11A documentation portal and generated OpenAPI foundation.
- [ ] Complete Slice 11B Phase 1 end-to-end validation. Deterministic local no-auth validation is complete; live Swiggy execution remains pending approved target credentials, callback allow-lists, and active endpoints.
- [x] Validate local no-auth MCP in local/dev as part of Slice 11B.
- [ ] Validate live Swiggy MCP as part of Slice 11B.
- [x] Prepare UAT flow as part of Slice 11B.
- [x] Prepare production readiness checklist as part of Slice 11B.
- [x] Complete Slice 12 demo readiness and Swiggy validation prep.
- [x] Validate presentable local demo report.
- [x] Prepare sanitized live Swiggy evidence template.
- [x] Add live Swiggy validation preflight harness.
- [x] Add generic provider OAuth connection start and callback persistence.
- [x] Add provider token refresh and reconnect-required handling.
- [x] Harden MCP OAuth security protocol behavior.
- [x] Apply customer/admin/docs design system foundation.
- [x] Complete customer portal account, connected connector, direct connect, and permission entry points.
- [x] Create Slice 19 dev auth QA and MCP client hardening plan.
- [x] Complete Slice 19 dev auth QA and MCP client hardening.
- [x] Complete Slice 20 local validation evidence and release gate. Local validation evidence is complete; live Swiggy evidence remains user/operator-owned.
- [ ] Execute live Swiggy validation in approved target environment.
- [x] Create Phase 2 management dashboard product documentation.
- [x] Create Slice 21 Admin RBAC And Read-Only Registry Overview implementation plan.
- [x] Complete Slice 21 Admin RBAC And Read-Only Registry Overview. Slice 21 added server-side admin RBAC, read-only registry admin APIs, masked admin response boundaries, generated OpenAPI admin docs, and an API-backed admin registry overview UI with sign-in and access-denied states.
- [x] Create Slice 22 Provider And MCP Server Registry Management implementation plan.
- [x] Complete Slice 22 Provider And MCP Server Registry Management. Slice 22 added `pine_admin` create/update workflows for provider companies and MCP server metadata, server-side mutation RBAC, safe audit events, generated OpenAPI docs, mutation-denial observability, and mutation-capable admin UI controls while preserving read-only admin access.
- [x] Create Slice 23 Environment Endpoint Management implementation plan.
- [x] Complete Slice 23 Environment Endpoint Management. Slice 23 added environment-specific MCP endpoint create/update workflows, production no-auth guards, safe endpoint summaries, endpoint mutation audit events, generated OpenAPI docs, and endpoint management UI controls gated by admin RBAC.
- [x] Create Slice 24 Tool Discovery And Metadata Review implementation plan.
- [x] Complete Slice 24 Tool Discovery And Metadata Review. Slice 24 added safe MCP tools/list discovery, sanitized tool persistence, admin tool review APIs, generated OpenAPI docs, audit-safe discovery events, and admin UI controls for discovery and metadata classification.
- [x] Create Slice 25 Status Controls And Runtime Policy Integration implementation plan.
- [x] Complete Slice 25 Status Controls And Runtime Policy Integration. Slice 25 added audited status-only admin mutations, dashboard status controls, runtime policy verification for disabled registry objects, and generated OpenAPI docs for status routes.
- [x] Create Slice 26 Masked Audit And Operations Views implementation plan.
- [x] Complete Slice 26 Masked Audit And Operations Views. Slice 26 added masked admin audit event reads, a security-capability-gated audit viewer, registry/audit-signal-derived operations summaries, safe operational error states, generated OpenAPI docs, and masking documentation for audit metadata and provider health limitations.
- [x] Create Slice 27 Phase 2 Admin Release Gate implementation plan.
- [x] Complete Slice 27 Phase 2 Admin Release Gate. Slice 27 added a sanitized admin release evidence command, RBAC matrix evidence, audit/masking evidence, validation docs, and a release-gate evidence template for Phase 2 local sign-off.
- [x] Create Phase 3 production security and compliance product documentation.
- [x] Create Phase 3 implementation roadmap.
- [x] Create Slice 28 KMS Token Encryption Foundation implementation plan.
- [x] Document Slice 28 KMS token encryption boundaries: local mode and fake-KMS are lower-environment only; production requires KMS mode with a non-fake provider and key ID; key ID, key version, and algorithm are safe operational metadata; plaintext token material and ciphertext are never safe for APIs, logs, alerts, screenshots, or evidence docs. Existing `vault.token_stored` audit remains sufficient because Slice 28 changes encryption metadata and storage shape, not token lifecycle semantics.
- [x] Create Slice 29 Token Rotation, Revoke, And Disconnect Hardening implementation plan.
- [x] Complete Slice 29 Token Rotation, Revoke, And Disconnect Hardening. Slice 29 added atomic refresh token rotation, provider token revocation, disconnect credential tombstoning, guarded refresh/disconnect concurrency handling, and masked token lifecycle audit behavior.
- [x] Create Slice 30 Production Environment Guardrails implementation plan.
- [x] Complete Slice 30 Production Environment Guardrails. Slice 30 added shared production endpoint guardrails, admin write protection before repository calls, runtime production no-auth denial even with unsafe database records, a legacy database constraint backfill, and sanitized release-gate evidence for production registry state.
- [x] Complete Slice 31 Rate Limits And Emergency Kill Switches. Slice 31 added layered runtime rate limits, emergency disable scopes for providers, MCP servers, endpoints, and tools, RBAC-protected runtime safety controls, masked audit events for denials and kill-switch/rate-limit changes, production fail-closed runtime safety policy behavior, and generated OpenAPI docs for runtime safety APIs.
- [x] Complete Slice 32 Immutable Audit And Alerting. Slice 32 added hash-chain immutable audit receipts, local memory and append-only file sinks, alert sink coverage for security-critical and suspicious patterns, production file-sink/fail-closed config requirements, and sanitized smoke evidence through `pnpm smoke:phase3:audit-alerting`. Residual risk: admin runtime safety mutation services still audit after repository mutation until a later transaction/outbox refactor.
- [x] Complete Slice 33 High-Risk Tool Confirmation. Slice 33 added runtime confirmation enforcement for high-risk and restricted tools, short-lived confirmation sessions, authenticated approval/denial routes, customer confirmation UI, one-time approval consumption, expiry and mismatch protections, masked audit behavior, and sanitized smoke evidence through `pnpm smoke:phase3:high-risk-confirmation`.
- [x] Complete Slice 34 Phase 3 Security Release Gate. Slice 34 added `pnpm smoke:phase3:security-release`, sanitized local release evidence at `docs/templates/phase-3-security-release-evidence.md`, Docusaurus validation guidance, docs/OpenAPI evidence checks, and explicit local-versus-operator-owned evidence boundaries. Residual risk: live Swiggy/provider evidence and managed production infrastructure evidence remain deployment/operator-owned.
- [x] Create Phase 4 external developer onboarding implementation roadmap.
- [x] Complete Slice 35 Developer Identity And Provider Membership. Slice 35 added the `provider_developer` identity role, local Keycloak developer user, provider developer membership persistence, ownership policy, `GET /developer/session`, admin membership list/create/update APIs, masked audit events, generated OpenAPI docs, and local auth documentation. Residual risk: full developer portal UI and provider self-service submission workflows are intentionally deferred to later Phase 4 slices.
- [x] Complete Slice 36 Developer Portal Shell And Navigation. Slice 36 added the dedicated developer portal pages under `/developer`, safe UI states backed by `GET /developer/session`, active provider membership switcher, onboarding checklist, submission/validation zero-state summaries, developer account/logout controls, and portal boundary links. Residual risk: provider submission writes, validation jobs, tool preview, and admin review workflow remain deferred.
- [x] Complete Slice 37 Provider Submission Workflow. Slice 37 added metadata-only provider submission persistence, developer-owned draft/update/submit services and routes, Pine admin review and approval services/routes, safe audit events for submission transitions, generated OpenAPI docs, developer submission UI, and admin provider-submission review queue. Residual risk: MCP server submissions, endpoint auth metadata and secrets, validation jobs, and tool discovery preview remain deferred to later Phase 4 slices.
- [x] Complete Slice 38 MCP Server And Endpoint Submission Workflow. Slice 38 added MCP server submission persistence, endpoint submission persistence with environment targeting, auth-boundary validation, write-only endpoint auth/secrets, developer-owned draft/update/submit services and routes, Pine admin review and registry promotion services/routes, safe audit events, generated OpenAPI docs, developer MCP submission UI, and admin MCP submission review queue. Residual risk at completion time was validation jobs, tool discovery preview, and unified review workflows; these are now covered by Slices 39-41.
- [x] Complete Slice 39 Provider-Side Validation Jobs. Slice 39 added MCP endpoint validation run/check persistence, safe backend-only target reads, validation queue adapters, safe validation client/worker checks, developer validation APIs/UI, admin evidence APIs/UI, generated OpenAPI coverage, and a validation approval gate with security-visible override. Residual risk: tool discovery preview, unified review workflows, provider sandbox docs, release-gate evidence, and live third-party validation remain deferred to later Phase 4 slices.
- [x] Complete Slice 40 Tool Discovery Preview And Review Handoff. Slice 40 added sanitized MCP `tools/list` preview persistence, developer-owned preview APIs and advisory suggestion updates, developer preview UI, admin preview evidence review, admin import handoff into tool review, safe audit events, generated OpenAPI docs, and masking protections for tool preview content.
- [x] Complete Slice 41 Review And Approval Workflow. Slice 41 added unified provider profile and MCP server submission review persistence, Pine admin/security admin queue/detail APIs, safe internal and developer-visible comments, checklist gates, audited decisions through existing approval services, developer review-feedback APIs, generated OpenAPI docs, admin review UI, and developer feedback UI. Residual boundary: endpoint validation and tool preview evidence are summarized inside MCP submission review details; endpoint-level and tool-level standalone review queues remain a future product decision.
- [x] Complete Slice 42 Provider Documentation And Sandbox Guide. Slice 42 added provider onboarding documentation, submission lifecycle guidance, MCP endpoint requirements, OAuth boundary guidance, tool metadata and risk guidance, sandbox validation instructions, and a provider submission checklist.
- [x] Complete Slice 43 Phase 4 External Developer Release Gate. Slice 43 added a sanitized local release evidence command, required developer onboarding evidence groups, Docusaurus validation docs, package script coverage, and `docs/templates/phase-4-developer-release-evidence.md` for lower-environment Phase 4 sign-off.
- [x] Complete Slice 44 Phase 4 Production Readiness Closure. Slice 44 added a sanitized production-readiness evidence command, default blocked operator-owned production evidence artifact, safe passing evidence input contract, secret rejection, Docusaurus validation docs, and Phase 4 closure notes. Residual production actions remain operator-owned and are now explicit release-gate evidence instead of hidden implementation backlog.
- [x] Create Phase 5 marketplace and commercialization product documentation.
- [x] Create Phase 5 implementation roadmap.
- [x] Complete Slice 45 Phase 5 Product And Roadmap Foundation. Slice 45 defines marketplace and commercialization scope, keeps future ideas outside the committed phase unless explicitly prioritized later, maps Slices 46-52, and records the planning baseline for implementation.
- [x] Create Slice 46 Marketplace Listing Data Model And Admin Review design and implementation plan.
- [x] Complete Slice 46 Marketplace Listing Data Model And Admin Review. Slice 46 added marketplace listing persistence, developer-owned draft/update/submit APIs, Pine admin review/publish/unpublish APIs, security-admin publish gates, safe marketplace audit events, generated OpenAPI docs, developer/admin docs, and developer/admin marketplace UI surfaces. Residual boundary: end-user marketplace discovery and listing detail remain Slice 47.
- [x] Complete Slice 47 User Marketplace Discovery And Listing Detail. Slice 47
      added safe end-user marketplace repository reads, authenticated API list/detail
      routes, OpenAPI schemas, customer portal navigation, marketplace list/detail
      UI, connector handoff links, generated API reference pages, and user
      marketplace docs. Residual boundary at the time: provider analytics
      aggregation and provider-facing metrics dashboards were deferred to Slice 48;
      commercial reporting remains Slice 51.
- [x] Complete Slice 48 Provider Analytics Aggregation And Dashboard. Slice 48
      added environment-driven analytics retention and bucket configuration, strict
      aggregate-only audit DTOs, provider analytics projection over masked audit
      events, provider-scoped developer API/report endpoints, generated OpenAPI
      reference pages, provider dashboard analytics UI, suppression-aware docs, and
      access/export audit events. Residual boundary: commercial billing and revenue
      reporting remain Slice 51.
- [x] Complete Slice 49 Verification Badges And Trust Evidence. Slice 49 added
      the code-owned verification badge catalog, badge assignment persistence,
      admin and security-admin grant/revoke APIs, safe audit events, generated
      OpenAPI reference pages, provider-visible badge status and missing evidence
      guidance, user-facing listing badge rendering, admin controls, and provider
      onboarding docs for safe evidence summaries. Residual boundary: organization
      marketplace policy templates remain Slice 50.
- [x] Complete Slice 50 Organization Marketplace Controls And Policy Templates.
      Slice 50 added organization-admin identity support, organization marketplace
      policy persistence, code-owned templates, server-side marketplace list/detail
      policy enforcement, runtime MCP tool exposure policy enforcement, safe admin
      policy APIs, customer/admin policy UI states, generated OpenAPI reference
      pages, Docusaurus operations guidance, and safe audit events for policy
      changes and policy denies. Residual boundary: commercial usage reporting
      remains Slice 51.
- [x] Implement Slice 51 Commercial Readiness And Usage Reporting. Slice 51
      adds provider commercial profile persistence, commercial operator RBAC,
      safe billing-reference placeholders, aggregate-only usage report generation,
      commercial audit events, admin commercial UI, generated OpenAPI reference
      pages, and operations guidance. Final focused and broad verification passed,
      and the slice was merged to local main.
- [x] Implement Slice 52 Phase 5 Marketplace Release Gate. Slice 52 adds
      `pnpm smoke:phase5:marketplace-release`, source-derived local marketplace
      and commercial release evidence, default-blocked production rollout evidence,
      sensitive evidence rejection, `docs/templates/phase-5-marketplace-release-evidence.md`,
      and Docusaurus validation guidance. Final focused and broad verification
      passed, and the slice was merged to local main. Residual boundary: actual
      public marketplace rollout, commercial launch approval, payment execution,
      x402, settlement, and revenue share remain future/operator-owned decisions.
- [x] Complete Slice 53 Phase 6 Design System Foundation. Slice 53 establishes
      MCP Nexus tokens, reusable primitives, contract tests, and visual QA
      checklist before screen replacement begins. Focused design-system smoke
      verification passed locally; the slice was merged to local main.
- [x] Complete Slice 54 Product Shell, Profile, Auth Theme, And Navigation.
      Slice 54 rebrands visible website chrome to MCP Nexus while preserving
      backend Pine Connect-compatible contracts, adds the shared customer/admin
      product shell, mobile navigation, profile menu, safe account/security/theme
      sections, and MCP Nexus auth-context screen. Full web tests, typecheck, lint,
      no-secret shell/theme scan, and Phase 6 smoke contracts passed locally; the
      slice was merged to local main. The local realm and Docker defaults currently
      use default Keycloak credential screens after review.
- [x] Complete Slice 55 Customer UI Redesign implementation. Slice 55 replaced the customer
      connector catalog, connected connector list, permission overview, connector
      detail, and agent-entry approval screens with a compact list-first MCP Nexus
      experience while keeping backend security, masking, audit, and provider OAuth
      behavior unchanged. Full web tests, typecheck, lint, Phase 6 design-system
      smoke, and Phase 6 shell/auth-theme smoke passed locally. The Slice 55
      customer routes rendered HTTP 200 locally on the controller dev server; browser
      screenshot visual QA remains a release-gate evidence item because local screen
      capture automation was unavailable in this run.
- [x] Complete Slice 56 Admin UI Redesign implementation. Slice 56 adds pure
      admin display view-model helpers, compact grouped admin navigation, the MCP
      Nexus governance overview, focused Organizations and policies copy, role-aware
      account context, and responsive navigation support
      while preserving existing backend APIs, RBAC, audit, masking, runtime safety,
      marketplace, commercial, and organization-policy behavior. Focused admin
      tests, full web tests, typecheck, lint, Phase 6 design-system smoke, and Phase
      6 shell/auth-theme smoke passed locally. Long-running dev-server screenshot QA
      was intentionally not run in this implementation slice and remains pending
      service restart / Phase 6 release-gate evidence.
- [x] Complete Slice 57 Markdoc Docs Platform Migration implementation. Slice
      57 replaces the Docusaurus runtime with a standalone Next.js and Markdoc docs
      foundation, preserves legacy route access through relative redirects, migrates
      authored docs into guarded Markdoc content, preserves generated OpenAPI source
      artifacts, and adds route, link, schema, inventory, shell, heading-anchor, and
      no-secret checks to the docs build path.
- [x] Complete Slice 58 Scalar API Reference And SDK Docs implementation. Slice
      58 renders Scalar at `/api-reference` from the generated OpenAPI artifact at
      `/openapi/pine-connect-api.json`, keeps request execution read-only by
      default with local-only opt-in gating, redirects legacy generated API pages,
      and adds authored SDK guidance for auth, connectors, permissions, tool calls,
      reconnect, and user-actionable errors. Verification passed for
      `pnpm docs:openapi`, `pnpm smoke:phase6:scalar-api-reference`, docs tests,
      docs typecheck/build, focused OpenAPI generation tests, API typecheck, lint,
      and `git diff --check`. The package-level `pnpm --filter @pine-connect/api
test -- openapi` command still ran unrelated health-route tests and failed
      without local Postgres; the focused OpenAPI test file passed directly.
      A short-lived docs server and Chrome CDP session captured sanitized visual QA
      evidence under `/tmp/pine-connect-phase6-slice58-cdp/`, and checked the API
      reference plus all SDK routes for mobile light/dark horizontal overflow before
      shutting services down. Full Phase 6 release remains governed by the Slice 59
      release gate.
- [x] Implement Slice 59 Phase 6 Release Gate. Slice 59 adds
      `pnpm smoke:phase6:release-gate`, deterministic sanitized evidence generation
      at `docs/templates/phase-6-release-gate-evidence.md`, the tracked visual QA
      checklist at `docs/design/phase-6-release-gate-visual-checklist.md`, and
      release notes for the UI/docs modernization. Phase 6 release remains blocked
      unless the generated evidence status is `pass`; current blockers are recorded
      in the evidence artifact without unsafe values. Production docs hosting, DNS,
      cache invalidation, domain promotion, and release communications remain
      operator-owned, and local route/browser evidence may be attached manually as
      sanitized evidence when local services are unavailable.
- [x] Plan Phase 8 Production Deployment And Public Connector Readiness. Phase 8
      is documented in
      `docs/product/2026-05-19-pine-connect-phase-8-production-deployment-public-connector-readiness.md`
      and keeps Phase 7 manual visual QA deferred/operator-owned while starting
      production deployment readiness work.
- [x] Create Slice 66 Production Deployment Configuration And Environment
      Contract implementation plan.
- [x] Complete Slice 66 Production Deployment Configuration And Environment
      Contract. Slice 66 added production fail-closed config validation,
      deployment environment matrix docs, sanitized deployment config smoke
      evidence, and blocked-by-default operator-owned production evidence groups.
- [x] Complete Slice 67 Public OAuth And MCP Metadata Conformance. Slice 67
      added public HTTPS protected-resource and authorization-server metadata tests,
      MCP `WWW-Authenticate` challenge regression coverage for unauthenticated
      `POST`, `GET`, and `DELETE /mcp`, public issuer/resource consistency checks,
      `pnpm smoke:phase8:metadata`, blocked-by-default remote MCP evidence, and
      private ChatGPT/Claude-style remote MCP setup docs.
- [x] Complete Slice 68 Runtime Health, Readiness, And Deployment Artifacts.
      Slice 68 added safe `/ready` behavior, dependency readiness summaries,
      deployment runbook guidance, container/runtime startup checks, and
      blocked-by-default operator readiness evidence through
      `pnpm smoke:phase8:readiness`.
- [x] Complete Slice 69 Managed Observability And Incident Runbooks. Slice 69
      documented logs, metrics, traces, alert routing, correlation ID guidance,
      incident runbooks, rollback boundaries, safe diagnostic evidence, and
      blocked-by-default operator observability evidence through
      `pnpm smoke:phase8:observability`.
- [x] Complete Slice 70 CI/CD Promotion Gates And Release Evidence. Slice 70
      added CI command matrix guidance, release artifact integrity checks,
      rollback decision criteria, promotion evidence groups, and
      blocked-by-default production promotion evidence through
      `pnpm smoke:phase8:promotion-gates`.
- [x] Complete Slice 71 Private Remote MCP Client Readiness. Slice 71 added
      private ChatGPT connector testing guidance, Claude Desktop `mcp-remote`
      testing guidance, generic remote MCP client conformance checks, safe private
      client evidence boundaries, and blocked-by-default private client evidence
      through `pnpm smoke:phase8:private-remote-client`.
- [x] Complete Slice 72 Phase 8 Production Readiness Closure. Phase 8 is locally complete:
      production deployment config, public OAuth/MCP metadata, readiness, observability, promotion
      gates, private remote client readiness, and closure evidence can be validated with deterministic
      local smoke commands. Operator-owned production actions remain blocked until DNS/TLS,
      managed secrets, production Keycloak, managed Postgres/Redis/KMS, audit and
      alert sinks, managed observability routing, live private ChatGPT/Claude
      testing, public directory submission, Phase 7 visual QA, live provider
      validation, rollback rehearsal, and final release approval have sanitized
      pass evidence.
- [x] Plan Phase 9 AI Client App Distribution And SDK Foundation. Phase 9 is
      documented in
      `docs/product/2026-05-20-pine-connect-phase-9-ai-client-app-distribution-sdk-foundation.md`
      and
      `docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md`.
      It starts only after Phase 8 Slice 72 is locally complete and keeps live
      ChatGPT/Claude validation, production rollout, public app submission,
      payments, provider-owned embedded UI apps, and manual acceptance
      deferred/operator-owned until explicitly scheduled.
- [x] Complete Slice 73 Phase 9 Product And Distribution Contract Foundation.
      Slice 73 added the `generic_remote_mcp`, `chatgpt_private`,
      `chatgpt_workspace`, `chatgpt_public_review`, and `claude_style_remote`
      distribution profile vocabulary, the `not_started`, `automated_ready`,
      `manual_validation_blocked`, `manual_validation_passed`, and
      `public_submission_blocked` status model, `pnpm smoke:phase9:distribution-contract` evidence,
      and the rule that Phase 9 manual/live validation remains blocked until sanitized operator-owned
      evidence exists.
- [x] Complete Slice 74 ChatGPT And MCP Apps Distribution Readiness.
      Slice 74 added ChatGPT/OpenAI Apps SDK readiness and MCP Apps compatibility docs, the
      app metadata checklist, portable MCP versus ChatGPT-specific capability matrix,
      `pnpm smoke:phase9:apps-readiness` evidence, and the rule that public submission remains blocked
      while manual/live app validation remains blocked until sanitized operator-owned evidence exists.
- [x] Complete Slice 75 Consumer TypeScript SDK Foundation.
      Slice 75 added the internal `@pine-connect/client` workspace package with
      `McpNexusClient`, caller-supplied bearer token support, request ID propagation,
      timeout handling, typed connector/session/permission/tool-call methods, safe typed
      SDK errors, mock-fetch unit tests, and package test/typecheck/lint/build wiring.
      The SDK does not acquire credentials, store provider secrets, or serialize raw
      bearer tokens or tool arguments in errors.
- [x] Complete Slice 76 Consumer SDK Docs, Examples, And Contract Tests.
      Slice 76 added the consumer TypeScript SDK guide, navigation entry, safe
      mock-fetch examples, and `pnpm smoke:phase9:sdk-docs` evidence. The smoke
      report source-checks SDK docs, examples, SDK client methods, and API route
      alignment while manual npm publishing remains blocked by default.
- [x] Complete Slice 77 Provider SDK Foundation.
      Slice 77 added the internal `@pine-connect/provider` workspace package with
      provider, MCP server, endpoint, and tool metadata builders; local validation
      for slug, endpoint URL/auth, prod no-auth, tool risk, permission group, and
      high-risk confirmation rules; sanitized submission artifact export; and tests
      proving unsafe metadata fails before export.
- [x] Complete Slice 78 SDK Authentication, Error, Audit, And Observability Safety Review.
      Slice 78 added the shared `@pine-connect/sdk-safety` package, safe SDK error
      serialization and redaction helpers, request ID normalization, SDK security
      docs, and `pnpm smoke:phase9:sdk-safety` evidence.
- [x] Complete Slice 79 AI Client And SDK Automated Conformance Harness.
      Slice 79 added `pnpm smoke:phase9:client-sdk-conformance`, deterministic
      conformance evidence, source checks for distribution profiles, OAuth/MCP metadata,
      SDK package exports, SDK docs/examples, no-secrets checks, and blocked manual/live
      validation groups. Phase 9 app and SDK readiness remains local automated evidence,
      not live ChatGPT, Claude, production, package publication, or customer acceptance.
- [x] Complete Slice 80 Phase 9 Release Gate And Future Phase Decision. Phase 9 is locally complete:
      automated readiness exists for distribution profiles, app-readiness docs, MCP Apps compatibility,
      consumer SDK docs/examples, provider SDK foundations, SDK safety helpers, client/SDK conformance,
      release notes, and `pnpm smoke:phase9:release-gate`. Operator-owned evidence remains required for
      live ChatGPT connection, live Claude connection, production rollout, public app submission,
      payments and checkout routing, provider-owned embedded UI apps, SDK package publication, and
      customer beta acceptance.
- [x] Plan Phase 10 Automated Live AI Client Validation. Phase 10 is documented in
      `docs/product/2026-05-21-pine-connect-phase-10-automated-live-ai-client-validation.md`
      and
      `docs/superpowers/plans/2026-05-21-phase-10-automated-live-ai-client-validation-roadmap.md`.
      It converts live AI-client validation into automated protocol-boundary validation for OAuth
      metadata, MCP challenges, dynamic client registration, token endpoint safety, remote MCP
      initialization, tool discovery, safe tool calls, denied paths, and sanitized evidence. The hosted
      AI-client UI remains not validated until separate operator-owned ChatGPT or Claude UI evidence
      exists. Local completion is tracked separately from blocked live-target configuration and hosted
      manual validation evidence.
- [x] Complete Slice 84 Phase 10 Automated Validation Release Gate. Phase 10 is locally complete:
      validation scope contract evidence, OAuth protocol validation, remote MCP client simulation,
      validation docs, release notes, and `pnpm smoke:phase10:release-gate` exist. Phase 10 local
      completion accepts blocked_missing_config for unconfigured live targets and keeps hosted ChatGPT,
      Claude, and public directory UI acceptance explicitly not validated until separate operator-owned
      evidence exists.
- [x] Plan Phase 11 SDK Package Publication Readiness. Phase 11 is documented in
      `docs/product/2026-05-22-pine-connect-phase-11-sdk-package-publication-readiness.md`
      and
      `docs/superpowers/plans/2026-05-22-phase-11-sdk-package-publication-readiness-roadmap.md`.
      It prepares `@pine-connect/client`, `@pine-connect/provider`, and
      `@pine-connect/sdk-safety` for npm/public package readiness through metadata contracts, package
      contents allowlists, dry-run pack evidence, tarball inspection, install-from-tarball conformance,
      public docs handoff, no-secrets checks, provenance, SemVer/versioning, audit/observability review,
      and CI-ready release evidence. Actual npm publication, npm tokens, public registry page checks,
      production public URLs, and customer adoption remain out of local completion scope.
- [x] Complete Slice 85 SDK Package Metadata And Publication Contract. This planning slice defines
      package names, SemVer/versioning rules, manifest metadata, `publishConfig`, `files` allowlists,
      README/LICENSE coverage, provenance, no-secrets policy, CI evidence, audit/observability
      eligibility, and the subagent-driven-only process before any package manifest changes. It sets
      `0.1.0` as the first public local readiness version, requires
      `publishConfig.access: "public"` for public npm readiness under `@pine-connect/*`, and separates
      Slice 86 local packable metadata changes from Slice 89 final release-gate validation. The Slice 85
      contract docs are complete and accepted.
- [x] Complete Slice 86 SDK Pack Dry-Run And Tarball Evidence. Slice 86 removed `private: true`,
      set package versions to `0.1.0`, add reviewed publish metadata, add
      `publishConfig.access: "public"`, and add `files` allowlists for local dry-run readiness without
      waiting for Slice 89 release-gate checks. Local runtime evidence is generated by
      `pnpm smoke:phase11:sdk-pack-dry-run` at
      `.tmp/phase-11-sdk-pack-dry-run-evidence.md` by default; the committed
      `docs/templates/phase-11-sdk-pack-dry-run-evidence.md` file remains a stable placeholder
      template. Slice 86 implementation and remediations were completed by worker agents with explorer
      review gates, matching the Phase 11 subagent-driven-only process. Actual npm publication remains
      blocked until operator-owned release action.
- [x] Complete Slice 87 SDK Install-From-Tarball Conformance. Slice 87 adds
      `pnpm smoke:phase11:sdk-install-from-tarball`, which builds the three SDK packages, packs real
      local tarballs into ignored `outputs/phase-11-sdk-install-from-tarball/tarballs`, creates an
      isolated temp consumer, installs the local tarballs with
      `npm install --ignore-scripts --no-audit --package-lock=false`, typechecks representative consumer
      imports, runs ESM runtime import checks, rejects workspace symlink installs, and writes sanitized
      runtime evidence to ignored `.tmp/phase-11-sdk-install-from-tarball-evidence.md`. The committed
      `docs/templates/phase-11-sdk-install-from-tarball-evidence.md` file remains a placeholder template
      only. Implementer ownership is recorded as worker implementation commit
      `3f1cd284cadb6e14b3308efd78144adec056ec8c`, with owned files limited to the Slice 87 conformance
      workflow, tests, evidence template, root script wiring, and Phase 11 tracker updates. Spec review
      passed and found only this missing process evidence documentation gap; functional verification
      passed. Security/package-boundary review passed with no findings, including consumer `exports`
      and `types` boundary checks and workspace symlink rejection. No-secrets review passed with no
      findings for token, callback query, private key, unsanitized prompt text, unsanitized tool
      input, provider payload, database URL, and Redis URL patterns. Audit eligibility and observability eligibility
      are not applicable because no runtime product audit event behavior, telemetry, or alerting
      behavior changed. Focused verification passed with
      `pnpm smoke:phase11:sdk-install-from-tarball`. Actual npm publication was not performed and
      remains blocked until operator-owned release action.
- [x] Complete Slice 88 SDK Public Docs Installation Handoff. Slice 88 adds SDK installation handoff
      docs for `@pine-connect/client`, `@pine-connect/provider`, and `@pine-connect/sdk-safety`,
      including intended post-publication registry install commands, Slice 87 local tarball install
      commands, SemVer/versioning guidance, package boundaries, support links, and evidence template
      links for `docs/templates/phase-11-sdk-pack-dry-run-evidence.md` and
      `docs/templates/phase-11-sdk-install-from-tarball-evidence.md`. The SDK overview and client SDK
      docs now point to installation, auth, security, examples, and evidence templates without stale
      Phase 9/no-install wording. Provider SDK and SDK safety docs include safe package-specific
      examples. Auth and security docs state that SDK callers provide short-lived MCP Nexus tokens;
      SDKs do not acquire, refresh, persist, vault, or log credentials; provider tokens stay
      backend-only; provider OAuth access tokens, refresh tokens, provider response bodies, and MCP
      tool input bodies must not be passed into SDK constructors, configuration, support logs, or
      evidence files. Package README docs links now point to SDK docs and installation handoff
      sources. Spec review, code quality review, security/package-boundary review, no-secrets review,
      audit eligibility, observability eligibility, focused verification, and CI evidence impact are
      recorded in the Phase 11 roadmap. Actual npm publication was not performed and remains blocked
      until operator-owned release action.
- [x] Complete Slice 89 SDK Publication Release Gate. Slice 89 adds
      `pnpm smoke:phase11:sdk-publication-release-gate`, which runs the Slice 86 pack dry-run smoke
      and Slice 87 install-from-tarball smoke, reads generated `.tmp` evidence when present, validates
      SDK package metadata for version `0.1.0`, public publish config, `files` allowlists, exports,
      README/LICENSE coverage, repository/homepage/bugs/keywords/maintainers, checks docs boundaries,
      rejects tracked tarballs or outputs, verifies generated tarballs stay under ignored outputs,
      rejects unsafe source/test/env/cache/internal/source-map evidence, and writes sanitized runtime
      evidence to ignored `.tmp/phase-11-sdk-publication-release-gate-evidence.md`. The committed
      `docs/templates/phase-11-sdk-publication-release-gate-evidence.md` remains a placeholder template
      only. Release-gate evidence records source commit, Node/pnpm/npm versions, package rows, child
      smoke results, docs checks, package metadata checks, tarball commit policy, no-secrets result,
      CI commands, audit/observability eligibility, `publication_ready`, and
      `published_to_npm: blocked_operator_owned`. Operator-owned publication checklist coverage now
      includes npm org access, trusted publishing/provenance, 2FA/token handling, manual publish
      execution, registry visibility, post-publication install check, and sanitized evidence
      attachment. Spec review, code quality review, security/no-secrets review, audit eligibility,
      observability eligibility, focused verification, and CI evidence impact are recorded in the Phase
      11 roadmap. Actual npm publication was not performed and remains blocked until a separate
      operator-owned release action records sanitized publication evidence.
- [x] Complete Slice 90 npm Organization And Access Runbook. Slice 90 adds
      `docs/operations/sdk-npm-organization-access-runbook.md` as a runbook-only Phase 12 handoff for
      the `@pine-connect` npm scope and the `@pine-connect/client`, `@pine-connect/provider`, and
      `@pine-connect/sdk-safety` packages. It defines release owner, security reviewer, package
      reviewer, docs reviewer, and rollback owner roles; pre-publish npm 2FA, org access, recovery-code
      ownership, and no npm token requirements; manual/operator-safe access verification commands; and
      sanitized evidence fields with forbidden secret values. Slice 90 does not publish packages, log
      in to npm, create npm tokens, or mutate npm/GitHub settings. Actual npm publication remains
      blocked until a separate operator-owned release action records sanitized publication evidence.
- [x] Complete Slice 91 Trusted Publishing And Provenance Readiness. Slice 91 adds
      `docs/operations/sdk-trusted-publishing-provenance-runbook.md` and
      `docs/templates/phase-12-sdk-trusted-publishing-evidence.md` as readiness
      documentation/template only. It prefers GitHub identity-based npm trusted publishing with
      package mappings, manual approval before publish jobs, and provenance where supported; it treats
      short-lived human-created npm tokens as a non-recommended fallback requiring security reviewer
      approval and revocation. Slice 91 does not publish packages or mutate npm/GitHub settings.
- [x] Complete Slice 92 Release Candidate Evidence Bundle. Slice 92 adds
      `smoke:phase12:sdk-release-candidate`, which runs the Phase 11 SDK publication release gate,
      reads SDK package manifests, checks Slice 90 and Slice 91 runbook/template presence, records
      source commit and package versions, writes sanitized runtime evidence only to ignored
      `.tmp/phase-12-sdk-release-candidate-evidence.md`, and keeps
      `docs/templates/phase-12-sdk-release-candidate-evidence.md` as a placeholder template. The
      evidence reports `release_candidate_ready`, `published_to_npm: blocked_operator_owned`,
      no-secrets status, and operator-owned publication blockers. Slice 92 does not publish packages,
      log in to npm, create npm tokens, or mutate registry/GitHub settings.
- [x] Complete Slice 93 Manual Publish Procedure And Rollback Runbook. Slice 93 adds
      `docs/operations/sdk-manual-publish-and-rollback-runbook.md` and
      `docs/templates/phase-12-sdk-operator-publication-evidence.md` as human/operator-owned
      publication handoff documentation. It records pre-publish readiness commands, package-directory
      publish examples, public registry visibility checks, clean public install verification,
      import/typecheck smoke expectations, patch-release-first rollback guidance, harmful-version
      deprecation guidance, restricted registry-removal criteria, leaked-token revocation guidance,
      and sanitized publication evidence fields. SDK installation docs now link the runbook while
      preserving that actual npm publication has not been performed until operator evidence exists.
      Slice 93 does not publish packages, query the public registry, install from the public registry,
      log in to npm, create tokens, deprecate packages, or remove registry versions.
- [x] Complete Slice 94 Post-Publish Docs Activation Gate. Slice 94 adds
      `smoke:phase12:sdk-post-publish-activation`, a filesystem-only blocked-by-default report that
      validates optional sanitized JSON operator evidence before SDK docs can switch from readiness
      wording to public-registry availability wording. The report returns
      `blocked_operator_evidence_required` with `published_to_npm: blocked_operator_owned` by
      default, accepts package/version/source commit/provenance/public install pass evidence for all
      three SDK packages, rejects tokens, cookies, OTPs, npm auth config, authorization headers,
      private keys, database URLs, Redis URLs, provider payloads, unsanitized prompt text, and MCP
      tool input bodies, and writes runtime evidence only to ignored `.tmp`. Slice 94 does not publish
      packages, query the public registry, run public installs, log in to npm, create tokens, or add
      registry automation.
