# Pine Connect Future Implementation Ideas

**Status:** Idea backlog for future prioritization
**Date:** 2026-05-14
**Product:** Pine Connect

## Purpose

This document captures future Pine Connect product directions without assigning them to a phase, release, or committed delivery sequence. These ideas should be evaluated later against customer demand, platform readiness, security requirements, and commercial priorities.

The ideas below extend Pine Connect from a secure MCP gateway and registry into a broader developer and AI-client platform.

## ChatGPT Connector / App Distribution

Pine Connect should support being added to ChatGPT as a remote MCP app or connector so users can access approved Pine Connect tools from ChatGPT without manually wiring every downstream MCP provider.

Reference context:

- OpenAI Apps SDK overview: https://developers.openai.com/apps-sdk
- OpenAI Apps SDK quickstart: https://developers.openai.com/apps-sdk/quickstart
- OpenAI MCP Apps compatibility in ChatGPT: https://developers.openai.com/apps-sdk/mcp-apps-in-chatgpt
- OpenAI Apps SDK MCP server concept: https://developers.openai.com/apps-sdk/concepts/mcp-server
- OpenAI Apps SDK security and privacy guidance: https://developers.openai.com/apps-sdk/guides/security-privacy
- OpenAI Apps SDK reference: https://developers.openai.com/apps-sdk/reference

The OpenAI Apps SDK is the relevant ChatGPT-specific packaging and distribution reference. It treats an MCP server as the required backend surface and optionally renders a web component UI inside ChatGPT. Pine Connect should use this as the ChatGPT target while keeping the underlying gateway contract portable across MCP-capable clients.

Candidate capabilities:

- Public HTTPS remote MCP endpoint for Pine Connect, such as `https://mcp.pineconnect.com/mcp`.
- MCP OAuth support compatible with ChatGPT's remote MCP flow.
- Protected resource metadata, authorization endpoint, token endpoint, scopes, and resource-bound access tokens.
- Tool discovery through MCP `tools/list`, filtered by authenticated user, connected providers, tool permissions, and runtime policy.
- Tool execution through MCP `tools/call`, with Pine Connect enforcing auth, connection state, vault access, permissions, masking, audit, rate limits, and high-risk confirmation.
- Developer-mode setup path for private testing.
- Workspace-level publishing path for business or enterprise users.
- Later public app directory submission if Pine Connect is ready for broader external distribution.

Open decisions:

- Whether the first ChatGPT distribution target should be private developer-mode testing, workspace-only publishing, or public app-directory review.
- Whether Pine Connect should expose only operational MCP tools or also expose search/fetch-style tools for knowledge and deep-research use cases.
- How much of the connector-management experience should happen inside ChatGPT versus redirecting to the Pine Connect web app.
- Which ChatGPT-specific Apps SDK extensions are worth supporting beyond the portable MCP Apps host bridge.

## Pine Connect SDK Platform

Pine Connect should provide SDKs so external developers and platform teams can build on top of Pine Connect rather than interacting only through the web UI or raw HTTP/MCP calls.

The SDK direction should be treated as a platform surface, not just a convenience wrapper. It should make Pine Connect easier to adopt, safer to integrate, and more useful for developers building applications, provider integrations, internal automations, and validation tooling.

## Consumer SDK

The consumer SDK is for developers building applications that use Pine Connect-approved tools.

Possible package names:

- `@pineconnect/client` for TypeScript.
- `pineconnect` for Python after the TypeScript API stabilizes.

Candidate capabilities:

- Configure Pine Connect API and MCP endpoints through environment-driven options.
- Handle OAuth access tokens supplied by the host application.
- List available connectors and tools for the authenticated user.
- Call approved tools through Pine Connect.
- Read tool metadata, risk classification, required scopes, and permission state.
- Handle `confirmation_required`, `provider_reconnect_required`, `permission_denied`, and `rate_limited` responses as typed SDK outcomes.
- Propagate request IDs and audit correlation IDs.
- Provide timeout, retry, and idempotency helpers where safe.
- Avoid logging tokens, tool arguments, provider credentials, or sensitive structured content.

Example target shape:

```ts
const pine = new PineConnectClient({
  baseUrl: process.env.PINE_CONNECT_API_BASE_URL,
  accessToken,
});

const tools = await pine.tools.list();

const result = await pine.tools.call("pinecommerce_swiggy_mock__search_products", {
  search: "milk",
});
```

## Provider SDK

The provider SDK is for developers who want to expose their own MCP service through Pine Connect.

Possible package name:

- `@pineconnect/provider`

Candidate capabilities:

- Define MCP tools with typed input and output schemas.
- Validate tool requests and responses locally.
- Expose a local MCP-compatible endpoint for development.
- Generate Pine Connect provider submission metadata.
- Generate tool metadata including description, risk level, permission group, and confirmation requirements.
- Support local sandbox testing before provider submission.
- Provide helpers for provider OAuth metadata where applicable.
- Include validation utilities that match Pine Connect's provider submission checks.

Example target shape:

```ts
const provider = createPineConnectProvider({
  providerSlug: "acme",
  mcpServerSlug: "orders",
});

provider.tool("search_orders", {
  description: "Search customer orders",
  inputSchema: z.object({ query: z.string() }),
  risk: "low",
  handler: async ({ query }) => searchOrders(query),
});

provider.listen(4500);
```

## Admin / Management SDK

The admin SDK is for internal platform teams or trusted automation with elevated permissions.

Possible package name:

- `@pineconnect/admin`

Candidate capabilities:

- Create and update provider submissions.
- Create MCP server and endpoint submissions.
- Trigger validation jobs.
- Read provider health, validation status, and approval state.
- Read masked audit and operational status.
- Manage tool metadata where the caller has the required role.
- Enforce role and environment checks server-side; the SDK must not rely on client-side role assumptions.

This SDK should remain separate from the consumer SDK so normal application developers do not accidentally receive administrative affordances.

## Durable Async Audit Pipeline And Storage Evolution

Pine Connect should evaluate moving audit handling from direct request-path writes to a durable async pipeline. The goal is to keep API and MCP request latency predictable while preserving compliance-grade audit guarantees.

This idea does not mean making audit logging best-effort. Security-critical events should still be durably captured before the related operation is considered complete.

Candidate request-path model:

```text
API or MCP request
  -> perform business action
  -> write canonical audit event or audit outbox record durably
  -> return response

background worker
  -> drains audit outbox
  -> masks, enriches, batches, and routes events
  -> writes final audit/search/analytics stores
  -> triggers alerts where configured
```

Candidate capabilities:

- Durable audit outbox for security-critical events.
- Worker-based audit enrichment, masking, batching, and export.
- Explicit retry and dead-letter handling for failed audit processing.
- Partitioned append-only audit tables in Postgres for the canonical store.
- Time-based partition retention and archival.
- BRIN or narrow B-tree indexes on high-value query fields instead of broad JSONB-only querying.
- Immutable or tamper-evident audit controls where compliance requires them.
- Optional long-term archive to object storage with retention lock.
- Optional analytics/search projection to ClickHouse, TimescaleDB, OpenSearch, or another purpose-built store when query volume justifies it.

Recommended starting direction:

- Keep Postgres as the canonical audit source initially.
- Optimize Postgres with append-only tables, time partitioning, keyset pagination, and focused indexes.
- Avoid one large unpartitioned audit table.
- Avoid making every dashboard query depend on deep JSONB scans.
- Add object-storage archival for long-term evidence when retention needs grow.
- Add a time-series, analytics, or search store only after measured audit volume or query latency proves the need.

Open decisions:

- Whether the first implementation should use an audit outbox table, a queue-backed worker, or both.
- Which events must be durably written before response completion.
- Which events can be asynchronously enriched after the response.
- Whether production compliance requires hash chaining, WORM archival, or external immutable storage.
- Which operational queries need Postgres indexes versus an analytics projection.
- When audit volume warrants ClickHouse, TimescaleDB, OpenSearch, or another specialized store.

## Provider-Owned Embedded UI Apps

Pine Connect should support provider-owned UI experiences that can be rendered inside ChatGPT, Claude, or future MCP-capable clients when those clients support embedded app UI surfaces.

The goal is not to force every provider into a Pine Connect-designed generic UI. Instead, providers should be able to submit their own branded, purpose-built UI components, while Pine Connect remains the approval, hosting, policy, audit, and security boundary.

Reference context:

- MCP Apps overview: https://modelcontextprotocol.io/extensions/apps/overview
- Official MCP Apps documentation: https://apps.extensions.modelcontextprotocol.io
- MCP Apps extension support matrix: https://modelcontextprotocol.io/extensions/support-matrix
- MCP Apps examples and starter templates: https://github.com/modelcontextprotocol/extension-apps
- OpenAI Apps SDK overview: https://developers.openai.com/apps-sdk
- OpenAI MCP Apps compatibility in ChatGPT: https://developers.openai.com/apps-sdk/mcp-apps-in-chatgpt
- OpenAI Apps SDK quickstart: https://developers.openai.com/apps-sdk/quickstart
- OpenAI Apps SDK reference: https://developers.openai.com/apps-sdk/reference

The MCP Apps model maps directly to this idea. A tool can declare a UI resource with `_meta.ui.resourceUri`, the host fetches that `ui://` resource, and the UI renders in a sandboxed iframe inside the conversation. The app communicates with the host over a JSON-RPC `postMessage` bridge, can call MCP tools through the host, and remains isolated from the host DOM, cookies, local storage, and parent context. Pine Connect should treat this as the preferred reference architecture for future embedded provider UI rather than inventing a custom chat UI protocol.

For ChatGPT specifically, Pine Connect should study the OpenAI Apps SDK as the host-specific implementation path. The portable design should be based on MCP Apps first, then ChatGPT-only extensions can be layered where they materially improve the ChatGPT experience, such as host bridge compatibility, app metadata, commerce flows, or submission requirements.

Example model:

```text
Swiggy
  -> submits Swiggy product search UI
  -> Pine Connect validates and approves it
  -> ChatGPT or Claude can render the approved Swiggy UI for Swiggy tools

Zepto
  -> submits Zepto cart or checkout UI
  -> Pine Connect validates and approves it
  -> ChatGPT or Claude can render the approved Zepto UI for Zepto tools
```

Candidate registry extension:

```text
Provider
  -> MCP server
      -> endpoint
          -> tools
              -> optional UI template
              -> optional UI actions
              -> allowed domains and CSP
              -> fallback behavior
```

Candidate capabilities:

- Provider UI submission flow.
- Admin review and approval for provider-owned UI templates.
- Tool-to-UI binding so a tool can declare the approved UI resource it wants to render.
- Sandboxed UI hosting or controlled proxying through Pine Connect-owned domains.
- CSP controls for connect domains, resource domains, frame domains, scripts, and assets.
- UI versioning, rollout, rollback, and environment promotion.
- Per-provider visual autonomy while preserving Pine Connect runtime controls.
- UI-triggered actions routed back through Pine Connect tools rather than directly to provider APIs unless explicitly approved.
- Audit events for UI render, UI action, denied UI action, and fallback usage.
- Fallback to structured results, text summaries, or secure deep links when the AI client cannot render the UI.

Security boundaries:

- Provider UI must never receive raw Pine Connect tokens, provider OAuth tokens, refresh tokens, session cookies, or internal service credentials.
- UI actions must still pass Pine Connect auth, connection-state, permission, masking, rate-limit, kill-switch, and high-risk confirmation checks.
- Pine Connect should fail closed if the UI template is unapproved, expired, disabled, or served from an unexpected origin.
- Provider UI should not be allowed to exfiltrate sensitive structured data through arbitrary third-party domains.
- Production UI changes should require review, validation evidence, and environment promotion.

Open decisions:

- Whether Pine Connect should host approved UI bundles or allow provider-hosted UI with strict CSP and signature validation.
- Whether provider UI review belongs in the admin portal, developer portal, or a dedicated UI approval workflow.
- Which AI-client UI extension formats should be supported first.
- How provider UI versions map to MCP tool versions and endpoint environments.
- Whether Pine Connect should provide a UI SDK so providers can build compliant embedded components faster.
- How to test provider UI locally before production approval.

## Checkout Handoff, Payment Routing, And Agentic Payments

Pine Connect should evaluate a commerce extension for MCP tools that need to create orders, start checkout, route payment, and reconcile payment outcomes. This idea should be treated as a high-risk commerce and compliance platform direction, not as a normal low-risk tool-calling feature.

The first version should not require Pine Connect to become the payment owner. The safest starting point is provider checkout handoff, where a provider MCP creates an order or cart draft and Pine Connect returns a verified provider checkout URL to the user.

Reference context:

- Stripe Agentic Commerce MCP Apps: https://docs.stripe.com/agentic-commerce/apps
- Stripe-hosted Checkout for MCP apps: https://docs.stripe.com/agentic-commerce/apps/accept-payment?platform=web&ui=stripe-hosted
- Stripe Instant Checkout / direct API flow: https://docs.stripe.com/agentic-commerce/apps/accept-payment?platform=web&ui=direct-api
- MCP Apps extension context: https://modelcontextprotocol.io/extensions/apps/overview

Stripe's current MCP app commerce guidance maps well to this idea. The safe first Pine Connect path should look like Stripe-hosted Checkout or provider-hosted checkout: the MCP app creates a checkout session, redirects the user to a trusted hosted payment page, and relies on signed webhooks for fulfillment and reconciliation. A later ChatGPT-specific path can evaluate Instant Checkout, where the chat host returns a shared payment token to a dedicated completion tool and the backend creates or confirms the payment without exposing payment credentials to the model or browser UI.

Candidate evolution:

```text
Provider checkout handoff
  -> provider creates checkout session
  -> Pine Connect verifies policy and returns provider checkout URL
  -> user pays on provider-owned checkout

Pine Connect payment orchestration
  -> provider creates order intent
  -> Pine Connect selects approved payment route
  -> user confirms amount and merchant
  -> Pine Connect creates PG checkout session
  -> webhook updates payment and order state

x402 / agentic payments
  -> tool or resource requires payment
  -> client receives payment requirements
  -> agent/user wallet satisfies payment
  -> Pine Connect verifies settlement and routes the request
```

Candidate capabilities:

- Checkout intent model with provider, order, amount, currency, line-item summary, and expiry.
- Payment route model with `provider_checkout_url`, `pine_pg_session`, and future `x402` route types.
- Payment policy per provider, MCP server, tool, environment, amount, currency, and route type.
- Mandatory user confirmation before any payment or checkout handoff.
- Idempotency keys for checkout and payment session creation.
- Webhook signature verification for payment gateways and provider order callbacks.
- Payment event ledger for created, redirected, authorized, captured, failed, refunded, cancelled, and expired states.
- Reconciliation between Pine Connect payment events and provider order state.
- Refund and cancellation lifecycle tracking.
- Audit events for every payment route decision and payment state transition.
- Admin controls for enabling or disabling payment routes per provider, environment, or tool.

Security and compliance boundaries:

- Pine Connect should not store raw card data, UPI credentials, wallet credentials, or payment secrets.
- Provider MCP tools should not silently initiate payment without explicit user confirmation.
- The user must see merchant, amount, currency, item summary, payment route, and expiry before payment.
- Provider-supplied checkout URLs must be validated against approved domains and expected session metadata.
- Payment gateway credentials must be environment-scoped and stored through production-grade secret management.
- Production payment routes should fail closed when policy, idempotency, webhook verification, or audit capture is unavailable.
- Pine Connect must clearly define whether it is only routing checkout, orchestrating payment, acting as a technical service provider, or taking on any merchant/payment-aggregator responsibilities.

Open decisions:

- Whether checkout starts with provider-owned payment pages only.
- Which payment gateways, if any, Pine Connect should integrate first.
- Whether Pine Connect should support multiple PGs with routing rules or only provider-selected PGs.
- Whether x402 is suitable for consumer checkout, pay-per-tool-call, premium data access, or machine-to-machine payments.
- Whether Pine Connect should support user wallet integrations for agentic payments.
- What compliance posture is required before Pine Connect handles payment-session creation.
- How payment outcomes should be exposed back to AI clients and provider MCPs.

## Full Product UX Redesign And Design System Review

Status: promoted to Phase 6 in
`docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`.

Pine Connect should later go through a dedicated UX review and full product redesign. The current UI proves functional flows, but the product should eventually feel like a secure, premium, operational platform rather than a set of individually implemented screens.

This redesign should be handled as its own product/design effort, not as small visual cleanup inside unrelated feature slices.

Candidate scope:

- Customer portal redesign.
- Admin portal redesign.
- Developer portal redesign.
- Documentation site redesign.
- Navigation model and information architecture review.
- Visual design direction exploration.
- Shared design tokens for color, typography, spacing, layout, borders, and elevation.
- Component library for buttons, forms, tables, cards, badges, alerts, tabs, sidebars, modals, confirmation panels, and empty states.
- Consistent loading, empty, error, forbidden, disabled, and reconnect-required states.
- Responsive behavior for desktop, tablet, and mobile.
- Accessibility review for contrast, focus states, keyboard navigation, landmarks, and screen-reader semantics.
- UX review for high-risk flows such as payment, tool confirmation, provider onboarding, admin approval, and embedded UI approval.

Recommended redesign process:

1. Audit every current user flow.
2. Redefine the information architecture across customer, admin, developer, docs, and future marketplace surfaces.
3. Create two or three visual directions for review before implementation.
4. Define a Pine Connect design system and reusable component rules.
5. Redesign the core screens first: customer dashboard, connector detail, permissions, admin registry, audit viewer, developer submissions, and docs home.
6. Validate whether a new user can understand what Pine Connect is, what is connected, which tools can be used, what is risky, and what needs action.
7. Implement the redesign systematically after design approval.

Open decisions:

- Whether the redesign should preserve the current Pine Labs-inspired visual direction or explore a new Pine Connect-native brand.
- Whether customer, admin, developer, and docs should share one shell or use related but distinct shells.
- Whether the redesign should happen before marketplace/commercialization work.
- Which product surface is the most important first impression: ChatGPT connector auth, customer portal, developer portal, or docs.
- Whether a formal design system package should be created before redesign implementation.

## Developer Experience Goals

The SDK and connector directions should aim for:

- Production-grade authentication and authorization examples.
- Clear local development setup.
- Strong TypeScript types and generated API clients where useful.
- Examples for common application flows.
- Examples for provider onboarding and local MCP validation.
- Explicit security guidance for tokens, logs, audit, and user data.
- Stable error types instead of string-only error handling.
- Backward-compatible versioning and clear deprecation policy.

## Non-Goals For This Idea Backlog

These ideas do not commit Pine Connect to:

- A specific implementation phase.
- A specific package manager or publishing registry.
- Public app-directory publication before private and workspace testing are stable.
- Hosting arbitrary third-party MCP runtime code inside Pine Connect.
- Allowing SDK consumers to bypass Pine Connect policy, audit, masking, or permission checks.

## Future Decision Questions

- Which SDK should ship first: consumer, provider, or admin?
- Should the SDKs be handwritten, generated from OpenAPI, generated from MCP metadata, or hybrid?
- Should Pine Connect support only TypeScript initially, or include Python in the first SDK milestone?
- What is the minimum stable API contract needed before publishing SDK packages?
- Should provider SDK validation be identical to Pine Connect server-side validation or a helpful preflight subset?
- How should SDK examples handle OAuth in local development without encouraging insecure production patterns?
- What support level should Pine Connect offer for ChatGPT private apps, workspace apps, and public app-directory review?
- Which audit events require synchronous durable capture versus async enrichment?
- At what audit volume should Pine Connect add a specialized audit analytics store beyond Postgres?
- Should Pine Connect host provider-owned embedded UI bundles or support signed provider-hosted UI?
- Should provider UI submission and approval become part of the developer onboarding workflow?
- Should Pine Connect start with provider checkout URLs before adding payment gateway orchestration?
- Which checkout and payment flows are safe enough for AI-client initiation?
- Where does x402 fit: ecommerce checkout, pay-per-tool-call, premium data access, or machine-to-machine settlement?
- When should Pine Connect invest in a full UX redesign instead of continuing incremental UI improvements?
- Should Pine Connect establish a formal design system package before broader marketplace work?
