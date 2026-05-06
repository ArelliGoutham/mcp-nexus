# Slice 3 Pine Connect Auth And Local Dev Auth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Repo standard:** Every worker and reviewer must follow `docs/engineering/agent-development-process.md`. This includes TDD first, server-side authorization thinking, audit/observability eligibility checks, SOLID/module-boundary discipline, spec compliance review, code quality review, and final verification.

**Goal:** Implement Pine Connect user identity, local dev-auth, Keycloak sign-in/sign-up start flow, session handling, AI-client connection records, and auth audit foundations.

**Architecture:** Keep auth inside the modular monolith with a pure `@pine-connect/auth` package for domain models, ports, session policy, local dev-auth, and service orchestration. Persist users, sessions, AI-client connections, and auth audit events through `@pine-connect/db`; expose auth routes from `apps/api`; render the OAuth-facing sign-in/create-account screen in `apps/web`.

**Tech Stack:** TypeScript, Fastify, Next.js, Keycloak, PostgreSQL, Kysely, Zod, Vitest, `openid-client` 6.8.4 for OIDC, `jose` 6.2.3 for signed session JWTs, `@fastify/cookie` 11.0.2 for secure HTTP-only cookies, `@fastify/formbody` 8.0.2 for browser form posts.

---

## Scope

Slice 3 implements Pine Connect identity and session foundations only.

In scope:

- Pine Connect `User` model.
- Pine Connect `AiClientConnection` model.
- Local dev-auth mode with a "continue as local test user" path.
- Keycloak-backed login and registration start URL generation, with a safe callback placeholder.
- Shared auth interface used by local dev-auth and Keycloak auth adapters.
- Signed HTTP-only Pine Connect session cookie.
- Server-side current-user resolution for API routes.
- OAuth-facing web screen with sign-in, create-account, and local-dev paths.
- Keycloak local realm updates for roles and local test users.
- Auth audit event foundation for signup, login, logout, session, and AI-client connection events.
- Local HTTPS tunnel documentation and redirect URL guidance.

Out of scope:

- External provider OAuth token vault.
- Swiggy OAuth callback handling.
- MCP `/mcp` endpoint and MCP protocol auth.
- Connector deep links.
- End-user connector permissions.
- Admin dashboard screens.
- Runtime tool-call audit events.

## File Structure

- Create `packages/auth/` - pure auth domain package, service layer, ports, local dev adapter, session codec, and tests.
- Create `packages/audit/` - pure audit event schemas and sensitive metadata validation used by auth now and router later.
- Modify `packages/config/` - add auth/session/public URL config validation.
- Modify `packages/db/` - add auth/audit migrations, table types, and Kysely repositories.
- Modify `apps/api/` - add cookie registration, auth service wiring, current-user helper, and auth routes.
- Modify `apps/web/` - add OAuth-facing auth page and auth status UI.
- Modify `infra/keycloak/pine-connect-realm.json` - enable registration and local role fixtures.
- Modify `.env.example` and `docs/development/local-runtime.md` - document auth and local tunnel flow.
- Modify `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md` only after implementation completes.

## Cross-Cutting Requirements

- Do not store Keycloak access tokens, ID tokens, refresh tokens, OAuth authorization codes, or provider tokens in Slice 3 tables.
- Session cookies must be `HttpOnly`, `SameSite=Lax`, and config-driven for `secure`.
- `AUTH_MODE=dev` remains valid only with `PINE_ENV=local`.
- Local dev-auth must work when `APP_BASE_URL` points to a public HTTPS tunnel.
- All user/session mutations are audit-eligible and must write masked audit events.
- Logs and error responses must not include tokens, codes, cookies, session hashes, passwords, or Keycloak raw payloads.
- Route handlers must validate input and call application services; they must not own auth policy.

---

### Task 1: Expand Runtime Auth Configuration

**Files:**

- Modify: `packages/config/src/__tests__/config-schema.test.ts`
- Modify: `packages/config/src/config-schema.ts`
- Modify: `.env.example`

- [x] **Step 1: Write failing config tests**

Add tests that prove session config, public API URL config, and local-only dev-auth validation.

```ts
it('loads auth session and public API settings', () => {
  const config = loadConfigFromEnv({
    ...validEnv,
    API_PUBLIC_URL: 'http://127.0.0.1:4000',
    SESSION_COOKIE_NAME: 'pine_connect_session',
    SESSION_SECRET: 'a'.repeat(64),
    SESSION_TTL_SECONDS: '3600',
    SESSION_COOKIE_SECURE: 'false',
    AUTH_STATE_TTL_SECONDS: '600',
  });

  expect(config.urls.apiPublicUrl).toBe('http://127.0.0.1:4000');
  expect(config.session.cookieName).toBe('pine_connect_session');
  expect(config.session.ttlSeconds).toBe(3600);
  expect(config.session.cookieSecure).toBe(false);
  expect(config.auth.stateTtlSeconds).toBe(600);
});

it('rejects weak session secrets', () => {
  expect(() =>
    loadConfigFromEnv({
      ...validEnv,
      SESSION_SECRET: 'too-short',
    }),
  ).toThrow();
});

it('rejects secure session cookies on non-https app URLs outside local', () => {
  expect(() =>
    loadConfigFromEnv({
      ...validEnv,
      PINE_ENV: 'uat',
      AUTH_MODE: 'keycloak',
      APP_BASE_URL: 'http://localhost:3000',
      SESSION_COOKIE_SECURE: 'true',
    }),
  ).toThrow();
});
```

- [x] **Step 2: Run focused config tests and confirm failure**

Run:

```bash
pnpm --filter @pine-connect/config test
```

Expected: FAIL because the new config keys are not parsed yet.

- [x] **Step 3: Implement config schema updates**

Update `PineConfig` and `loadConfigFromEnv` with:

```ts
const positiveSecondsSchema = z.coerce.number().int().min(60).max(60 * 60 * 24 * 30);

const rawConfigSchema = z
  .object({
    API_PUBLIC_URL: httpUrlSchema,
    SESSION_COOKIE_NAME: z.string().min(1).default('pine_connect_session'),
    SESSION_SECRET: z.string().min(32),
    SESSION_TTL_SECONDS: positiveSecondsSchema.default(60 * 60),
    SESSION_COOKIE_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    AUTH_STATE_TTL_SECONDS: positiveSecondsSchema.default(10 * 60),
  })
  .superRefine((value, ctx) => {
    if (value.PINE_ENV !== 'local' && value.AUTH_MODE === 'dev') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AUTH_MODE'],
        message: 'AUTH_MODE=dev is allowed only when PINE_ENV=local',
      });
    }

    if (value.PINE_ENV !== 'local' && value.SESSION_COOKIE_SECURE && !value.APP_BASE_URL.startsWith('https://')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SESSION_COOKIE_SECURE'],
        message: 'SESSION_COOKIE_SECURE=true requires an https APP_BASE_URL outside local',
      });
    }
  });
```

Expose:

```ts
readonly urls: {
  readonly appBaseUrl: string;
  readonly apiPublicUrl: string;
  readonly mcpPublicUrl: string;
};
readonly session: {
  readonly cookieName: string;
  readonly secret: string;
  readonly ttlSeconds: number;
  readonly cookieSecure: boolean;
};
readonly auth: {
  readonly mode: AuthMode;
  readonly stateTtlSeconds: number;
};
```

- [x] **Step 4: Update `.env.example`**

Add:

```dotenv
API_PUBLIC_URL=http://127.0.0.1:4000
SESSION_COOKIE_NAME=pine_connect_session
SESSION_SECRET=local-development-session-secret-change-me-0001
SESSION_TTL_SECONDS=3600
SESSION_COOKIE_SECURE=false
AUTH_STATE_TTL_SECONDS=600
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4000
```

- [x] **Step 5: Verify and commit**

Run:

```bash
pnpm --filter @pine-connect/config test
pnpm --filter @pine-connect/config typecheck
```

Commit:

```bash
git add .env.example packages/config/src/config-schema.ts packages/config/src/__tests__/config-schema.test.ts
git commit -m "feat: add auth session config"
```

---

### Task 2: Add Audit Domain Foundation

**Files:**

- Create: `packages/audit/package.json`
- Create: `packages/audit/tsconfig.json`
- Create: `packages/audit/tsconfig.build.json`
- Create: `packages/audit/vitest.config.ts`
- Create: `packages/audit/src/audit-schemas.ts`
- Create: `packages/audit/src/audit-ports.ts`
- Create: `packages/audit/src/index.ts`
- Create: `packages/audit/src/__tests__/audit-schemas.test.ts`
- Modify: `pnpm-lock.yaml`

- [x] **Step 1: Add package metadata**

Create `packages/audit/package.json`:

```json
{
  "name": "@pine-connect/audit",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "lint": "eslint src vitest.config.ts"
  },
  "dependencies": {
    "zod": "^4.2.0"
  },
  "devDependencies": {
    "vitest": "^4.1.5"
  }
}
```

- [x] **Step 2: Write failing audit schema tests**

Create `packages/audit/src/__tests__/audit-schemas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { auditEventSchema } from '../audit-schemas.js';

describe('auditEventSchema', () => {
  it('accepts masked auth audit metadata', () => {
    const parsed = auditEventSchema.parse({
      eventType: 'auth.login_succeeded',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'pine_user',
      targetId: '018f3a1a-0000-7000-9000-000000000001',
      requestId: 'req-123',
      environment: 'local',
      decision: 'allow',
      reason: 'local_dev_auth',
      metadata: {
        authProvider: 'dev',
        roles: ['end_user'],
      },
    });

    expect(parsed.eventType).toBe('auth.login_succeeded');
  });

  it('rejects sensitive audit metadata keys', () => {
    expect(() =>
      auditEventSchema.parse({
        eventType: 'auth.login_succeeded',
        actorUserId: null,
        targetType: 'pine_user',
        targetId: null,
        requestId: 'req-123',
        environment: 'local',
        decision: 'allow',
        reason: 'unsafe',
        metadata: {
          accessToken: 'secret',
        },
      }),
    ).toThrow(/sensitive/i);
  });
});
```

- [x] **Step 3: Run focused audit tests and confirm failure**

Run:

```bash
pnpm --filter @pine-connect/audit test
```

Expected: FAIL because the package and schemas do not exist yet.

- [x] **Step 4: Implement audit schemas and port**

Create `packages/audit/src/audit-schemas.ts`:

```ts
import { z } from 'zod';

const sensitiveKeyPattern = /token|secret|password|cookie|authorization|authCode|code|apiKey/i;

const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(jsonValueSchema), z.record(z.string(), jsonValueSchema)]),
);

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

export const auditDecisionSchema = z.enum(['allow', 'deny', 'error']);

export const auditEventSchema = z
  .object({
    eventType: z.string().min(3).regex(/^[a-z]+(?:\.[a-z_]+)+$/u),
    actorUserId: z.uuid().nullable(),
    targetType: z.string().min(1),
    targetId: z.string().min(1).nullable(),
    requestId: z.string().min(1).max(128),
    environment: z.enum(['local', 'dev', 'uat', 'prod']),
    decision: auditDecisionSchema,
    reason: z.string().min(1).max(256),
    metadata: z.record(z.string(), jsonValueSchema).default({}),
  })
  .superRefine((value, ctx) => {
    for (const key of Object.keys(value.metadata)) {
      if (sensitiveKeyPattern.test(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['metadata', key],
          message: `Audit metadata key is sensitive: ${key}`,
        });
      }
    }
  });

export type AuditDecision = z.infer<typeof auditDecisionSchema>;
export type AuditEvent = z.infer<typeof auditEventSchema>;
```

Create `packages/audit/src/audit-ports.ts`:

```ts
import type { AuditEvent } from './audit-schemas.js';

/**
 * Writes masked Pine Connect audit events to a durable sink.
 */
export interface AuditEventWriter {
  write(event: AuditEvent): Promise<void>;
}
```

Export both files from `packages/audit/src/index.ts`.

- [x] **Step 5: Verify and commit**

Run:

```bash
pnpm install --frozen-lockfile
pnpm --filter @pine-connect/audit test
pnpm --filter @pine-connect/audit typecheck
```

Commit:

```bash
git add package.json pnpm-lock.yaml packages/audit
git commit -m "feat: add audit event domain"
```

---

### Task 3: Add Auth Domain Package

**Files:**

- Create: `packages/auth/package.json`
- Create: `packages/auth/tsconfig.json`
- Create: `packages/auth/tsconfig.build.json`
- Create: `packages/auth/vitest.config.ts`
- Create: `packages/auth/src/auth-schemas.ts`
- Create: `packages/auth/src/auth-ports.ts`
- Create: `packages/auth/src/local-dev-auth-adapter.ts`
- Create: `packages/auth/src/session-codec.ts`
- Create: `packages/auth/src/auth-service.ts`
- Create: `packages/auth/src/index.ts`
- Create: `packages/auth/src/__tests__/auth-schemas.test.ts`
- Create: `packages/auth/src/__tests__/local-dev-auth-adapter.test.ts`
- Create: `packages/auth/src/__tests__/session-codec.test.ts`
- Create: `packages/auth/src/__tests__/auth-service.test.ts`
- Modify: `pnpm-lock.yaml`

- [x] **Step 1: Create package metadata**

Use dependencies:

```json
{
  "dependencies": {
    "@pine-connect/audit": "workspace:*",
    "jose": "^6.2.3",
    "zod": "^4.2.0"
  }
}
```

- [x] **Step 2: Write failing auth schema tests**

Add tests proving role parsing, user validation, session validation, and AI-client connection validation.

```ts
it('parses required Pine Connect roles', () => {
  expect(pineRoleSchema.options).toEqual([
    'end_user',
    'pine_admin',
    'pine_security_admin',
    'pine_readonly_admin',
  ]);
});

it('rejects users without roles', () => {
  expect(() =>
    pineUserSchema.parse({
      id: '018f3a1a-0000-7000-9000-000000000001',
      authProvider: 'keycloak',
      authSubject: 'keycloak-subject',
      email: 'user@example.com',
      displayName: 'Test User',
      roles: [],
      status: 'active',
    }),
  ).toThrow();
});
```

- [x] **Step 3: Write failing local dev adapter tests**

```ts
it('creates the deterministic local test identity', async () => {
  const adapter = new LocalDevAuthAdapter();
  const identity = await adapter.authenticateLocalUser();

  expect(identity.authProvider).toBe('dev');
  expect(identity.authSubject).toBe('local-test-user');
  expect(identity.roles).toEqual(['end_user']);
});
```

- [x] **Step 4: Write failing session codec tests**

```ts
it('round trips a signed session token', async () => {
  const codec = new JoseSessionCodec('a'.repeat(64));
  const token = await codec.sign({
    sessionId: '018f3a1a-0000-7000-9000-000000000010',
    userId: '018f3a1a-0000-7000-9000-000000000001',
    roles: ['end_user'],
    expiresAt: new Date(Date.now() + 60_000),
  });

  const parsed = await codec.verify(token);

  expect(parsed.userId).toBe('018f3a1a-0000-7000-9000-000000000001');
});

it('rejects tampered session tokens', async () => {
  const codec = new JoseSessionCodec('a'.repeat(64));

  await expect(codec.verify('not-a-session-token')).rejects.toThrow('Invalid Pine Connect session');
});
```

- [x] **Step 5: Write failing auth service tests**

Use in-memory repository and audit writer fakes. Test that local sign-in upserts the user, creates a session, records the AI-client connection when requested, and writes an audit event without sensitive metadata.

```ts
it('creates local user session and AI-client connection', async () => {
  const repository = new InMemoryAuthRepository();
  const auditWriter = new InMemoryAuditWriter();
  const service = new PineAuthService({
    repository,
    auditWriter,
    sessionCodec: new JoseSessionCodec('a'.repeat(64)),
    localDevAuthAdapter: new LocalDevAuthAdapter(),
    now: () => new Date('2026-05-06T00:00:00.000Z'),
    sessionTtlSeconds: 3600,
  });

  const result = await service.continueAsLocalUser({
    requestId: 'req-123',
    environment: 'local',
    aiClient: {
      clientName: 'ChatGPT',
      clientType: 'chatgpt',
      redirectUri: 'https://chat.openai.com/aip/plugin',
      requestedScopes: ['mcp:tools'],
    },
  });

  expect(result.user.email).toBe('local-user@pineconnect.local');
  expect(result.sessionCookieValue).toMatch(/\./u);
  expect(repository.aiClientConnections).toHaveLength(1);
  expect(auditWriter.events.map((event) => event.eventType)).toContain('auth.login_succeeded');
});
```

- [x] **Step 6: Run focused auth tests and confirm failure**

Run:

```bash
pnpm --filter @pine-connect/auth test
```

Expected: FAIL because the auth package does not exist yet.

- [x] **Step 7: Implement auth schemas, ports, local adapter, codec, and service**

Core exported types:

```ts
export const pineRoleSchema = z.enum([
  'end_user',
  'pine_admin',
  'pine_security_admin',
  'pine_readonly_admin',
]);

export const pineUserSchema = z.object({
  id: z.uuid(),
  authProvider: z.enum(['dev', 'keycloak']),
  authSubject: z.string().min(1),
  email: z.email(),
  displayName: z.string().min(1),
  roles: z.array(pineRoleSchema).min(1),
  status: z.enum(['active', 'disabled']),
});

export const aiClientConnectionSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  clientName: z.string().min(1),
  clientType: z.enum(['chatgpt', 'claude', 'local_test', 'unknown']),
  externalClientId: z.string().min(1).nullable(),
  redirectUri: z.string().url().nullable(),
  requestedScopes: z.array(z.string().min(1)),
  grantedScopes: z.array(z.string().min(1)),
  status: z.enum(['active', 'revoked']),
});
```

Core ports:

```ts
export interface AuthRepository {
  upsertUser(input: UpsertUserInput): Promise<PineUser>;
  createSession(input: CreateSessionInput): Promise<PineSession>;
  revokeSession(sessionId: string): Promise<void>;
  createOrUpdateAiClientConnection(input: CreateAiClientConnectionInput): Promise<AiClientConnection>;
  findSessionById(sessionId: string): Promise<PineSessionWithUser | null>;
}

export interface PineIdentityProvider {
  readonly provider: 'dev' | 'keycloak';
}
```

The service writes:

- `auth.login_succeeded` when local or Keycloak auth succeeds.
- `auth.logout_succeeded` when logout revokes a session.
- `auth.session_rejected` when a session is missing, expired, revoked, or invalid.
- `auth.ai_client_connection_recorded` when an AI-client connection record is created or refreshed.

- [x] **Step 8: Verify and commit**

Run:

```bash
pnpm install --frozen-lockfile
pnpm --filter @pine-connect/auth test
pnpm --filter @pine-connect/auth typecheck
```

Commit:

```bash
git add package.json pnpm-lock.yaml packages/auth
git commit -m "feat: add pine auth domain"
```

---

### Task 4: Persist Users, Sessions, AI-Client Connections, And Auth Audit Events

**Files:**

- Create: `packages/db/src/migrations/0004_create_auth_foundation.ts`
- Modify: `packages/db/src/migrator.ts`
- Modify: `packages/db/src/database.ts`
- Modify: `packages/db/src/index.ts`
- Create: `packages/db/src/auth/kysely-auth-repository.ts`
- Create: `packages/db/src/audit/kysely-audit-event-writer.ts`
- Modify: `packages/db/src/__tests__/migration-provider.test.ts`
- Create: `packages/db/src/__tests__/auth-migration-provider.test.ts`
- Create: `packages/db/src/__tests__/auth-repository.test.ts`
- Create: `packages/db/src/__tests__/audit-event-writer.test.ts`
- Modify: `packages/db/package.json`

- [x] **Step 1: Add auth and audit dependencies to DB package**

Add:

```json
"@pine-connect/auth": "workspace:*",
"@pine-connect/audit": "workspace:*"
```

- [x] **Step 2: Write failing migration provider tests**

```ts
it('exposes the auth foundation migration', async () => {
  const provider = createMigrationProvider();
  const migrations = await provider.getMigrations();

  expect(Object.keys(migrations)).toContain('0004_create_auth_foundation');
  expect(typeof migrations['0004_create_auth_foundation']?.up).toBe('function');
  expect(typeof migrations['0004_create_auth_foundation']?.down).toBe('function');
});
```

- [x] **Step 3: Write failing DB repository tests**

In `auth-repository.test.ts`, use `describe.skipIf(process.env.RUN_DB_TESTS !== 'true')`. Cover:

- Upsert same auth provider and subject returns one user.
- Session lookup returns the user and roles.
- Revoked sessions are not treated as active.
- AI-client connection is unique per user and client identity.

```ts
it('upserts users and resolves active sessions with roles', async () => {
  const repository = new KyselyAuthRepository(db);
  const user = await repository.upsertUser({
    authProvider: 'dev',
    authSubject: 'local-test-user',
    email: 'local-user@pineconnect.local',
    displayName: 'Local User',
    roles: ['end_user'],
    status: 'active',
  });

  const session = await repository.createSession({
    userId: user.id,
    sessionHash: 'sha256:test-session',
    expiresAt: new Date(Date.now() + 60_000),
  });

  const resolved = await repository.findSessionById(session.id);

  expect(resolved?.user.roles).toEqual(['end_user']);
});
```

In `audit-event-writer.test.ts`, cover sensitive metadata rejection before persistence.

- [x] **Step 4: Run focused DB tests and confirm failure**

Run:

```bash
pnpm --filter @pine-connect/db test
```

Expected: FAIL because migration and repositories do not exist yet.

- [x] **Step 5: Implement migration**

Create tables:

```sql
create table if not exists pine_users (
  id uuid primary key default gen_random_uuid(),
  auth_provider text not null check (auth_provider in ('dev', 'keycloak')),
  auth_subject text not null,
  email text not null,
  display_name text not null,
  roles jsonb not null check (jsonb_typeof(roles) = 'array'),
  status text not null check (status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz,
  unique (auth_provider, auth_subject)
);

create table if not exists pine_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references pine_users(id) on delete cascade,
  session_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists ai_client_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references pine_users(id) on delete cascade,
  client_name text not null,
  client_type text not null check (client_type in ('chatgpt', 'claude', 'local_test', 'unknown')),
  external_client_id text,
  redirect_uri text,
  requested_scopes jsonb not null default '[]'::jsonb check (jsonb_typeof(requested_scopes) = 'array'),
  granted_scopes jsonb not null default '[]'::jsonb check (jsonb_typeof(granted_scopes) = 'array'),
  status text not null check (status in ('active', 'revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists audit_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  actor_user_id uuid references pine_users(id) on delete set null,
  target_type text not null,
  target_id text,
  request_id text not null,
  environment text not null check (environment in ('local', 'dev', 'uat', 'prod')),
  decision text not null check (decision in ('allow', 'deny', 'error')),
  reason text not null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);
```

Add indexes:

```sql
create index if not exists pine_sessions_user_id_idx on pine_sessions(user_id);
create index if not exists pine_sessions_expires_at_idx on pine_sessions(expires_at);
create index if not exists ai_client_connections_user_id_idx on ai_client_connections(user_id);
create unique index if not exists ai_client_connections_user_client_identity_idx
  on ai_client_connections(user_id, client_type, coalesce(external_client_id, client_name));
create index if not exists audit_events_actor_user_id_idx on audit_events(actor_user_id);
create index if not exists audit_events_created_at_idx on audit_events(created_at);
```

- [x] **Step 6: Implement DB table types and repositories**

Add Kysely table interfaces for `PineUserTable`, `PineSessionTable`, `AiClientConnectionTable`, and `AuditEventTable`.

`KyselyAuthRepository` must:

- Hash session tokens outside logs; store only `sessionHash`.
- Sort AI-client connection reads by `updated_at`.
- Return only safe user/session fields.
- Throw `Error('Pine user not found: <userId>')` for missing user references.

`KyselyAuditEventWriter` must:

- Parse `auditEventSchema` before insert.
- Store only parsed metadata.
- Not log raw event payloads.

- [x] **Step 7: Verify with and without Docker DB**

Run:

```bash
pnpm --filter @pine-connect/db test
pnpm docker:up
set -a; . ./.env; set +a; pnpm db:migrate
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test
pnpm docker:down
```

Expected:

- Default tests pass with DB tests skipped.
- Docker DB tests pass with auth/audit tables.

- [x] **Step 8: Commit**

```bash
git add packages/db
git commit -m "feat: persist pine auth state"
```

---

### Task 5: Add API Auth Routes And Current-User Resolution

**Files:**

- Modify: `apps/api/package.json`
- Modify: `apps/api/src/app.ts`
- Create: `apps/api/src/auth/auth-service-factory.ts`
- Create: `apps/api/src/auth/current-user.ts`
- Create: `apps/api/src/routes/auth-route.ts`
- Create: `apps/api/src/__tests__/auth-route.test.ts`
- Create: `apps/api/src/__tests__/current-user.test.ts`
- Modify: `apps/api/src/__tests__/server.test.ts`
- Modify: `pnpm-lock.yaml`

- [x] **Step 1: Add API dependencies**

Add:

```json
"@fastify/cookie": "^11.0.2",
"@fastify/formbody": "^8.0.2",
"@pine-connect/auth": "workspace:*",
"@pine-connect/audit": "workspace:*",
"@pine-connect/db": "workspace:*",
"openid-client": "^6.8.4"
```

- [x] **Step 2: Write failing route tests**

Cover local dev-auth and production rejection:

```ts
it('continues as local test user when AUTH_MODE=dev and PINE_ENV=local', async () => {
  const app = await buildApiApp(localDevConfig);
  const response = await app.inject({
    method: 'POST',
    url: '/auth/dev/continue',
    headers: { 'x-request-id': 'req-local-auth' },
    payload: {
      clientName: 'ChatGPT',
      clientType: 'chatgpt',
      redirectUri: 'https://chat.openai.com/aip/plugin',
      requestedScopes: ['mcp:tools'],
    },
  });

  expect(response.statusCode).toBe(200);
  expect(response.cookies.some((cookie) => cookie.name === 'pine_connect_session')).toBe(true);
  expect(response.json()).toMatchObject({ user: { email: 'local-user@pineconnect.local' } });
});

it('rejects local dev-auth outside local', async () => {
  const app = await buildApiApp({ ...localDevConfig, environment: 'dev' });
  const response = await app.inject({ method: 'POST', url: '/auth/dev/continue' });

  expect(response.statusCode).toBe(403);
  expect(response.json()).toEqual({
    error: 'local_dev_auth_not_available',
    message: 'Local dev-auth is available only in the local environment.',
  });
});
```

Cover session lookup:

```ts
it('returns the current user from a valid Pine Connect session cookie', async () => {
  const app = await buildApiApp(localDevConfig);
  const signIn = await app.inject({ method: 'POST', url: '/auth/dev/continue' });
  const cookie = signIn.cookies.find((item) => item.name === 'pine_connect_session');

  const response = await app.inject({
    method: 'GET',
    url: '/auth/session',
    cookies: { pine_connect_session: cookie?.value ?? '' },
  });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ authenticated: true });
});
```

- [x] **Step 3: Run API auth tests and confirm failure**

Run:

```bash
pnpm --filter @pine-connect/api test
```

Expected: FAIL because auth routes are not registered.

- [x] **Step 4: Register cookie support**

In `apps/api/src/app.ts`:

```ts
import cookie from '@fastify/cookie';
import formBody from '@fastify/formbody';

await app.register(cookie, {
  secret: config.session.secret,
});
await app.register(formBody);
```

- [x] **Step 5: Implement route contract**

Routes:

```text
GET  /auth/pine-connect/authorize
POST /auth/dev/continue
GET  /auth/keycloak/start
GET  /auth/keycloak/callback
GET  /auth/session
POST /auth/logout
```

Behavior:

- `/auth/pine-connect/authorize` validates query parameters, then redirects to `${APP_BASE_URL}/auth/pine-connect` with safe query parameters.
- `/auth/dev/continue` is enabled only when `PINE_ENV=local` and `AUTH_MODE=dev`. It accepts JSON and `application/x-www-form-urlencoded` form submissions. JSON callers receive a JSON response; browser form callers receive a redirect after the cookie is set.
- `/auth/keycloak/start?mode=login` starts Keycloak login.
- `/auth/keycloak/start?mode=register` starts Keycloak registration.
- `/auth/keycloak/callback` returns a safe `501 keycloak_callback_not_available` placeholder; full authorization-code exchange, user upsert, and session creation are deferred.
- `/auth/session` returns `{ authenticated: false }` when missing and safe user details when present.
- `/auth/logout` revokes the current session and clears the cookie.

Safe user response:

```ts
interface AuthenticatedSessionResponse {
  readonly authenticated: true;
  readonly user: {
    readonly id: string;
    readonly email: string;
    readonly displayName: string;
    readonly roles: readonly PineRole[];
  };
}
```

- [x] **Step 6: Implement Keycloak start adapter behind a port**

Create an adapter called by `PineAuthService`:

```ts
export interface KeycloakAuthAdapter {
  buildAuthorizationUrl(input: {
    mode: 'login' | 'register';
    state: string;
    redirectUri: string;
  }): Promise<string>;
}
```

Implemented scope uses `openid-client` discovery to generate safe Keycloak login and registration authorization URLs. `/auth/keycloak/callback` remains a safe `501 keycloak_callback_not_available` placeholder in Slice 3. Full callback handling, including authorization-code exchange, Keycloak user mapping, user upsert, role mapping, and session creation, is intentionally deferred and must not be treated as completed by this plan.

- [x] **Step 7: Verify and commit**

Run:

```bash
pnpm install --frozen-lockfile
pnpm --filter @pine-connect/api test
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/api lint
```

Commit:

```bash
git add apps/api package.json pnpm-lock.yaml
git commit -m "feat: expose pine auth api routes"
```

---

### Task 6: Add OAuth-Facing Web Auth Screen

**Files:**

- Create: `apps/web/src/lib/public-runtime-config.ts`
- Create: `apps/web/src/app/auth/pine-connect/page.tsx`
- Create: `apps/web/src/app/auth/pine-connect/page.test.tsx`
- Modify: `apps/web/src/app/page.tsx`
- Modify: `apps/web/src/app/page.test.tsx`
- Modify: `apps/web/src/app/globals.css`

- [x] **Step 1: Write failing web tests**

```ts
it('renders login, create-account, and local-dev auth actions', async () => {
  const element = await PineConnectAuthPage({
    searchParams: Promise.resolve({
      client_name: 'ChatGPT',
      redirect_uri: 'https://chat.openai.com/aip/plugin',
    }),
  });

  render(element);

  expect(screen.getByRole('heading', { name: 'Connect Pine Connect' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toContain('/auth/keycloak/start?mode=login');
  expect(screen.getByRole('link', { name: 'Create account' }).getAttribute('href')).toContain('/auth/keycloak/start?mode=register');
  expect(screen.getByRole('button', { name: 'Continue as local test user' })).toBeTruthy();
});
```

- [x] **Step 2: Run focused web tests and confirm failure**

Run:

```bash
pnpm --filter @pine-connect/web test
```

Expected: FAIL because the auth page does not exist.

- [x] **Step 3: Implement public runtime config**

Create `apps/web/src/lib/public-runtime-config.ts`:

```ts
/**
 * Reads browser-facing runtime URLs used by Pine Connect web forms.
 */
export function getPublicApiBaseUrl(): string {
  const value = process.env.NEXT_PUBLIC_API_BASE_URL;

  if (!value) {
    throw new Error('NEXT_PUBLIC_API_BASE_URL is required');
  }

  return value.replace(/\/$/u, '');
}
```

- [x] **Step 4: Implement the auth page**

The page must:

- Keep the first viewport focused on the auth task.
- Show the AI client name when provided.
- Provide Sign in and Create account links to API routes.
- Provide a local dev-auth form that posts to `/auth/dev/continue`.
- Preserve `redirect_uri`, `client_name`, `client_type`, and requested scope fields.
- Avoid showing tokens, raw state, or debug values.

Example form action:

```tsx
const apiBaseUrl = getPublicApiBaseUrl();
const redirectUri = readSearchParam(searchParams, 'redirect_uri');
const clientName = readSearchParam(searchParams, 'client_name') ?? 'AI client';

<form action={`${apiBaseUrl}/auth/dev/continue`} method="post">
  <input type="hidden" name="clientName" value={clientName} />
  <input type="hidden" name="clientType" value={resolveClientType(clientName)} />
  {redirectUri ? <input type="hidden" name="redirectUri" value={redirectUri} /> : null}
  <input type="hidden" name="requestedScopes" value="mcp:tools" />
  <button type="submit">Continue as local test user</button>
</form>
```

- [x] **Step 5: Update dashboard shell status**

Change the home page status from `Auth mode: Dev` hardcoded text to neutral text:

```ts
{ label: 'Auth', value: 'Configured' }
```

Slice 5 can replace this with server-backed auth state.

- [x] **Step 6: Verify and commit**

Run:

```bash
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4000 pnpm --filter @pine-connect/web test
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4000 pnpm --filter @pine-connect/web typecheck
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4000 pnpm --filter @pine-connect/web lint
```

Commit:

```bash
git add apps/web
git commit -m "feat: add pine connect auth web screen"
```

---

### Task 7: Update Keycloak Realm And Local Auth Docs

**Files:**

- Modify: `infra/keycloak/pine-connect-realm.json`
- Create: `docs/development/auth-local-testing.md`
- Modify: `docs/development/local-runtime.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`

- [x] **Step 1: Write JSON validation check command**

Run before editing:

```bash
node -e "JSON.parse(require('node:fs').readFileSync('infra/keycloak/pine-connect-realm.json', 'utf8')); console.log('valid')"
```

Expected: `valid`.

- [x] **Step 2: Update realm JSON**

Apply these changes:

- Add `"registrationAllowed": true`.
- Add redirect URIs for local web and common HTTPS tunnel hosts.
- Keep existing roles:
  - `end_user`
  - `pine_admin`
  - `pine_security_admin`
  - `pine_readonly_admin`
- Add local users:
  - `local-user` with `end_user`
  - `local-admin` with `pine_admin`
  - `local-security-admin` with `pine_security_admin`
  - `local-readonly-admin` with `pine_readonly_admin`

Use deterministic local-only passwords:

```text
local-password
local-admin-password
local-security-password
local-readonly-password
```

- [x] **Step 3: Document local dev-auth flow**

Create `docs/development/auth-local-testing.md` with:

```markdown
# Auth Local Testing

## Modes

`AUTH_MODE=dev` is local-only and shows a local test-user path.
`AUTH_MODE=keycloak` uses the local Keycloak realm from Docker Compose.

## Local Dev-Auth

1. Set `PINE_ENV=local` and `AUTH_MODE=dev`.
2. Set `APP_BASE_URL` to the web URL.
3. Set `API_PUBLIC_URL` and `NEXT_PUBLIC_API_BASE_URL` to the API URL.
4. Open `${APP_BASE_URL}/auth/pine-connect`.
5. Use "Continue as local test user".

## Keycloak Mode

1. Run `pnpm docker:up`.
2. Set `AUTH_MODE=keycloak`.
3. Open `${APP_BASE_URL}/auth/pine-connect`.
4. Use "Sign in" for an existing local user or "Create account" for Keycloak registration.

## HTTPS Tunnel Testing

Set both `APP_BASE_URL` and Keycloak valid redirect URIs to the tunnel host. Set `MCP_PUBLIC_URL` to the tunnel MCP URL. Provider OAuth works locally only when the provider allows the tunnel callback URL.
```

- [x] **Step 4: Update local runtime docs**

Link to `docs/development/auth-local-testing.md` from `docs/development/local-runtime.md` under "Local Auth Note".

- [x] **Step 5: Update product tracker active item**

Record the completed tracker item:

```markdown
- [x] Implement Pine Connect auth and local dev-auth.
```

This item was marked complete after Slice 3 implementation was verified and merged.

- [x] **Step 6: Verify and commit**

Run:

```bash
node -e "JSON.parse(require('node:fs').readFileSync('infra/keycloak/pine-connect-realm.json', 'utf8')); console.log('valid')"
git diff --check
```

Commit:

```bash
git add infra/keycloak/pine-connect-realm.json docs/development/auth-local-testing.md docs/development/local-runtime.md docs/product/2026-05-05-pine-connect-phase-tracker.md
git commit -m "docs: document pine auth local testing"
```

---

### Task 8: End-To-End Local Verification And Slice Completion

**Files:**

- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`
- Modify: `docs/superpowers/plans/2026-05-06-slice-3-pine-connect-auth-local-dev-auth.md`

- [x] **Step 1: Run full verification**

Run:

```bash
pnpm verify
pnpm build
git diff --check
```

Expected: all pass.

- [x] **Step 2: Run Docker-backed migration and DB tests**

Run:

```bash
pnpm docker:up
set -a; . ./.env; set +a; pnpm db:migrate
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test
pnpm docker:down
```

Expected:

- Migration output includes `0004_create_auth_foundation: Success`.
- DB tests pass with auth and audit tests enabled.
- Docker Compose has no running services after `pnpm docker:down`.

- [x] **Step 3: Verify local dev-auth route manually**

Start API:

```bash
set -a; . ./.env; set +a; pnpm dev:api
```

In another terminal:

```bash
curl -i -X POST http://127.0.0.1:4000/auth/dev/continue \
  -H 'content-type: application/json' \
  -H 'x-request-id: req-manual-local-auth' \
  --data '{"clientName":"ChatGPT","clientType":"chatgpt","requestedScopes":["mcp:tools"]}'
```

Expected:

- HTTP 200.
- `set-cookie` includes the configured session cookie name.
- Response body includes authenticated local user fields and no token values.

- [x] **Step 4: Verify web auth page manually**

Start web:

```bash
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4000 pnpm dev:web
```

Open:

```text
http://localhost:3000/auth/pine-connect?client_name=ChatGPT&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin
```

Expected:

- Page shows Sign in, Create account, and Continue as local test user actions.
- No token, cookie, authorization code, or raw state appears on screen.

- [x] **Step 5: Complete compliance review**

Record the review result in this plan under a "Completion Notes" section:

```text
Audit eligibility: applicable
Audit compliance: passed for implemented local dev-auth, logout, session/session rejection, and AI-client connection events because those flows write audit events through the audit writer with sensitive metadata validation. Keycloak auth-start generates safe redirect/start behavior but does not write audit events. This does not claim successful Keycloak callback audit coverage while callback persistence remains deferred.
Observability eligibility: applicable
Observability compliance: passed for implemented local dev-auth, logout, session, AI-client connection, Keycloak auth-start, and safe callback placeholder paths because auth routes preserve request IDs, use structured Fastify logging, and return safe errors without raw OIDC/session data. This does not claim successful Keycloak callback observability coverage while callback persistence remains deferred.
```

- [x] **Step 6: Mark Slice 3 complete in roadmap**

In `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`, confirm:

```markdown
- [x] Slice 3: Pine Connect Auth And Local Dev Auth
```

- [x] **Step 7: Final commit**

```bash
git add docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md docs/superpowers/plans/2026-05-06-slice-3-pine-connect-auth-local-dev-auth.md
git commit -m "docs: mark slice 3 auth complete"
```

---

## Review Checklist

Before implementation is considered complete, checked items apply to implemented local dev-auth, session, Keycloak start URL, OAuth-facing auth page, and safe callback placeholder behavior. They do not claim full Keycloak callback session creation.

- [x] Auth package exports only domain/service APIs and no Fastify/Next.js code.
- [x] API route handlers do not own auth business decisions.
- [x] DB repositories do not return secrets or session hashes to routes.
- [x] Keycloak raw tokens and authorization codes are not persisted.
- [x] Session cookie is HTTP-only and signed.
- [x] Local dev-auth is impossible outside `PINE_ENV=local`.
- [x] Auth events are audited with masked metadata.
- [x] Auth errors include request ID and safe diagnostic reason.
- [x] `pnpm verify`, `pnpm build`, and Docker-backed DB tests pass.
- [x] Documentation covers local dev-auth, Keycloak mode, and HTTPS tunnel testing.

## Completion Notes

Completed on 2026-05-06 after fresh verification from `.env.example` because no local `.env` file was present.

Scope boundary: Slice 3 is complete for Pine Connect auth foundation, local dev-auth, session persistence, auth audit foundation, Keycloak start URL generation, and the OAuth-facing auth page. Full Keycloak callback session creation remains intentionally deferred; `/auth/keycloak/callback` returns a safe `501 keycloak_callback_not_available` placeholder in this slice.

Verification evidence:

- `set -a; . ./.env.example; set +a; pnpm verify` exited 0; workspace tests, typecheck, and lint passed.
- `set -a; . ./.env.example; set +a; pnpm build` exited 0; all workspace builds passed, including the Next.js production build.
- `git diff --check` exited 0.
- Standard Docker Compose ports 5432 and 6379 were occupied by unrelated `agenticorg-*` containers, so DB verification used isolated container `pine-connect-task8-postgres` on host port 55432.
- `DATABASE_URL=postgres://pine:pinedev@127.0.0.1:55432/pine_connect pnpm db:migrate` exited 0 and included `0004_create_auth_foundation: Success`.
- `DATABASE_URL=postgres://pine:pinedev@127.0.0.1:55432/pine_connect RUN_DB_TESTS=true pnpm --filter @pine-connect/db test` exited 0 with 9 test files and 25 tests passed.
- Manual `POST /auth/dev/continue` returned HTTP 200, set `pine_connect_session`, and returned only authenticated local user fields without token values.
- Manual web fetch of `/auth/pine-connect?client_name=ChatGPT&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin` on alternate port 3001 showed Sign in, Create account, and Continue as local test user, with no visible token, cookie, authorization code, or raw state strings.

Audit eligibility: applicable
Audit compliance: passed for implemented local dev-auth, logout, session/session rejection, and AI-client connection events because those flows write audit events through the audit writer with sensitive metadata validation, and Docker-backed audit DB tests passed with `RUN_DB_TESTS=true`. Keycloak auth-start generates safe redirect/start behavior but does not write audit events. This does not claim successful Keycloak callback audit coverage while callback persistence remains deferred behind the safe 501 placeholder.
Observability eligibility: applicable
Observability compliance: passed for implemented local dev-auth, logout, session, AI-client connection, Keycloak auth-start, and safe callback placeholder paths because auth routes preserve request IDs, use structured Fastify logging with redaction, and return safe errors without raw OIDC/session data. This does not claim successful Keycloak callback observability coverage while callback persistence remains deferred.

Cleanup:

- API dev server was stopped after the manual dev-auth route check.
- Web dev server on port 3001 was stopped after the manual auth page check.
- Isolated DB container `pine-connect-task8-postgres` was stopped and removed after verification.

## Execution Handoff

Plan complete. Execute with subagent-driven development, one fresh worker per task, and a review checkpoint after each task. Each worker must edit only the files listed for its assigned task, follow `docs/engineering/agent-development-process.md`, and commit its own completed task.
