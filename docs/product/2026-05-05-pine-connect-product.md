# Pine Connect Product Documentation

**Status:** Draft for product alignment  
**Date:** 2026-05-05  
**Product:** Pine Connect

## Product Summary

Pine Connect is a secure MCP gateway and registry platform. End users connect Pine Connect once from an AI client such as ChatGPT or Claude. Pine Connect then exposes approved external company MCPs, such as Swiggy, Zomato, Zepto, Samsung, and future providers, through one managed connector.

Pine Connect does not host external MCPs in the first product. Each external MCP is hosted by the external company or developer. Pine Connect provides the secure gateway, registry, authentication orchestration, token vault, user permissions, auditing, logging, data masking, and routing.

One provider company can register multiple MCP servers. For example, Swiggy can register separate MCP servers for Food, Instamart, and Dineout. Shopify can register separate MCP servers for Storefront and Checkout. Pine Connect treats the company, the MCP server, the MCP endpoint, and the tools as separate concepts.

## Product Boundary

The first product focuses on proving the complete secure gateway loop:

1. A user connects Pine Connect to ChatGPT or Claude once.
2. Pine Connect authenticates the user.
3. Pine Connect shows registered external MCP servers organized by provider and category.
4. The user selects an external MCP server, such as Swiggy Food or Swiggy Instamart.
5. Pine Connect opens the required authentication flow for that provider or MCP server.
6. The user completes the provider authentication flow.
7. Pine Connect stores the provider credentials securely in its token vault.
8. Pine Connect discovers or stores the selected MCP server's tool list.
9. The user grants Pine Connect permission to use selected tools.
10. ChatGPT or Claude can call only the tools that Pine Connect exposes for that user.
11. Pine Connect checks auth, vault state, permissions, masking, logging, and audit before routing the request to the external MCP.

## End User Entry Points

Pine Connect supports three entry points for the end user in the first product.

### Entry Point 1: AI Client MCP Setup

The user starts inside ChatGPT, Claude, or another MCP-capable client and adds Pine Connect as a remote MCP server. The AI client opens Pine Connect's OAuth and consent page in a browser. The user logs into Pine Connect and approves the AI client connection.

After this is complete, ChatGPT or Claude can call Pine Connect's MCP gateway for that user. Pine Connect can expose discovery and connection-start tools, but provider account authentication and permission grants still happen in Pine Connect's web UI.

### Entry Point 2: Chat-Initiated Deep Links

The user can ask ChatGPT or Claude to show available connectors, connect a provider, or manage permissions. Pine Connect responds through MCP with a secure deep link to the relevant Pine Connect web page.

Example prompts:

- "Show available connectors."
- "Connect my Swiggy account."
- "Manage my Swiggy permissions."

The chat experience starts the flow, but the browser-based Pine Connect UI completes provider OAuth, consent, and permission management.

### Entry Point 3: Direct Pine Connect Web App

The user can directly visit the Pine Connect web app, for example `https://app.pineconnect.com`, to manage connectors at any time.

The web app is the canonical management experience for:

- Browsing providers by category.
- Browsing MCP servers under a provider company.
- Connecting external MCP accounts.
- Reviewing tools exposed by an MCP server.
- Granting and revoking tool permissions.
- Disconnecting provider accounts.
- Reviewing connected AI clients.

This keeps Pine Connect portable across ChatGPT, Claude, and future MCP clients instead of depending on one chat client's UI behavior.

## Hosting Decision

All registered external MCPs are partner-hosted in the first product.

Pine Connect will not host third-party MCP runtime code in phase one. Pine Connect stores registry metadata and routes requests to external MCP endpoints after applying authentication, permission, audit, and security controls.

This means:

- Swiggy Food, Swiggy Instamart, and Swiggy Dineout MCP servers are hosted by Swiggy or the Swiggy MCP developers.
- Zomato MCP servers are hosted by Zomato, its subsidiaries, or their MCP developers.
- Local test MCPs may run locally for development.
- Pine Connect owns the gateway, registry, management, auth orchestration, vault, and security controls.

## Registry Hierarchy

Pine Connect uses a four-level registry hierarchy.

```text
Provider company
  -> MCP server / connector
      -> MCP endpoint for this environment
          -> MCP tools
```

Examples:

```text
Swiggy
  -> Swiggy Food MCP
  -> Swiggy Instamart MCP
  -> Swiggy Dineout MCP

Shopify
  -> Shopify Storefront MCP
  -> Shopify Checkout MCP
```

The provider company represents the brand or owning organization. The MCP server represents a specific connector surface under that company. The endpoint represents how Pine Connect reaches that MCP server in the current environment. The tool list represents the actions exposed by that MCP server.

Provider authentication can be company-level or MCP-server-level.

Company-level auth example:

```text
User connects Swiggy once.
The same Swiggy token can be used for Food, Instamart, and Dineout tools when scopes allow it.
```

MCP-server-level auth example:

```text
User connects Shopify Storefront separately from Shopify Checkout.
Each MCP server has its own auth configuration, token, scopes, and permission surface.
```

Pine Connect must support both models because provider organizations and subsidiaries can expose multiple MCPs with different auth boundaries.

## Primary Personas

### End User

The end user uses ChatGPT, Claude, or another MCP-capable AI client. The user should not need to manually configure individual MCP servers or understand developer-level MCP setup.

### Pine Connect Admin / Management

The Pine Connect admin manages the platform. This includes MCP registration, environment configuration, provider status, tool visibility, approvals, observability, audit review, and operational controls.

The admin dashboard is a separate management surface from the end-user connector portal. Both surfaces use the same Pine Connect identity system, but admin access requires admin roles and server-side authorization policies. Admin roles are not granted by self-service end-user signup.

### External MCP Developer / Provider

The external provider owns and hosts its own MCP server. In the first product, provider onboarding can be manual or admin-managed. Self-serve provider onboarding is a later decision.

## End User Stories

The end-user portal is the canonical user-facing surface for connector discovery, provider OAuth starts, provider reconnect flows, and tool permission management. It must not expose admin registry mutation screens to users with only the `end_user` role.

### One-Time Pine Connect MCP Auth

As an end user, I want to connect Pine Connect to ChatGPT or Claude one time, so that I do not need to manually connect every external MCP.

Acceptance criteria:

- The AI client connects to Pine Connect as a remote MCP server.
- Pine Connect authenticates the user through Pine Connect auth.
- Pine Connect can identify the user for future MCP tool discovery and tool calls.
- The user's connected external providers and permissions determine which tools Pine Connect exposes.

### Browse External MCPs By Category

As an end user, I want to see registered external company MCPs by category, so that I can discover which services I can connect.

Acceptance criteria:

- External MCP servers have categories such as food, grocery, dining, commerce, travel, finance, productivity, and internal testing.
- The user can browse by provider company, such as Swiggy, or by MCP server category, such as food or grocery.
- The user can see only MCP servers that are available in the current environment and allowed for the user.
- Each MCP server listing shows provider company, display name, category, connection status, and available permission groups or tools.

### Open Connector Management From Chat

As an end user, I want to start connector management from ChatGPT or Claude, so that I can begin connecting services without remembering the Pine Connect dashboard URL.

Acceptance criteria:

- Pine Connect exposes chat-callable MCP tools for connector discovery and connection start.
- Pine Connect can return secure deep links for provider connection and permission management.
- Deep links are scoped to the authenticated Pine Connect user.
- Deep links expire after a configured time.
- Provider OAuth and permission grant screens open in Pine Connect's web UI.

### Connect External MCP Account

As an end user, I want to connect an external provider or specific MCP server such as Swiggy Food, so that Pine Connect can securely call approved tools on my behalf.

Acceptance criteria:

- The user can select a registered external MCP server.
- Pine Connect starts the correct provider-level or MCP-server-level auth flow.
- The provider auth challenge or OAuth URL opens for the user.
- The user completes provider auth.
- Pine Connect receives the auth callback or auth result.
- Pine Connect stores provider credentials in the token vault.
- Pine Connect never exposes provider tokens to ChatGPT, Claude, or the model.

### Grant Tool Permissions

As an end user, I want to choose which tools Pine Connect can use for my connected external MCP account, so that I control what the AI can do.

Acceptance criteria:

- Pine Connect shows the tools exposed by the selected MCP server.
- If one provider company owns multiple MCP servers, permissions are granted against the selected MCP server's tools.
- The user can allow or deny individual tools.
- Pine Connect stores the user's permission decisions.
- Pine Connect checks these permissions before every tool call.
- Tools that are not granted are not routed.

### Use External Tools From ChatGPT Or Claude

As an end user, I want ChatGPT or Claude to use my approved external MCP tools through Pine Connect, so that I can interact with services without leaving the AI window.

Acceptance criteria:

- ChatGPT or Claude sees tools exposed by Pine Connect.
- Pine Connect exposes only tools available to that authenticated user.
- Pine Connect validates the user, provider connection, token state, and tool permission before routing.
- Pine Connect routes allowed calls to the correct partner-hosted MCP.
- Pine Connect returns the external MCP response safely to the AI client.

### Revoke Access

As an end user, I want to disconnect an external MCP account or revoke tool permissions, so that I can stop Pine Connect from using that provider.

Acceptance criteria:

- The user can disable a provider connection.
- The user can revoke individual tool permissions.
- Pine Connect stops exposing revoked tools.
- Pine Connect can delete or revoke stored provider tokens where supported.

## Pine Connect Admin / Management Stories

### Management Dashboard

As Pine Connect management, I need a dashboard to manage Pine Connect platform operations, so that I can register MCPs, manage tools, monitor status, and control availability.

Acceptance criteria:

- Admins can access a Pine Connect management dashboard.
- The dashboard is separate in responsibility from the end-user connection flow.
- The team will decide later whether external provider self-serve onboarding uses the same portal or a separate dashboard.

### Register External MCP

As Pine Connect management, I want to register an external MCP hosted by another company or developer, so that Pine Connect can expose it through the gateway.

Acceptance criteria:

- Admin can create a provider registry entry.
- Admin can create one or more MCP server entries under a provider company.
- Admin can set provider company display name, MCP server display name, description, category, environment, endpoint URL, auth type, and status.
- Admin can configure whether auth is shared at provider-company level or isolated at MCP-server level.
- Admin can register local no-auth MCPs for local or development testing.
- Admin cannot mark no-auth MCPs as production-ready without an explicit controlled exception.
- Admin can disable a provider company, a specific MCP server, or a specific tool.

### View MCP Tool List

As Pine Connect management, I want to see all tools exposed by a registered MCP, so that I can understand what users may grant permissions for.

Acceptance criteria:

- Pine Connect can fetch or store the tool list for a registered MCP server.
- Admin can view MCP server name, tool names, descriptions, schemas, risk level, auth requirement, and environment availability.
- Admin can refresh tool discovery when a provider changes its MCP.
- Admin can hide or disable tools that should not be exposed.

### Manage Tool Metadata

As Pine Connect management, I want to classify and manage registered MCP tools, so that Pine Connect can apply permission, masking, and audit rules correctly.

Acceptance criteria:

- Admin can assign category, risk level, and default visibility to each tool.
- Admin can mark tools as read-only, write, high-risk write, or restricted.
- Admin can require additional user confirmation for high-risk tools in later phases.
- Pine Connect stores tool metadata separately from provider runtime availability.

### Environment Management

As Pine Connect management, I want to configure providers per environment, so that local, dev, UAT, and production remain isolated.

Acceptance criteria:

- Pine Connect supports local, dev, UAT, and prod environments.
- Provider endpoints can differ by environment.
- Local no-auth MCPs are allowed only in local or controlled lower environments.
- UAT and prod require production-like auth, audit, and masking controls.

### Logging, Audit, And Masking Controls

As Pine Connect management, I want logging, auditing, and data masking controls, so that the platform can be operated safely in production.

Acceptance criteria:

- Pine Connect writes structured logs where enabled.
- Pine Connect writes audit events for security-relevant actions.
- Local logging can be disabled for development testing.
- UAT and production audit cannot be disabled.
- Sensitive data is masked before it appears in logs, traces, audit views, or management screens where raw data is not required.

## External MCP Developer / Provider Stories

### Provide Hosted MCP Endpoint

As an external MCP developer, I want to provide my hosted MCP endpoint to Pine Connect, so that Pine Connect can register it and route user-approved requests.

Acceptance criteria:

- Provider supplies one or more hosted MCP server endpoint URLs.
- Provider supplies auth details for company-level auth or MCP-server-level auth, or confirms no-auth lower-environment usage.
- Provider supplies service metadata such as name, category, logo or display identity, and support contact.
- Provider remains responsible for hosting and uptime of its MCP servers.

### Validate Tool Discovery

As an external MCP developer, I want Pine Connect to validate my MCP tool list, so that I can confirm users will see the right tools and permissions.

Acceptance criteria:

- Pine Connect can call the selected MCP server's tool discovery endpoint.
- Pine Connect records the discovered tools.
- Admin can review the discovered tools before user exposure.
- Provider changes do not automatically become production-visible without admin review in phase one.

## Security And Control Principles

- Pine Connect never exposes external provider tokens to ChatGPT, Claude, or the model.
- Pine Connect checks permissions before every external MCP call.
- Pine Connect masks sensitive data before logs and operational views.
- Pine Connect keeps audit events separate from debug logs.
- Pine Connect isolates local, dev, UAT, and prod configuration.
- Pine Connect treats partner-hosted MCPs as untrusted by default until reviewed.
- Pine Connect can disable a provider or tool quickly if unsafe behavior is detected.

## First Product Non-Goals

The following are not part of the first product:

- Public open marketplace.
- Fully self-serve external developer onboarding.
- Pine Connect hosted third-party MCP runtime.
- Revenue sharing.
- Billing for external developers.
- Automated app review.
- Enterprise organization management.
- Payment execution without additional confirmation controls.

## Open Product Decisions

These decisions are intentionally deferred:

- Whether provider self-serve onboarding should use the Pine Connect management dashboard or a separate developer dashboard.
- Whether Pine Connect should ever host third-party MCP adapters.
- Which high-risk tools require real-time user confirmation in phase one versus later phases.
- Whether the initial AI client target is ChatGPT first, Claude first, or both in parallel.
