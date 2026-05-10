# Pine Connect Phase 2 Management Dashboard Documentation

**Status:** Draft for product and engineering alignment  
**Date:** 2026-05-10  
**Product:** Pine Connect  
**Phase:** Phase 2 - Management Dashboard Hardening

## Product Goal

Phase 2 makes Pine Connect manageable by internal admins without direct database edits, config file changes, or ad hoc operational scripts.

Phase 1 proved the secure MCP gateway path: Pine Connect can authenticate users, expose registered MCP tools, route permitted calls, store provider credentials, enforce permissions, audit decisions, and support local validation. Live Swiggy validation remains a user/operator-owned release gate because it needs approved credentials, provider challenge completion, callback allow-list confirmation, and sanitized evidence.

Phase 2 starts after the local Phase 1 release gate. Its first priority is a safe admin management surface for Pine Connect-owned registry and operations workflows.

## Product Boundary

Phase 2 is an internal management product. It is not the end-user connector portal and it is not external provider self-service onboarding.

In scope:

- Admin login and role-based access.
- Admin dashboard shell separated from the customer portal.
- Read-only registry visibility.
- Provider company management.
- MCP server and endpoint management.
- Tool discovery, refresh, and review.
- Tool metadata classification.
- Provider, MCP server, endpoint, and tool status controls.
- Masked audit event viewing.
- Safe operational status views.
- Provider health checks.
- Manual promotion workflow from dev to UAT to prod.

Out of scope:

- Public marketplace listing.
- External provider self-service onboarding.
- Billing, revenue sharing, and commercial marketplace workflows.
- KMS-backed production token encryption hardening beyond the existing vault abstraction.
- Immutable audit storage and alerting, which belong to Phase 3.
- Emergency kill switch policy automation beyond explicit provider/tool disable controls.
- User-facing high-risk tool confirmation UX, which is a later security/product control.

## Design Principles

### Admin Surfaces Are Separate From User Surfaces

The customer portal is for end users to connect providers, manage their own tool permissions, and review their own connector state.

The admin portal is for Pine Connect management to manage platform registry objects, tool metadata, provider status, environment endpoints, audit views, and operational health.

Both surfaces share the same Pine Connect API and Keycloak realm, but they must use different route groups, authorization policies, and UI navigation.

### Server-Side RBAC Is Mandatory

React component hiding is not authorization. Every admin route and mutation must enforce authorization on the server.

Required roles:

- `pine_admin`: manages provider registry objects, MCP servers, endpoints, tool metadata, and status.
- `pine_security_admin`: views masked audit/security screens and can use sensitive security controls when they exist.
- `pine_readonly_admin`: views admin screens without mutation rights.
- `end_user`: denied from all admin management routes.

### Read Before Write

Phase 2 should start with read-only admin visibility before enabling mutations. This reduces risk while proving RBAC, admin navigation, data masking, audit posture, and registry read models.

The recommended first implementation slice is:

```text
Slice 21: Admin RBAC And Read-Only Registry Overview
```

The detailed Slice 21 implementation plan is tracked at
`docs/superpowers/plans/2026-05-10-slice-21-admin-rbac-readonly-registry-overview.md`.

### Every Admin Mutation Is Audit-Eligible

Admin changes affect what external MCPs can be exposed to users and which tools can be routed through Pine Connect. Therefore admin mutations are audit-eligible by default.

Audit events for admin actions must include:

- Request ID.
- Actor user ID when available.
- Actor role or admin policy decision.
- Target resource type and ID.
- Environment.
- Previous and new status or key metadata where safe.
- Decision and reason.

Audit metadata must not include provider secrets, tokens, auth codes, cookies, raw provider responses, or unmasked sensitive data.

### Management Views Must Be Masked By Default

Admin screens can show operationally useful information, but they must not expose secrets.

Examples:

- Endpoint hosts may be visible, but query strings and credentials must be removed.
- OAuth client IDs may be partially masked when displayed outside a dedicated security context.
- Provider token values must never be shown.
- Audit metadata must be rendered through a masking policy before display.
- Raw provider response bodies must not be shown in admin views.

### Environment Boundaries Stay Explicit

Pine Connect supports local, dev, UAT, and prod environments. Phase 2 must keep those boundaries visible.

Admin workflows must make the target environment explicit when editing or reviewing endpoints, provider availability, tool visibility, and status. No-auth local MCPs must remain restricted to local or controlled lower environments.

## Admin Personas

### Pine Admin

Manages provider companies, MCP servers, endpoints, categories, tool metadata, and availability. This role owns most registry changes.

### Pine Security Admin

Reviews masked audit events, security-sensitive operational views, blocked tool-call patterns, and provider/tool risk posture. This role may eventually manage emergency controls, but Phase 2 focuses on visibility and controlled status changes.

### Pine Readonly Admin

Can inspect admin dashboards and registry state without making changes. This role is useful for support, product review, QA, and demos.

### End User

Denied from all admin routes. End users continue to use the customer portal.

## Core Admin Stories

### Access Admin Dashboard

As a Pine Connect admin, I want to access a management dashboard only when I have an admin role, so that customer users cannot manage platform registry objects.

Acceptance criteria:

- Admin dashboard routes require an authenticated Pine Connect session.
- `pine_admin`, `pine_security_admin`, and `pine_readonly_admin` can access the appropriate admin pages.
- `end_user` receives a safe access-denied state.
- Unauthenticated users are redirected to Pine Connect login.
- Server responses enforce the same policy as the UI.

### View Registry Overview

As a Pine Connect admin, I want a read-only registry overview, so that I can see what providers and MCP servers exist before enabling mutations.

Acceptance criteria:

- Admin can see provider company count, MCP server count, endpoint count, tool count, and disabled object count.
- Admin can see provider company name, slug, categories, environment availability, and status.
- Admin can drill into MCP servers under a provider company.
- Read-only admins can use this view without mutation buttons.

### Register Provider Company

As a Pine Connect admin, I want to register a provider company, so that Pine Connect can group one or more MCP servers under the right organization.

Acceptance criteria:

- Admin can create a provider company with display name, slug, description, categories, support metadata, and status.
- Slugs are unique and stable.
- Provider creation writes an audit event.
- Provider creation validates required fields before persistence.
- Provider creation does not create endpoints, tools, or user-visible connector availability by itself.

### Register MCP Server

As a Pine Connect admin, I want to register one or more MCP servers under a provider company, so that the same company can expose Food, Instamart, Dineout, Checkout, Storefront, or similar connector surfaces.

Acceptance criteria:

- Admin can create an MCP server under a provider company.
- Admin can define display name, slug, description, category, auth boundary, status, and visibility.
- Auth boundary can be provider-level or MCP-server-level.
- MCP server creation writes an audit event.
- MCP server creation does not expose tools until endpoint and tool review are complete.

### Manage Environment Endpoints

As a Pine Connect admin, I want to configure endpoint URLs per environment, so that dev, UAT, and prod are isolated.

Acceptance criteria:

- Admin can see endpoints grouped by environment.
- Admin can create or update endpoint metadata for allowed environments.
- No-auth endpoint type is blocked for production unless a future explicit exception policy exists.
- Endpoint values are validated and displayed safely.
- Endpoint changes write audit events.

### Discover And Review Tools

As a Pine Connect admin, I want to discover tools from a registered MCP server and review them before user exposure, so that unsafe or unknown tools are not automatically exposed.

Acceptance criteria:

- Admin can trigger tool discovery for a configured MCP endpoint.
- Pine Connect stores discovered tool name, description, input schema metadata, and discovery timestamp.
- Discovery does not automatically enable high-risk tools.
- Tool discovery output is sanitized before logs, audit, or UI rendering.
- Tool discovery failures produce safe operational errors.

### Classify Tool Metadata

As a Pine Connect admin, I want to classify tools by category, risk, and default visibility, so that end-user permission screens and runtime policy are based on reviewed metadata.

Acceptance criteria:

- Admin can assign category, risk level, default visibility, and status.
- Tool risk levels include read, write, high-risk write, and restricted.
- Disabled tools are not exposed to end users or MCP clients.
- Tool metadata changes write audit events.

### Control Provider And Tool Availability

As a Pine Connect admin, I want to disable a provider, MCP server, endpoint, or tool, so that Pine Connect can stop unsafe or unavailable integrations without deployment.

Acceptance criteria:

- Admin can change status on provider, MCP server, endpoint, and tool records.
- Disable decisions take effect before downstream MCP routing.
- Status changes write audit events.
- Read-only admins can view status but cannot change it.

### View Masked Audit Events

As a security admin, I want to view masked audit events, so that I can understand platform actions without exposing secrets.

Acceptance criteria:

- Security admin can filter audit events by actor, action, target type, environment, decision, and time.
- Audit values are masked before rendering.
- Provider tokens, refresh tokens, auth codes, cookies, callback state, and raw provider responses are never shown.
- Read-only admins may receive limited audit visibility if product policy allows it.

### View Provider Health

As a Pine Connect admin, I want to see provider health, so that I can understand whether a provider-hosted MCP appears reachable.

Acceptance criteria:

- Admin can see last health check status, last checked time, and safe failure reason.
- Health checks do not print secrets or provider response bodies.
- Health status does not override user permissions; it is operational context only.

### Promote Configuration Across Environments

As a Pine Connect admin, I want a manual promotion workflow, so that reviewed provider configuration can move from dev to UAT to prod intentionally.

Acceptance criteria:

- Admin can view differences between environment configurations.
- Promotion requires explicit admin action.
- Production promotion blocks no-auth endpoints.
- Promotion writes audit events.
- Promotion can be deferred if Phase 2 starts with read-only and single-environment registry management.

## Phase 2 Architecture

Phase 2 continues the modular monolith model.

```text
apps/web admin routes
  -> apps/api admin routes
      -> admin application services
          -> registry, audit, health, and policy packages
              -> packages/db repositories and external adapters
```

Recommended module boundaries:

- `apps/web/src/app/admin/*`: admin routes and page composition.
- `apps/web/src/components/admin/*`: admin UI components.
- `apps/api/src/routes/admin/*`: admin HTTP route registration.
- `packages/admin`: admin application services and authorization policies if a package split is useful.
- `packages/registry`: provider, MCP server, endpoint, and tool registry operations.
- `packages/audit`: audit event writing and masked read models.
- `packages/observability`: future location for health/readiness helpers if needed.

Routes must parse input and call services. Business policy belongs in admin services or domain policy modules, not in route handlers or React components.

## Data And API Surface

Phase 2 should expose server-side admin APIs with typed request and response DTOs.

Initial read-only APIs:

- `GET /admin/session`
- `GET /admin/registry/summary`
- `GET /admin/providers`
- `GET /admin/providers/:providerSlug`
- `GET /admin/providers/:providerSlug/mcp-servers`

Later mutation APIs:

- `POST /admin/providers`
- `PATCH /admin/providers/:providerId`
- `POST /admin/providers/:providerId/mcp-servers`
- `PATCH /admin/mcp-servers/:mcpServerId`
- `POST /admin/mcp-servers/:mcpServerId/endpoints`
- `POST /admin/mcp-servers/:mcpServerId/tools/discover`
- `PATCH /admin/tools/:toolId`
- `PATCH /admin/providers/:providerId/status`
- `PATCH /admin/mcp-servers/:mcpServerId/status`
- `PATCH /admin/tools/:toolId/status`

All mutation APIs are audit-eligible.

## Phase 2 Implementation Slices

### Slice 21: Admin RBAC And Read-Only Registry Overview

Goal: Prove admin access control and provide useful read-only registry visibility.

Deliverables:

- Admin route shell.
- Admin session API.
- Server-side admin RBAC policy.
- Read-only provider/MCP registry overview.
- Access-denied states for non-admin users.
- Tests for admin, readonly admin, security admin, end user, and unauthenticated access.

### Slice 22: Provider And MCP Server Registry Management

Goal: Let `pine_admin` create and update provider companies and MCP server metadata.

Deliverables:

- Provider create/update APIs.
- MCP server create/update APIs.
- Admin forms and validation.
- Audit events for create/update.
- Read-only role mutation blocks.

### Slice 23: Environment Endpoint Management

Goal: Let admins manage endpoint metadata per environment without violating no-auth production rules.

Deliverables:

- Endpoint create/update APIs.
- Environment-aware endpoint UI.
- Production no-auth guard.
- Safe endpoint display masking.
- Audit events for endpoint changes.

### Slice 24: Tool Discovery And Metadata Review

Goal: Discover tools from registered MCP endpoints and let admins classify them before exposure.

Deliverables:

- Tool discovery action.
- Tool discovery result persistence.
- Tool metadata edit UI.
- Risk classification.
- Default visibility controls.
- Sanitized discovery errors.

### Slice 25: Status Controls And Runtime Admin Policy Integration

Goal: Ensure admin enable/disable decisions are enforced by runtime routing.

Deliverables:

- Status change APIs for provider, MCP server, endpoint, and tool records.
- Runtime policy verification that disabled objects block tool calls.
- Admin status controls.
- Audit events for status changes.

### Slice 26: Masked Audit And Operations Views

Goal: Give admins safe visibility into audit and provider health.

Deliverables:

- Masked audit read API.
- Audit viewer UI.
- Provider health summary.
- Safe operational error display.
- Tests proving sensitive fields are masked.

### Slice 27: Phase 2 Admin Release Gate

Goal: Produce a repeatable validation package for admin dashboard hardening.

Deliverables:

- Admin local validation evidence command.
- RBAC matrix evidence.
- Audit/masking evidence.
- Docs and release gate page.

Implementation note: Slice 27 is validated through `pnpm smoke:phase2:admin-release`, which writes sanitized evidence to `docs/templates/phase-2-admin-release-evidence.md` and links the release-gate runbook at `apps/docs/docs/validation/phase-2-admin-release-gate.md`.

## Phase 2 Release Criteria

Phase 2 can be called complete when:

- Admin portal is separate from the customer portal.
- Admin route access is enforced server-side.
- End users cannot access admin APIs or admin pages.
- Read-only admins cannot mutate registry objects.
- Pine admins can manage provider, MCP server, endpoint, and tool metadata from the dashboard.
- Tool discovery and review workflows exist.
- Provider/tool status changes affect runtime routing.
- Admin mutations write masked audit events.
- Audit and operational views do not reveal tokens, auth codes, cookies, callback state, provider response bodies, database URLs, Redis URLs, or unmasked user identifiers.
- Docs and OpenAPI references are updated for admin endpoints.

Release evidence is tracked in `docs/templates/phase-2-admin-release-evidence.md`. Command evidence rows must contain short sanitized summaries, never raw command output.

## Documentation And Testing Requirements

Every Phase 2 slice must follow:

- `docs/engineering/agent-development-process.md`
- TDD where practical.
- Spec compliance review.
- Audit eligibility review.
- Observability eligibility review.
- Code-quality review.
- Final verification before commit.

Minimum verification for Phase 2 admin slices:

- Focused API tests for RBAC and server-side authorization.
- Focused web tests for admin route behavior.
- Audit/masking tests for every sensitive admin mutation or view.
- Docs build when Docusaurus or OpenAPI docs change.
- Local manual smoke for admin login and access-denied states.

## Open Decisions

- Whether admin and customer portals remain in the same Next.js app with route-level separation or move to separate deployable apps later.
- Whether `pine_security_admin` can perform status disables in Phase 2 or only view audit/security screens until Phase 3.
- Whether provider health checks are synchronous admin actions, scheduled jobs, or both.
- Whether manual environment promotion copies records or creates a reviewed promotion request object.
