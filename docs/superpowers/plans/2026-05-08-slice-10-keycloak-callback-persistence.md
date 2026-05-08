# Slice 10 Keycloak Callback Persistence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. All implementer and reviewer agents must follow `docs/engineering/agent-development-process.md`.

**Goal:** Complete Keycloak browser auth callback persistence so Pine Connect can create a server-side user session and resume MCP OAuth authorization after sign-in.

**Architecture:** Keep identity/session orchestration in `packages/auth`, keep Redis-backed Keycloak auth state in `apps/api`, and route browser flow decisions through focused API route helpers. The callback consumes single-use state, exchanges the Keycloak code, delegates user/session creation to `PineAuthService.continueWithIdentity`, sets the existing session cookie, and redirects only to an allow-listed Pine Connect return target.

**Tech Stack:** TypeScript, Fastify, openid-client, ioredis, Zod, Vitest, Pino redaction, existing Pine Connect auth/session/audit ports.

---

## Current Baseline

Worktree:

```text
/Users/arelligoutham/Desktop/pine-connect/.worktrees/slice-10-keycloak-callback-persistence
```

Existing Slice 10 spec:

```text
docs/superpowers/specs/2026-05-08-slice-10-keycloak-callback-persistence-design.md
```

Baseline commands already passed before planning:

```bash
pnpm --filter @pine-connect/auth test
pnpm --filter @pine-connect/api test -- src/__tests__/auth-route.test.ts src/__tests__/keycloak-auth-adapter.test.ts
```

## Files And Responsibilities

- `packages/auth/src/auth-service.ts`: add `continueWithIdentity` and make local dev-auth reuse it.
- `packages/auth/src/index.ts`: continue exporting auth service types through the existing barrel export.
- `packages/auth/src/__tests__/auth-service.test.ts`: cover Keycloak identity continuation, disabled-user rejection, audit safety, and local dev-auth reuse.
- `apps/api/src/auth/keycloak-auth-state-store.ts`: Redis and in-memory auth state storage, SHA-256 hashing, serialization, atomic consume script.
- `apps/api/src/__tests__/keycloak-auth-state-store.test.ts`: verify hashed keys, TTL save, single-use consume, expiry, and environment mismatch.
- `apps/api/src/runtime/api-service-factory.ts`: expose `keycloakAuthStateStore` in the API bundle and instantiate it with the shared Redis client.
- `apps/api/src/app.ts`: validate the new store in service bundles and pass it to auth routes.
- `apps/api/src/routes/auth-route.ts`: persist start state, complete callback, set cookies, redirect to safe return targets, and pass `return_to` through the auth page redirect.
- `apps/api/src/__tests__/auth-route.test.ts`: route-level coverage for Keycloak start, callback success, invalid state, callback failures, cookie setting, and secret-free responses.
- `apps/api/src/oauth/mcp-oauth-route.ts`: redirect unauthenticated non-dev `/oauth/authorize` requests into Pine Connect auth with a safe `return_to`.
- `apps/api/src/__tests__/mcp-oauth-route.test.ts`: cover production-like login redirect and local dev-auth preservation.
- `apps/web/src/app/auth/pine-connect/page.tsx`: preserve `return_to` in Keycloak start links and local dev form posts.
- `docs/development/auth-local-testing.md`: replace callback-limitation text with full local Keycloak completion guidance.
- `docs/development/local-runtime.md`: update Slice 10 local runtime notes.
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`: mark Slice 10 complete after implementation verification passes.

## Task 1: Auth Service Identity Continuation

**Files:**
- Modify: `packages/auth/src/auth-service.ts`
- Test: `packages/auth/src/__tests__/auth-service.test.ts`

- [x] **Step 1: Write failing tests for provider-agnostic sign-in**

Add tests in `packages/auth/src/__tests__/auth-service.test.ts`:

```ts
it('continues with a Keycloak identity and writes safe auth audit events', async () => {
  const repository = new InMemoryAuthRepository();
  const auditWriter = new InMemoryAuditWriter();
  const { service } = createService(repository, auditWriter);

  const result = await service.continueWithIdentity({
    requestId: 'req-keycloak-login',
    environment: 'local',
    identity: {
      authProvider: 'keycloak',
      authSubject: 'kc-user-123',
      email: 'keycloak-user@example.com',
      displayName: 'Keycloak User',
      roles: ['end_user'],
      status: 'active',
    },
    reason: 'identity_provider_auth',
    aiClient: {
      clientName: 'ChatGPT',
      clientType: 'chatgpt',
      externalClientId: null,
      redirectUri: 'https://chat.openai.com/aip/plugin',
      requestedScopes: ['mcp:tools.read'],
    },
  });

  expect(result.user.authProvider).toBe('keycloak');
  expect(result.sessionCookieValue).toMatch(/\./u);
  expect(repository.aiClientConnections).toHaveLength(1);
  expect(auditWriter.events).toContainEqual(
    expect.objectContaining({
      eventType: 'auth.login_succeeded',
      actorUserId: result.user.id,
      reason: 'identity_provider_auth',
      metadata: expect.objectContaining({ provider: 'keycloak' }),
    }),
  );
  expect(auditWriter.events).toContainEqual(
    expect.objectContaining({
      eventType: 'auth.ai_client_connection_recorded',
      decision: 'allow',
    }),
  );
  expect(JSON.stringify(auditWriter.events)).not.toMatch(
    /signed-session|cookie|secret|jwt|authorization|raw-code|access_token|refresh_token/iu,
  );
});

it('continues local dev-auth through the shared identity path', async () => {
  const repository = new InMemoryAuthRepository();
  const auditWriter = new InMemoryAuditWriter();
  const { service } = createService(repository, auditWriter);

  const result = await service.continueAsLocalUser({
    requestId: 'req-local-shared-path',
    environment: 'local',
  });

  expect(result.user.authProvider).toBe('dev');
  expect(auditWriter.events).toContainEqual(
    expect.objectContaining({
      eventType: 'auth.login_succeeded',
      reason: 'local_dev_auth',
    }),
  );
});

it('rejects disabled users during Keycloak sign-in before creating a session', async () => {
  const repository = new DisabledUserRepository();
  const auditWriter = new InMemoryAuditWriter();
  const { service } = createService(repository, auditWriter);

  await expect(
    service.continueWithIdentity({
      requestId: 'req-disabled-keycloak',
      environment: 'local',
      identity: {
        authProvider: 'keycloak',
        authSubject: 'kc-disabled',
        email: 'disabled@example.com',
        displayName: 'Disabled User',
        roles: ['end_user'],
        status: 'active',
      },
      reason: 'identity_provider_auth',
    }),
  ).rejects.toThrow('Invalid Pine Connect session');

  expect(repository.sessions).toHaveLength(0);
  expect(auditWriter.events).toContainEqual(
    expect.objectContaining({
      eventType: 'auth.session_rejected',
      reason: 'user_disabled',
      decision: 'deny',
    }),
  );
});
```

Run:

```bash
pnpm --filter @pine-connect/auth test -- src/__tests__/auth-service.test.ts
```

Expected: FAIL because `continueWithIdentity` does not exist.

- [x] **Step 2: Add `ContinueWithIdentityInput` and public method**

In `packages/auth/src/auth-service.ts`, add:

```ts
/**
 * Input for continuing auth after any trusted Pine Connect identity provider returns an identity.
 */
export interface ContinueWithIdentityInput {
  /** Request correlation ID for audit events. */
  readonly requestId: string;
  /** Pine Connect runtime environment. */
  readonly environment: AuthEnvironment;
  /** Trusted identity returned by a local or external identity provider. */
  readonly identity: AuthenticatedIdentity;
  /** Audit reason that explains which auth path created the session. */
  readonly reason: 'identity_provider_auth' | 'local_dev_auth';
  /** Optional AI-client connection details to record during sign-in. */
  readonly aiClient?: AiClientConnectionInput;
}
```

Add a public `continueWithIdentity` method by moving the existing post-identity body from `continueAsLocalUser` into this method:

```ts
/**
 * Creates or refreshes a Pine user, creates a server session, and records safe audit events.
 */
async continueWithIdentity(input: ContinueWithIdentityInput): Promise<ContinueAsLocalUserResult> {
  const environment = authEnvironmentSchema.parse(input.environment);
  const user = await this.repository.upsertUser(input.identity);
  if (user.status !== 'active') {
    await this.writeSessionRejectedAudit({
      requestId: input.requestId,
      environment,
      reason: 'user_disabled',
      actorUserId: user.id,
      targetId: user.id,
      targetType: 'pine_user',
    });
    throw new Error(invalidSessionMessage);
  }

  const createdAt = this.now();
  const expiresAt = normalizeToWholeSecond(
    new Date(createdAt.getTime() + this.sessionTtlSeconds * 1000),
  );
  const sessionTokenId = randomUUID();
  const session = await this.repository.createSession({
    userId: user.id,
    sessionBinding: createSessionBinding(sessionTokenId),
    roles: user.roles,
    createdAt,
    expiresAt,
  });
  const sessionCookieValue = await this.sessionCodec.sign({
    sessionId: session.id,
    sessionTokenId,
    userId: user.id,
    roles: session.roles,
    expiresAt,
  });
  const aiClientConnection = input.aiClient
    ? await this.recordAiClientConnection(user.id, input.aiClient)
    : null;

  await this.auditWriter.write({
    eventType: 'auth.login_succeeded',
    actorUserId: user.id,
    targetType: 'pine_user',
    targetId: user.id,
    requestId: input.requestId,
    environment,
    decision: 'allow',
    reason: input.reason,
    metadata: {
      provider: input.identity.authProvider,
      roles: user.roles,
    },
  });

  if (aiClientConnection) {
    await this.auditWriter.write({
      eventType: 'auth.ai_client_connection_recorded',
      actorUserId: user.id,
      targetType: 'ai_client_connection',
      targetId: aiClientConnection.id,
      requestId: input.requestId,
      environment,
      decision: 'allow',
      reason: 'ai_client_connection_recorded',
      metadata: {
        clientName: aiClientConnection.clientName,
        clientType: aiClientConnection.clientType,
        requestedScopes: aiClientConnection.requestedScopes,
        grantedScopes: aiClientConnection.grantedScopes,
      },
    });
  }

  return {
    user,
    session,
    aiClientConnection,
    sessionCookieValue,
  };
}
```

Change `continueAsLocalUser` so it keeps the local-only environment guard, then delegates:

```ts
const identity = await this.localDevAuthAdapter.authenticateLocalUser();
return this.continueWithIdentity({
  requestId: input.requestId,
  environment,
  identity,
  reason: 'local_dev_auth',
  ...(input.aiClient ? { aiClient: input.aiClient } : {}),
});
```

- [x] **Step 3: Verify focused auth tests**

Run:

```bash
pnpm --filter @pine-connect/auth test -- src/__tests__/auth-service.test.ts
pnpm --filter @pine-connect/auth typecheck
pnpm --filter @pine-connect/auth lint
```

Expected: PASS.

- [x] **Step 4: Commit**

```bash
git add packages/auth/src/auth-service.ts packages/auth/src/__tests__/auth-service.test.ts
git commit -m "feat: add identity-provider auth continuation"
```

Audit eligibility: applicable because this changes sign-in and session creation. Compliance passes when `auth.login_succeeded`, `auth.ai_client_connection_recorded`, and `auth.session_rejected` remain covered and secret-free.
Observability eligibility: applicable because auth errors and session creation are request-handling behavior. Compliance passes when callers keep request IDs and errors remain safe.

## Task 2: Keycloak Auth State Store

**Files:**
- Create: `apps/api/src/auth/keycloak-auth-state-store.ts`
- Test: `apps/api/src/__tests__/keycloak-auth-state-store.test.ts`

- [x] **Step 1: Write failing store tests**

Create `apps/api/src/__tests__/keycloak-auth-state-store.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import {
  hashKeycloakAuthState,
  InMemoryKeycloakAuthStateStore,
  RedisKeycloakAuthStateStore,
  type KeycloakAuthStateRecord,
  type RedisKeycloakAuthStateCommandClient,
} from '../auth/keycloak-auth-state-store.js';

const record: KeycloakAuthStateRecord = {
  stateHash: hashKeycloakAuthState('raw-state-value'),
  mode: 'login',
  environment: 'local',
  redirectUri: 'http://localhost:4000/auth/keycloak/callback',
  returnTo: 'http://localhost:3000/connectors',
  aiClient: {
    clientName: 'ChatGPT',
    clientType: 'chatgpt',
    externalClientId: null,
    redirectUri: 'https://chat.openai.com/aip/plugin',
    requestedScopes: ['mcp:tools.read'],
  },
  createdAt: new Date('2026-05-08T00:00:00.000Z'),
  expiresAt: new Date('2026-05-08T00:10:00.000Z'),
  consumedAt: null,
};

function createRedis(result: string | null = null): RedisKeycloakAuthStateCommandClient {
  return {
    set: vi.fn(() => Promise.resolve('OK')),
    eval: vi.fn(() => Promise.resolve(result)),
  };
}

describe('hashKeycloakAuthState', () => {
  it('hashes raw state without returning the raw value', () => {
    const hash = hashKeycloakAuthState('raw-state-value');

    expect(hash).toMatch(/^[a-f0-9]{64}$/u);
    expect(hash).not.toContain('raw-state-value');
  });
});

describe('RedisKeycloakAuthStateStore', () => {
  it('saves state with a hashed key and TTL', async () => {
    const redis = createRedis();
    const store = new RedisKeycloakAuthStateStore(redis);

    await store.save(record, 600);

    expect(redis.set).toHaveBeenCalledWith(
      `pine-connect:keycloak-auth-state:${record.stateHash}`,
      expect.stringContaining('"clientName":"ChatGPT"'),
      'EX',
      600,
      'NX',
    );
    expect(JSON.stringify((redis.set as ReturnType<typeof vi.fn>).mock.calls)).not.toContain(
      'raw-state-value',
    );
  });

  it('consumes a stored state once through Redis eval', async () => {
    const redis = createRedis(JSON.stringify({
      ...record,
      createdAt: record.createdAt.toISOString(),
      expiresAt: record.expiresAt.toISOString(),
      consumedAt: '2026-05-08T00:01:00.000Z',
    }));
    const store = new RedisKeycloakAuthStateStore(redis);

    const consumed = await store.consume({
      stateHash: record.stateHash,
      environment: 'local',
      now: new Date('2026-05-08T00:01:00.000Z'),
    });

    expect(consumed).toMatchObject({
      stateHash: record.stateHash,
      environment: 'local',
      consumedAt: new Date('2026-05-08T00:01:00.000Z'),
    });
    expect(redis.eval).toHaveBeenCalledOnce();
  });
});

describe('InMemoryKeycloakAuthStateStore', () => {
  it('returns null after a state is consumed once', async () => {
    const store = new InMemoryKeycloakAuthStateStore();
    await store.save(record, 600);

    const first = await store.consume({
      stateHash: record.stateHash,
      environment: 'local',
      now: new Date('2026-05-08T00:01:00.000Z'),
    });
    const second = await store.consume({
      stateHash: record.stateHash,
      environment: 'local',
      now: new Date('2026-05-08T00:02:00.000Z'),
    });

    expect(first).not.toBeNull();
    expect(second).toBeNull();
  });

  it('returns null for expired or environment-mismatched state', async () => {
    const store = new InMemoryKeycloakAuthStateStore();
    await store.save(record, 600);

    await expect(
      store.consume({
        stateHash: record.stateHash,
        environment: 'dev',
        now: new Date('2026-05-08T00:01:00.000Z'),
      }),
    ).resolves.toBeNull();

    await store.save({ ...record, stateHash: hashKeycloakAuthState('expired-state') }, 600);
    await expect(
      store.consume({
        stateHash: hashKeycloakAuthState('expired-state'),
        environment: 'local',
        now: new Date('2026-05-08T00:11:00.000Z'),
      }),
    ).resolves.toBeNull();
  });
});
```

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/keycloak-auth-state-store.test.ts
```

Expected: FAIL because `keycloak-auth-state-store.ts` does not exist.

- [x] **Step 2: Implement store types, hashing, and serialization**

Create `apps/api/src/auth/keycloak-auth-state-store.ts` with exported TSDoc-covered interfaces:

```ts
import type { AuthEnvironment } from '@pine-connect/auth';
import { createHash } from 'node:crypto';

const keyPrefix = 'pine-connect:keycloak-auth-state:';

export type KeycloakAuthMode = 'login' | 'register';
export type KeycloakAuthClientType = 'chatgpt' | 'claude' | 'local_test' | 'unknown';

export interface KeycloakAuthStateAiClient {
  readonly clientName: string;
  readonly clientType: KeycloakAuthClientType;
  readonly externalClientId: string | null;
  readonly redirectUri: string | null;
  readonly requestedScopes: readonly string[];
}

export interface KeycloakAuthStateRecord {
  readonly stateHash: string;
  readonly mode: KeycloakAuthMode;
  readonly environment: AuthEnvironment;
  readonly redirectUri: string;
  readonly returnTo: string;
  readonly aiClient: KeycloakAuthStateAiClient | null;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly consumedAt: Date | null;
}

export interface ConsumeKeycloakAuthStateInput {
  readonly stateHash: string;
  readonly environment: AuthEnvironment;
  readonly now: Date;
}

export interface KeycloakAuthStateStore {
  save(record: KeycloakAuthStateRecord, ttlSeconds: number): Promise<void>;
  consume(input: ConsumeKeycloakAuthStateInput): Promise<KeycloakAuthStateRecord | null>;
}

export interface RedisKeycloakAuthStateCommandClient {
  readonly set: (
    key: string,
    value: string,
    mode: 'EX',
    seconds: number,
    condition: 'NX',
  ) => Promise<'OK' | null>;
  readonly eval: (script: string, keys: number, key: string, expected: string) => Promise<unknown>;
}

export function hashKeycloakAuthState(state: string): string {
  return createHash('sha256').update(state).digest('hex');
}
```

Implement `RedisKeycloakAuthStateStore` with the same `set EX NX` and `eval` pattern as `RedisDeepLinkStore`. Implement `InMemoryKeycloakAuthStateStore` for route and factory tests.

- [x] **Step 3: Implement atomic consume rules**

Use this Redis Lua script:

```ts
const consumeScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then
  return nil
end

local record = cjson.decode(raw)
local expected = cjson.decode(ARGV[1])

if record.consumedAt ~= cjson.null then
  return nil
end
if record.expiresAt <= expected.now then
  return nil
end
if record.environment ~= expected.environment then
  return nil
end

record.consumedAt = expected.now
redis.call('SET', KEYS[1], cjson.encode(record), 'KEEPTTL')
return cjson.encode(record)
`;
```

The in-memory consume method must apply the same checks and then persist `consumedAt`.

- [x] **Step 4: Verify focused API store tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/keycloak-auth-state-store.test.ts
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/api lint
```

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add apps/api/src/auth/keycloak-auth-state-store.ts apps/api/src/__tests__/keycloak-auth-state-store.test.ts
git commit -m "feat: add keycloak auth state store"
```

Audit eligibility: applicable because the store protects auth callback state. Compliance passes when tests prove no raw state value is persisted in keys or audit metadata.
Observability eligibility: applicable because Redis behavior affects auth request handling. Compliance passes when operational failures remain route-owned and return safe diagnostics in later tasks.

## Task 3: API Bundle Wiring For Auth State

**Files:**
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/app.ts`
- Test: `apps/api/src/__tests__/api-service-factory.test.ts`
- Test support updates: `apps/api/src/__tests__/auth-route.test.ts`
- Test support updates: `apps/api/src/__tests__/mcp-oauth-route.test.ts`
- Test support updates: `apps/api/src/__tests__/mcp-route.test.ts`
- Test support updates: `apps/api/src/__tests__/connector-route.test.ts`
- Test support updates: `apps/api/src/__tests__/connector-deep-link-route.test.ts`
- Test support updates: `apps/api/src/__tests__/connector-connection-route.test.ts`
- Test support updates: `apps/api/src/__tests__/connector-permission-route.test.ts`

- [x] **Step 1: Write failing bundle validation tests**

In `apps/api/src/__tests__/api-service-factory.test.ts`, extend `createAuthService` with `continueWithIdentity`:

```ts
function createAuthService(): ApiAuthService {
  return {
    continueAsLocalUser: vi.fn(),
    continueWithIdentity: vi.fn(),
    resolveSession: vi.fn(),
    logout: vi.fn(),
  };
}
```

Add `createKeycloakAuthStateStore`:

```ts
function createKeycloakAuthStateStore(): ApiServiceBundle['keycloakAuthStateStore'] {
  return {
    save: vi.fn(),
    consume: vi.fn(),
  };
}
```

Extend `createCompleteServiceBundle` with:

```ts
keycloakAuthStateStore: createKeycloakAuthStateStore(),
```

Add:

```ts
it('creates a Redis-backed Keycloak auth state store in the service bundle', async () => {
  const factory = createApiServiceFactory(createApiTestConfig());
  const services = await factory();

  expect(services.keycloakAuthStateStore).toEqual(
    expect.objectContaining({
      save: expect.any(Function),
      consume: expect.any(Function),
    }),
  );

  await services.close?.();
});
```

Add an invalid-bundle case to the existing `rejects invalid shared service factory output` table:

```ts
[
  'invalid keycloak auth state store',
  createCompleteServiceBundle({
    keycloakAuthStateStore: {
      save: 'not-a-function',
      consume: vi.fn(),
    } as unknown as ApiServiceBundle['keycloakAuthStateStore'],
  }),
],
```

Update any API test auth service double that passes through `buildApiApp` so it includes the new method:

```ts
continueWithIdentity: vi.fn(),
```

For tests that need a successful Keycloak callback later, use this value:

```ts
continueWithIdentity: vi.fn(() => Promise.resolve(createLocalAuthResult())),
```

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/api-service-factory.test.ts
```

Expected: FAIL because `keycloakAuthStateStore` is not in `ApiServiceBundle`.

- [x] **Step 2: Add the auth state store to `ApiServiceBundle`**

In `apps/api/src/runtime/api-service-factory.ts`, import the store and add:

```ts
import {
  RedisKeycloakAuthStateStore,
  type KeycloakAuthStateStore,
} from '../auth/keycloak-auth-state-store.js';
```

Add a service surface:

```ts
export type ApiKeycloakAuthStateStore = Pick<KeycloakAuthStateStore, 'save' | 'consume'>;
```

Extend `ApiAuthService` so route handlers can call the shared identity path:

```ts
export type ApiAuthService = Pick<
  PineAuthService,
  'continueAsLocalUser' | 'continueWithIdentity' | 'resolveSession' | 'logout'
>;
```

Add to `ApiServiceBundle`:

```ts
/** Short-lived Keycloak auth state store used by browser OIDC callbacks. */
readonly keycloakAuthStateStore: ApiKeycloakAuthStateStore;
```

Instantiate with the existing shared Redis client:

```ts
keycloakAuthStateStore: new RedisKeycloakAuthStateStore(redis),
```

Add unsupported compatibility:

```ts
function createUnsupportedKeycloakAuthStateStore(): ApiServiceBundle['keycloakAuthStateStore'] {
  const fail = () => {
    throw new Error('Keycloak auth state store is unavailable for deprecated service overrides.');
  };

  return {
    save: fail,
    consume: fail,
  };
}
```

- [x] **Step 3: Add app-level service validation**

In `apps/api/src/app.ts`, add:

```ts
const REQUIRED_AUTH_SERVICE_METHODS = [
  'continueAsLocalUser',
  'continueWithIdentity',
  'resolveSession',
  'logout',
] as const satisfies readonly (keyof ApiAuthService)[];

const REQUIRED_KEYCLOAK_AUTH_STATE_STORE_METHODS = [
  'save',
  'consume',
] as const satisfies readonly (keyof ApiServiceBundle['keycloakAuthStateStore'])[];
```

Add `isKeycloakAuthStateStore` and include it in both bundle validation and legacy normalization. Pass it into `registerAuthRoute`:

```ts
await registerAuthRoute(app, config, {
  authService: serviceBundle.authService,
  keycloakAuthAdapter: overrides.keycloakAuthAdapter ?? createKeycloakAuthAdapter(config),
  keycloakAuthStateStore: serviceBundle.keycloakAuthStateStore,
  auditWriter: serviceBundle.auditWriter,
});
```

- [x] **Step 4: Verify focused API wiring tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/api-service-factory.test.ts
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/api lint
```

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add apps/api/src/runtime/api-service-factory.ts apps/api/src/app.ts apps/api/src/__tests__/api-service-factory.test.ts apps/api/src/__tests__/auth-route.test.ts apps/api/src/__tests__/mcp-oauth-route.test.ts apps/api/src/__tests__/mcp-route.test.ts apps/api/src/__tests__/connector-route.test.ts apps/api/src/__tests__/connector-deep-link-route.test.ts apps/api/src/__tests__/connector-connection-route.test.ts apps/api/src/__tests__/connector-permission-route.test.ts
git commit -m "feat: wire keycloak auth state store"
```

Audit eligibility: applicable because the auth route now receives an audit writer for Keycloak auth events. Compliance passes when the route task writes safe events.
Observability eligibility: applicable because Redis auth state is part of API startup and close lifecycle. Compliance passes when the service bundle validates the dependency and closes the shared Redis client.

## Task 4: Keycloak Start And Callback Route Completion

**Files:**
- Modify: `apps/api/src/routes/auth-route.ts`
- Modify: `apps/api/src/__tests__/auth-route.test.ts`
- Modify: `apps/web/src/app/auth/pine-connect/page.tsx`

- [x] **Step 1: Write failing route tests for start persistence and callback success**

Extend `apps/api/src/__tests__/auth-route.test.ts` test doubles:

```ts
type TestAuthService = {
  readonly continueAsLocalUser: ReturnType<typeof vi.fn>;
  readonly continueWithIdentity: ReturnType<typeof vi.fn>;
  readonly resolveSession: ReturnType<typeof vi.fn>;
  readonly logout: ReturnType<typeof vi.fn>;
};

function createKeycloakAuthStateStore() {
  return {
    save: vi.fn(() => Promise.resolve()),
    consume: vi.fn(() => Promise.resolve(null)),
  };
}
```

Add start test:

```ts
it('stores Keycloak auth state before redirecting to Keycloak', async () => {
  const keycloakAuthStateStore = createKeycloakAuthStateStore();
  const keycloakAuthAdapter = createKeycloakAuthAdapter();
  const app = await buildApp(localDevConfig, createAuthService(), keycloakAuthAdapter, keycloakAuthStateStore);

  const response = await app.inject({
    method: 'GET',
    url: '/auth/keycloak/start?mode=login&client_name=ChatGPT&client_type=chatgpt&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools.read&return_to=%2Fconnectors',
  });

  expect(response.statusCode).toBe(302);
  expect(keycloakAuthStateStore.save).toHaveBeenCalledWith(
    expect.objectContaining({
      mode: 'login',
      environment: 'local',
      redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
      returnTo: 'http://localhost:3000/connectors',
      aiClient: expect.objectContaining({
        clientName: 'ChatGPT',
        clientType: 'chatgpt',
        redirectUri: 'https://chat.openai.com/aip/plugin',
        requestedScopes: ['mcp:tools.read'],
      }),
      consumedAt: null,
    }),
    localDevConfig.auth.stateTtlSeconds,
  );
  expect(keycloakAuthAdapter.buildAuthorizationUrl).toHaveBeenCalledWith(
    expect.objectContaining({ mode: 'login', redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback' }),
  );

  await app.close();
});
```

Add Pine Connect authorize pass-through coverage:

```ts
it('forwards a safe return_to value to the web auth page', async () => {
  const app = await buildApp();
  const response = await app.inject({
    method: 'GET',
    url: '/auth/pine-connect/authorize?client_name=ChatGPT&return_to=%2Foauth%2Fauthorize%3Fresponse_type%3Dcode%26client_id%3Dpc_client_test',
  });

  expect(response.statusCode).toBe(302);
  expect(response.headers.location).toBe(
    'http://localhost:3000/auth/pine-connect?client_name=ChatGPT&return_to=%2Foauth%2Fauthorize%3Fresponse_type%3Dcode%26client_id%3Dpc_client_test',
  );

  await app.close();
});
```

Add callback success test:

```ts
it('completes Keycloak callback, creates a session, sets cookie, and redirects safely', async () => {
  const authService = createAuthService();
  const keycloakAuthAdapter = createKeycloakAuthAdapter();
  const state = 'callback-state';
  const stateHash = hashKeycloakAuthState(state);
  const keycloakAuthStateStore = createKeycloakAuthStateStore();
  keycloakAuthStateStore.consume.mockResolvedValueOnce({
    stateHash,
    mode: 'login',
    environment: 'local',
    redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
    returnTo: 'http://localhost:3000/connectors',
    aiClient: null,
    createdAt: new Date('2026-05-08T00:00:00.000Z'),
    expiresAt: new Date('2026-05-08T00:10:00.000Z'),
    consumedAt: new Date('2026-05-08T00:01:00.000Z'),
  });
  const app = await buildApp(localDevConfig, authService, keycloakAuthAdapter, keycloakAuthStateStore);

  const response = await app.inject({
    method: 'GET',
    url: `/auth/keycloak/callback?code=opaque-code&state=${state}`,
  });

  expect(response.statusCode).toBe(302);
  expect(response.headers.location).toBe('http://localhost:3000/connectors');
  expect(response.cookies.some((cookie) => cookie.name === 'pine_connect_session')).toBe(true);
  expect(keycloakAuthAdapter.handleCallback).toHaveBeenCalledWith({
    code: 'opaque-code',
    state,
    expectedState: state,
    redirectUri: 'http://127.0.0.1:4000/auth/keycloak/callback',
  });
  expect(authService.continueWithIdentity).toHaveBeenCalledWith(
    expect.objectContaining({
      requestId: expect.any(String),
      environment: 'local',
      reason: 'identity_provider_auth',
      identity: expect.objectContaining({ authProvider: 'keycloak' }),
    }),
  );
  expect(response.body).not.toContain('opaque-code');
  expect(response.body).not.toContain(state);

  await app.close();
});
```

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/auth-route.test.ts
```

Expected: FAIL because route dependencies and callback behavior are not implemented.

- [x] **Step 2: Implement start input parsing and state persistence**

In `apps/api/src/routes/auth-route.ts`, extend `AuthRouteDependencies`:

```ts
readonly keycloakAuthStateStore: KeycloakAuthStateStore;
readonly auditWriter: AuditEventWriter;
```

Add helpers:

```ts
function parseKeycloakStartQuery(query: unknown): ParsedKeycloakStartQuery;
function resolveSafeReturnTo(config: PineConfig, value: string | undefined): string | null;
function toDefaultReturnTo(config: PineConfig): string;
function toAiClientFromStart(values: ParsedKeycloakStartQuery): KeycloakAuthStateAiClient | null;
```

Extend safe authorize pass-through keys and reject unsafe return targets:

```ts
const safeAuthorizeKeys = ['client_name', 'client_type', 'redirect_uri', 'scope', 'return_to'] as const;

if (values.return_to && !resolveSafeReturnTo(config, values.return_to)) {
  return { valid: false };
}
```

Start route behavior:

```ts
const state = randomUUID();
const now = new Date();
const stateHash = hashKeycloakAuthState(state);
await dependencies.keycloakAuthStateStore.save({
  stateHash,
  mode: parsed.mode,
  environment: config.environment,
  redirectUri,
  returnTo,
  aiClient,
  createdAt: now,
  expiresAt: new Date(now.getTime() + config.auth.stateTtlSeconds * 1000),
  consumedAt: null,
}, config.auth.stateTtlSeconds);
authorizationUrl = await dependencies.keycloakAuthAdapter.buildAuthorizationUrl({
  mode: parsed.mode,
  state,
  redirectUri,
});
```

Write a safe audit event after successful save:

```ts
await dependencies.auditWriter.write({
  eventType: 'auth.keycloak_start_created',
  actorUserId: null,
  targetType: 'keycloak_auth_state',
  targetId: stateHash,
  requestId: request.id,
  environment: config.environment,
  decision: 'allow',
  reason: 'keycloak_start_created',
  metadata: {
    mode: parsed.mode,
    hasAiClient: aiClient !== null,
    returnToPath: new URL(returnTo).pathname,
  },
});
```

- [x] **Step 3: Implement callback consume, identity continuation, and safe failures**

Callback success path:

```ts
const stateHash = hashKeycloakAuthState(parsed.state);
const stored = await dependencies.keycloakAuthStateStore.consume({
  stateHash,
  environment: config.environment,
  now: new Date(),
});
if (!stored) {
  await writeKeycloakCallbackDenied({
    auditWriter: dependencies.auditWriter,
    requestId: request.id,
    environment: config.environment,
    targetId: stateHash,
    reason: 'invalid_or_expired_state',
    metadata: { stateHash },
  });
  return reply.code(400).send({
    error: 'invalid_keycloak_callback',
    message: 'Keycloak callback contains invalid parameters.',
  });
}

const identity = await dependencies.keycloakAuthAdapter.handleCallback({
  code: parsed.code,
  state: parsed.state,
  expectedState: parsed.state,
  redirectUri: stored.redirectUri,
});
const result = await dependencies.authService.continueWithIdentity({
  requestId: request.id,
  environment: config.environment,
  identity,
  reason: 'identity_provider_auth',
  ...(stored.aiClient ? { aiClient: stored.aiClient } : {}),
});
setSessionCookie(reply, config, result.sessionCookieValue);
return reply.redirect(stored.returnTo);
```

Safe failure mapping:

```ts
// invalid query or missing state -> 400 invalid_keycloak_callback
// Keycloak exchange failure -> 503 keycloak_callback_failed
// disabled user from auth service invalid session -> 403 keycloak_user_disabled
// store consume operational failure -> 503 keycloak_callback_failed
```

Every denied path writes `auth.keycloak_callback_denied` with metadata containing only `reason`, `mode` when known, and `stateHash` when computed.

- [x] **Step 4: Preserve `return_to` on the web auth page**

In `apps/web/src/app/auth/pine-connect/page.tsx`, add:

```ts
function buildKeycloakStartUrl(
  apiBaseUrl: string,
  mode: 'login' | 'register',
  fields: {
    clientName: string;
    clientType: string;
    redirectUri: string;
    scope: string;
    returnTo: string;
  },
): string {
  const params = new URLSearchParams({
    mode,
    redirect_uri: fields.redirectUri,
    client_name: fields.clientName,
    client_type: fields.clientType,
    scope: fields.scope,
  });
  if (fields.returnTo) {
    params.set('return_to', fields.returnTo);
  }
  return `${apiBaseUrl}/auth/keycloak/start?${params.toString()}`;
}
```

Read `return_to` from `searchParams` and include it in `preservedFields`.

- [x] **Step 5: Add route failure tests**

Add tests covering:

```ts
expect(response.statusCode).toBe(400); // unsafe return_to in /auth/keycloak/start
expect(response.statusCode).toBe(400); // missing state on callback
expect(response.statusCode).toBe(400); // consumed store returns null
expect(response.statusCode).toBe(503); // keycloak adapter callback throws
expect(response.statusCode).toBe(403); // continueWithIdentity throws invalid session after active identity
expect(response.body).not.toContain('opaque-code');
expect(response.body).not.toContain('callback-state');
expect(response.body).not.toContain(localDevConfig.keycloak.clientSecret);
```

- [x] **Step 6: Verify auth route and web type checks**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/auth-route.test.ts
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/api lint
```

Expected: PASS.

- [x] **Step 7: Commit**

```bash
git add apps/api/src/routes/auth-route.ts apps/api/src/__tests__/auth-route.test.ts apps/web/src/app/auth/pine-connect/page.tsx
git commit -m "feat: complete keycloak auth callback"
```

Audit eligibility: applicable because this implements sign-in, registration continuation, and callback denial. Compliance passes when start, success, AI-client recording, disabled-user, and denied callback paths write safe audit events.
Observability eligibility: applicable because this touches request handling, Redis, Keycloak, and session cookies. Compliance passes when responses are safe, request IDs are passed into auth/audit calls, and no callback URL with raw code/state is logged by custom code.

## Task 5: MCP OAuth Authorize Login Resume

**Files:**
- Modify: `apps/api/src/oauth/mcp-oauth-route.ts`
- Modify: `apps/api/src/__tests__/mcp-oauth-route.test.ts`

- [x] **Step 1: Write failing OAuth login redirect tests**

In `apps/api/src/__tests__/mcp-oauth-route.test.ts`, add:

```ts
it('redirects unauthenticated Keycloak-mode authorize requests into Pine Connect auth', async () => {
  const keycloakConfig = createApiTestConfig({ auth: { mode: 'keycloak' } });
  const services = createServices();
  const app = await buildApiApp(keycloakConfig, { serviceFactory: () => services });
  const authorizeUrl = new URL('/oauth/authorize', keycloakConfig.urls.apiPublicUrl);
  authorizeUrl.searchParams.set('response_type', 'code');
  authorizeUrl.searchParams.set('client_id', 'pc_client_test');
  authorizeUrl.searchParams.set('redirect_uri', 'https://chat.openai.com/aip/pine-connect/callback');
  authorizeUrl.searchParams.set('code_challenge', 'a'.repeat(43));
  authorizeUrl.searchParams.set('code_challenge_method', 'S256');
  authorizeUrl.searchParams.set('resource', keycloakConfig.urls.mcpPublicUrl);
  authorizeUrl.searchParams.set('scope', 'mcp:tools.read');
  authorizeUrl.searchParams.set('state', 'client-state-value');

  const response = await app.inject({
    method: 'GET',
    url: `${authorizeUrl.pathname}${authorizeUrl.search}`,
  });

  expect(response.statusCode).toBe(302);
  const location = new URL(String(response.headers.location));
  expect(location.origin).toBe(keycloakConfig.urls.apiPublicUrl);
  expect(location.pathname).toBe('/auth/pine-connect/authorize');
  expect(location.searchParams.get('client_name')).toBe('pc_client_test');
  expect(location.searchParams.get('client_type')).toBe('unknown');
  expect(location.searchParams.get('redirect_uri')).toBe('https://chat.openai.com/aip/pine-connect/callback');
  expect(location.searchParams.get('scope')).toBe('mcp:tools.read');
  expect(location.searchParams.get('return_to')).toContain('/oauth/authorize?');
  expect(location.toString()).not.toContain('client_secret');

  await app.close();
});

it('keeps local dev-auth auto authorization unchanged', async () => {
  const services = createServices();
  const app = await buildApiApp(config, { serviceFactory: () => services });
  const authorizeUrl = new URL('/oauth/authorize', config.urls.apiPublicUrl);
  authorizeUrl.searchParams.set('response_type', 'code');
  authorizeUrl.searchParams.set('client_id', 'pc_client_test');
  authorizeUrl.searchParams.set('redirect_uri', 'https://chat.openai.com/aip/pine-connect/callback');
  authorizeUrl.searchParams.set('code_challenge', 'a'.repeat(43));
  authorizeUrl.searchParams.set('code_challenge_method', 'S256');
  authorizeUrl.searchParams.set('resource', config.urls.mcpPublicUrl);
  authorizeUrl.searchParams.set('scope', 'mcp:tools.read');
  authorizeUrl.searchParams.set('state', 'state-value');

  const response = await app.inject({
    method: 'GET',
    url: `${authorizeUrl.pathname}${authorizeUrl.search}`,
  });

  expect(response.statusCode).toBe(302);
  expect(response.headers.location).toBe(
    'https://chat.openai.com/aip/pine-connect/callback?code=opaque-code&state=state-value',
  );
  expect(services.authService.continueAsLocalUser).toHaveBeenCalledOnce();

  await app.close();
});
```

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/mcp-oauth-route.test.ts
```

Expected: FAIL because unauthenticated Keycloak-mode authorize returns JSON `401`.

- [x] **Step 2: Implement safe login redirect result**

Change `OAuthUserResolution`:

```ts
type OAuthUserResolution =
  | { readonly authenticated: true; readonly user: CurrentUserDetails }
  | { readonly authenticated: false; readonly statusCode: 503 }
  | { readonly authenticated: false; readonly loginRedirectTo: string };
```

In `/oauth/authorize`, replace the unauthenticated branch:

```ts
if (!user.authenticated) {
  if ('loginRedirectTo' in user) {
    await writeOAuthAuditEvent({
      services,
      requestId: request.id,
      environment: config.environment,
      actorUserId: null,
      eventType: 'oauth.authorization_denied',
      targetType: 'mcp_oauth_authorization',
      targetId: parsed.data.client_id,
      decision: 'deny',
      reason: 'authentication_required',
    });
    return reply.redirect(user.loginRedirectTo);
  }

  await writeOAuthAuditEvent({
    services,
    requestId: request.id,
    environment: config.environment,
    actorUserId: null,
    eventType: 'oauth.authorization_denied',
    targetType: 'mcp_oauth_authorization',
    targetId: parsed.data.client_id,
    decision: 'deny',
    reason: 'authentication_unavailable',
  });
  return reply.code(503).send({
    error: 'temporarily_unavailable',
    message: 'Sign in to Pine Connect before authorizing MCP access.',
  });
}
```

- [x] **Step 3: Build allow-listed return_to after schema validation**

Add helper:

```ts
function buildAuthorizeLoginRedirect(
  config: PineConfig,
  parsed: z.infer<typeof authorizationRequestSchema>,
): string {
  const returnTo = new URL('/oauth/authorize', config.urls.apiPublicUrl);
  returnTo.searchParams.set('response_type', parsed.response_type);
  returnTo.searchParams.set('client_id', parsed.client_id);
  returnTo.searchParams.set('redirect_uri', parsed.redirect_uri);
  returnTo.searchParams.set('code_challenge', parsed.code_challenge);
  returnTo.searchParams.set('code_challenge_method', parsed.code_challenge_method);
  returnTo.searchParams.set('resource', parsed.resource);
  returnTo.searchParams.set('scope', parsed.scope);
  if (parsed.state) {
    returnTo.searchParams.set('state', parsed.state);
  }

  const login = new URL('/auth/pine-connect/authorize', config.urls.apiPublicUrl);
  login.searchParams.set('client_name', parsed.client_id);
  login.searchParams.set('client_type', 'unknown');
  login.searchParams.set('redirect_uri', parsed.redirect_uri);
  login.searchParams.set('scope', parsed.scope);
  login.searchParams.set('return_to', `${returnTo.pathname}${returnTo.search}`);
  return login.toString();
}
```

Call this in `resolveAuthorizeUser` when `config.environment !== 'local' || config.auth.mode !== 'dev'`.

- [x] **Step 4: Verify focused OAuth route tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/mcp-oauth-route.test.ts
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/api lint
```

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add apps/api/src/oauth/mcp-oauth-route.ts apps/api/src/__tests__/mcp-oauth-route.test.ts
git commit -m "feat: resume oauth authorize after login"
```

Audit eligibility: applicable because OAuth authorization sign-in decisions change. Compliance passes when unauthenticated redirect still writes `oauth.authorization_denied` without secrets and local auto-auth behavior remains covered.
Observability eligibility: applicable because request handling and security-sensitive authorization decisions change. Compliance passes when operational session lookup failure remains a safe `503` path and redirect construction uses validated input only.

## Task 6: Documentation And Final Verification

**Files:**
- Modify: `docs/development/auth-local-testing.md`
- Modify: `docs/development/local-runtime.md`
- Modify: `docs/development/mcp-local-testing.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-08-slice-10-keycloak-callback-persistence.md`

- [x] **Step 1: Update local Keycloak docs**

In `docs/development/auth-local-testing.md`, replace the obsolete callback-limitation paragraph with:

```md
The Keycloak callback completes browser sign-in in Slice 10. After successful
Keycloak login or registration, the API consumes short-lived Redis auth state,
creates a Pine Connect session, sets the `pine_connect_session` cookie, and
redirects back to the connector portal or the validated MCP OAuth authorize URL.
```

Add a local verification block:

````md
### Keycloak Callback Smoke

Use one loopback hostname consistently across web and API URLs.

Run setup first:

```bash
set -a; . ./.env; set +a; pnpm docker:up
set -a; . ./.env; set +a; pnpm db:migrate
```

Then start the API in one terminal:

```bash
set -a; . ./.env; set +a; pnpm dev:api
```

Start the web app in a second terminal:

```bash
set -a; . ./.env; set +a; pnpm dev:web
```

Open `http://localhost:3000/auth/pine-connect`, select `Sign in`, and use the
local Keycloak credentials listed below. A successful callback redirects to
`http://localhost:3000/connectors`.
````

- [x] **Step 2: Update local runtime and phase tracker**

In `docs/development/local-runtime.md`, update the Slice 9 handoff sentence to:

```md
Slice 10 completes Pine Connect Keycloak browser login and MCP OAuth authorize
resume. Provider OAuth callbacks, Swiggy token exchange, and live provider MCP
validation remain separate work.
```

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, mark Slice 10 as complete only after all verification commands below pass.

- [x] **Step 3: Run final verification**

Run:

```bash
pnpm --filter @pine-connect/auth test
pnpm --filter @pine-connect/api test
pnpm --filter @pine-connect/web typecheck
pnpm verify
```

Expected: PASS.

- [x] **Step 4: Compliance review**

Record this in the implementation notes:

```text
Audit eligibility: applicable
Audit compliance: passed because Keycloak start, callback denial, login success, disabled-user rejection, AI-client connection, and OAuth login redirect decisions write safe audit events without raw code, state, cookies, tokens, client secrets, or provider tokens.
Observability eligibility: applicable
Observability compliance: passed because request IDs are passed into auth/audit services, Redis and Keycloak operational failures return safe status codes, and route responses do not expose sensitive callback material.
```

- [x] **Step 5: Commit**

```bash
git add docs/development/auth-local-testing.md docs/development/local-runtime.md docs/product/2026-05-05-pine-connect-phase-tracker.md
git commit -m "docs: update keycloak callback testing"
```

## Task 6 Implementation Notes

Audit eligibility: applicable
Audit compliance: passed because Keycloak start, callback denial, login success, disabled-user rejection, AI-client connection, and OAuth login redirect decisions write safe audit events without raw code, state, cookies, tokens, client secrets, or provider tokens.
Observability eligibility: applicable
Observability compliance: passed because request IDs are passed into auth/audit services, Redis and Keycloak operational failures return safe status codes, and route responses do not expose sensitive callback material.

## Slice 10 MCP Local Testing Documentation Fix

Final spec review found that `docs/development/mcp-local-testing.md` still
described `/oauth/authorize` only as the local dev-auth direct redirect path and
had the wrong Slice 10 boundary for external provider token work. The follow-up
documentation fix updates that file to describe both local dev-auth authorization
and Keycloak login/resume behavior, clarifies that provider OAuth callbacks,
live Swiggy validation, external provider token exchange, provider token
refresh, and live provider MCP calls are separate future work, and keeps secret
handling guidance limited to safe summaries.

## Final Completion Gate

Final verification evidence at HEAD after the Task 6 documentation
quality-review fix and the MCP local testing documentation fix:

```text
Context: Slice 10 HEAD after docs quality-review and MCP local testing docs fixes.
pnpm --filter @pine-connect/auth test: passed, 7 files / 40 tests.
pnpm --filter @pine-connect/api test: passed, 18 files / 212 tests.
pnpm --filter @pine-connect/web typecheck: passed.
pnpm verify: passed; tests, typecheck, and lint completed successfully.
git diff --check: passed.
git status --short --branch: clean on slice-10-keycloak-callback-persistence.
```

Completion report must include:

- Files changed.
- Behavior implemented.
- Tests and checks run.
- Audit eligibility and compliance result.
- Observability eligibility and compliance result.
- Whether the worktree is clean.
- Residual risk: full provider OAuth and live Swiggy MCP validation are outside Slice 10.

## Post-Review Security Fix: Scope Redirect Sanitization

Reviewer follow-up found that OAuth `scope` bypassed the auth redirect and
`return_to` sensitive-value checks. The fix adds explicit scope value validation
before preserving scopes in `/oauth/authorize` login redirects,
`/auth/pine-connect/authorize` redirects, `/auth/keycloak/start` Redis auth
state, local dev-auth `requestedScopes`, package OAuth schemas, and web auth
page rendering.

Security behavior covered:

- Preserve existing safe scopes: `mcp:tools`, `mcp:tools.read`,
  `mcp:tools.call`, `mcp:tools mcp:resources`, and `openid email profile`.
- Reject scope tokens containing path separators, query/fragment delimiters,
  percent escapes, malformed percent escapes, URL-like schemes, or
  token/secret/password/session/cookie/authorization/bearer text.
- Keep normal MCP namespace colons such as `mcp:tools.read`.

Verification evidence:

```text
RED:
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/mcp-oauth-schemas.test.ts
  failed: 6 unsafe scope schema cases still parsed.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/mcp-oauth-route.test.ts src/__tests__/auth-route.test.ts
  failed: 4 unsafe scope route cases returned 302 instead of 400.
pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx
  failed: 2 unsafe scope values still rendered into links.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts -t "rejects local dev-auth unsafe requested scope values before continuing"
  failed: dev-auth continued with unsafe requestedScopes.

GREEN:
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/mcp-oauth-schemas.test.ts
  passed: 1 file / 15 tests.
pnpm --filter @pine-connect/auth build
  passed.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/mcp-oauth-route.test.ts src/__tests__/auth-route.test.ts
  passed: 2 files / 104 tests.
pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx
  passed: 1 file / 38 tests.
git diff --check
  passed.
Independent controller verification after the scope fix:
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/mcp-oauth-schemas.test.ts
  passed: 1 file / 15 tests.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/mcp-oauth-route.test.ts src/__tests__/auth-route.test.ts
  passed: 2 files / 104 tests.
pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx
  passed: 1 file / 38 tests.
pnpm verify
  passed: smoke tests, workspace tests, typecheck, and lint completed successfully.
```

Audit compliance: passed because rejected unsafe scope values are not written to
new audit metadata, and the local dev-auth guard prevents unsafe
`requestedScopes` from reaching auth-service audit metadata.
Observability compliance: no new observability added; runtime behavior only
adds validation to existing safe-error paths.

## Build Stability Fix: Recursive Script Serialization

Root `build`, `test`, and `typecheck` now run recursive workspace scripts with
`--workspace-concurrency=1` so nested package builds do not concurrently rewrite
shared dependency `dist` folders such as `packages/audit/dist`.

Verification evidence:

```text
RED:
pnpm verify
  failed during root pnpm typecheck with TS2306:
  packages/audit/dist/index.d.ts is not a module.

GREEN:
pnpm typecheck
  passed with serialized recursive workspace typecheck.
git diff --check
  passed.
pnpm verify
  passed: smoke tests, workspace tests, typecheck, and lint completed successfully.
```

## MCP Test Teardown Stability Fix

Full `pnpm verify` later failed after all API tests passed because Vitest caught
an unhandled asynchronous exception from `@hono/node-server`: the SDK drain
timeout called `IncomingMessage.socket.destroySoon()` on Fastify's injected test
socket, which only exposes `destroy()`. The MCP route now installs a small
compatibility fallback before handing the request to the SDK transport.

Verification evidence:

```text
RED:
pnpm --filter @pine-connect/api exec vitest run src/__tests__/mcp-route.test.ts -t "adds a destroySoon fallback"
  failed because ensureNodeServerSocketCompatibility was not implemented.

GREEN:
pnpm --filter @pine-connect/api exec vitest run src/__tests__/mcp-route.test.ts -t "adds a destroySoon fallback"
  passed: 1 test.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/mcp-route.test.ts
  passed: 1 file / 16 tests.
pnpm --filter @pine-connect/api typecheck
  passed.
pnpm --filter @pine-connect/api lint
  passed.
git diff --check
  passed.
Controller final verification after the teardown fix:
pnpm verify
  passed: smoke tests, workspace tests, typecheck, and lint completed successfully.
git diff --check
  passed.
```

## Post-Review Fix: Redis State Persistence Contract

Final spec review found that Redis `SET ... NX` returning `null` was ignored by
`RedisKeycloakAuthStateStore.save()`, allowing `/auth/keycloak/start` to
continue toward Keycloak with a state value that Redis did not persist. The
store now rejects that case so the existing start-route catch returns the safe
`503 keycloak_start_failed` response before building an authorization URL.

Verification evidence:

```text
RED:
pnpm --filter @pine-connect/api exec vitest run src/__tests__/keycloak-auth-state-store.test.ts -t "rejects saves that Redis did not persist"
  failed because RedisKeycloakAuthStateStore.save() resolved when Redis SET NX returned null.

GREEN:
pnpm --filter @pine-connect/api exec vitest run src/__tests__/keycloak-auth-state-store.test.ts
  passed: 1 file / 9 tests.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts -t "Keycloak start"
  passed: 1 file / 22 tests.
pnpm --filter @pine-connect/api typecheck
  passed.
pnpm --filter @pine-connect/api lint
  passed.
git diff --check
  passed.
```

Audit compliance: passed because the rejected Redis persistence path does not
write a start-created audit event with unpersisted state metadata.
Observability compliance: no new instrumentation added; the route continues to
use its existing safe failure response for operational start failures.

## Post-Review Fix: Absolute Return-To Preservation

Final spec re-review found that `/auth/pine-connect` preserved only relative
safe `return_to` values. The API already accepts absolute values whose origin
matches `API_PUBLIC_URL` or `APP_BASE_URL`, so the web page could drop a valid
absolute `/oauth/authorize` resume target and fall back to `/connectors`. The
server-rendered web page now validates absolute app/API origins using
`APP_BASE_URL` plus `NEXT_PUBLIC_API_BASE_URL` and preserves safe absolute
values through Keycloak links and local dev-auth hidden fields.

Verification evidence:

```text
RED:
pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx -t "preserves safe absolute Pine Connect return_to"
  failed because the Keycloak start href omitted return_to for an absolute same-origin API URL.

GREEN:
pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx -t "preserves safe absolute Pine Connect return_to"
  passed: 1 test.
pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx -t "drops unsafe direct return_to values"
  passed: 1 test.
pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx
  passed: 1 file / 39 tests.
pnpm --filter @pine-connect/web typecheck
  passed.
pnpm --filter @pine-connect/web lint
  passed.
```

Audit compliance: not eligible; this web validation change does not write
audit events or metadata.
Observability compliance: not eligible; this web validation change does not add
or remove runtime telemetry.

## Post-Review Fix: OAuth Nested URL Safety

Final spec re-review found that `/oauth/authorize` schema validation allowed
`redirect_uri` and `resource` values with sensitive or nested URL query
metadata. Because unauthenticated Keycloak-mode authorization requests preserve
those values into `/auth/pine-connect/authorize` and nested `return_to`, the
schema now rejects unsafe URL query surfaces before login redirect construction.
The same validation applies to dynamic registration redirect URIs and token
exchange redirect/resource values.

Verification evidence:

```text
RED:
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/mcp-oauth-schemas.test.ts -t "rejects unsafe authorization"
  failed: 6 unsafe redirect_uri/resource schema cases still parsed.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/mcp-oauth-route.test.ts -t "rejects unsafe authorization redirect_uri"
  failed: unsafe redirect_uri/resource values returned 302 login redirects.

GREEN:
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/mcp-oauth-schemas.test.ts
  passed: 1 file / 23 tests.
pnpm --filter @pine-connect/auth build
  passed.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/mcp-oauth-route.test.ts -t "rejects unsafe authorization redirect_uri"
  passed: 1 test.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/mcp-oauth-route.test.ts --testTimeout 30000
  passed: 1 file / 9 tests.
pnpm --filter @pine-connect/auth typecheck
  passed.
pnpm --filter @pine-connect/auth lint
  passed.
pnpm --filter @pine-connect/api typecheck
  passed.
pnpm --filter @pine-connect/api lint
  passed.
```

Audit compliance: passed because invalid nested URL values are denied before
login redirect construction and are not written into audit metadata.
Observability compliance: no new instrumentation added; this uses the existing
invalid authorization request path.

## Post-Quality Review Fix: Shared Auth URL Policy

Final code-quality review found duplicated auth URL/scope validation in the API
auth wrapper, OAuth schemas, and web auth page, plus overbroad substring/path
heuristics that rejected benign keys such as `author`, `auth_boundary`,
`keyboard`, and ordinary slash-bearing connector filters. The pure validation
policy now lives in `@pine-connect/auth/auth-url-policy`; API keeps only a thin
config adapter, OAuth schemas and web auth page import the shared policy, and
tests cover both relaxed benign cases and explicit secret/session/token
rejections.

Verification evidence:

```text
RED:
pnpm --filter @pine-connect/web test -- src/app/auth/pine-connect/page.test.tsx
  failed on relaxed-policy expectations before the web page imported the shared policy.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts --testTimeout 30000
  failed stale overbroad tests until auth/key/path-like cases were rewritten to exact sensitive keys.

GREEN:
pnpm install
  passed and refreshed the web workspace dependency link for @pine-connect/auth.
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/auth-url-policy.test.ts src/__tests__/mcp-oauth-schemas.test.ts
  passed: 2 files / 35 tests.
pnpm --filter @pine-connect/auth test
  passed: 8 files / 71 tests.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts --testTimeout 30000
  passed: 1 file / 98 tests.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/mcp-oauth-route.test.ts --testTimeout 30000
  passed: 1 file / 9 tests.
pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx
  passed: 1 file / 39 tests.
pnpm --filter @pine-connect/auth typecheck
  passed.
pnpm --filter @pine-connect/auth lint
  passed.
pnpm --filter @pine-connect/web typecheck
  passed.
pnpm --filter @pine-connect/web lint
  passed.
pnpm --filter @pine-connect/api typecheck
  passed.
pnpm --filter @pine-connect/api lint
  passed.
git diff --check
  passed.
```

Spec review follow-up:

```text
SPEC REVIEW:
  failed because access_token_value, refreshTokenValue, api_key_value,
  privateKeyValue, authorization_header, reset_code, and otpCode were not
  classified as sensitive after narrowing substring matching.

RED:
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/auth-url-policy.test.ts
  failed: 8 tests for missed sensitive key forms.

GREEN:
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/auth-url-policy.test.ts
  passed: 1 file / 11 tests.
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/auth-url-policy.test.ts src/__tests__/mcp-oauth-schemas.test.ts
  passed: 2 files / 35 tests.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts --testTimeout 30000
  passed: 1 file / 98 tests.
pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx
  passed: 1 file / 39 tests.
pnpm --filter @pine-connect/auth typecheck
  passed.
pnpm --filter @pine-connect/auth lint
  passed.
pnpm --filter @pine-connect/web typecheck
  passed.
pnpm --filter @pine-connect/web lint
  passed.
pnpm --filter @pine-connect/api typecheck
  passed.
pnpm --filter @pine-connect/api lint
  passed.
git diff --check
  passed.
pnpm verify
  passed: smoke tests, workspace tests, typecheck, and lint completed successfully.
```

Audit compliance: passed because the change preserves denial for exact
token/secret/session/code/private-key keys and keeps unsafe values out of audit
metadata.
Observability compliance: no new instrumentation added; this refactor reuses
the existing safe-error and log-redaction paths.

Final collapsed-form review blocker:

```text
CODE-QUALITY REVIEW:
  failed because collapsed lowercase explicit sensitive query-key forms such as
  clientsecretvalue, privatekeyvalue, authcodevalue, authorizationheader,
  apikeyvalue, codeverifiervalue, accesstokenvalue, refreshtokenvalue, and
  idtokenvalue were not classified as sensitive.

RED:
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/auth-url-policy.test.ts
  failed: 18 collapsed-form sensitivity and return/redirect/resource URL tests.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts -t "collapsed sensitive" --testTimeout 30000
  failed: collapsed return_to key was accepted with 302 instead of rejected/redacted.

GREEN:
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/auth-url-policy.test.ts
  passed: 1 file / 29 tests.
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/auth-url-policy.test.ts src/__tests__/mcp-oauth-schemas.test.ts
  passed: 2 files / 53 tests.
pnpm --filter @pine-connect/auth build
  passed and refreshed the auth package build consumed by API tests.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts -t "collapsed sensitive" --testTimeout 30000
  passed: collapsed return_to key was rejected and its value was absent from request logs.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts --testTimeout 30000
  passed: 1 file / 99 tests.
pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx
  passed: 1 file / 39 tests.
pnpm --filter @pine-connect/auth typecheck
  passed.
pnpm --filter @pine-connect/auth lint
  passed.
pnpm --filter @pine-connect/api typecheck
  passed.
pnpm --filter @pine-connect/api lint
  passed.
git diff --check
  passed.
```

Audit compliance: passed because collapsed explicit token/secret/code/private-key
and API-key forms are now denied before unsafe return targets can be preserved.
Observability compliance: passed because the shared query-key classifier also
drives request log redaction, keeping collapsed sensitive values out of logs
through the existing sanitizer.

Final verification reconciliation:

```text
SPEC REVIEW:
  reported a full pnpm verify failure in @pine-connect/api with an unhandled
  TypeError: socket.destroySoon is not a function attributed to mcp-route tests.
  The collapsed-key implementation itself was reported as spec compliant.

FOLLOW-UP DEBUGGING:
pnpm verify
  passed from the controller session after the review finding: smoke tests,
  workspace tests, typecheck, and lint completed successfully.
pnpm --filter @pine-connect/api exec vitest run src/__tests__/mcp-route.test.ts --testTimeout 30000
  passed: 1 file / 16 tests.

Resolution:
  no code change was made for the reviewer-run MCP teardown failure because it
  did not reproduce in a fresh full verify or focused MCP route run. The
  existing ensureNodeServerSocketCompatibility coverage remains in place.
```

Final credential-vocabulary review blocker:

```text
CODE-QUALITY REVIEW:
  failed because the shared sensitive query-key classifier still allowed common
  credential-shaped keys such as bearer, bearervalue, jwt, client_assertion,
  credential, credentials, otpcodevalue, and resetcodevalue. Because request-log
  URL sanitization uses the same classifier, these keys could be preserved in a
  connector return_to value and leak to logs.

RED:
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/auth-url-policy.test.ts
  failed: 16 credential-vocabulary sensitivity and return/redirect/resource URL tests.
pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts -t "credential vocabulary" --testTimeout 30000
  failed: unsafe return_to was accepted with 302 instead of rejected/redacted.

GREEN:
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/auth-url-policy.test.ts
  passed: 1 file / 45 tests.
pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts -t "credential vocabulary" --testTimeout 30000
  passed: 1 file / 1 selected test.
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/auth-url-policy.test.ts src/__tests__/mcp-oauth-schemas.test.ts
  passed: 2 files / 69 tests.
pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts --testTimeout 30000
  passed: 1 file / 100 tests.
pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx
  passed: 1 file / 39 tests.
pnpm --filter @pine-connect/auth typecheck
  passed.
pnpm --filter @pine-connect/auth lint
  passed.
pnpm --filter @pine-connect/api typecheck
  passed.
pnpm --filter @pine-connect/api lint
  passed.
pnpm --filter @pine-connect/web typecheck
  passed.
pnpm --filter @pine-connect/web lint
  passed.
```

Audit compliance: passed because the auth URL policy now aligns with the audit
metadata sensitive-key vocabulary for bearer, jwt, client assertion, and
credential keys.
Observability compliance: passed because the same shared classifier drives
request-log URL sanitization, so credential-vocabulary values are rejected and
redacted through the existing logging path.

Final scope-vocabulary review blocker:

```text
CODE-QUALITY RE-REVIEW:
  failed because credential vocabulary was covered for query keys but not for
  OAuth scope values. Values such as jwt=raw-jwt,
  credential=raw-credential, client_assertion=raw-client-assertion,
  otpcodevalue=raw-otp-code, and resetcodevalue=raw-reset-code could be
  preserved through direct auth links, OAuth login redirects, local dev-auth
  requestedScopes, request logs, and auth audit metadata.

RED:
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/auth-url-policy.test.ts src/__tests__/mcp-oauth-schemas.test.ts
  failed: 9 credential scope validation tests.
pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts -t "credential-shaped scope|unsafe requested scope" --testTimeout 30000
  failed: unsafe credential scope reached route handling instead of being rejected safely.
pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx -t "credential-shaped direct scope"
  failed: raw client_assertion scope rendered into auth links.

GREEN:
pnpm --filter @pine-connect/auth exec vitest run src/__tests__/auth-url-policy.test.ts src/__tests__/mcp-oauth-schemas.test.ts
  passed: 2 files / 86 tests.
pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts -t "credential-shaped scope|unsafe requested scope" --testTimeout 30000
  passed: 1 file / 2 selected tests.
pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx -t "credential-shaped direct scope"
  passed: 1 file / 1 selected test.
pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/api exec vitest run src/__tests__/auth-route.test.ts --testTimeout 30000
  passed: 1 file / 100 tests.
pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/web exec vitest run src/app/auth/pine-connect/page.test.tsx
  passed: 1 file / 40 tests.
pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/api exec vitest run src/__tests__/mcp-oauth-route.test.ts --testTimeout 30000
  passed: 1 file / 9 tests.
pnpm --filter @pine-connect/auth typecheck && pnpm --filter @pine-connect/auth lint
  passed.
pnpm --filter @pine-connect/api typecheck && pnpm --filter @pine-connect/api lint
  passed.
pnpm --filter @pine-connect/web typecheck && pnpm --filter @pine-connect/web lint
  passed.
```

Audit compliance: passed because unsafe credential-shaped scopes are rejected
before local dev-auth or Keycloak auth can persist them as requestedScopes.
Observability compliance: passed because unsafe credential-shaped scopes are
redacted by the existing request URL sanitizer instead of being logged.
