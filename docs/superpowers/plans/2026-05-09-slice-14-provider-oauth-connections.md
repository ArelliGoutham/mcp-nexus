# Slice 14 Provider OAuth Connections Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. All workers must also follow `docs/engineering/agent-development-process.md`, including TDD, spec compliance review, audit compliance review, observability compliance review, code-quality review, and final verification.

**Goal:** Implement the generic external provider OAuth connection flow required before live Swiggy MCP validation can be executed through Pine Connect.

**Architecture:** Keep Pine Connect as the OAuth orchestration and token-vault gateway. Connector endpoints already carry `authType: oauth2` and `authConfigRef`; this slice adds an environment-driven provider OAuth config resolver, Redis-backed single-use provider OAuth state, a provider token-exchange adapter, connection completion that stores provider tokens in the vault, and browser routes for OAuth start/callback. The user portal should continue using local completion for local no-auth connectors and use provider OAuth for `oauth2` connectors.

**Tech Stack:** TypeScript, Fastify, Next.js, Redis, Kysely-backed connection/vault services, Zod, Vitest, node:test smoke scripts, existing audit/log masking conventions.

---

## Baseline Evidence

Start from `main` at or after:

```text
1ea8cfc test: add swiggy live validation preflight
```

Baseline checks before implementation:

```bash
git status --short
node --test scripts/smoke/*.test.mjs
pnpm --filter @pine-connect/api test -- src/__tests__/connector-connection-route.test.ts
pnpm --filter @pine-connect/connections test
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/web test
git diff --check
```

Expected baseline:

- Worktree has no unrelated user changes.
- Existing smoke, API, connections, config, and web tests pass.
- Whitespace check exits `0`.

## Product Boundary

This slice enables external provider OAuth completion for registered `oauth2` MCP endpoints. It does not:

- Commit real Swiggy credentials.
- Add admin UI for managing provider OAuth configs.
- Execute live Swiggy validation.
- Implement token refresh jobs.
- Implement provider token revocation calls.
- Add production KMS; it uses the existing vault abstraction and keeps KMS mode gated by current config.
- Change runtime routing policy semantics.

Live Swiggy remains unchecked until the approved target environment uses this flow and stores sanitized evidence.

## Files

- Modify: `packages/config/src/config-schema.ts`
- Modify: `packages/config/src/__tests__/config-schema.test.ts`
- Modify: `packages/connections/src/connection-service.ts`
- Modify: `packages/connections/src/__tests__/connection-service.test.ts`
- Create: `apps/api/src/provider-oauth/provider-oauth-config.ts`
- Create: `apps/api/src/provider-oauth/provider-oauth-state-store.ts`
- Create: `apps/api/src/provider-oauth/redis-provider-oauth-state-store.ts`
- Create: `apps/api/src/provider-oauth/provider-oauth-client.ts`
- Create: `apps/api/src/provider-oauth/provider-oauth-service.ts`
- Create: `apps/api/src/provider-oauth/provider-oauth-route.ts`
- Create: `apps/api/src/__tests__/provider-oauth-route.test.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/app.ts`
- Modify: `apps/api/src/connections/connector-connection-route.ts`
- Modify: `apps/api/src/__tests__/connector-connection-route.test.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`
- Modify: `apps/web/src/lib/connector-api-client.ts`
- Modify: `apps/web/src/components/connector-action-view.tsx`
- Modify: `apps/web/src/components/__tests__/connector-action-view.test.tsx`
- Modify: `scripts/smoke/swiggy-live-validation-report.mjs`
- Modify: `scripts/smoke/swiggy-live-validation-report.test.mjs`
- Modify: `apps/docs/docs/validation/slice-11b-runbook.md`
- Modify: `apps/docs/docs/validation/demo-readiness.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`
- Modify: this plan file

## Task 1: Provider OAuth Runtime Config

**Files:**

- Modify: `packages/config/src/config-schema.ts`
- Modify: `packages/config/src/__tests__/config-schema.test.ts`

- [x] **Step 1: Write failing config tests**

Add tests to `packages/config/src/__tests__/config-schema.test.ts`:

```ts
it('parses provider OAuth configs from JSON without exposing secret values', () => {
  const config = parsePineConfig({
    ...validEnv,
    PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
      'provider-auth-config:swiggy': {
        clientId: 'swiggy-client-id',
        clientSecret: 'swiggy-client-secret',
        authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
        tokenUrl: 'https://auth.swiggy.example/oauth/token',
        scopes: ['products.read'],
      },
    }),
  });

  expect(config.providerOAuth.configs['provider-auth-config:swiggy']).toMatchObject({
    clientId: 'swiggy-client-id',
    authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
    tokenUrl: 'https://auth.swiggy.example/oauth/token',
    scopes: ['products.read'],
  });
  expect(config.providerOAuth.configs['provider-auth-config:swiggy']?.clientSecret).toBe(
    'swiggy-client-secret',
  );
});

it('rejects provider OAuth config URLs with embedded credentials or non-http protocols', () => {
  expect(() =>
    parsePineConfig({
      ...validEnv,
      PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
        'provider-auth-config:swiggy': {
          clientId: 'swiggy-client-id',
          clientSecret: 'swiggy-client-secret',
          authorizationUrl: 'https://user:pass@auth.swiggy.example/oauth/authorize',
          tokenUrl: 'postgres://db.internal/token',
          scopes: ['products.read'],
        },
      }),
    }),
  ).toThrow(/PROVIDER_OAUTH_CONFIGS_JSON/u);
});

it('requires https provider OAuth URLs outside local', () => {
  expect(() =>
    parsePineConfig({
      ...validEnv,
      PINE_ENV: 'uat',
      AUTH_MODE: 'keycloak',
      TOKEN_ENCRYPTION_MODE: 'kms',
      SESSION_COOKIE_SECURE: 'true',
      APP_BASE_URL: 'https://app.uat.pineconnect.example',
      API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
      PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
        'provider-auth-config:swiggy': {
          clientId: 'swiggy-client-id',
          clientSecret: 'swiggy-client-secret',
          authorizationUrl: 'http://auth.swiggy.example/oauth/authorize',
          tokenUrl: 'http://auth.swiggy.example/oauth/token',
          scopes: ['products.read'],
        },
      }),
    }),
  ).toThrow(/PROVIDER_OAUTH_CONFIGS_JSON/u);
});
```

- [x] **Step 2: Run failing config tests**

```bash
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
```

Expected: fail because `PROVIDER_OAUTH_CONFIGS_JSON` is not parsed.

- [x] **Step 3: Implement provider OAuth config parsing**

In `packages/config/src/config-schema.ts`:

- Add `PROVIDER_OAUTH_CONFIGS_JSON` with default `'{}'`.
- Parse into `config.providerOAuth.configs`.
- Validate keys with the same `provider-auth-config:` / `mcp-auth-config:` pattern used by registry.
- Validate `clientId`, `clientSecret`, `authorizationUrl`, `tokenUrl`, and `scopes`.
- Reject URL credentials, query-string secrets, non-http protocols, and non-HTTPS outside `PINE_ENV=local`.
- Do not include raw config JSON in thrown messages.

Expected public types:

```ts
export interface ProviderOAuthRuntimeConfig {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly authorizationUrl: string;
  readonly tokenUrl: string;
  readonly scopes: readonly string[];
}
```

Add to `PineConfig`:

```ts
readonly providerOAuth: {
  readonly configs: Readonly<Record<string, ProviderOAuthRuntimeConfig>>;
};
```

- [x] **Step 4: Verify config tests**

```bash
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
```

Expected: pass.

## Task 2: Provider OAuth Domain Service And State

**Files:**

- Create: `apps/api/src/provider-oauth/provider-oauth-config.ts`
- Create: `apps/api/src/provider-oauth/provider-oauth-state-store.ts`
- Create: `apps/api/src/provider-oauth/provider-oauth-client.ts`
- Create: `apps/api/src/provider-oauth/provider-oauth-service.ts`
- Create: `apps/api/src/__tests__/provider-oauth-route.test.ts`

- [x] **Step 1: Write failing service tests through API route harness**

Create `apps/api/src/__tests__/provider-oauth-route.test.ts` with route-level tests that use in-memory service doubles first:

```ts
it('starts provider OAuth for an oauth2 connector without exposing client secret', async () => {
  const app = await buildProviderOAuthTestApp();
  const response = await app.inject({
    method: 'POST',
    url: '/connectors/swiggy/instamart/connection/oauth/start',
    cookies: { pine_connect_session: 'signed-session-cookie-value' },
  });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ expiresAt: expect.any(String) });
  const authorizationUrl = new URL(response.json().authorizationUrl);
  expect(authorizationUrl.origin).toBe('https://auth.swiggy.example');
  expect(authorizationUrl.searchParams.get('client_id')).toBe('swiggy-client-id');
  expect(authorizationUrl.searchParams.get('code_challenge_method')).toBe('S256');
  expect(response.body).not.toMatch(/client-secret|refresh-token|access-token|cookie/iu);
});

it('blocks provider OAuth start for no-auth local endpoints', async () => {
  const app = await buildProviderOAuthTestApp({ authType: 'none', authConfigRef: null });
  const response = await app.inject({
    method: 'POST',
    url: '/connectors/local_test/echo/connection/oauth/start',
    cookies: { pine_connect_session: 'signed-session-cookie-value' },
  });

  expect(response.statusCode).toBe(400);
  expect(response.json()).toMatchObject({
    error: 'provider_oauth_unavailable',
  });
});
```

Add callback tests:

```ts
it('completes provider OAuth callback, stores tokens, and redirects without code or state', async () => {
  const harness = createProviderOAuthHarness();
  const start = await harness.app.inject({
    method: 'POST',
    url: '/connectors/swiggy/instamart/connection/oauth/start',
    cookies: { pine_connect_session: 'signed-session-cookie-value' },
  });
  const state = new URL(start.json().authorizationUrl).searchParams.get('state');

  const callback = await harness.app.inject({
    method: 'GET',
    url: `/provider-oauth/callback?code=provider-auth-code&state=${state}`,
  });

  expect(callback.statusCode).toBe(302);
  expect(callback.headers.location).toBe(
    'http://localhost:3000/connectors/swiggy/instamart?connection=active',
  );
  expect(callback.headers.location).not.toMatch(/provider-auth-code|state=/u);
  expect(harness.connectionService.completeOAuthConnection).toHaveBeenCalledWith(
    expect.objectContaining({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      externalAccountRef: 'swiggy-user-ref',
      scopes: ['products.read'],
    }),
  );
  expect(harness.vaultTokenService.storeToken).toHaveBeenCalledWith(
    expect.objectContaining({ tokenType: 'access_token', rawToken: 'provider-access-token' }),
  );
  expect(harness.vaultTokenService.storeToken).toHaveBeenCalledWith(
    expect.objectContaining({ tokenType: 'refresh_token', rawToken: 'provider-refresh-token' }),
  );
});

it('rejects invalid, missing, or reused provider OAuth state without leaking callback values', async () => {
  const harness = createProviderOAuthHarness();
  const first = await harness.app.inject({
    method: 'GET',
    url: '/provider-oauth/callback?code=raw-code&state=invalid-state',
  });

  expect(first.statusCode).toBe(302);
  expect(first.headers.location).toBe(
    'http://localhost:3000/connectors?connection_error=provider_oauth_unavailable',
  );
  expect(first.headers.location).not.toMatch(/raw-code|invalid-state/u);
});
```

- [x] **Step 2: Run failing API tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/provider-oauth-route.test.ts
```

Expected: fail because provider OAuth route/module does not exist.

- [x] **Step 3: Implement provider OAuth config resolver**

Create `apps/api/src/provider-oauth/provider-oauth-config.ts`:

```ts
import type { PineConfig, ProviderOAuthRuntimeConfig } from '@pine-connect/config';

export interface ProviderOAuthConfigResolver {
  resolve(authConfigRef: string): ProviderOAuthRuntimeConfig | null;
}

export class PineConfigProviderOAuthConfigResolver implements ProviderOAuthConfigResolver {
  constructor(private readonly config: Pick<PineConfig, 'providerOAuth'>) {}

  resolve(authConfigRef: string): ProviderOAuthRuntimeConfig | null {
    return this.config.providerOAuth.configs[authConfigRef] ?? null;
  }
}
```

- [x] **Step 4: Implement OAuth state store port and Redis store**

Create `apps/api/src/provider-oauth/provider-oauth-state-store.ts` with:

```ts
export interface ProviderOAuthStateRecord {
  readonly stateHash: string;
  readonly userId: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly authConfigRef: string;
  readonly codeVerifier: string;
  readonly scopes: readonly string[];
  readonly environment: 'local' | 'dev' | 'uat' | 'prod';
  readonly createdAt: Date;
  readonly expiresAt: Date;
}

export interface ProviderOAuthStateStore {
  save(record: ProviderOAuthStateRecord, ttlSeconds: number): Promise<void>;
  consume(input: {
    readonly stateHash: string;
    readonly environment: 'local' | 'dev' | 'uat' | 'prod';
    readonly now: Date;
  }): Promise<ProviderOAuthStateRecord | null>;
}

export function hashProviderOAuthState(state: string): string;
```

Create `apps/api/src/provider-oauth/redis-provider-oauth-state-store.ts` similar to `RedisKeycloakAuthStateStore`, storing records under `provider-oauth-state:${stateHash}` with TTL and deleting on consume. Store only the hash, never the raw state.

- [x] **Step 5: Implement provider OAuth token client**

Create `apps/api/src/provider-oauth/provider-oauth-client.ts`:

```ts
export interface ProviderTokenExchangeInput {
  readonly tokenUrl: string;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly code: string;
  readonly codeVerifier: string;
  readonly redirectUri: string;
  readonly timeoutMs: number;
}

export interface ProviderTokenExchangeResult {
  readonly accessToken: string;
  readonly refreshToken: string | null;
  readonly expiresAt: Date | null;
  readonly scopes: readonly string[];
  readonly externalAccountRef: string | null;
}

export interface ProviderOAuthClient {
  exchangeCode(input: ProviderTokenExchangeInput): Promise<ProviderTokenExchangeResult>;
}
```

Implement `FetchProviderOAuthClient` using `fetch` and `application/x-www-form-urlencoded`. Parse `access_token`, optional `refresh_token`, `expires_in`, optional `scope`, optional `id_token` only as an opaque account-ref source if needed. Never log request or response bodies.

- [x] **Step 6: Implement ProviderOAuthService**

Create `apps/api/src/provider-oauth/provider-oauth-service.ts` with methods:

```ts
start(input): Promise<{ status: 'started'; authorizationUrl: string; expiresAt: Date } | { status: 'unavailable'; reason: string }>;
completeCallback(input): Promise<{ status: 'completed'; providerSlug: string; mcpServerSlug: string } | { status: 'failed'; reason: string; providerSlug?: string; mcpServerSlug?: string }>;
```

Responsibilities:

- Resolve connector and active endpoint.
- Require endpoint `authType === 'oauth2'` and non-null `authConfigRef`.
- Resolve provider OAuth config.
- Generate state and PKCE verifier/challenge.
- Store state in Redis with a TTL based on `AUTH_STATE_TTL_SECONDS`.
- Build provider authorization URL with `response_type=code`, `client_id`, `redirect_uri=${API_PUBLIC_URL}/provider-oauth/callback`, `scope`, `state`, `code_challenge`, and `code_challenge_method=S256`.
- On callback, consume state once.
- Exchange code through `ProviderOAuthClient`.
- Complete connection through `connectionService.completeOAuthConnection`.
- Store access token and optional refresh token through `vaultTokenService.storeToken`.
- Write audit events for start success/failure and callback success/failure.
- Return only safe statuses and resource slugs.

- [x] **Step 7: Verify service tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/provider-oauth-route.test.ts
```

Expected: pass.

## Task 3: Connection Service OAuth Completion

**Files:**

- Modify: `packages/connections/src/connection-service.ts`
- Modify: `packages/connections/src/__tests__/connection-service.test.ts`

- [x] **Step 1: Write failing connection service tests**

Add tests:

```ts
it('creates provider-level OAuth connections with masked audit metadata', async () => {
  const harness = createConnectionServiceHarness();

  const result = await harness.service.completeOAuthConnection({
    requestId: 'request-oauth-complete',
    environment: 'uat',
    actorUserId: userId,
    userId,
    providerId,
    providerSlug: 'swiggy',
    mcpServerId,
    mcpServerSlug: 'instamart',
    authBoundary: 'provider',
    externalAccountRef: 'swiggy-user-ref',
    scopes: ['products.read'],
  });

  expect(result.connection).toMatchObject({
    userId,
    providerId,
    mcpServerId: null,
    authBoundary: 'provider',
    status: 'active',
    scopes: ['products.read'],
  });
  expect(harness.auditEvents).toContainEqual(
    expect.objectContaining({
      eventType: 'connection.oauth_completed',
      reason: 'provider_oauth_completed',
      metadata: {
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        authBoundary: 'provider',
        scopeCount: 1,
      },
    }),
  );
  expect(JSON.stringify(harness.auditEvents)).not.toMatch(/access-token|refresh-token|auth-code/u);
});
```

- [x] **Step 2: Run failing connection tests**

```bash
pnpm --filter @pine-connect/connections test -- src/__tests__/connection-service.test.ts
```

Expected: fail because `completeOAuthConnection` does not exist.

- [x] **Step 3: Implement `completeOAuthConnection`**

Add:

```ts
export interface CompleteOAuthConnectionInput extends ConnectionRequestContext {
  readonly userId: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly mcpServerId: string;
  readonly mcpServerSlug: string;
  readonly authBoundary: ConnectionAuthBoundary;
  readonly externalAccountRef: string | null;
  readonly scopes: readonly string[];
}
```

Add operation name `'complete_oauth_connection'`.

Implementation mirrors local completion persistence, but audit event is:

```ts
eventType: 'connection.oauth_completed',
reason: 'provider_oauth_completed',
metadata: {
  providerSlug,
  mcpServerSlug,
  authBoundary,
  scopeCount: input.scopes.length,
}
```

- [x] **Step 4: Verify connection tests**

```bash
pnpm --filter @pine-connect/connections test -- src/__tests__/connection-service.test.ts
```

Expected: pass.

## Task 4: API Routes And Service Factory Wiring

**Files:**

- Create: `apps/api/src/provider-oauth/provider-oauth-route.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/app.ts`
- Modify: `apps/api/src/connections/connector-connection-route.ts`
- Modify: `apps/api/src/__tests__/connector-connection-route.test.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`

- [x] **Step 1: Add provider OAuth service to API service bundle**

Extend `ApiServiceBundle` with:

```ts
readonly providerOAuthService: ApiProviderOAuthService;
```

Add legacy test fallback `createUnsupportedProviderOAuthService()`.

Factory wiring:

- `PineConfigProviderOAuthConfigResolver(config)`
- `RedisProviderOAuthStateStore(redis)`
- `FetchProviderOAuthClient`
- `ProviderOAuthService`

- [x] **Step 2: Register routes**

In `apps/api/src/app.ts`, register `registerProviderOAuthRoute(app, config, services)`.

Routes:

```text
POST /connectors/:providerSlug/:mcpServerSlug/connection/oauth/start
GET  /provider-oauth/callback
```

OpenAPI tags: `Connectors` for start, `Provider OAuth` for callback.

- [x] **Step 3: Update local completion safety**

Keep `/connection/local-complete` local/dev-only and reject `oauth2` endpoints even in local dev unless the endpoint is the local no-auth fixture. This prevents accidentally treating Swiggy OAuth as locally complete.

Add test to `connector-connection-route.test.ts`:

```ts
it('does not local-complete oauth2 connectors', async () => {
  const app = await buildConnectorConnectionTestApp({
    registry: { authType: 'oauth2', authConfigRef: 'provider-auth-config:swiggy' },
  });
  const response = await app.inject({
    method: 'POST',
    url: '/connectors/swiggy/instamart/connection/local-complete',
    cookies: { pine_connect_session: 'signed-session-cookie-value' },
  });

  expect(response.statusCode).toBe(403);
  expect(response.json()).toMatchObject({ error: 'local_completion_unavailable' });
});
```

- [x] **Step 4: Update OpenAPI tests**

Add assertions in `openapi-generation.test.ts` for:

```text
/connectors/{providerSlug}/{mcpServerSlug}/connection/oauth/start
/provider-oauth/callback
```

- [x] **Step 5: Verify API route tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/provider-oauth-route.test.ts src/__tests__/connector-connection-route.test.ts src/__tests__/openapi-generation.test.ts
```

Expected: pass.

## Task 5: User Portal OAuth Start Flow

**Files:**

- Modify: `apps/web/src/lib/connector-api-client.ts`
- Modify: `apps/web/src/components/connector-action-view.tsx`
- Modify: `apps/web/src/components/__tests__/connector-action-view.test.tsx`

- [x] **Step 1: Write failing web tests**

Add tests:

```tsx
it('starts provider OAuth after a valid oauth2 connect deep link without rendering secrets', async () => {
  const assign = vi.fn();
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { assign },
  });

  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          valid: true,
          action: 'connect_connector',
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          message: 'ok',
        }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          connector: {
            providerSlug: 'swiggy',
            providerDisplayName: 'Swiggy',
            mcpServerSlug: 'instamart',
            mcpServerDisplayName: 'Instamart',
            description: null,
            categorySlug: 'quick_commerce',
            authBoundary: 'provider',
            authType: 'oauth2',
            transport: 'streamable_http',
          },
          tools: [],
        }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          authorizationUrl: 'https://auth.swiggy.example/oauth/authorize?state=opaque-state',
          expiresAt: '2026-05-09T12:00:00.000Z',
          client_secret: 'raw-secret',
        }),
    });

  vi.stubGlobal('fetch', fetchMock);
  render(
    <ConnectorActionView
      action="connect_connector"
      providerSlug="swiggy"
      mcpServerSlug="instamart"
      sessionToken="opaque-token"
    />,
  );

  await waitFor(() =>
    expect(assign).toHaveBeenCalledWith(
      'https://auth.swiggy.example/oauth/authorize?state=opaque-state',
    ),
  );
  expect(document.body.textContent).not.toContain('raw-secret');
  expect(document.body.textContent).not.toContain('opaque-state');
});
```

- [x] **Step 2: Run failing web tests**

```bash
pnpm --filter @pine-connect/web test -- src/components/__tests__/connector-action-view.test.tsx
```

Expected: fail because the UI always calls local completion.

- [x] **Step 3: Add client API function**

In `connector-api-client.ts` add:

```ts
export interface StartConnectorOAuthResponse {
  readonly authorizationUrl: string;
  readonly expiresAt: string;
}

export async function startConnectorOAuth(
  providerSlug: string,
  mcpServerSlug: string,
): Promise<StartConnectorOAuthResponse>;
```

Sanitize response to only `authorizationUrl` and `expiresAt`.

- [x] **Step 4: Update `ConnectorActionView`**

For `connect_connector`:

1. Consume deep link when present.
2. Fetch connector details.
3. If `connector.authType === 'none'`, call `completeLocalConnection`.
4. If `connector.authType === 'oauth2'`, call `startConnectorOAuth` and then `window.location.assign(authorizationUrl)`.
5. Do not render authorization URLs, state, code, token, or secret values.

- [x] **Step 5: Verify web tests**

```bash
pnpm --filter @pine-connect/web test -- src/components/__tests__/connector-action-view.test.tsx
```

Expected: pass.

## Task 6: Smoke, Preflight, And Documentation Updates

**Files:**

- Modify: `scripts/smoke/swiggy-live-validation-report.mjs`
- Modify: `scripts/smoke/swiggy-live-validation-report.test.mjs`
- Modify: `apps/docs/docs/validation/slice-11b-runbook.md`
- Modify: `apps/docs/docs/validation/demo-readiness.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`

- [x] **Step 1: Update Swiggy preflight for provider OAuth configs**

The preflight should also check that `PROVIDER_OAUTH_CONFIGS_JSON` contains the configured `SWIGGY_AUTH_CONFIG_REF`, defaulting to `provider-auth-config:swiggy`, and that the config has:

- `clientId`
- `clientSecret`
- `authorizationUrl`
- `tokenUrl`
- selected scopes including the approved tool's required scope when provided by operator

Add tests that ready preflight fails when provider OAuth config is absent.

- [x] **Step 2: Update docs**

Runbook additions:

- Configure `PROVIDER_OAUTH_CONFIGS_JSON` through the secret manager or local `.env`; do not commit it.
- Callback URL is `${API_PUBLIC_URL}/provider-oauth/callback`.
- The browser flow is: Pine Connect connector page -> provider challenge URL -> `/provider-oauth/callback` -> Pine Connect connector detail.
- Evidence must not include provider authorization URL query values.

- [x] **Step 3: Update tracker and roadmap**

Add Slice 14 after Slice 13:

```markdown
### Slice 14: Provider OAuth Connections

Goal: Complete external provider OAuth connection start and callback persistence for registered oauth2 MCP endpoints.
```

Keep live Swiggy execution unchecked.

- [x] **Step 4: Verify docs and smoke tests**

```bash
node --test scripts/smoke/*.test.mjs
pnpm --filter @pine-connect/docs typecheck
```

Expected: pass.

## Task 7: Final Verification And Reviews

**Files:**

- All changed files from Tasks 1-6.

- [x] **Step 1: Run focused tests**

```bash
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/connections test -- src/__tests__/connection-service.test.ts
pnpm --filter @pine-connect/api test -- src/__tests__/provider-oauth-route.test.ts src/__tests__/connector-connection-route.test.ts src/__tests__/openapi-generation.test.ts
pnpm --filter @pine-connect/web test -- src/components/__tests__/connector-action-view.test.tsx
node --test scripts/smoke/*.test.mjs
```

Expected: pass.

- [x] **Step 2: Run broader checks**

```bash
pnpm --filter './packages/**' --workspace-concurrency=1 --if-present build
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/docs typecheck
set -a; . ./.env.example; set +a; pnpm build:docs
git diff --check
```

Expected: pass. A known non-blocking Docusaurus `SchemaTabs` warning may appear during production docs build; the command must still exit `0`.

- [x] **Step 3: Spec compliance review**

Required result:

```text
Spec compliance: passed. Provider OAuth start/callback persists encrypted provider tokens and enables live Swiggy validation readiness without committing or executing real Swiggy credentials.
```

- [x] **Step 4: Audit and observability compliance review**

This slice is audit and observability eligible because it changes provider OAuth, token creation, user connections, callback error handling, and external provider calls.

Required result:

```text
Audit eligibility: applicable.
Audit compliance: passed. Start, callback success, callback denial, connection completion, and vault token storage/revocation emit masked events with request IDs, actors when available, environment, target identifiers, decisions, and safe reasons.
Observability eligibility: applicable.
Observability compliance: passed. Provider token exchange uses bounded timeout, safe errors, structured request IDs, and no token/code/state/client secret logging.
```

- [x] **Step 5: Code quality review**

Check:

- Routes only parse inputs and call provider OAuth service.
- Provider OAuth service owns orchestration.
- Token exchange is behind a replaceable adapter.
- State storage is behind a replaceable port.
- No raw tokens, authorization codes, state, cookies, client secrets, ciphertext, or provider response bodies are returned to browser JavaScript, MCP clients, logs, or audit metadata.
- Web UI never renders challenge URLs or state tokens.

Result:

```text
Code quality: passed. Routes stay thin, provider OAuth orchestration is isolated behind service/adapter/state-store ports, and browser/API surfaces avoid exposing provider OAuth secrets or transient credentials.
```

- [x] **Step 6: Commit**

```bash
git add packages/config/src/config-schema.ts \
  packages/config/src/__tests__/config-schema.test.ts \
  packages/connections/src/connection-service.ts \
  packages/connections/src/__tests__/connection-service.test.ts \
  apps/api/src/provider-oauth \
  apps/api/src/__tests__/provider-oauth-route.test.ts \
  apps/api/src/runtime/api-service-factory.ts \
  apps/api/src/app.ts \
  apps/api/src/connections/connector-connection-route.ts \
  apps/api/src/__tests__/connector-connection-route.test.ts \
  apps/api/src/__tests__/openapi-generation.test.ts \
  apps/web/src/lib/connector-api-client.ts \
  apps/web/src/components/connector-action-view.tsx \
  apps/web/src/components/__tests__/connector-action-view.test.tsx \
  scripts/smoke/swiggy-live-validation-report.mjs \
  scripts/smoke/swiggy-live-validation-report.test.mjs \
  apps/docs/docs/validation/slice-11b-runbook.md \
  apps/docs/docs/validation/demo-readiness.md \
  docs/product/2026-05-05-pine-connect-phase-tracker.md \
  docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md \
  docs/superpowers/plans/2026-05-09-slice-14-provider-oauth-connections.md
git commit -m "feat: add provider oauth connection flow"
```
