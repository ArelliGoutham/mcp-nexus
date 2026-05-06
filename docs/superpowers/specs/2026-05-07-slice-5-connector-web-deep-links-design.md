# Slice 5 Connector Web App And Deep Links Design

**Status:** Draft for review  
**Date:** 2026-05-07  
**Branch:** `slice-5-connector-web-deep-links`

## Goal

Build the user-facing connector management surface and secure chat-triggered deep-link flow for Pine Connect.

Slice 5 makes these paths usable:

- Direct web dashboard entry.
- Connector catalog grouped by provider and category.
- Connector detail pages with visible tool metadata.
- Chat-triggered deep links from MCP management helper tools into the web app.
- User-scoped, expiring, single-use deep-link consumption for connection and permission pages.

## Scope Boundary

Slice 5 intentionally does not implement provider token vault, real provider OAuth callback completion, durable user connection records, or durable per-tool permission grants. Those belong to Slice 6.

Slice 5 connection and permission pages are still real authenticated pages, but their mutation actions remain safe placeholders:

- Connect page validates the user, connector, and deep-link session, then shows the connector auth boundary and current connection-flow status.
- Permissions page validates the user, connector, and deep-link session, then shows visible tool metadata and default permission/risk information.
- No provider access token, refresh token, authorization code, or permission decision is stored in Slice 5.

## Main Decisions

### 1. Deep Links Are API-Owned, Redis-Backed Operational State

Deep-link sessions are short-lived operational state and will be stored in Redis. The API creates and consumes them. The web app only receives opaque links and calls the API to validate/consume them.

Redis records store safe metadata:

```text
userId
action: connect_connector | manage_permissions
providerSlug
mcpServerSlug
createdAt
expiresAt
consumedAt
```

The raw token is never stored. Redis keys use a SHA-256 hash of the opaque token.

### 2. Deep Links Are User-Scoped And Single-Use

For sensitive actions, a token can be consumed once. Consumption succeeds only when:

- The token exists.
- The token has not expired.
- The token was created for the authenticated Pine Connect user.
- The target provider/MCP server is still active in the current environment.

Expired, missing, consumed, or wrong-user tokens return safe errors without revealing which condition matched.

### 3. Web Auth Uses API Session Checks From The Browser

In local development the Pine Connect session cookie is set by the API origin. The web app therefore uses browser-side API calls with `credentials: 'include'` for authenticated connector pages. This works with the API-owned HTTP-only cookie and avoids incorrectly assuming that the Next.js server can read API-origin cookies.

The web app will have a small public runtime API client that reads `NEXT_PUBLIC_API_BASE_URL` and calls:

- `GET /auth/session`
- `GET /connectors/catalog`
- `GET /connectors/:providerSlug/:mcpServerSlug`
- `POST /connector-deep-links/consume`

### 4. MCP Helper Tools Get Real Deep Links

Slice 4 left `start_connector_connection` and `manage_connector_permissions` as placeholders. Slice 5 updates the MCP gateway service to support an injected management-link port.

When the API `/mcp` route builds the gateway, it injects a provider that creates deep-link sessions through the API deep-link service. The tools then return:

- `connectionFlowAvailable: true` and a `/connectors/:provider/:server/connect?session=<token>` link.
- `permissionManagementAvailable: true` and a `/connectors/:provider/:server/permissions?session=<token>` link.

The pure `@pine-connect/mcp-gateway` package remains infrastructure-free. It knows only about a link-generation interface.

### 5. User Portal RBAC Is Enforced Server-Side

Connector API routes require an authenticated Pine Connect session with the `end_user` role. React component visibility is not treated as authorization.

Slice 5 does not implement admin registry mutation screens. End users can see only environment-visible active connector metadata from the registry catalog.

## Proposed Architecture

### `packages/deep-links`

Pure domain package for deep-link token creation and consumption.

Responsibilities:

- Generate high-entropy opaque tokens.
- Hash tokens before persistence.
- Validate action and connector references.
- Enforce expiry and user ownership.
- Mark consumed tokens as single-use.
- Return safe result codes.

Key ports:

```ts
export interface DeepLinkStore {
  save(record: DeepLinkRecord, ttlSeconds: number): Promise<void>;
  consume(tokenHash: string, now: Date): Promise<DeepLinkRecord | null>;
}
```

The package has no Redis, Fastify, or web dependencies.

### API Deep-Link Adapter

API owns Redis integration because Redis is infrastructure.

Files planned:

- `apps/api/src/deep-links/redis-deep-link-store.ts`
- `apps/api/src/deep-links/in-memory-deep-link-store.ts` for tests
- `apps/api/src/deep-links/management-link-provider.ts`
- `apps/api/src/routes/connector-route.ts`
- `apps/api/src/routes/connector-deep-link-route.ts`

The production service factory will create:

- Shared PostgreSQL pool.
- Shared Redis client.
- Registry repository.
- Deep-link service.
- Auth service.

The close hook will destroy both PostgreSQL and Redis clients.

### Connector API Routes

Routes:

```text
GET  /connectors/catalog
GET  /connectors/:providerSlug/:mcpServerSlug
POST /connector-deep-links/consume
```

All routes:

- Resolve the current Pine Connect user from the API session cookie.
- Require the `end_user` role.
- Use request IDs in logs.
- Return safe errors.
- Never return raw session cookies, bearer values, deep-link token hashes, Redis keys, provider auth config refs, DB URLs, or Keycloak secrets.

### Web Portal

The direct dashboard entry at `/` becomes the user connector portal home. It should feel like an operational connector console, not a marketing page.

Pages:

```text
/
/connectors
/connectors/[providerSlug]/[mcpServerSlug]
/connectors/[providerSlug]/[mcpServerSlug]/connect
/connectors/[providerSlug]/[mcpServerSlug]/permissions
```

Expected UX:

- If unauthenticated, show a compact sign-in/create-account path using the existing `/auth/pine-connect` flow.
- If authenticated, show connector catalog grouped by category and provider.
- Detail page shows provider, connector, auth boundary, transport/auth type, and visible tools.
- Connect page consumes/validates a deep link when `session` is present and shows safe status when connection persistence is deferred.
- Permissions page consumes/validates a deep link when `session` is present and shows visible tools with risk/default permission information.

The UI should be dense and utilitarian. Avoid landing-page hero treatment, oversized cards, and decorative gradients.

## Data And Config Changes

Config:

```dotenv
DEEP_LINK_TTL_SECONDS=600
```

Parsed config:

```ts
deepLinks: {
  ttlSeconds: number;
}
```

Dependencies:

- Add a Redis client dependency to the API package, preferably `ioredis`, for production Redis operations.

No PostgreSQL tables are required in Slice 5 for deep links.

## Security And Masking

Deep-link tokens are credentials and must be treated as sensitive:

- Do not log raw tokens.
- Do not include raw tokens in audit metadata.
- Store only token hashes in Redis.
- Return generic invalid/expired/wrong-user responses.
- Keep token TTL config-driven.
- Use at least 256 bits of token entropy.

Connector responses must not include:

- Provider auth config refs.
- Session cookies.
- Deep-link token hashes.
- Internal session hashes.
- Database URLs.
- Keycloak secrets.
- Provider tokens or authorization codes.

## Audit And Observability

Audit eligibility is applicable.

Audit-eligible events:

- Deep link created.
- Deep link consumed successfully.
- Deep link denied because missing, expired, consumed, wrong user, or invalid target.
- Connector catalog access by authenticated user.

The implementation plan should decide whether to write audit events in Slice 5 through the existing audit writer. If audit persistence is deferred for a specific event, the implementation notes must justify it and ensure no sensitive metadata is emitted.

Observability eligibility is applicable.

Required observability:

- Structured request logs with Fastify request IDs.
- Safe reason codes for deep-link creation and consumption outcomes.
- No raw token values in logs.
- No new metrics backend in Slice 5.

## Testing Strategy

Required tests:

- Deep-link service unit tests for token hashing, expiry, single-use behavior, wrong-user rejection, and safe errors.
- Redis adapter tests with an in-memory fake or isolated adapter contract tests.
- API route tests for authenticated catalog/detail access, unauthenticated rejection, RBAC rejection, deep-link consumption success, expired token rejection, consumed token rejection, wrong-user rejection, and safe response masking.
- MCP route tests proving `start_connector_connection` and `manage_connector_permissions` return real deep links when the link provider is wired.
- Web tests for unauthenticated state, authenticated connector catalog rendering, connector detail rendering, connect page deep-link validation states, and permissions page tool rendering.

Final verification:

```bash
set -a; . ./.env.example; set +a; pnpm verify
set -a; . ./.env.example; set +a; pnpm build
```

## Risks And Follow-Ups

- Full Keycloak callback persistence is still deferred from Slice 3. Local dev-auth remains the primary local test path.
- Real provider OAuth start/callback, token vault, connection records, and permission persistence are Slice 6 work.
- Admin registry mutation screens remain out of scope.
- If Redis is unavailable, deep-link creation and consumption should fail closed with safe errors.

## Open Question For Implementation Planning

The implementation plan should keep Slice 5 as one deliverable only if tasks remain reviewable. If it becomes too large, split it into:

1. Deep-link domain/API/MCP link integration.
2. Connector catalog API and web portal pages.
3. Connect/permissions page states and final verification.
