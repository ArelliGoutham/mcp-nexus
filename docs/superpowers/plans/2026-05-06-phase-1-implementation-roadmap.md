# Phase 1 Implementation Roadmap

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Pine Connect Phase 1 as a production-oriented MCP gateway, registry, auth, permission, vault, and routing foundation that can be tested locally through a public HTTPS tunnel and validated with a live Swiggy MCP.

**Architecture:** Implement a modular monolith with clear internal boundaries: MCP gateway, auth, web, admin, registry, connections, vault, permissions, router, and observability. External MCPs are partner-hosted; Pine Connect stores metadata, user connections, tokens, and tool permissions, then routes approved calls to the correct MCP server endpoint.

**Tech Stack:** TypeScript, Node.js, Fastify API, official MCP TypeScript SDK, Next.js web app, Keycloak OAuth/OIDC, PostgreSQL, Kysely, Redis, BullMQ, Zod, Vitest, Playwright, Pino structured logging, OpenTelemetry-ready request context.

---

## Scope Decision

The Phase 1 architecture is too large for one code-change plan. It is tracked as a sliced implementation roadmap, and each slice should have its own detailed TDD plan before coding.

The original roadmap listed ten implementation slices. During execution, full Keycloak callback persistence was split out as a focused implementation slice after runtime routing. To avoid duplicate Slice 10 meanings, the remaining end-to-end local MCP and Swiggy validation work is now tracked as Slice 11. Slice 11 is split into Slice 11A for the Docusaurus documentation portal and generated OpenAPI foundation, followed by Slice 11B for local MCP and Swiggy end-to-end validation.

## Implementation Slices

### Slice 1: Repository And Runtime Foundation

Goal: Create the deployable application skeleton and local runtime.

Deliverables:

- TypeScript workspace.
- `apps/api` Fastify service.
- `apps/web` Next.js web app.
- `packages/config` environment config.
- `packages/db` Kysely database access and migrations.
- Local Docker Compose for PostgreSQL, Redis, and Keycloak.
- Local `.env.example`.
- Health endpoint.
- Test commands.
- Engineering standards document covering module boundaries, SOLID/LLD expectations, and TSDoc requirements.
- Agent development process document covering TDD, spec compliance, code quality review, verification, and final confirmation.

Verification:

- `pnpm test` passes.
- `pnpm typecheck` passes.
- `pnpm lint` passes.
- API health endpoint works locally.
- Web app loads locally.

### Slice 2: Registry Domain Model

Goal: Implement the provider-company, MCP-server, endpoint, and tool registry model.

Deliverables:

- SQL migrations and Kysely table types for `Provider`, `McpServer`, `McpEndpoint`, `McpTool`, and category records.
- Registry repository functions.
- Seed data for local no-auth MCP and Swiggy MCP server examples.
- Tests for one provider company with multiple MCP servers.
- Tests for provider-level auth and MCP-server-level auth metadata.

Verification:

- Database migration runs locally.
- Registry tests prove Swiggy can own Food, Instamart, and Dineout MCP servers.
- Registry tests prove each MCP server can have its own endpoint and tool list.

### Slice 3: Pine Connect Auth And Local Dev Auth

Goal: Implement Pine Connect auth foundation, OAuth-facing user session, local dev-auth mode, and Keycloak registration/sign-in start flow.

Deliverables:

- `User` and `AiClientConnection` models.
- Keycloak local realm/client setup.
- Keycloak role model for `end_user`, `pine_admin`, `pine_security_admin`, and `pine_readonly_admin`.
- Local dev-auth mode with "continue as local test user."
- Keycloak start URL adapter plus local dev-auth adapter behind a shared auth interface.
- OAuth authorization screen that supports sign-in and create-account paths.
- Config-driven `APP_BASE_URL` and `MCP_PUBLIC_URL`.
- Local HTTPS tunnel setup documentation.

Verification:

- New user can start registration during Pine Connect OAuth.
- Existing user can start sign-in during Pine Connect OAuth.
- Local dev-auth works through a tunnel URL.
- Keycloak-backed start URLs work in local Docker mode; full Keycloak callback session creation was deferred from Slice 3 and is completed by the inserted Slice 10.
- OAuth redirect URLs use `APP_BASE_URL`, not hardcoded localhost.

### Slice 4: MCP Gateway Foundation

Goal: Expose Pine Connect as a remote MCP server with user-aware tool discovery and tool calls.

Deliverables:

- `/mcp` endpoint using the official MCP TypeScript SDK.
- MCP auth middleware.
- Management helper tools:
  - `list_connectors`
  - `get_connector_details`
  - `get_connected_connectors`
  - `start_connector_connection`
  - `manage_connector_permissions`
- Tool naming convention using double-underscore wire names.
- Tests for authenticated and unauthenticated MCP requests.

Verification:

- ChatGPT developer mode can connect to local Pine Connect through HTTPS tunnel.
- `tools/list` returns management helper tools for authenticated users.
- Unauthenticated MCP requests are rejected.

### Slice 5: Connector Web App And Deep Links

Goal: Build the user-facing connector management flow.

Deliverables:

- Connector catalog grouped by provider company and category.
- MCP server detail page.
- Secure deep-link session model.
- Redis-backed deep-link session storage.
- Start-connection page for provider company or MCP server auth.
- Permission management page.
- Direct dashboard entry at web root.
- Dashboard RBAC policy enforcement for end-user and admin pages.

Verification:

- User can open dashboard directly.
- MCP helper tool can return a deep link.
- Deep link is scoped to one user.
- Deep link expires.
- Expired or wrong-user deep links are rejected.

### Slice 6A: Remote MCP OAuth Registration Foundation

Goal: Make Pine Connect registrable by ChatGPT-style remote MCP clients.

Deliverables:

- OAuth protected resource metadata.
- Authorization server metadata.
- Dynamic client registration.
- PKCE authorization-code exchange.
- Short-lived Pine Connect MCP access tokens.
- `/mcp` bearer-token validation.
- MCP tool security metadata.
- Local OAuth registration smoke documentation.

Verification:

- OAuth discovery metadata is available.
- Public MCP clients can dynamically register.
- Local dev-auth authorization can issue an OAuth code.
- Token exchange returns a Pine Connect MCP access token.
- `/mcp` accepts the issued bearer token.

### Slice 7: Local E2E Demo Stabilization

Goal: Make the current local browser and MCP demo path reliable before adding provider vault complexity.

Deliverables:

- Auth page behavior aligned with local dev-auth versus Keycloak mode.
- Local dev-auth redirects to the connector portal.
- Stable connector portal empty/error states.
- Local smoke command covering health, dev-auth, session, connector catalog, MCP management tools, deep-link creation, and deep-link consumption.
- Updated local demo documentation.

Verification:

- User can continue as local test user and land in the connector portal.
- The seeded `local_test/echo` connector appears in the catalog.
- MCP management tools work with the local session bridge.
- Deep-link creation and consumption work for `local_test/echo`.

### Slice 8: Connections, Vault, And Permissions

Goal: Store provider/MCP connections, encrypted tokens, and per-tool permissions.

Deliverables:

- `UserConnection`, `VaultToken`, and `UserToolPermission` models.
- Local encryption provider for development.
- Production encryption adapter interface for KMS-backed storage.
- Provider-level and MCP-server-level connection support.
- Permission grant/revoke APIs.
- Tests for shared provider auth across multiple MCP servers.
- Tests for isolated MCP-server auth.

Verification:

- Tokens are never returned by public APIs.
- Permissions are stored per user and MCP tool.
- Revoking permission removes tool exposure.
- Provider-level connection can authorize multiple MCP servers when configured.
- MCP-server-level connection authorizes only one MCP server.

### Slice 9: Router, Policy Enforcement, Audit, And Masking

Goal: Enforce runtime policy before routing tool calls to partner-hosted MCP servers.

Deliverables:

- Registry resolver for provider company, MCP server, endpoint, and tool.
- Permission enforcement pipeline.
- MCP router client for partner-hosted endpoints.
- Request ID propagation.
- Audit event writer.
- Pino log masking.
- Redis-backed rate-limit and policy cache support.
- BullMQ-backed async audit/job hooks where synchronous writes are not required.
- Denial reason mapping.
- Environment policy checks for no-auth MCPs.

Verification:

- Ungranted tools are blocked before downstream MCP call.
- Missing connection is blocked before downstream MCP call.
- Disabled provider company, MCP server, or tool is blocked.
- No-auth MCP is blocked in prod.
- Audit events are written for allow and deny decisions.
- Logs do not contain tokens, auth codes, or configured sensitive fields.

### Inserted Slice 10: Keycloak Callback Persistence

Goal: Complete Pine Connect Keycloak browser sign-in and registration callback persistence.

Deliverables:

- Redis-backed, single-use Keycloak auth state storage.
- Keycloak login and registration start flows that persist auth state.
- Keycloak callback handling that validates state, exchanges the code, upserts the Pine Connect user, creates a server-side session, and sets the `pine_connect_session` cookie.
- MCP OAuth authorization resume after Keycloak sign-in.
- Safe callback redirects restricted to Pine Connect-owned return targets.
- Audit events for Keycloak callback success and failure cases.
- Local Keycloak testing documentation.

Verification:

- Existing users can complete local Keycloak sign-in and land in the connector portal.
- New users can complete local Keycloak registration and land in the connector portal.
- Production-like MCP OAuth authorization can redirect through Keycloak sign-in and resume authorization.
- Invalid, expired, mismatched, or reused callback state is rejected.
- Callback responses and logs do not expose auth codes, cookies, tokens, or callback state values.

### Slice 11A: Documentation Portal And Generated OpenAPI Foundation

Goal: Add Pine Connect documentation as a first-class Docusaurus app and generate API reference docs from Fastify route schemas.

Deliverables:

- `apps/docs` Docusaurus site.
- Documentation information architecture for product, architecture, developer guide, operations, validation, and API reference.
- Fastify route-level schemas for documented HTTP endpoints.
- `@fastify/swagger` dynamic OpenAPI generation.
- Deterministic OpenAPI JSON artifact for Pine Connect API.
- Docusaurus API reference page that renders or links the OpenAPI artifact.
- Root scripts for docs development, docs build, and OpenAPI generation.
- Documentation runbook for keeping route schemas, generated OAS, and docs pages in sync.

Verification:

- Docusaurus dev server starts.
- Docusaurus production build succeeds.
- OpenAPI generation succeeds from Fastify route schemas.
- Generated OAS contains documented route groups.
- Sensitive example values are absent from generated docs.
- Existing API tests continue to pass.

### Slice 11B: Local MCP And Swiggy Validation

Formerly tracked as the original roadmap Slice 10 before the Keycloak callback persistence slice was split out.

Goal: Prove the system end to end with a local no-auth MCP and the live Swiggy MCP.

Deliverables:

- Local no-auth MCP fixture server for development.
- Registry seed for local no-auth MCP.
- Swiggy MCP registration instructions.
- Swiggy auth configuration instructions.
- End-to-end test checklist.
- UAT readiness checklist.

Verification:

- Local no-auth MCP can be registered and called in local/dev.
- Local no-auth MCP cannot be exposed in prod.
- Swiggy MCP tools can be discovered or imported.
- User can connect Swiggy auth in the target environment.
- User can grant Swiggy tool permissions.
- ChatGPT can call an approved Swiggy tool through Pine Connect.
- Pine Connect blocks an unapproved Swiggy tool.

### Slice 12: Demo Readiness And Swiggy Validation Prep

Goal: Make the local Pine Connect flow presentable and make the live Swiggy
validation path executable once credentials and callback allow-lists are
available.

Deliverables:

- Sanitized local demo readiness report command.
- Demo readiness Docusaurus page.
- Swiggy live validation evidence template.
- Updated local runtime and validation runbooks.

Verification:

- `pnpm smoke:demo:local` prints sanitized pass/fail demo steps.
- Local no-auth MCP fixture path still validates approved and denied calls.
- Docs typecheck and production docs build pass.
- Live Swiggy remains marked pending until approved evidence exists.

### Slice 13: Live Swiggy Validation Harness

Goal: Make live Swiggy validation safely executable in an approved target
environment without committing secrets or unsafe evidence.

Deliverables:

- Swiggy live validation preflight command.
- Secret-presence checks that never print secret values.
- Runtime guardrail checks for Keycloak auth, audit, logging, production no-auth
  behavior, and UAT/prod encryption mode.
- Docusaurus runbook updates for preflight and evidence capture.
- Sanitized evidence template updates.

Verification:

- Preflight blocks when required Swiggy prerequisites are missing.
- Preflight passes only when all safe metadata, secret presence, callback
  allow-list, endpoint, and runtime guardrails are confirmed.
- Preflight report rejects sensitive text.
- Docs typecheck passes.
- Live Swiggy remains pending until approved runtime execution evidence exists.

### Slice 14: Provider OAuth Connections

Goal: Complete external provider OAuth connection start and callback
persistence for registered `oauth2` MCP endpoints.

Deliverables:

- Environment-driven provider OAuth config resolver using
  `PROVIDER_OAUTH_CONFIGS_JSON`.
- Provider OAuth start route for connector-specific browser challenges.
- Provider OAuth callback route that consumes single-use state, exchanges the
  provider code, stores provider tokens through the vault path, and redirects to
  Pine Connect without callback values.
- User portal flow that starts provider OAuth for `oauth2` connectors and keeps
  local no-auth completion limited to no-auth local endpoints.
- Swiggy preflight updates that validate provider OAuth runtime config presence
  without printing credentials.

Verification:

- Provider OAuth start/callback route tests pass with no secret rendering.
- Local completion rejects `oauth2` connectors.
- OpenAPI artifacts include provider OAuth routes.
- Web connector action tests pass for local no-auth and provider OAuth flows.
- Live Swiggy remains pending until approved runtime execution evidence exists.

### Slice 15: Provider Token Refresh And Reconnect

Goal: Refresh expired provider access tokens server-side when possible and mark
connections reconnect-required when refresh is unavailable or fails.

Deliverables:

- Backend-only provider refresh-token read path through the vault service.
- Provider OAuth refresh-token grant support.
- Runtime provider token resolver that refreshes expired access tokens before
  downstream MCP calls.
- Reconnect-required connection transition when refresh is missing, expired, or
  fails.
- Reconnect behavior that reuses the existing user connection and preserves
  Pine Connect tool permissions.
- Safe MCP error response with reconnect action metadata and no token material.
- Masked audit events for refresh start, refresh success, refresh failure, and
  reconnect-required decisions.

Verification:

- Expired access token plus valid refresh token refreshes and continues the MCP
  tool call.
- Missing or failed refresh marks the connection reconnect-required and blocks
  the downstream MCP call.
- Provider OAuth reconnect rotates vault tokens against the existing connection.
- Existing Pine Connect tool permissions remain in place after reconnect.
- Live Swiggy remains pending until approved runtime execution evidence exists.

### Slice 16: MCP OAuth Security Hardening

Goal: Align the Pine Connect MCP OAuth boundary with the MCP authorization security model before production-like client testing.

Deliverables:

- Harden OAuth metadata, dynamic client registration, authorize, token, and protected-resource behavior.
- Preserve safe redirect, resource, scope, PKCE, and client metadata validation.
- Keep local MCP client compatibility with `mcp-remote` and Claude Desktop.
- Update tests and docs for the security-hardened flow.

Verification:

- MCP OAuth protocol tests pass.
- Claude Desktop local auth can complete without unsafe metadata acceptance.
- Tokens, auth codes, client secrets, and callback values remain absent from logs and responses.

### Slice 17: UI And Docs Design System

Goal: Apply the Pine Connect visual design system to the customer portal, admin foundation, and Docusaurus documentation.

Deliverables:

- Pine Connect CSS tokens and customer portal shell styling.
- Admin dashboard visual foundation.
- Docusaurus docs visual refresh and landing content.
- Tests for semantic UI hooks and safe rendering.

Verification:

- Web tests pass.
- Docs build passes.
- Customer portal, admin foundation, and docs pages render with the approved Pine Connect visual language.

### Slice 18: Customer Portal Completion

Goal: Make the customer portal usable for production-like Keycloak/local MCP testing instead of only a catalog preview.

Deliverables:

- Full-bleed customer portal layout with no outer app card.
- Account page with session state and logout.
- Direct dashboard connect and permission management without requiring a deep-link session token.
- Connected connectors page.
- Permissions overview page.
- Activity route placeholder with audit-safe product status until read-side audit APIs exist.
- Local no-auth connector completion that works in local Keycloak mode.

Verification:

- Web tests cover account/logout, full-bleed shell, direct connect, direct permissions, connected connectors, permissions overview, and activity route behavior.
- API tests prove local no-auth completion works in local Keycloak mode and remains blocked outside local environments.
- Typecheck and lint pass for changed web/API files.

### Slice 19: Dev Auth QA And MCP Client Hardening

Goal: Make local Keycloak QA and Claude/`mcp-remote` MCP OAuth compatibility reliable after the customer portal is usable.

Deliverables:

- Keycloak login QA path that can force the next Keycloak login screen.
- Account-page action to clear Pine Connect session state and Keycloak SSO state for local testing.
- MCP OAuth metadata aliases for clients that probe canonical and path-scoped well-known URLs.
- Documentation for Pine Connect app logout, Keycloak SSO reset, and `mcp-remote` cache reset.
- Sanitized local evidence capture for customer portal plus MCP OAuth validation.

Verification:

- API tests cover metadata alias compatibility, forced login parameters, and Keycloak logout URL behavior.
- Web tests cover force-login URL generation and Account-page reset login session behavior.
- Docs build passes and evidence docs avoid auth codes, OAuth state, cookies, MCP tokens, provider tokens, and cached token file contents.

### Slice 20: Phase 1 Validation Evidence And Release Gate

Goal: Capture sanitized local validation evidence, keep live Swiggy validation credential-gated, and define the final Phase 1 release gate before Phase 2 admin-dashboard work starts.

Deliverables:

- Phase 1 local validation evidence script and sanitized report.
- Docusaurus release gate documentation and navigation.
- Reconciled phase tracker and implementation roadmap.
- Local validation execution for the Phase 1 release gate.
- Live Swiggy evidence remains user/operator-owned because it requires approved credentials and runtime challenge completion.

Verification:

- Local evidence script tests pass.
- Docs build and typecheck pass.
- Local smoke and OAuth metadata checks pass.
- Config and router safety tests pass.
- Diff check passes.
- No sensitive evidence is committed or rendered in docs.

## Phase 1 Build Order

- [x] Slice 1: Repository And Runtime Foundation
- [x] Slice 2: Registry Domain Model
- [x] Slice 3: Pine Connect Auth And Local Dev Auth
- [x] Slice 4: MCP Gateway Foundation
- [x] Slice 5: Connector Web App And Deep Links
- [x] Slice 6A: Remote MCP OAuth Registration Foundation
- [x] Slice 7: Local E2E Demo Stabilization
- [x] Slice 8: Connections, Vault, And Permissions
- [x] Slice 9: Router, Policy Enforcement, Audit, And Masking
- [x] Inserted Slice 10: Keycloak Callback Persistence
- [x] Slice 11A: Documentation Portal And Generated OpenAPI Foundation
- [ ] Slice 11B: Local MCP And Swiggy Validation
- [x] Slice 12: Demo Readiness And Swiggy Validation Prep
- [x] Slice 13: Live Swiggy Validation Harness
- [x] Slice 14: Provider OAuth Connections
- [x] Slice 15: Provider Token Refresh And Reconnect
- [x] Slice 16: MCP OAuth Security Hardening
- [x] Slice 17: UI And Docs Design System
- [x] Slice 18: Customer Portal Completion
- [x] Slice 19: Dev Auth QA And MCP Client Hardening
- [x] Slice 20: Phase 1 Validation Evidence And Release Gate

Slice 3 completion covered the auth foundation, local dev-auth, session persistence, Keycloak start URL generation, and OAuth-facing auth page. Inserted Slice 10 has since completed full Keycloak callback persistence. Slice 11A has added Docusaurus documentation and generated OpenAPI reference. Slice 11B now tracks deterministic local no-auth MCP fixture-call validation plus credential-gated live Swiggy validation. Slice 18 completes the user-facing portal surfaces needed to test Keycloak logout/login, direct connector connection, and tool permission management from the dashboard. Slice 19 has completed the local Keycloak QA logout, forced login testing, and MCP client metadata compatibility work. Slice 20 captures sanitized local validation evidence and defines the final release gate before Phase 2 admin-dashboard work starts.

## Active Detailed Plan

Slice 11B is tracked in `docs/superpowers/plans/2026-05-09-slice-11b-local-mcp-swiggy-validation.md`. It must follow `docs/engineering/agent-development-process.md`, use TDD for smoke and validation behavior, run spec compliance and code-quality reviews, and explicitly check audit and observability eligibility. Live Swiggy execution remains credential-gated and should be marked complete only after the target environment has approved credentials, callback allow-lists, active endpoints, and sanitized validation evidence.

Slice 12 is tracked in `docs/superpowers/plans/2026-05-09-slice-12-demo-readiness-swiggy-prep.md`. It must follow `docs/engineering/agent-development-process.md`, use TDD for demo-report behavior, run spec compliance and code-quality reviews, and explicitly check audit and observability eligibility. Live Swiggy execution remains credential-gated and should not be marked complete by this readiness slice.

Slice 13 is tracked in `docs/superpowers/plans/2026-05-09-slice-13-live-swiggy-validation-harness.md`. It must follow `docs/engineering/agent-development-process.md`, use TDD for preflight behavior, run spec compliance and code-quality reviews, and explicitly check audit and observability eligibility. Live Swiggy execution remains credential-gated and should not be marked complete until approved runtime execution evidence exists.

Slice 14 is tracked in `docs/superpowers/plans/2026-05-09-slice-14-provider-oauth-connections.md`. It must follow `docs/engineering/agent-development-process.md`, use TDD for provider OAuth config, callback, vault, route, web, smoke, and docs behavior, run spec compliance and code-quality reviews, and explicitly check audit and observability eligibility. Live Swiggy execution remains credential-gated and should not be marked complete until approved runtime execution evidence exists.

Slice 15 is tracked in `docs/superpowers/plans/2026-05-09-slice-15-provider-token-refresh-reconnect.md`. It must follow `docs/engineering/agent-development-process.md`, use TDD for connection status transitions, vault refresh-token reads, provider refresh-token grant behavior, runtime routing refresh decisions, reconnect callback behavior, and docs updates, run spec compliance and code-quality reviews, and explicitly check audit and observability eligibility. Live Swiggy execution remains credential-gated and should not be marked complete until approved runtime execution evidence exists.

Slice 16 is tracked in `docs/superpowers/plans/2026-05-09-slice-16-mcp-oauth-security-hardening.md`. It must follow `docs/engineering/agent-development-process.md`, use TDD for MCP OAuth hardening behavior, run spec compliance and code-quality reviews, and explicitly check audit and observability eligibility.

Slice 17 is tracked in `docs/superpowers/plans/2026-05-09-slice-17-ui-docs-design-system.md`. It must follow `docs/engineering/agent-development-process.md`, use TDD for web UI behavior, run spec compliance and code-quality reviews, and explicitly check audit and observability eligibility.

Slice 18 is tracked in `docs/superpowers/plans/2026-05-10-slice-18-customer-portal-completion.md`. It must follow `docs/engineering/agent-development-process.md`, use TDD for customer portal behavior and local Keycloak/no-auth completion behavior, run spec compliance and code-quality reviews, and explicitly check audit and observability eligibility.

Slice 19 is tracked in `docs/superpowers/plans/2026-05-10-slice-19-dev-auth-qa-mcp-client-hardening.md` and is complete. It followed `docs/engineering/agent-development-process.md`, used TDD for auth route, MCP OAuth metadata, and customer Account-page behavior, ran spec compliance and code-quality reviews, and explicitly checked audit and observability eligibility.

Slice 20 is tracked in `docs/superpowers/plans/2026-05-10-slice-20-phase-1-validation-evidence-release-gate.md` and is complete for Codex-owned local validation. It followed `docs/engineering/agent-development-process.md`, used TDD for local validation evidence and release-gate behavior, ran spec compliance and code-quality reviews, and explicitly checked audit and observability eligibility. Live Swiggy evidence remains user/operator-owned because it requires approved credentials, runtime challenge completion, callback allow-list confirmation, and sanitized runtime evidence.

Phase 2 management-dashboard documentation starts in `docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md`. Phase 2 should begin with Slice 21: Admin RBAC And Read-Only Registry Overview.

## References

- Phase 1 architecture spec: `docs/superpowers/specs/2026-05-06-phase-1-mcp-gateway-architecture-design.md`
- Product document: `docs/product/2026-05-05-pine-connect-product.md`
- Phase tracker: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Agent development process: `docs/engineering/agent-development-process.md`
- Official MCP TypeScript SDK: `https://github.com/modelcontextprotocol/typescript-sdk`
- MCP SDK list: `https://modelcontextprotocol.io/docs/sdk`
- Fastify TypeScript docs: `https://fastify.dev/docs/latest/Reference/TypeScript/`
- Fastify validation and serialization docs: `https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/`
- Keycloak high availability docs: `https://www.keycloak.org/high-availability/introduction`
- Keycloak authorization services docs: `https://www.keycloak.org/docs/latest/authorization_services/index.html`
- Kysely docs: `https://kysely.dev/`
- Zod docs: `https://zod.dev/`
- BullMQ docs: `https://docs.bullmq.io/`
