# Slice 6 Remote MCP OAuth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Pine Connect registrable by ChatGPT-style remote MCP clients by adding MCP OAuth discovery, dynamic client registration, PKCE authorization code exchange, and bearer access-token validation for `/mcp`.

**Architecture:** Keep Pine Connect as a modular monolith. Put OAuth protocol rules, access-token signing, PKCE validation, and port interfaces in `packages/auth`; put PostgreSQL persistence adapters in `packages/db`; put HTTP metadata, registration, authorize, token, and MCP challenge behavior in `apps/api`. This slice is for Pine Connect MCP client authorization only; external provider OAuth, token vault, durable provider connections, and tool permission persistence remain later slices.

**Tech Stack:** TypeScript, Fastify, Zod, jose, PostgreSQL/Kysely, Vitest, official MCP SDK, Keycloak-compatible local auth boundary.

---

## Required Repo Standards

Every implementation agent must read and follow:

- `docs/engineering/agent-development-process.md`
- `docs/engineering/module-boundaries.md`
- `docs/product/2026-05-05-pine-connect-product.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/superpowers/specs/2026-05-06-phase-1-mcp-gateway-architecture-design.md`

The process file is mandatory repo policy. Before any subagent or inline worker starts a task, it must explicitly confirm it has read `docs/engineering/agent-development-process.md` and must follow its workflow for TDD, spec compliance, audit compliance, observability compliance, code quality review, verification, commit hygiene, and completion reporting.

Each task completion report must include:

```text
Audit eligibility: applicable/not applicable
Audit compliance: passed/not applicable
Observability eligibility: applicable/not applicable
Observability compliance: passed/not applicable
```

## Scope Boundary

Build in this slice:

- OAuth Protected Resource Metadata for the Pine Connect MCP resource.
- OAuth Authorization Server Metadata for Pine Connect's built-in auth server surface.
- JWKS metadata for access-token verification by compatible clients and diagnostics.
- Dynamic Client Registration for public MCP clients.
- Authorization-code flow with PKCE S256.
- Local dev-auth compatible authorization for a presentable tunnel demo.
- Short-lived Pine Connect MCP access tokens bound to `MCP_PUBLIC_URL` as audience/resource.
- `/mcp` bearer-token validation for real MCP access tokens.
- Standards-aligned 401 `WWW-Authenticate` challenge that points clients to protected-resource metadata.
- Audit events for client registration, authorization-code issue/deny, token issue/deny, and MCP token validation deny.
- Local docs for ChatGPT Developer Mode / MCP Inspector style registration.

Do not build in this slice:

- External provider OAuth, provider callback handling, or provider token vault.
- Durable user-to-provider connection records.
- Durable per-tool permission grants.
- Real partner-hosted MCP tool routing.
- Refresh tokens. Access tokens are short-lived; refresh-token rotation is a later production hardening step.
- Admin UI for OAuth client management.

## Protocol Notes

Use the MCP 2025-06-18 authorization spec as the target. Relevant requirements:

- Protected HTTP MCP servers use OAuth-style bearer tokens.
- MCP servers must expose OAuth Protected Resource Metadata.
- Authorization servers must expose OAuth Authorization Server Metadata.
- MCP clients should support Dynamic Client Registration.
- Authorization and token requests must include `resource`.
- Access tokens must be sent through the `Authorization: Bearer <token>` header.
- MCP resource servers must validate token audience/resource and reject token passthrough.
- PKCE is required for authorization-code protection.

References:

- `https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization`
- `https://developers.openai.com/api/docs/mcp`
- `https://developers.openai.com/api/docs/guides/developer-mode`

## File Structure

Create:

- `packages/auth/src/mcp-oauth-schemas.ts` - OAuth request/response schemas and exported types.
- `packages/auth/src/mcp-oauth-token-codec.ts` - JOSE access-token signer/verifier for Pine Connect MCP tokens.
- `packages/auth/src/mcp-oauth-service.ts` - Dynamic client registration, authorization-code issue, token exchange, and access-token verification.
- `packages/auth/src/__tests__/mcp-oauth-service.test.ts` - pure service tests.
- `packages/auth/src/__tests__/mcp-oauth-token-codec.test.ts` - access-token codec tests.
- `packages/db/src/migrations/0005_create_mcp_oauth.ts` - OAuth clients and authorization-code persistence.
- `packages/db/src/auth/kysely-mcp-oauth-repository.ts` - PostgreSQL adapter for OAuth client/code store ports.
- `packages/db/src/__tests__/mcp-oauth-migration-provider.test.ts` - migration ordering test.
- `packages/db/src/__tests__/mcp-oauth-repository.test.ts` - repository contract tests.
- `apps/api/src/oauth/mcp-oauth-route.ts` - metadata, register, authorize, and token routes.
- `apps/api/src/oauth/mcp-authenticate-challenge.ts` - `WWW-Authenticate` challenge helper.
- `apps/api/src/mcp/mcp-tool-security.ts` - shared MCP OAuth security-scheme metadata for tool registration.
- `apps/api/src/__tests__/mcp-oauth-route.test.ts` - route tests.
- `apps/api/src/__tests__/mcp-oauth-integration.test.ts` - authorize/token-to-`/mcp` integration tests.

Modify:

- `.env.example` - add MCP OAuth TTL config.
- `packages/config/src/config-schema.ts` - parse OAuth TTL config.
- `packages/config/src/__tests__/config-schema.test.ts` - config tests.
- `packages/auth/src/auth-ports.ts` - add OAuth repository port types.
- `packages/auth/src/index.ts` - export MCP OAuth public APIs.
- `packages/db/src/database.ts` - add OAuth table types.
- `packages/db/src/migrator.ts` if migration discovery requires no changes, update tests only.
- `packages/db/src/index.ts` - export `KyselyMcpOAuthRepository`.
- `apps/api/src/app.ts` - register OAuth routes and require OAuth service in bundle.
- `apps/api/src/runtime/api-service-factory.ts` - instantiate OAuth repository/service.
- `apps/api/src/mcp/mcp-auth.ts` - validate real MCP access tokens before local session bridge.
- `apps/api/src/mcp/mcp-server-factory.ts` - add OAuth security-scheme metadata to registered management tools.
- `apps/api/src/routes/mcp-route.ts` - return standards-aligned 401 challenge.
- `docs/development/mcp-local-testing.md` - add OAuth registration smoke.
- `docs/development/local-runtime.md` - document local tunnel OAuth config.
- `docs/product/2026-05-05-pine-connect-phase-tracker.md` - track this new interstitial slice.

## Task 0: Fresh Worktree Verification Fix

**Files:**

- Modify: `packages/deep-links/package.json`

- [x] **Step 1: Reproduce fresh worktree failure**

Run:

```bash
pnpm verify
```

Expected before fix: `@pine-connect/deep-links` tests fail in a fresh worktree because `@pine-connect/registry` package exports point at `dist`, and `dist` has not been built.

- [x] **Step 2: Build registry before deep-link tests**

Set `packages/deep-links/package.json` script:

```json
"test": "pnpm --filter @pine-connect/registry build && vitest run"
```

- [x] **Step 3: Verify focused and full checks**

Run:

```bash
pnpm --filter @pine-connect/deep-links test
pnpm verify
```

Expected: both pass in a fresh worktree.

- [x] **Step 4: Commit**

```bash
git add packages/deep-links/package.json
git commit -m "test: build registry before deep-link tests"
```

Completed commit: `54ea047`.

## Task 1: Config And OAuth Domain Types

**Files:**

- Modify: `.env.example`
- Modify: `packages/config/src/config-schema.ts`
- Test: `packages/config/src/__tests__/config-schema.test.ts`
- Create: `packages/auth/src/mcp-oauth-schemas.ts`
- Test: `packages/auth/src/__tests__/mcp-oauth-schemas.test.ts`
- Modify: `packages/auth/src/index.ts`

- [x] **Step 1: Write failing config tests**

Add tests to `packages/config/src/__tests__/config-schema.test.ts`:

```ts
it('loads MCP OAuth TTL settings', () => {
  const config = loadConfigFromEnv({
    ...validEnv,
    MCP_OAUTH_AUTH_CODE_TTL_SECONDS: '180',
    MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS: '900',
  });

  expect(config.mcpOAuth.authCodeTtlSeconds).toBe(180);
  expect(config.mcpOAuth.accessTokenTtlSeconds).toBe(900);
});

it('rejects MCP OAuth access-token TTL values below 60 seconds', () => {
  expect(() =>
    loadConfigFromEnv({
      ...validEnv,
      MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS: '59',
    }),
  ).toThrow(/MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS/);
});
```

- [x] **Step 2: Run config test red**

Run:

```bash
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
```

Expected: fail because `config.mcpOAuth` does not exist.

- [x] **Step 3: Implement config parsing**

Add raw config keys:

```ts
MCP_OAUTH_AUTH_CODE_TTL_SECONDS: ttlSecondsSchema.default(300),
MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS: ttlSecondsSchema.default(3600),
```

Add to `PineConfig`:

```ts
readonly mcpOAuth: {
  readonly authCodeTtlSeconds: number;
  readonly accessTokenTtlSeconds: number;
};
```

Return from `loadConfigFromEnv`:

```ts
mcpOAuth: {
  authCodeTtlSeconds: parsed.MCP_OAUTH_AUTH_CODE_TTL_SECONDS,
  accessTokenTtlSeconds: parsed.MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS,
},
```

Add to `.env.example`:

```dotenv
MCP_OAUTH_AUTH_CODE_TTL_SECONDS=300
MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS=3600
```

- [x] **Step 4: Add OAuth schema tests**

Create `packages/auth/src/__tests__/mcp-oauth-schemas.test.ts` with tests for:

```ts
import { describe, expect, it } from 'vitest';
import {
  authorizationRequestSchema,
  clientRegistrationRequestSchema,
  tokenRequestSchema,
} from '../mcp-oauth-schemas.js';

describe('MCP OAuth schemas', () => {
  it('accepts a PKCE authorization-code request with resource binding', () => {
    const parsed = authorizationRequestSchema.parse({
      response_type: 'code',
      client_id: 'pc_client_test',
      redirect_uri: 'https://chat.openai.com/aip/plugin',
      code_challenge: 'a'.repeat(43),
      code_challenge_method: 'S256',
      resource: 'https://demo.pineconnect.example/mcp',
      scope: 'mcp:tools',
      state: 'state-value',
    });

    expect(parsed.resource).toBe('https://demo.pineconnect.example/mcp');
  });

  it('rejects authorization requests without PKCE S256', () => {
    expect(() =>
      authorizationRequestSchema.parse({
        response_type: 'code',
        client_id: 'pc_client_test',
        redirect_uri: 'https://chat.openai.com/aip/plugin',
        code_challenge: 'a'.repeat(43),
        code_challenge_method: 'plain',
        resource: 'https://demo.pineconnect.example/mcp',
      }),
    ).toThrow();
  });

  it('accepts dynamic public client registration', () => {
    const parsed = clientRegistrationRequestSchema.parse({
      client_name: 'ChatGPT Developer Mode',
      redirect_uris: ['https://chat.openai.com/aip/plugin'],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: 'mcp:tools',
    });

    expect(parsed.token_endpoint_auth_method).toBe('none');
  });

  it('accepts authorization-code token exchange with resource and verifier', () => {
    const parsed = tokenRequestSchema.parse({
      grant_type: 'authorization_code',
      code: 'opaque-code',
      client_id: 'pc_client_test',
      redirect_uri: 'https://chat.openai.com/aip/plugin',
      code_verifier: 'v'.repeat(64),
      resource: 'https://demo.pineconnect.example/mcp',
    });

    expect(parsed.grant_type).toBe('authorization_code');
  });
});
```

- [x] **Step 5: Implement OAuth schemas**

Create `packages/auth/src/mcp-oauth-schemas.ts` with:

```ts
import { z } from 'zod';

const httpsOrLocalhostRedirectSchema = z.string().url().refine((value) => {
  const url = new URL(value);
  return url.protocol === 'https:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}, { message: 'Redirect URI must be HTTPS or localhost.' });

const absoluteResourceUriSchema = z.string().url().refine((value) => {
  const url = new URL(value);
  return url.hash.length === 0 && (url.protocol === 'https:' || url.protocol === 'http:');
}, { message: 'Resource must be an absolute URI without a fragment.' });

const pkceVerifierSchema = z.string().min(43).max(128).regex(/^[A-Za-z0-9._~-]+$/u);
const pkceChallengeSchema = z.string().min(43).max(128).regex(/^[A-Za-z0-9_-]+$/u);

export const clientRegistrationRequestSchema = z.object({
  client_name: z.string().trim().min(1).max(200).default('MCP client'),
  redirect_uris: z.array(httpsOrLocalhostRedirectSchema).min(1).max(20),
  grant_types: z.array(z.literal('authorization_code')).default(['authorization_code']),
  response_types: z.array(z.literal('code')).default(['code']),
  token_endpoint_auth_method: z.literal('none').default('none'),
  scope: z.string().trim().min(1).max(500).default('mcp:tools'),
});

export const authorizationRequestSchema = z.object({
  response_type: z.literal('code'),
  client_id: z.string().trim().min(1).max(200),
  redirect_uri: httpsOrLocalhostRedirectSchema,
  code_challenge: pkceChallengeSchema,
  code_challenge_method: z.literal('S256'),
  resource: absoluteResourceUriSchema,
  scope: z.string().trim().min(1).max(500).default('mcp:tools'),
  state: z.string().trim().min(1).max(500).optional(),
});

export const tokenRequestSchema = z.object({
  grant_type: z.literal('authorization_code'),
  code: z.string().trim().min(32).max(512),
  client_id: z.string().trim().min(1).max(200),
  redirect_uri: httpsOrLocalhostRedirectSchema,
  code_verifier: pkceVerifierSchema,
  resource: absoluteResourceUriSchema,
});

export type ClientRegistrationRequest = z.infer<typeof clientRegistrationRequestSchema>;
export type AuthorizationRequest = z.infer<typeof authorizationRequestSchema>;
export type TokenRequest = z.infer<typeof tokenRequestSchema>;
```

- [x] **Step 6: Export schemas and verify**

Export from `packages/auth/src/index.ts`.

Run:

```bash
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/auth test -- src/__tests__/mcp-oauth-schemas.test.ts
pnpm --filter @pine-connect/auth typecheck
pnpm --filter @pine-connect/auth lint
```

- [x] **Step 7: Commit**

```bash
git add .env.example packages/config/src/config-schema.ts packages/config/src/__tests__/config-schema.test.ts packages/auth/src/mcp-oauth-schemas.ts packages/auth/src/__tests__/mcp-oauth-schemas.test.ts packages/auth/src/index.ts
git commit -m "feat: add MCP OAuth config and schemas"
```

## Task 2: OAuth Access Token Codec And Service

**Files:**

- Create: `packages/auth/src/mcp-oauth-token-codec.ts`
- Create: `packages/auth/src/mcp-oauth-service.ts`
- Test: `packages/auth/src/__tests__/mcp-oauth-token-codec.test.ts`
- Test: `packages/auth/src/__tests__/mcp-oauth-service.test.ts`
- Modify: `packages/auth/src/auth-ports.ts`
- Modify: `packages/auth/src/index.ts`

- [x] **Step 1: Write failing token codec tests**

Create tests that prove:

- Signed tokens include `aud` equal to `MCP_PUBLIC_URL`.
- Verification rejects wrong audience.
- Verification rejects expired tokens.
- Verified result returns `userId`, `clientId`, `roles`, and `scope`.

Use `JoseMcpAccessTokenCodec` with `secret='local-development-session-secret-change-me-0001'`.

- [x] **Step 2: Implement token codec**

Create `JoseMcpAccessTokenCodec` using `jose` HS256 in this slice. Keep the public interface named around MCP access tokens so a later RS256/KMS/JWKS implementation can replace the signing internals without changing API route code:

```ts
export interface SignMcpAccessTokenInput {
  readonly issuer: string;
  readonly audience: string;
  readonly userId: string;
  readonly clientId: string;
  readonly roles: readonly PineRole[];
  readonly scope: readonly string[];
  readonly expiresAt: Date;
}

export interface VerifiedMcpAccessToken {
  readonly userId: string;
  readonly clientId: string;
  readonly roles: readonly PineRole[];
  readonly scope: readonly string[];
  readonly expiresAt: Date;
}
```

Require `audience` verification and parse claims with Zod.

- [x] **Step 3: Write failing OAuth service tests**

Test pure service behavior with in-memory stores:

- registers a public client and returns `client_id`.
- rejects authorization for unregistered redirect URI.
- creates an authorization code for an authenticated user.
- exchanges a code once with correct PKCE verifier and resource.
- rejects code reuse.
- rejects token exchange when `resource` differs from the code-bound resource.

- [x] **Step 4: Extend auth ports**

In `packages/auth/src/auth-ports.ts`, add:

```ts
export interface RegisteredMcpOAuthClient {
  readonly clientId: string;
  readonly clientName: string;
  readonly redirectUris: readonly string[];
  readonly scope: readonly string[];
  readonly createdAt: Date;
}

export interface CreateMcpAuthorizationCodeInput {
  readonly codeHash: string;
  readonly clientId: string;
  readonly userId: string;
  readonly redirectUri: string;
  readonly resource: string;
  readonly scopes: readonly string[];
  readonly codeChallenge: string;
  readonly expiresAt: Date;
  readonly createdAt: Date;
}

export interface StoredMcpAuthorizationCode extends CreateMcpAuthorizationCodeInput {
  readonly consumedAt: Date | null;
}

export interface McpOAuthRepository {
  createClient(input: Omit<RegisteredMcpOAuthClient, 'createdAt'> & { readonly createdAt: Date }): Promise<RegisteredMcpOAuthClient>;
  findClient(clientId: string): Promise<RegisteredMcpOAuthClient | null>;
  createAuthorizationCode(input: CreateMcpAuthorizationCodeInput): Promise<void>;
  consumeAuthorizationCode(input: { readonly codeHash: string; readonly now: Date }): Promise<StoredMcpAuthorizationCode | null>;
}
```

- [x] **Step 5: Implement OAuth service**

Create `McpOAuthService` with methods:

```ts
registerClient(input: ClientRegistrationRequest): Promise<RegisteredMcpOAuthClient>;
createAuthorizationCode(input: {
  readonly request: AuthorizationRequest;
  readonly userId: string;
  readonly roles: readonly PineRole[];
}): Promise<{ readonly redirectTo: string }>;
exchangeAuthorizationCode(input: TokenRequest): Promise<{
  readonly accessToken: string;
  readonly tokenType: 'Bearer';
  readonly expiresIn: number;
  readonly scope: string;
}>;
verifyAccessToken(input: {
  readonly token: string;
  readonly audience: string;
}): Promise<VerifiedMcpAccessToken>;
```

Use S256 PKCE:

```ts
const expectedChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
```

Hash authorization codes before storing:

```ts
const codeHash = `sha256:${createHash('sha256').update(code).digest('hex')}`;
```

- [x] **Step 6: Verify**

Run:

```bash
pnpm --filter @pine-connect/auth test -- src/__tests__/mcp-oauth-token-codec.test.ts src/__tests__/mcp-oauth-service.test.ts
pnpm --filter @pine-connect/auth typecheck
pnpm --filter @pine-connect/auth lint
```

- [x] **Step 7: Commit**

```bash
git add packages/auth/src
git commit -m "feat: add MCP OAuth domain service"
```

## Task 3: PostgreSQL OAuth Persistence

**Files:**

- Create: `packages/db/src/migrations/0005_create_mcp_oauth.ts`
- Modify: `packages/db/src/database.ts`
- Create: `packages/db/src/auth/kysely-mcp-oauth-repository.ts`
- Test: `packages/db/src/__tests__/mcp-oauth-repository.test.ts`
- Test: `packages/db/src/__tests__/mcp-oauth-migration-provider.test.ts`
- Modify: `packages/db/src/index.ts`

- [x] **Step 1: Write migration and repository tests**

Add tests proving:

- migration provider includes `0005_create_mcp_oauth` after `0004_create_auth_foundation`.
- repository can create/find a client.
- repository consumes an auth code once.
- expired or consumed codes are not returned.
- raw code is never persisted; only `code_hash` exists.

- [x] **Step 2: Implement migration**

Create tables:

```sql
create table if not exists mcp_oauth_clients (
  client_id text primary key,
  client_name text not null,
  redirect_uris jsonb not null check (jsonb_typeof(redirect_uris) = 'array'),
  scopes jsonb not null check (jsonb_typeof(scopes) = 'array'),
  created_at timestamptz not null default now()
);

create table if not exists mcp_oauth_authorization_codes (
  code_hash text primary key,
  client_id text not null references mcp_oauth_clients(client_id) on delete cascade,
  user_id uuid not null references pine_users(id) on delete cascade,
  redirect_uri text not null,
  resource text not null,
  scopes jsonb not null check (jsonb_typeof(scopes) = 'array'),
  roles jsonb not null check (jsonb_typeof(roles) = 'array'),
  code_challenge text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
```

Indexes:

```sql
create index if not exists mcp_oauth_authorization_codes_client_id_idx on mcp_oauth_authorization_codes(client_id);
create index if not exists mcp_oauth_authorization_codes_user_id_idx on mcp_oauth_authorization_codes(user_id);
create index if not exists mcp_oauth_authorization_codes_expires_at_idx on mcp_oauth_authorization_codes(expires_at);
```

- [x] **Step 3: Implement database table types**

Add Kysely table types to `packages/db/src/database.ts`:

```ts
export interface McpOAuthClientTable {
  readonly client_id: string;
  readonly client_name: string;
  readonly redirect_uris: string[];
  readonly scopes: string[];
  readonly created_at: ColumnType<Date, Date | undefined, never>;
}

export interface McpOAuthAuthorizationCodeTable {
  readonly code_hash: string;
  readonly client_id: string;
  readonly user_id: string;
  readonly redirect_uri: string;
  readonly resource: string;
  readonly scopes: string[];
  readonly roles: PineRole[];
  readonly code_challenge: string;
  readonly expires_at: Date;
  readonly consumed_at: Date | null;
  readonly created_at: ColumnType<Date, Date | undefined, never>;
}
```

- [x] **Step 4: Implement repository**

Create `KyselyMcpOAuthRepository` implementing `McpOAuthRepository`. Use a transaction or update-returning pattern for consume:

```ts
update mcp_oauth_authorization_codes
set consumed_at = now
where code_hash = input.codeHash
  and consumed_at is null
  and expires_at > input.now
returning *
```

- [x] **Step 5: Verify**

Run:

```bash
pnpm --filter @pine-connect/db test -- src/__tests__/mcp-oauth-migration-provider.test.ts src/__tests__/mcp-oauth-repository.test.ts
pnpm --filter @pine-connect/db typecheck
pnpm --filter @pine-connect/db lint
```

- [x] **Step 6: Commit**

```bash
git add packages/db/src
git commit -m "feat: persist MCP OAuth clients and codes"
```

## Task 4: API OAuth Routes And Discovery Metadata

**Files:**

- Create: `apps/api/src/oauth/mcp-oauth-route.ts`
- Create: `apps/api/src/oauth/mcp-authenticate-challenge.ts`
- Test: `apps/api/src/__tests__/mcp-oauth-route.test.ts`
- Modify: `apps/api/src/app.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`

- [x] **Step 1: Write route tests**

Add tests proving:

- `GET /.well-known/oauth-protected-resource` and `GET /.well-known/oauth-protected-resource/mcp` return `resource`, `authorization_servers`, `scopes_supported`, and `bearer_methods_supported`.
- `GET /.well-known/oauth-authorization-server` returns authorization, token, registration, and JWKS endpoints.
- `GET /oauth/jwks` returns a safe JWKS document. For HS256 this must not expose the symmetric secret; return an empty key set with a documented `jwksNotPubliclyVerifiable` metadata flag in this slice, and keep tests explicit so a future asymmetric signer can add public keys safely.
- `POST /oauth/register` returns a generated public `client_id`.
- `GET /oauth/authorize` validates exact redirect URI and resource.
- local `AUTH_MODE=dev` authorization can issue a code without Keycloak callback.
- `POST /oauth/token` exchanges code + verifier for a bearer access token.
- responses never contain raw session cookie values.

- [x] **Step 2: Register metadata routes**

Return protected resource metadata:

```json
{
  "resource": "<config.urls.mcpPublicUrl>",
  "authorization_servers": ["<config.urls.apiPublicUrl>"],
  "scopes_supported": ["mcp:tools"],
  "bearer_methods_supported": ["header"]
}
```

Return authorization server metadata:

```json
{
  "issuer": "<config.urls.apiPublicUrl>",
  "authorization_endpoint": "<api>/oauth/authorize",
  "token_endpoint": "<api>/oauth/token",
  "registration_endpoint": "<api>/oauth/register",
  "jwks_uri": "<api>/oauth/jwks",
  "response_types_supported": ["code"],
  "grant_types_supported": ["authorization_code"],
  "code_challenge_methods_supported": ["S256"],
  "token_endpoint_auth_methods_supported": ["none"],
  "scopes_supported": ["mcp:tools"],
  "resource_parameter_supported": true
}
```

Return JWKS diagnostics:

```json
{
  "keys": [],
  "jwksNotPubliclyVerifiable": true
}
```

This is intentional while access tokens are signed with the local symmetric secret. Do not expose symmetric key material.

- [x] **Step 3: Implement dynamic client registration**

`POST /oauth/register` parses `clientRegistrationRequestSchema`, calls `mcpOAuthService.registerClient`, writes audit, and returns:

```json
{
  "client_id": "pc_client_...",
  "client_name": "...",
  "redirect_uris": ["..."],
  "grant_types": ["authorization_code"],
  "response_types": ["code"],
  "token_endpoint_auth_method": "none",
  "scope": "mcp:tools"
}
```

- [x] **Step 4: Implement local-compatible authorize**

For `GET /oauth/authorize`:

- parse `authorizationRequestSchema`.
- require `request.resource === config.urls.mcpPublicUrl`.
- if a Pine session cookie exists, resolve it.
- if no Pine session exists and `PINE_ENV=local` plus `AUTH_MODE=dev`, create a local user session through `continueAsLocalUser`.
- if no Pine session exists outside local dev mode, redirect to `/auth/pine-connect` with safe AI-client fields and return after future Keycloak callback work.
- create an authorization code through `mcpOAuthService.createAuthorizationCode`.
- set Pine session cookie when local dev mode created one.
- redirect to exact `redirect_uri` with `code` and optional `state`.

- [x] **Step 5: Implement token exchange**

`POST /oauth/token` parses form body, exchanges code, writes audit, and returns:

```json
{
  "access_token": "...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "scope": "mcp:tools"
}
```

Do not issue refresh tokens in this slice.

- [x] **Step 6: Wire services**

Add `mcpOAuthService` to `ApiServiceBundle`, instantiate it with:

- `KyselyMcpOAuthRepository`
- `JoseMcpAccessTokenCodec(config.session.secret)`
- issuer `config.urls.apiPublicUrl`
- audience/resource `config.urls.mcpPublicUrl`
- TTL values from `config.mcpOAuth`

- [x] **Step 7: Verify**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/mcp-oauth-route.test.ts
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/api lint
```

- [x] **Step 8: Commit**

```bash
git add apps/api/src packages/auth/src packages/db/src
git commit -m "feat: add MCP OAuth discovery and token routes"
```

## Task 5: `/mcp` Bearer Token Validation And Challenge

**Files:**

- Modify: `apps/api/src/mcp/mcp-auth.ts`
- Modify: `apps/api/src/routes/mcp-route.ts`
- Test: `apps/api/src/__tests__/mcp-auth.test.ts`
- Test: `apps/api/src/__tests__/mcp-route.test.ts`
- Test: `apps/api/src/__tests__/mcp-oauth-integration.test.ts`

- [ ] **Step 1: Write failing MCP auth tests**

Add tests proving:

- valid MCP access token authenticates `/mcp`.
- missing auth receives 401 with `WWW-Authenticate` header containing `resource_metadata`.
- invalid bearer token receives 401 and does not fall back to local bearer-session bridge outside local dev.
- local bearer-session bridge still works in `PINE_ENV=local`.
- access token with wrong audience is rejected.

- [ ] **Step 2: Implement challenge helper**

Create helper:

```ts
export function buildMcpWwwAuthenticateHeader(config: PineConfig): string {
  const metadataUrl = new URL('/.well-known/oauth-protected-resource/mcp', config.urls.apiPublicUrl);
  return `Bearer resource_metadata="${metadataUrl.toString()}", scope="mcp:tools"`;
}
```

- [ ] **Step 3: Update current-user resolution**

Change `resolveMcpCurrentUser` to accept `mcpOAuthService.verifyAccessToken`. Order:

1. If `Authorization: Bearer <token>` exists, try MCP access-token verification.
2. If valid, return authenticated user from token claims.
3. If invalid and local mode, only then try the local bearer-session bridge.
4. If no bearer, use session cookie.

- [ ] **Step 4: Update `/mcp` route**

When unauthenticated:

```ts
reply.header('WWW-Authenticate', buildMcpWwwAuthenticateHeader(config));
return reply.code(401).send(jsonRpcError(...));
```

- [ ] **Step 5: Verify**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/mcp-auth.test.ts src/__tests__/mcp-route.test.ts src/__tests__/mcp-oauth-integration.test.ts
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/api lint
```

- [ ] **Step 6: Commit**

```bash
git add apps/api/src
git commit -m "feat: accept MCP OAuth bearer tokens"
```

## Task 6: MCP Tool Security Metadata

**Files:**

- Create: `apps/api/src/mcp/mcp-tool-security.ts`
- Modify: `apps/api/src/mcp/mcp-server-factory.ts`
- Test: `apps/api/src/__tests__/mcp-server-factory.test.ts`
- Test: `apps/api/src/__tests__/mcp-route.test.ts`

- [ ] **Step 1: Inspect SDK tool metadata support**

Read:

```bash
sed -n '1,180p' node_modules/.pnpm/@modelcontextprotocol+sdk@*/node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.d.ts
```

Expected: `registerTool` accepts an `_meta?: Record<string, unknown>` field in the config object.

- [ ] **Step 2: Write failing security metadata tests**

Create or update `apps/api/src/__tests__/mcp-server-factory.test.ts` so `tools/list` includes Pine Connect OAuth metadata on each management tool. The expected `_meta` must include:

```ts
{
  securitySchemes: [
    {
      type: 'oauth2',
      scopes: ['mcp:tools'],
    },
  ],
}
```

If the SDK serializes `_meta` under a different tool-list property, assert the actual SDK-supported property and record the exact shape in this test.

- [ ] **Step 3: Implement shared metadata helper**

Create `apps/api/src/mcp/mcp-tool-security.ts`:

```ts
export function createMcpToolSecurityMetadata(): Record<string, unknown> {
  return {
    securitySchemes: [
      {
        type: 'oauth2',
        scopes: ['mcp:tools'],
      },
    ],
  };
}
```

- [ ] **Step 4: Attach metadata to every management tool**

In `apps/api/src/mcp/mcp-server-factory.ts`, add:

```ts
_meta: createMcpToolSecurityMetadata(),
```

to the `registerTool` config object for all Pine Connect management tools.

- [ ] **Step 5: Verify**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/mcp-server-factory.test.ts src/__tests__/mcp-route.test.ts
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/api lint
```

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/mcp apps/api/src/__tests__
git commit -m "feat: advertise MCP tool OAuth security metadata"
```

## Task 7: Local Demo Documentation And Tracker

**Files:**

- Modify: `docs/development/mcp-local-testing.md`
- Modify: `docs/development/local-runtime.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `/tmp/pine-connect-flow.html` only if the temporary file is still useful; do not commit it.

- [ ] **Step 1: Add OAuth smoke commands**

Document:

1. expose API/web through one HTTPS tunnel host.
2. set `APP_BASE_URL`, `API_PUBLIC_URL`, `NEXT_PUBLIC_API_BASE_URL`, and `MCP_PUBLIC_URL`.
3. register a dynamic client:

```bash
curl -s https://your-tunnel-host/oauth/register \
  -H 'content-type: application/json' \
  -d '{"client_name":"ChatGPT Developer Mode","redirect_uris":["https://chat.openai.com/aip/plugin"],"scope":"mcp:tools"}' | jq
```

4. OAuth authorize/token flow shape.
5. `/mcp` call with returned access token.

- [ ] **Step 2: Mark tracker**

Add a tracker item:

```markdown
- [x] Add remote MCP OAuth registration foundation for ChatGPT-style clients.
```

Keep the original provider vault/permissions work as the next tracked implementation slice after this remote MCP OAuth slice.

- [ ] **Step 3: Verify docs**

Run:

```bash
git diff --check
pnpm verify
```

- [ ] **Step 4: Commit**

```bash
git add docs/development/mcp-local-testing.md docs/development/local-runtime.md docs/product/2026-05-05-pine-connect-phase-tracker.md
git commit -m "docs: add MCP OAuth local registration smoke"
```

## Final Verification

Run from the slice worktree:

```bash
pnpm verify
git status --short
```

Optional local runtime smoke:

```bash
set -a; . ./.env.example; set +a; pnpm docker:up
set -a; . ./.env.example; set +a; pnpm db:migrate
set -a; . ./.env.example; set +a; pnpm db:seed:registry
set -a; . ./.env.example; set +a; pnpm dev:api
set -a; . ./.env.example; set +a; pnpm dev:web
```

Then verify:

```bash
curl -i http://localhost:4000/mcp
curl -s http://localhost:4000/.well-known/oauth-protected-resource/mcp | jq
curl -s http://localhost:4000/.well-known/oauth-authorization-server | jq
```

Expected:

- `/mcp` unauthenticated response includes `WWW-Authenticate`.
- protected resource metadata points to API authorization server.
- authorization server metadata includes register, authorize, and token endpoints.

## Completion Criteria

- Fresh worktree `pnpm verify` passes.
- OAuth metadata endpoints are available.
- Dynamic client registration works for a public MCP client.
- Authorization-code flow uses exact redirect URI validation and PKCE S256.
- Token exchange returns a short-lived bearer access token.
- `/mcp` accepts valid Pine Connect MCP access tokens and rejects wrong-audience tokens.
- Local dev-auth bridge still works for CLI/local smoke.
- Audit and logging controls do not expose raw auth codes, access tokens, session cookies, or code verifiers.
