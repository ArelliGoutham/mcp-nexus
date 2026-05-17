# Slice 58 Scalar API Reference And SDK Docs Design Spec

Status: ready for review
Date: 2026-05-18
Phase: Phase 6 UI/UX and Docs Modernization
Roadmap: `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`
Design source: `docs/design/mcp-nexus-interface-design-system.md`
Process source: `docs/engineering/agent-development-process.md`

Official implementation references checked on 2026-05-18:

- Scalar Fastify integration: <https://guides.scalar.com/scalar/scalar-api-references/integrations/fastify>
- Scalar React integration: <https://guides.scalar.com/scalar/scalar-api-references/integrations/react>
- Scalar configuration: <https://scalar.com/products/api-references/configuration>

## Goal

Replace the generated Docusaurus OpenAPI page set with a Scalar-backed API reference and clean SDK
documentation that match MCP Nexus, keep generated OpenAPI as the source artifact, and teach safe
client usage without publishing SDK packages in this slice.

## Owned Surface

Slice 58 owns:

- The API reference route and rendering behavior.
- OpenAPI artifact publication and safety checks needed for the new reference.
- SDK-authored docs pages for client initialization, auth, connector listing, permission
  verification, tool calls, reconnect, and errors.
- Redirects or replacements for old generated API reference routes.
- Visual and no-secrets QA evidence for API and SDK docs.

Slice 58 does not own:

- The Markdoc platform migration itself. That belongs to Slice 57.
- Product customer/admin UI changes.
- API behavior, authorization decisions, runtime policy, registry persistence, provider token
  handling, or SDK package publishing.
- Payment, x402, settlement, or provider commercial behavior.

## Current State

The API app already generates OpenAPI from Fastify route schemas through:

- `apps/api/src/openapi/generate-openapi.ts`
- `apps/api/src/openapi/openapi-plugin.ts`
- `apps/docs/static/openapi/pine-connect-api.json`

The current docs app still contains Docusaurus API docs:

- `apps/docs/docs/api-reference/overview.md`
- `apps/docs/docs/api-reference/mcp-endpoint.md`
- `apps/docs/docs/api-reference/generated/**`
- `apps/docs/docusaurus.config.ts`
- `apps/docs/sidebars.ts`

The generated artifact currently uses OpenAPI 3.1.0, points at the configured API public URL, and
contains broad tags such as Health, Auth, OAuth, Connectors, and MCP. Generated Docusaurus pages are
too noisy for the Phase 6 docs direction and should be replaced by Scalar rendering.

## Non-Negotiable Boundaries

- Keep OpenAPI generation as the source artifact. Do not hand-edit
  `apps/docs/static/openapi/pine-connect-api.json`.
- Do not publish SDK packages, add package registry metadata, or document install commands that imply
  a published package exists.
- Do not prefill, persist, render, log, or example real bearer tokens, session cookies, auth codes,
  API keys, client secrets, provider OAuth credentials, endpoint auth refs, raw provider payloads, or
  private hostnames.
- Do not encourage browser storage of long-lived access tokens. Browser examples must keep tokens in
  memory or defer to the existing MCP Nexus browser session flow.
- Do not expose unsafe "try it" behavior in staging or production. Local try-it must be explicitly
  enabled and visibly scoped to local development.
- Do not loosen server-side authorization, RBAC, audit, masking, runtime policy, high-risk
  confirmation, provider-review, or organization-policy requirements.
- Do not introduce a separate visual language for Scalar. API reference and SDK docs must inherit
  MCP Nexus tokens and docs navigation.

## Architecture Decisions

### Source Artifact

The source artifact remains generated JSON at:

```text
apps/docs/static/openapi/pine-connect-api.json
```

Implementation may improve the generator or route schemas, but the generated file remains a build
artifact produced by:

```bash
pnpm docs:openapi
```

Scalar must read the artifact by URL, not by embedding a large JSON object in a page bundle. The
public docs URL should remain:

```text
/openapi/pine-connect-api.json
```

If the API app serves a live reference route, it should expose the live generated document at
`/openapi.json` and register Scalar against that URL. The docs app route remains the primary user
entry point.

### Scalar Rendering

Preferred rendering after Slice 57:

- Use the docs app route `/api-reference` for the main Scalar page.
- Render Scalar with `@scalar/api-reference-react` inside the Markdoc/Next.js docs shell.
- Load the OpenAPI artifact from `/openapi/pine-connect-api.json`.
- Use MCP Nexus top nav, left docs nav, and mobile drawer from Slice 57.

Fallback if the API app serves the reference route:

- Install `@scalar/fastify-api-reference` in `apps/api`.
- Register a route prefix such as `/reference`.
- Configure Scalar with a generated OpenAPI URL such as `/openapi.json`.
- Keep the docs app entry point linking to or embedding that route intentionally.

The implementation must not support two competing public references. Pick one primary public route
and make all old generated routes redirect or point to it.

### Scalar Configuration

Required baseline configuration:

- `url: '/openapi/pine-connect-api.json'` for the docs app route, or `url: '/openapi.json'` for a
  Fastify-hosted reference.
- `hideTestRequestButton: true` by default.
- `hideClientButton: true` until hand-curated examples are available.
- `hiddenClients: true` unless specific generated clients are approved by the no-secrets scan.
- `persistAuth: false`.
- `telemetry: false`.
- `showDeveloperTools: 'never'`.
- `agent: { disabled: true }`.
- `withDefaultFonts: false`.
- `documentDownloadType: 'json'` or `'none'`, depending on the final docs IA decision.
- MCP Nexus `customCss` or app-level CSS variables for typography, borders, code panels, dark mode,
  focus rings, chips, and mobile spacing.

### Safe Try-It Gating

The default state is read-only documentation. Try-it is disabled in production and staging.

Local try-it can be enabled only when all of these are true:

- The runtime environment is local development.
- An explicit docs/API env flag enables it.
- The server URL is local, such as `http://localhost:4000`.
- The UI shows a local-only label near the request action.
- The implementation blocks credential persistence and does not prefill secrets.

If a custom Scalar request hook is used, it must reject:

- Non-local hostnames.
- Mutating methods unless the endpoint is explicitly allowlisted for local docs testing.
- OAuth callback, logout, disconnect, emergency kill switch, high-risk confirmation, registry
  mutation, provider submission, marketplace approval, and admin policy mutation paths.

The first implementation should prefer disabling try-it globally. Fine-grained local try-it can be a
later enhancement if it cannot be tested safely in this slice.

### API Grouping

The reference should group operations by user intent instead of exposing only legacy route tags.

Required grouping:

- Start and auth: health, browser session, Keycloak sign-in, MCP OAuth metadata, dynamic client
  registration, authorization, and token exchange.
- Customer connectors: catalog, connector detail, connection status, provider OAuth, disconnect,
  permission listing, permission update, permission revoke, marketplace listing views.
- MCP runtime: `/mcp`, tool discovery notes, access-token usage, high-risk confirmation behavior.
- Provider/developer: provider company profile, submissions, validation runs, tool preview,
  marketplace listing drafts, analytics, commercial usage reports.
- Admin governance: session/capabilities, registry, organizations, policies, audit, operations
  health, safety controls, emergency kill switch, review decisions.

Grouping should be generated from route schema metadata or OpenAPI transform logic, not by manually
editing generated JSON. If Scalar cannot natively show multi-level groups with the chosen integration,
the docs shell must provide grouped landing links around the Scalar route.

### SDK Docs

SDK docs are authored documentation, not a package release.

Required SDK pages:

- SDK overview and support status.
- Auth and access-token guidance.
- Initialize a client against a configured MCP Nexus API base URL.
- List connectors.
- Start authorization for a connector.
- Verify connector permissions before calling tools.
- Call MCP tools through the MCP transport.
- Handle reconnect, revoked access, expired tokens, policy-blocked tools, high-risk confirmation,
  rate limits, timeouts, and safe retries.

Language tabs may be used only for examples that are accurate and tested. If no published SDK
package exists, examples should use generic HTTP/fetch and clearly label any TypeScript helper as
application-local pseudocode, not an installable package.

SDK docs must say:

- Short-lived MCP access tokens are bearer credentials.
- Server-side apps should keep access tokens in process memory or a secure server-side secret store.
- Browser apps should not put long-lived secrets in localStorage.
- MCP Nexus provider tokens never leave the backend vault and are never sent to SDK callers.
- Reconnect means the user returns through the MCP Nexus connector authorization flow.

## Visual Requirements

Scalar and SDK pages must match MCP Nexus:

- Top nav: Docs, API Reference, SDKs, Changelog.
- Left nav: Start, Connectors, Auth, SDKs, Admin.
- Right side: Scalar panel, code sample, or on-page table of contents on large desktop.
- Mobile: nav drawer, collapsed examples, horizontally scrollable code, readable endpoint rows.
- Light and dark modes must preserve contrast for method badges, selected nav, request/response
  panels, search, buttons, tabs, and focus states.
- Avoid large marketing hero sections, decorative gradients, nested cards, and one-hue palettes.

## Security, Audit, And Observability

Audit eligibility:

- API reference rendering and SDK docs content are not audit-eligible by themselves because they are
  read-only docs.
- If local try-it sends real API requests, those API calls retain existing route-level audit
  behavior. Slice 58 must not add a bypass path.

Observability eligibility:

- Docs route rendering is observability-light. Existing app request logs are sufficient unless the
  implementation adds new API routes.
- If the API app serves `/openapi.json` or `/reference`, route logs must keep request IDs and must
  not log OpenAPI bodies, auth headers, or query secrets.

Security review must include:

- No-secret scan over `apps/docs/static/openapi/pine-connect-api.json`, authored SDK docs, route
  examples, Scalar configuration, and generated snippets.
- Manual review for fake secrets that look credential-like.
- Verification that provider tokens, refresh tokens, auth codes, session cookies, endpoint auth
  refs, API keys, and raw provider payloads do not appear in docs or screenshots.

## Acceptance Criteria

- [ ] Scalar renders from the generated OpenAPI artifact locally.
- [ ] `pnpm docs:openapi` remains the source-artifact path and generated JSON is not hand-edited.
- [ ] Old generated Docusaurus API URLs redirect to or are replaced by the new Scalar route.
- [ ] Scalar uses MCP Nexus typography, borders, colors, dark mode, focus states, and mobile layout.
- [ ] Try-it is disabled by default and cannot execute real production/staging mutations.
- [ ] SDK docs cover auth/access-token guidance, connector listing, authorization, permission
  verification, tool calls, reconnect, and error handling.
- [ ] API reference groups customer, provider/developer, admin, auth, and MCP runtime operations.
- [ ] No SDK package publishing occurs.
- [ ] No-secrets scan passes over OpenAPI, docs, examples, snippets, and static assets.
- [ ] Mobile and dark-mode visual QA passes for API reference and SDK pages.
