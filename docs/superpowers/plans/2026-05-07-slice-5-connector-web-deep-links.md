# Slice 5 Connector Web And Deep Links Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the authenticated user connector portal and secure, short-lived deep links returned by Pine Connect MCP management tools.

**Architecture:** Add a pure `@pine-connect/deep-links` package for token lifecycle rules, keep Redis and audit wiring inside the API app, and keep the MCP gateway package infrastructure-free by injecting a management-link port. The web app remains a browser-driven user portal that calls the API with `credentials: 'include'` so API-owned HTTP-only session cookies work in local, UAT, and production deployments.

**Tech Stack:** TypeScript, pnpm workspaces, Zod, Vitest, Fastify, Kysely/PostgreSQL, ioredis, Next.js App Router, React Testing Library.

---

## Required Repo Standards

Every implementation agent must read and follow:

- `docs/engineering/agent-development-process.md`
- `docs/superpowers/specs/2026-05-07-slice-5-connector-web-deep-links-design.md`
- `docs/product/2026-05-05-pine-connect-product.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

The process file is mandatory repo policy, not background reading. Before any subagent or inline worker starts a task, it must explicitly confirm that it has read `docs/engineering/agent-development-process.md` and must follow its workflow for TDD, spec compliance, audit compliance, observability compliance, code quality review, verification, commit hygiene, and completion reporting.

If dedicated audit, observability, security, or code-quality helper tools are available in the active agent environment, the implementation agent must use them when the change is eligible. If a dedicated helper tool is not available, the agent must perform the equivalent manual check described in `docs/engineering/agent-development-process.md` and record the result in the task completion notes.

Required gates for each task:

- TDD red/green/refactor.
- Focused tests before broad tests.
- Audit eligibility check.
- Observability eligibility check.
- Audit compliance check when audit eligibility is applicable.
- Observability compliance check when observability eligibility is applicable.
- Code quality and module-boundary check.
- Focused commit at the end of each completed task.

Each task completion report must include this exact compliance block:

```text
Audit eligibility: applicable/not applicable
Audit compliance: passed/not applicable
Observability eligibility: applicable/not applicable
Observability compliance: passed/not applicable
```

If either eligibility result is `applicable` and the corresponding compliance result is not `passed`, the task is not complete and must not be merged or marked done.

## Slice Boundaries

Build in this slice:

- User-facing connector catalog and detail pages.
- Authenticated connector catalog/detail API routes.
- Deep-link creation from MCP management helper tools.
- Deep-link consumption from web connect/permissions pages.
- Redis-backed deep-link operational state.
- Audit events for catalog access and deep-link create/consume/deny.

Do not build in this slice:

- Provider OAuth callback completion.
- Provider token vault storage.
- Durable connection records.
- Durable per-tool permission grants.
- Admin registry mutation screens.

When UI says a connector or permission action is not yet persisted, use wording like `Connection persistence arrives in Slice 6.` This is a product boundary, not an unfinished code path.

## File Structure

Create:

- `packages/deep-links/package.json` - workspace package metadata.
- `packages/deep-links/tsconfig.json` - package TypeScript config.
- `packages/deep-links/tsconfig.build.json` - package build config.
- `packages/deep-links/vitest.config.ts` - package test config.
- `packages/deep-links/src/index.ts` - public exports.
- `packages/deep-links/src/deep-link-schemas.ts` - Zod schemas and exported action/result types.
- `packages/deep-links/src/deep-link-service.ts` - token generation, hashing, expiry, target validation, and consume policy.
- `packages/deep-links/src/__tests__/deep-link-service.test.ts` - domain tests.
- `apps/api/src/deep-links/in-memory-deep-link-store.ts` - test adapter.
- `apps/api/src/deep-links/redis-deep-link-store.ts` - ioredis-backed store.
- `apps/api/src/deep-links/registry-connector-target-resolver.ts` - validates active connector target in current environment.
- `apps/api/src/deep-links/deep-link-audit.ts` - masked audit-event helpers.
- `apps/api/src/deep-links/management-link-provider.ts` - API adapter used by MCP gateway to create web links.
- `apps/api/src/routes/connector-route.ts` - catalog/detail routes.
- `apps/api/src/routes/connector-deep-link-route.ts` - deep-link consume route.
- `apps/api/src/__tests__/connector-route.test.ts` - catalog/detail route tests.
- `apps/api/src/__tests__/connector-deep-link-route.test.ts` - consume route tests.
- `apps/api/src/__tests__/redis-deep-link-store.test.ts` - Redis adapter contract tests with fake Redis.
- `apps/web/src/lib/connector-api-client.ts` - browser API client.
- `apps/web/src/components/user-portal-shell.tsx` - shared user portal shell.
- `apps/web/src/components/connector-catalog-view.tsx` - client-side catalog list.
- `apps/web/src/components/connector-detail-view.tsx` - client-side detail view.
- `apps/web/src/components/connector-action-view.tsx` - client-side connect/permissions state view.
- `apps/web/src/app/connectors/page.tsx` - connector catalog route.
- `apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/page.tsx` - connector detail route.
- `apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/connect/page.tsx` - connect deep-link route.
- `apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/permissions/page.tsx` - permissions deep-link route.
- `apps/web/src/components/__tests__/connector-catalog-view.test.tsx` - catalog UI tests.
- `apps/web/src/components/__tests__/connector-detail-view.test.tsx` - detail UI tests.
- `apps/web/src/components/__tests__/connector-action-view.test.tsx` - action/deep-link UI tests.

Modify:

- `.env.example` - add `DEEP_LINK_TTL_SECONDS=600`.
- `tsconfig.base.json` - add `@pine-connect/deep-links` path.
- `packages/config/src/config-schema.ts` - parse `deepLinks.ttlSeconds`.
- `packages/config/src/__tests__/config-schema.test.ts` - config tests.
- `apps/api/package.json` - add `@pine-connect/deep-links` and `ioredis`.
- `apps/api/src/app.ts` - validate service bundle and register connector routes.
- `apps/api/src/runtime/api-service-factory.ts` - create Redis client, deep-link service, audit writer, and close both DB/Redis.
- `apps/api/src/routes/mcp-route.ts` - inject management-link provider into MCP gateway.
- `apps/api/src/__tests__/api-service-factory.test.ts` - service bundle validation tests.
- `apps/api/src/__tests__/mcp-route.test.ts` - MCP tools return real deep links.
- `packages/mcp-gateway/package.json` - add `@pine-connect/deep-links` only if shared action types are imported; otherwise keep it unchanged.
- `packages/mcp-gateway/src/mcp-gateway-service.ts` - add management-link port and call it.
- `packages/mcp-gateway/src/__tests__/management-tools.test.ts` - link-provider tests.
- `apps/web/src/app/page.tsx` - make home route the user connector portal entry.
- `apps/web/src/app/page.test.tsx` - home route tests.
- `apps/web/src/app/globals.css` - operational user portal styling.
- `docs/development/local-runtime.md` - local deep-link test commands.
- `docs/development/mcp-local-testing.md` - MCP tools returning deep links.
- `docs/product/2026-05-05-pine-connect-phase-tracker.md` - mark Slice 5 progress when complete.

## Task 1: Config And Deep-Link Domain Package

**Files:**

- Create: `packages/deep-links/package.json`
- Create: `packages/deep-links/tsconfig.json`
- Create: `packages/deep-links/tsconfig.build.json`
- Create: `packages/deep-links/vitest.config.ts`
- Create: `packages/deep-links/src/index.ts`
- Create: `packages/deep-links/src/deep-link-schemas.ts`
- Create: `packages/deep-links/src/deep-link-service.ts`
- Test: `packages/deep-links/src/__tests__/deep-link-service.test.ts`
- Modify: `tsconfig.base.json`
- Modify: `packages/config/src/config-schema.ts`
- Test: `packages/config/src/__tests__/config-schema.test.ts`
- Modify: `.env.example`

- [x] **Step 1: Write failing config tests**

Add these assertions to `packages/config/src/__tests__/config-schema.test.ts`:

```ts
it('loads deep-link TTL settings', () => {
  const config = loadConfigFromEnv({
    ...validEnv,
    DEEP_LINK_TTL_SECONDS: '900',
  });

  expect(config.deepLinks.ttlSeconds).toBe(900);
});

it('rejects deep-link TTL values below 60 seconds', () => {
  expect(() =>
    loadConfigFromEnv({
      ...validEnv,
      DEEP_LINK_TTL_SECONDS: '59',
    }),
  ).toThrow(/DEEP_LINK_TTL_SECONDS/);
});
```

- [x] **Step 2: Run config tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/config test -- --runInBand
```

Expected: fail because `config.deepLinks` does not exist or `DEEP_LINK_TTL_SECONDS` is not parsed.

- [x] **Step 3: Implement config parsing**

In `packages/config/src/config-schema.ts`, add `DEEP_LINK_TTL_SECONDS` to `rawConfigSchema`:

```ts
DEEP_LINK_TTL_SECONDS: ttlSecondsSchema.default(600),
```

Add the parsed config shape:

```ts
readonly deepLinks: {
  readonly ttlSeconds: number;
};
```

Return it from `loadConfigFromEnv`:

```ts
deepLinks: {
  ttlSeconds: parsed.DEEP_LINK_TTL_SECONDS,
},
```

Add this line to `.env.example`:

```dotenv
DEEP_LINK_TTL_SECONDS=600
```

- [x] **Step 4: Run config tests and verify green**

Run:

```bash
pnpm --filter @pine-connect/config test -- --runInBand
```

Expected: pass.

- [x] **Step 5: Scaffold the deep-links package**

Create `packages/deep-links/package.json`:

```json
{
  "name": "@pine-connect/deep-links",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "lint": "eslint src vitest.config.ts"
  },
  "dependencies": {
    "@pine-connect/registry": "workspace:*",
    "zod": "^3.25.76"
  }
}
```

Create `packages/deep-links/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "lib": ["ES2022"]
  },
  "include": ["src/**/*.ts", "vitest.config.ts"]
}
```

Create `packages/deep-links/tsconfig.build.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src/**/*.ts"],
  "exclude": ["src/**/*.test.ts"]
}
```

Create `packages/deep-links/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      reporter: ['text', 'lcov'],
    },
  },
});
```

Add this path to `tsconfig.base.json`:

```json
"@pine-connect/deep-links": ["packages/deep-links/src/index.ts"]
```

- [x] **Step 6: Write failing deep-link domain tests**

Create `packages/deep-links/src/__tests__/deep-link-service.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import {
  DeepLinkService,
  type DeepLinkRecord,
  type DeepLinkStore,
  type DeepLinkTargetResolver,
} from '../index.js';

const fixedNow = new Date('2026-05-07T00:00:00.000Z');
const userId = '11111111-1111-4111-8111-111111111111';

function createStore(): DeepLinkStore & { readonly records: Map<string, DeepLinkRecord> } {
  const records = new Map<string, DeepLinkRecord>();

  return {
    records,
    async save(record) {
      records.set(record.tokenHash, record);
    },
    async consume(input) {
      const record = records.get(input.tokenHash) ?? null;
      if (
        record === null ||
        record.consumedAt !== null ||
        record.expiresAt <= input.now ||
        record.userId !== input.userId ||
        record.action !== input.action ||
        record.providerSlug !== input.providerSlug ||
        record.mcpServerSlug !== input.mcpServerSlug
      ) {
        return null;
      }

      const consumed = { ...record, consumedAt: input.now };
      records.set(input.tokenHash, consumed);
      return consumed;
    },
  };
}

function createResolver(result = true): DeepLinkTargetResolver {
  return {
    connectorExists: vi.fn(() => Promise.resolve(result)),
  };
}

describe('DeepLinkService', () => {
  it('creates an opaque token and stores only its hash', async () => {
    const store = createStore();
    const service = new DeepLinkService({
      store,
      targetResolver: createResolver(),
      now: () => fixedNow,
      tokenBytes: 32,
      ttlSeconds: 600,
    });

    const result = await service.create({
      userId,
      action: 'connect_connector',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
    });

    expect(result.status).toBe('created');
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/u);
    expect(store.records.size).toBe(1);
    expect([...store.records.values()][0]).toMatchObject({
      userId,
      action: 'connect_connector',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      consumedAt: null,
    });
    expect([...store.records.values()][0]?.tokenHash).not.toBe(result.token);
  });

  it('rejects create when the connector target is unavailable', async () => {
    const service = new DeepLinkService({
      store: createStore(),
      targetResolver: createResolver(false),
      now: () => fixedNow,
      tokenBytes: 32,
      ttlSeconds: 600,
    });

    await expect(
      service.create({
        userId,
        action: 'connect_connector',
        environment: 'local',
        providerSlug: 'swiggy',
        mcpServerSlug: 'missing',
      }),
    ).resolves.toEqual({ status: 'target_unavailable' });
  });

  it('consumes a valid token only once for the matching user and target', async () => {
    const store = createStore();
    const service = new DeepLinkService({
      store,
      targetResolver: createResolver(),
      now: () => fixedNow,
      tokenBytes: 32,
      ttlSeconds: 600,
    });
    const created = await service.create({
      userId,
      action: 'manage_permissions',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
    });
    if (created.status !== 'created') {
      throw new Error('expected created deep link');
    }

    await expect(
      service.consume({
        token: created.token,
        userId,
        action: 'manage_permissions',
        environment: 'local',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      }),
    ).resolves.toMatchObject({ status: 'consumed' });
    await expect(
      service.consume({
        token: created.token,
        userId,
        action: 'manage_permissions',
        environment: 'local',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      }),
    ).resolves.toEqual({ status: 'invalid_or_expired' });
  });

  it('returns a safe result for wrong-user consumption without exposing the token', async () => {
    const store = createStore();
    const service = new DeepLinkService({
      store,
      targetResolver: createResolver(),
      now: () => fixedNow,
      tokenBytes: 32,
      ttlSeconds: 600,
    });
    const created = await service.create({
      userId,
      action: 'connect_connector',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
    });
    if (created.status !== 'created') {
      throw new Error('expected created deep link');
    }

    const result = await service.consume({
      token: created.token,
      userId: '22222222-2222-4222-8222-222222222222',
      action: 'connect_connector',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
    });

    expect(result).toEqual({ status: 'invalid_or_expired' });
    expect(JSON.stringify(result)).not.toContain(created.token);
  });
});
```

- [x] **Step 7: Run deep-link tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/deep-links test -- --runInBand
```

Expected: fail because package exports and service do not exist yet.

- [x] **Step 8: Implement deep-link schemas**

Create `packages/deep-links/src/deep-link-schemas.ts`:

```ts
import { endpointEnvironments, slugSchema } from '@pine-connect/registry';
import { z } from 'zod';

export const deepLinkActions = ['connect_connector', 'manage_permissions'] as const;
export const deepLinkActionSchema = z.enum(deepLinkActions);
export const deepLinkTokenSchema = z.string().min(32).max(512).regex(/^[A-Za-z0-9_-]+$/u);

export type DeepLinkAction = z.infer<typeof deepLinkActionSchema>;

export const deepLinkTargetSchema = z.object({
  environment: z.enum(endpointEnvironments),
  providerSlug: slugSchema,
  mcpServerSlug: slugSchema,
});

export const createDeepLinkInputSchema = deepLinkTargetSchema.extend({
  userId: z.string().uuid(),
  action: deepLinkActionSchema,
});

export const consumeDeepLinkInputSchema = createDeepLinkInputSchema.extend({
  token: deepLinkTokenSchema,
});

export type DeepLinkTarget = z.infer<typeof deepLinkTargetSchema>;
export type CreateDeepLinkInput = z.infer<typeof createDeepLinkInputSchema>;
export type ConsumeDeepLinkInput = z.infer<typeof consumeDeepLinkInputSchema>;
```

- [x] **Step 9: Implement deep-link service**

Create `packages/deep-links/src/deep-link-service.ts`:

```ts
import { createHash, randomBytes } from 'node:crypto';
import {
  consumeDeepLinkInputSchema,
  createDeepLinkInputSchema,
  type ConsumeDeepLinkInput,
  type CreateDeepLinkInput,
  type DeepLinkAction,
} from './deep-link-schemas.js';

export interface DeepLinkRecord {
  readonly tokenHash: string;
  readonly userId: string;
  readonly action: DeepLinkAction;
  readonly environment: CreateDeepLinkInput['environment'];
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly consumedAt: Date | null;
}

export interface ConsumeStoredDeepLinkInput {
  readonly tokenHash: string;
  readonly userId: string;
  readonly action: DeepLinkAction;
  readonly environment: CreateDeepLinkInput['environment'];
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly now: Date;
}

export interface DeepLinkStore {
  save(record: DeepLinkRecord, ttlSeconds: number): Promise<void>;
  consume(input: ConsumeStoredDeepLinkInput): Promise<DeepLinkRecord | null>;
}

export interface DeepLinkTargetResolver {
  connectorExists(input: CreateDeepLinkInput): Promise<boolean>;
}

export interface DeepLinkServiceOptions {
  readonly store: DeepLinkStore;
  readonly targetResolver: DeepLinkTargetResolver;
  readonly now: () => Date;
  readonly ttlSeconds: number;
  readonly tokenBytes?: number;
}

export type CreateDeepLinkResult =
  | { readonly status: 'created'; readonly token: string; readonly expiresAt: Date }
  | { readonly status: 'target_unavailable' };

export type ConsumeDeepLinkResult =
  | { readonly status: 'consumed'; readonly record: DeepLinkRecord }
  | { readonly status: 'invalid_or_expired' }
  | { readonly status: 'target_unavailable' };

export class DeepLinkService {
  private readonly tokenBytes: number;

  constructor(private readonly options: DeepLinkServiceOptions) {
    this.tokenBytes = options.tokenBytes ?? 32;
  }

  async create(input: CreateDeepLinkInput): Promise<CreateDeepLinkResult> {
    const parsed = createDeepLinkInputSchema.parse(input);
    const targetExists = await this.options.targetResolver.connectorExists(parsed);
    if (!targetExists) {
      return { status: 'target_unavailable' };
    }

    const token = randomBytes(this.tokenBytes).toString('base64url');
    const createdAt = this.options.now();
    const expiresAt = new Date(createdAt.getTime() + this.options.ttlSeconds * 1000);
    await this.options.store.save(
      {
        tokenHash: hashDeepLinkToken(token),
        userId: parsed.userId,
        action: parsed.action,
        environment: parsed.environment,
        providerSlug: parsed.providerSlug,
        mcpServerSlug: parsed.mcpServerSlug,
        createdAt,
        expiresAt,
        consumedAt: null,
      },
      this.options.ttlSeconds,
    );

    return { status: 'created', token, expiresAt };
  }

  async consume(input: ConsumeDeepLinkInput): Promise<ConsumeDeepLinkResult> {
    const parsed = consumeDeepLinkInputSchema.parse(input);
    const now = this.options.now();
    const record = await this.options.store.consume({
      tokenHash: hashDeepLinkToken(parsed.token),
      userId: parsed.userId,
      action: parsed.action,
      environment: parsed.environment,
      providerSlug: parsed.providerSlug,
      mcpServerSlug: parsed.mcpServerSlug,
      now,
    });

    if (record === null) {
      return { status: 'invalid_or_expired' };
    }

    const targetExists = await this.options.targetResolver.connectorExists(parsed);
    if (!targetExists) {
      return { status: 'target_unavailable' };
    }

    return { status: 'consumed', record };
  }
}

export function hashDeepLinkToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
```

- [x] **Step 10: Export package API**

Create `packages/deep-links/src/index.ts`:

```ts
export * from './deep-link-schemas.js';
export * from './deep-link-service.js';
```

- [x] **Step 11: Run package checks**

Run:

```bash
pnpm --filter @pine-connect/deep-links test -- --runInBand
pnpm --filter @pine-connect/deep-links typecheck
pnpm --filter @pine-connect/deep-links lint
```

Expected: all pass.

- [x] **Step 12: Commit domain package**

Run:

```bash
git add .env.example tsconfig.base.json packages/config packages/deep-links
git commit -m "feat: add deep-link domain package"
```

## Task 2: API Deep-Link Stores, Service Factory, And Audit Helpers

**Files:**

- Create: `apps/api/src/deep-links/in-memory-deep-link-store.ts`
- Create: `apps/api/src/deep-links/redis-deep-link-store.ts`
- Create: `apps/api/src/deep-links/registry-connector-target-resolver.ts`
- Create: `apps/api/src/deep-links/deep-link-audit.ts`
- Test: `apps/api/src/__tests__/redis-deep-link-store.test.ts`
- Modify: `apps/api/package.json`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/app.ts`
- Test: `apps/api/src/__tests__/api-service-factory.test.ts`

- [x] **Step 1: Add dependencies**

Run:

```bash
pnpm add @pine-connect/deep-links@workspace:* ioredis --filter @pine-connect/api
```

Expected: `apps/api/package.json` and `pnpm-lock.yaml` update.

- [x] **Step 2: Write failing Redis store tests**

Create `apps/api/src/__tests__/redis-deep-link-store.test.ts`:

```ts
import type { DeepLinkRecord } from '@pine-connect/deep-links';
import { describe, expect, it, vi } from 'vitest';
import { RedisDeepLinkStore, type RedisCommandClient } from '../deep-links/redis-deep-link-store.js';

const record: DeepLinkRecord = {
  tokenHash: 'abc123hash',
  userId: '11111111-1111-4111-8111-111111111111',
  action: 'connect_connector',
  environment: 'local',
  providerSlug: 'swiggy',
  mcpServerSlug: 'instamart',
  createdAt: new Date('2026-05-07T00:00:00.000Z'),
  expiresAt: new Date('2026-05-07T00:10:00.000Z'),
  consumedAt: null,
};

function createRedis(result: string | null = null): RedisCommandClient {
  return {
    set: vi.fn(() => Promise.resolve('OK')),
    eval: vi.fn(() => Promise.resolve(result)),
  };
}

describe('RedisDeepLinkStore', () => {
  it('saves deep links under token hash keys with TTL', async () => {
    const redis = createRedis();
    const store = new RedisDeepLinkStore(redis);

    await store.save(record, 600);

    expect(redis.set).toHaveBeenCalledWith(
      'pine-connect:deep-link:abc123hash',
      expect.stringContaining('"providerSlug":"swiggy"'),
      'EX',
      600,
      'NX',
    );
    expect(JSON.stringify((redis.set as ReturnType<typeof vi.fn>).mock.calls)).not.toContain(
      'raw-token',
    );
  });

  it('atomically consumes only a matching unexpired record', async () => {
    const redis = createRedis(JSON.stringify(record));
    const store = new RedisDeepLinkStore(redis);

    const consumed = await store.consume({
      tokenHash: record.tokenHash,
      userId: record.userId,
      action: record.action,
      environment: record.environment,
      providerSlug: record.providerSlug,
      mcpServerSlug: record.mcpServerSlug,
      now: new Date('2026-05-07T00:01:00.000Z'),
    });

    expect(consumed).toMatchObject({
      tokenHash: record.tokenHash,
      providerSlug: 'swiggy',
      consumedAt: new Date('2026-05-07T00:01:00.000Z'),
    });
    expect(redis.eval).toHaveBeenCalledOnce();
  });

  it('returns null for missing or non-matching records', async () => {
    const store = new RedisDeepLinkStore(createRedis(null));

    await expect(
      store.consume({
        tokenHash: record.tokenHash,
        userId: record.userId,
        action: record.action,
        environment: record.environment,
        providerSlug: record.providerSlug,
        mcpServerSlug: record.mcpServerSlug,
        now: new Date('2026-05-07T00:01:00.000Z'),
      }),
    ).resolves.toBeNull();
  });
});
```

- [x] **Step 3: Run Redis store tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/redis-deep-link-store.test.ts --runInBand
```

Expected: fail because `RedisDeepLinkStore` does not exist.

- [x] **Step 4: Implement in-memory store**

Create `apps/api/src/deep-links/in-memory-deep-link-store.ts`:

```ts
import type {
  ConsumeStoredDeepLinkInput,
  DeepLinkRecord,
  DeepLinkStore,
} from '@pine-connect/deep-links';

export class InMemoryDeepLinkStore implements DeepLinkStore {
  private readonly records = new Map<string, DeepLinkRecord>();

  async save(record: DeepLinkRecord): Promise<void> {
    this.records.set(record.tokenHash, record);
  }

  async consume(input: ConsumeStoredDeepLinkInput): Promise<DeepLinkRecord | null> {
    const record = this.records.get(input.tokenHash) ?? null;
    if (
      record === null ||
      record.consumedAt !== null ||
      record.expiresAt <= input.now ||
      record.userId !== input.userId ||
      record.action !== input.action ||
      record.environment !== input.environment ||
      record.providerSlug !== input.providerSlug ||
      record.mcpServerSlug !== input.mcpServerSlug
    ) {
      return null;
    }

    const consumed = { ...record, consumedAt: input.now };
    this.records.set(input.tokenHash, consumed);
    return consumed;
  }
}
```

- [x] **Step 5: Implement Redis store**

Create `apps/api/src/deep-links/redis-deep-link-store.ts`:

```ts
import type {
  ConsumeStoredDeepLinkInput,
  DeepLinkRecord,
  DeepLinkStore,
} from '@pine-connect/deep-links';

export interface RedisCommandClient {
  set(
    key: string,
    value: string,
    mode: 'EX',
    seconds: number,
    condition: 'NX',
  ): Promise<'OK' | null>;
  eval(script: string, keys: number, key: string, expected: string): Promise<unknown>;
}

const keyPrefix = 'pine-connect:deep-link:';

export class RedisDeepLinkStore implements DeepLinkStore {
  constructor(private readonly redis: RedisCommandClient) {}

  async save(record: DeepLinkRecord, ttlSeconds: number): Promise<void> {
    await this.redis.set(`${keyPrefix}${record.tokenHash}`, JSON.stringify(serialize(record)), 'EX', ttlSeconds, 'NX');
  }

  async consume(input: ConsumeStoredDeepLinkInput): Promise<DeepLinkRecord | null> {
    const expected = JSON.stringify({
      userId: input.userId,
      action: input.action,
      environment: input.environment,
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      now: input.now.toISOString(),
    });
    const result = await this.redis.eval(consumeScript, 1, `${keyPrefix}${input.tokenHash}`, expected);
    if (typeof result !== 'string') {
      return null;
    }

    return deserialize(JSON.parse(result) as SerializedDeepLinkRecord);
  }
}

interface SerializedDeepLinkRecord {
  readonly tokenHash: string;
  readonly userId: string;
  readonly action: DeepLinkRecord['action'];
  readonly environment: DeepLinkRecord['environment'];
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly consumedAt: string | null;
}

function serialize(record: DeepLinkRecord): SerializedDeepLinkRecord {
  return {
    ...record,
    createdAt: record.createdAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
    consumedAt: record.consumedAt?.toISOString() ?? null,
  };
}

function deserialize(record: SerializedDeepLinkRecord): DeepLinkRecord {
  return {
    ...record,
    createdAt: new Date(record.createdAt),
    expiresAt: new Date(record.expiresAt),
    consumedAt: record.consumedAt === null ? null : new Date(record.consumedAt),
  };
}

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
if record.userId ~= expected.userId then
  return nil
end
if record.action ~= expected.action then
  return nil
end
if record.environment ~= expected.environment then
  return nil
end
if record.providerSlug ~= expected.providerSlug then
  return nil
end
if record.mcpServerSlug ~= expected.mcpServerSlug then
  return nil
end
record.consumedAt = expected.now
redis.call('SET', KEYS[1], cjson.encode(record), 'KEEPTTL')
return cjson.encode(record)
`;
```

- [x] **Step 6: Run Redis store tests and verify green**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/redis-deep-link-store.test.ts --runInBand
```

Expected: pass.

- [x] **Step 7: Write failing service factory tests**

Update `apps/api/src/__tests__/api-service-factory.test.ts`:

```ts
function createDeepLinkService(): ApiServiceBundle['deepLinkService'] {
  return {
    create: vi.fn(),
    consume: vi.fn(),
  };
}

function createAuditWriter(): ApiServiceBundle['auditWriter'] {
  return {
    write: vi.fn(() => Promise.resolve()),
  };
}
```

Update valid service bundles in the test file to include:

```ts
deepLinkService: createDeepLinkService(),
auditWriter: createAuditWriter(),
```

Add invalid validation cases:

```ts
['missing deep-link service', { authService: createAuthService(), registryRepository: createRegistryRepository(), auditWriter: createAuditWriter() }],
['invalid audit writer', { authService: createAuthService(), registryRepository: createRegistryRepository(), deepLinkService: createDeepLinkService(), auditWriter: {} }],
```

- [x] **Step 8: Run service factory tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/api-service-factory.test.ts --runInBand
```

Expected: fail because `ApiServiceBundle` does not expose `deepLinkService` or `auditWriter`.

- [x] **Step 9: Implement target resolver and audit helpers**

Create `apps/api/src/deep-links/registry-connector-target-resolver.ts`:

```ts
import type { CreateDeepLinkInput, DeepLinkTargetResolver } from '@pine-connect/deep-links';
import { RegistryConnectorCatalog } from '../mcp/registry-connector-catalog.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

export class RegistryConnectorTargetResolver implements DeepLinkTargetResolver {
  private readonly catalog: RegistryConnectorCatalog;

  constructor(repository: ApiServiceBundle['registryRepository']) {
    this.catalog = new RegistryConnectorCatalog(repository);
  }

  async connectorExists(input: CreateDeepLinkInput): Promise<boolean> {
    const connector = await this.catalog.getConnectorDetails({
      environment: input.environment,
      requestId: 'deep-link-target-resolution',
      user: { id: input.userId, roles: ['end_user'] },
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
    });

    return connector !== null;
  }
}
```

Create `apps/api/src/deep-links/deep-link-audit.ts`:

```ts
import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineEnvironment } from '@pine-connect/config';
import type { DeepLinkAction } from '@pine-connect/deep-links';

export interface DeepLinkAuditInput {
  readonly writer: AuditEventWriter;
  readonly requestId: string;
  readonly environment: PineEnvironment;
  readonly actorUserId: string | null;
  readonly action: DeepLinkAction;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly decision: 'allow' | 'deny' | 'error';
  readonly reason: string;
}

export async function writeDeepLinkAuditEvent(input: DeepLinkAuditInput): Promise<void> {
  await input.writer.write({
    eventType: `deep_link.${input.action}`,
    actorUserId: input.actorUserId,
    targetType: 'mcp_server',
    targetId: `${input.providerSlug}/${input.mcpServerSlug}`,
    requestId: input.requestId,
    environment: input.environment,
    decision: input.decision,
    reason: input.reason,
    metadata: {
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      action: input.action,
    },
  });
}

export async function writeConnectorCatalogAuditEvent(input: {
  readonly writer: AuditEventWriter;
  readonly requestId: string;
  readonly environment: PineEnvironment;
  readonly actorUserId: string;
  readonly decision: 'allow' | 'deny' | 'error';
  readonly reason: string;
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
}): Promise<void> {
  await input.writer.write({
    eventType: 'connector_catalog.access',
    actorUserId: input.actorUserId,
    targetType: input.mcpServerSlug ? 'mcp_server' : 'connector_catalog',
    targetId:
      input.providerSlug && input.mcpServerSlug
        ? `${input.providerSlug}/${input.mcpServerSlug}`
        : null,
    requestId: input.requestId,
    environment: input.environment,
    decision: input.decision,
    reason: input.reason,
    metadata: {
      providerSlug: input.providerSlug ?? null,
      mcpServerSlug: input.mcpServerSlug ?? null,
    },
  });
}
```

- [x] **Step 10: Update service factory wiring**

In `apps/api/src/runtime/api-service-factory.ts`, import:

```ts
import type { AuditEventWriter } from '@pine-connect/audit';
import { DeepLinkService } from '@pine-connect/deep-links';
import Redis from 'ioredis';
import { RedisDeepLinkStore } from '../deep-links/redis-deep-link-store.js';
import { RegistryConnectorTargetResolver } from '../deep-links/registry-connector-target-resolver.js';
```

Extend `ApiServiceBundle`:

```ts
readonly deepLinkService: Pick<DeepLinkService, 'create' | 'consume'>;
readonly auditWriter: AuditEventWriter;
```

Create shared infrastructure once:

```ts
const db = createDatabase(config.database.url);
const redis = new Redis(config.redis.url, { lazyConnect: true, maxRetriesPerRequest: 1 });
const auditWriter = new KyselyAuditEventWriter(db);
const registryRepository = new KyselyRegistryRepository(db);
```

Return:

```ts
authService: new PineAuthService({
  repository: new KyselyAuthRepository(db),
  auditWriter,
  sessionCodec: new JoseSessionCodec(config.session.secret),
  localDevAuthAdapter: new LocalDevAuthAdapter(),
  now: () => new Date(),
  sessionTtlSeconds: config.session.ttlSeconds,
}),
registryRepository,
deepLinkService: new DeepLinkService({
  store: new RedisDeepLinkStore(redis),
  targetResolver: new RegistryConnectorTargetResolver(registryRepository),
  now: () => new Date(),
  ttlSeconds: config.deepLinks.ttlSeconds,
}),
auditWriter,
close: async () => {
  redis.disconnect();
  await db.destroy();
},
```

- [x] **Step 11: Update app service bundle validation**

In `apps/api/src/app.ts`, add required method checks:

```ts
const REQUIRED_DEEP_LINK_SERVICE_METHODS = ['create', 'consume'] as const;
const REQUIRED_AUDIT_WRITER_METHODS = ['write'] as const;
```

Update `isApiServiceBundle` to require `deepLinkService` and `auditWriter`.

For deprecated auth-only overrides, return unsupported dependencies:

```ts
deepLinkService: createUnsupportedDeepLinkService(),
auditWriter: createUnsupportedAuditWriter(),
```

Each unsupported method must throw a safe internal error string, for example:

```ts
throw new Error('Deep-link service is unavailable for deprecated authServiceFactory overrides.');
```

- [x] **Step 12: Run service factory tests and API checks**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/api-service-factory.test.ts --runInBand
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/api lint
```

Expected: all pass.

- [x] **Step 13: Compliance check**

Audit eligibility: applicable because this task adds audit writer dependencies and deep-link lifecycle support.

Audit compliance: pass only if audit writer is injectable and the helper metadata does not contain raw tokens, session cookies, auth codes, secrets, or sensitive key names.

Observability eligibility: applicable because this task adds Redis behavior and security-sensitive deep-link allow/deny decisions.

Observability compliance: pass only if errors remain safe and no code logs raw tokens or Redis payloads.

- [x] **Step 14: Commit API infrastructure**

Run:

```bash
git add apps/api package.json pnpm-lock.yaml
git commit -m "feat: wire api deep-link infrastructure"
```

## Task 3: Authenticated Connector API Routes

**Files:**

- Create: `apps/api/src/routes/connector-route.ts`
- Create: `apps/api/src/routes/connector-deep-link-route.ts`
- Test: `apps/api/src/__tests__/connector-route.test.ts`
- Test: `apps/api/src/__tests__/connector-deep-link-route.test.ts`
- Modify: `apps/api/src/app.ts`

- [x] **Step 1: Write failing connector route tests**

Create `apps/api/src/__tests__/connector-route.test.ts` with a fake service bundle that includes `authService`, `registryRepository`, `deepLinkService`, and `auditWriter`. Cover these cases:

```ts
it('rejects unauthenticated catalog access', async () => {
  const app = await buildApiApp(config, { serviceFactory: () => createServices() });

  const response = await app.inject({ method: 'GET', url: '/connectors/catalog' });

  expect(response.statusCode).toBe(401);
  expect(response.json()).toEqual({
    error: 'authentication_required',
    message: 'Sign in to Pine Connect to manage connectors.',
  });
  await app.close();
});

it('rejects users without the end_user role', async () => {
  const app = await buildApiApp(config, {
    serviceFactory: () =>
      createServices({
        roles: ['pine_readonly_admin'],
      }),
  });

  const response = await app.inject({
    method: 'GET',
    url: '/connectors/catalog',
    headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
  });

  expect(response.statusCode).toBe(403);
  expect(response.json()).toEqual({
    error: 'insufficient_role',
    message: 'Your Pine Connect account cannot access the user connector portal.',
  });
  await app.close();
});

it('returns safe grouped catalog data for authenticated end users', async () => {
  const auditWriter = { write: vi.fn(() => Promise.resolve()) };
  const app = await buildApiApp(config, {
    serviceFactory: () => createServices({ auditWriter }),
  });

  const response = await app.inject({
    method: 'GET',
    url: '/connectors/catalog',
    headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
  });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    categories: [
      {
        categorySlug: 'quick_commerce',
        providers: [
          {
            providerSlug: 'swiggy',
            providerDisplayName: 'Swiggy',
            connectors: [
              expect.objectContaining({
                mcpServerSlug: 'instamart',
                authType: 'oauth2',
                toolCount: 1,
              }),
            ],
          },
        ],
      },
    ],
  });
  expect(response.body).not.toMatch(/authConfigRef|token|secret|cookie/iu);
  expect(auditWriter.write).toHaveBeenCalledWith(
    expect.objectContaining({
      eventType: 'connector_catalog.access',
      actorUserId: '11111111-1111-4111-8111-111111111111',
      decision: 'allow',
    }),
  );
  await app.close();
});

it('returns safe connector details with visible tools', async () => {
  const app = await buildApiApp(config, { serviceFactory: () => createServices() });

  const response = await app.inject({
    method: 'GET',
    url: '/connectors/swiggy/instamart',
    headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
  });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({
    connector: {
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      authBoundary: 'mcp_server',
    },
    tools: [
      {
        name: 'search_products',
        displayName: 'Search products',
        riskLevel: 'low',
        defaultPermission: 'ask_user',
      },
    ],
  });
  expect(response.body).not.toMatch(/authConfigRef|provider-auth-config|mcp-auth-config|token|secret/iu);
  await app.close();
});
```

- [x] **Step 2: Run connector route tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/connector-route.test.ts --runInBand
```

Expected: fail because connector routes are not registered.

- [x] **Step 3: Implement connector route**

Create `apps/api/src/routes/connector-route.ts` with:

```ts
import type { PineConfig } from '@pine-connect/config';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { resolveCurrentUser } from '../auth/current-user.js';
import { writeConnectorCatalogAuditEvent } from '../deep-links/deep-link-audit.js';
import { RegistryConnectorCatalog } from '../mcp/registry-connector-catalog.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

export function registerConnectorRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: Pick<ApiServiceBundle, 'authService' | 'registryRepository' | 'auditWriter'>,
): Promise<void> {
  const catalog = new RegistryConnectorCatalog(services.registryRepository);

  app.get('/connectors/catalog', async (request, reply) => {
    const user = await requireEndUser(request, config, services.authService);
    if (!user.authenticated) {
      return reply.code(user.statusCode).send(user.body);
    }

    const connectors = await catalog.listConnectors({
      environment: config.environment,
      requestId: request.id,
      user: user.user,
    });
    await writeConnectorCatalogAuditEvent({
      writer: services.auditWriter,
      requestId: request.id,
      environment: config.environment,
      actorUserId: user.user.id,
      decision: 'allow',
      reason: 'catalog_accessed',
    });

    return reply.send({ categories: groupConnectorCatalog(connectors) });
  });

  app.get('/connectors/:providerSlug/:mcpServerSlug', async (request, reply) => {
    const user = await requireEndUser(request, config, services.authService);
    if (!user.authenticated) {
      return reply.code(user.statusCode).send(user.body);
    }

    const params = request.params as { providerSlug: string; mcpServerSlug: string };
    const connector = await catalog.getConnectorDetails({
      environment: config.environment,
      requestId: request.id,
      user: user.user,
      providerSlug: params.providerSlug,
      mcpServerSlug: params.mcpServerSlug,
    });

    if (connector === null) {
      await writeConnectorCatalogAuditEvent({
        writer: services.auditWriter,
        requestId: request.id,
        environment: config.environment,
        actorUserId: user.user.id,
        decision: 'deny',
        reason: 'connector_not_found',
        providerSlug: params.providerSlug,
        mcpServerSlug: params.mcpServerSlug,
      });
      return reply.code(404).send({
        error: 'connector_not_found',
        message: 'Pine Connect could not find that connector.',
      });
    }

    await writeConnectorCatalogAuditEvent({
      writer: services.auditWriter,
      requestId: request.id,
      environment: config.environment,
      actorUserId: user.user.id,
      decision: 'allow',
      reason: 'connector_details_accessed',
      providerSlug: params.providerSlug,
      mcpServerSlug: params.mcpServerSlug,
    });

    return reply.send({
      connector: {
        providerSlug: connector.providerSlug,
        providerDisplayName: connector.providerDisplayName,
        mcpServerSlug: connector.mcpServerSlug,
        mcpServerDisplayName: connector.mcpServerDisplayName,
        description: connector.description,
        categorySlug: connector.categorySlug,
        authBoundary: connector.authBoundary,
        authType: connector.authType,
        transport: connector.transport,
      },
      tools: connector.tools,
    });
  });

  return Promise.resolve();
}
```

Add focused helpers in the same file or a small nearby file only if needed:

```ts
function groupConnectorCatalog(connectors: Awaited<ReturnType<RegistryConnectorCatalog['listConnectors']>>) {
  const categories = new Map<string, Map<string, { providerSlug: string; providerDisplayName: string; connectors: typeof connectors }>>();
  for (const connector of connectors) {
    const categorySlug = connector.categorySlug ?? 'uncategorized';
    const category = categories.get(categorySlug) ?? new Map();
    const provider =
      category.get(connector.providerSlug) ??
      { providerSlug: connector.providerSlug, providerDisplayName: connector.providerDisplayName, connectors: [] as unknown as typeof connectors };
    provider.connectors = [...provider.connectors, connector] as typeof connectors;
    category.set(connector.providerSlug, provider);
    categories.set(categorySlug, category);
  }

  return [...categories.entries()].map(([categorySlug, providers]) => ({
    categorySlug,
    providers: [...providers.values()],
  }));
}
```

Keep route handlers thin. If TypeScript gets awkward, move `groupConnectorCatalog` to `apps/api/src/routes/connector-response-mapper.ts` and test it through route behavior.

- [x] **Step 4: Register connector route**

In `apps/api/src/app.ts`, import and register:

```ts
import { registerConnectorRoute } from './routes/connector-route.js';
```

After auth route registration:

```ts
await registerConnectorRoute(app, config, {
  authService: serviceBundle.authService,
  registryRepository: serviceBundle.registryRepository,
  auditWriter: serviceBundle.auditWriter,
});
```

- [x] **Step 5: Run connector route tests and verify green**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/connector-route.test.ts --runInBand
```

Expected: pass.

- [x] **Step 6: Write failing deep-link consume route tests**

Create `apps/api/src/__tests__/connector-deep-link-route.test.ts` with cases:

```ts
it('consumes a valid connect deep link for the authenticated end user', async () => {
  const deepLinkService = {
    create: vi.fn(),
    consume: vi.fn(() =>
      Promise.resolve({
        status: 'consumed',
        record: {
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          action: 'connect_connector',
          expiresAt: new Date('2026-05-07T00:10:00.000Z'),
        },
      }),
    ),
  };
  const auditWriter = { write: vi.fn(() => Promise.resolve()) };
  const app = await buildApiApp(config, {
    serviceFactory: () => createServices({ deepLinkService, auditWriter }),
  });

  const response = await app.inject({
    method: 'POST',
    url: '/connector-deep-links/consume',
    headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    payload: {
      session: 'opaque-session-token',
      action: 'connect_connector',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
    },
  });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    valid: true,
    action: 'connect_connector',
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    connectionPersistenceAvailable: false,
    message: 'Connector authorization can start here. Provider token storage arrives in Slice 6.',
  });
  expect(deepLinkService.consume).toHaveBeenCalledWith(
    expect.objectContaining({
      token: 'opaque-session-token',
      userId: '11111111-1111-4111-8111-111111111111',
      action: 'connect_connector',
    }),
  );
  expect(auditWriter.write).toHaveBeenCalledWith(expect.objectContaining({ decision: 'allow' }));
  expect(response.body).not.toContain('opaque-session-token');
  await app.close();
});

it('returns a generic invalid response for expired, consumed, missing, or wrong-user links', async () => {
  const app = await buildApiApp(config, {
    serviceFactory: () =>
      createServices({
        deepLinkService: {
          create: vi.fn(),
          consume: vi.fn(() => Promise.resolve({ status: 'invalid_or_expired' })),
        },
      }),
  });

  const response = await app.inject({
    method: 'POST',
    url: '/connector-deep-links/consume',
    headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    payload: {
      session: 'expired-token',
      action: 'manage_permissions',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
    },
  });

  expect(response.statusCode).toBe(410);
  expect(response.json()).toEqual({
    valid: false,
    error: 'deep_link_unavailable',
    message: 'This Pine Connect link is no longer available. Start the action again from your AI client or dashboard.',
  });
  expect(response.body).not.toContain('expired-token');
  await app.close();
});
```

- [x] **Step 7: Run consume route tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/connector-deep-link-route.test.ts --runInBand
```

Expected: fail because consume route is not registered.

- [x] **Step 8: Implement consume route**

Create `apps/api/src/routes/connector-deep-link-route.ts`:

```ts
import type { PineConfig } from '@pine-connect/config';
import { consumeDeepLinkInputSchema } from '@pine-connect/deep-links';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { resolveCurrentUser } from '../auth/current-user.js';
import { writeDeepLinkAuditEvent } from '../deep-links/deep-link-audit.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

const consumeBodySchema = consumeDeepLinkInputSchema
  .omit({ userId: true, environment: true, token: true })
  .extend({ session: consumeDeepLinkInputSchema.shape.token });

export function registerConnectorDeepLinkRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: Pick<ApiServiceBundle, 'authService' | 'deepLinkService' | 'auditWriter'>,
): Promise<void> {
  app.post('/connector-deep-links/consume', async (request, reply) => {
    const currentUser = await resolveCurrentUser({
      config,
      authService: services.authService,
      requestId: request.id,
      sessionCookieValue: request.cookies[config.session.cookieName],
    });
    if (!currentUser.authenticated) {
      return reply.code(401).send({
        error: 'authentication_required',
        message: 'Sign in to Pine Connect to continue.',
      });
    }
    if (!currentUser.user.roles.includes('end_user')) {
      return reply.code(403).send({
        error: 'insufficient_role',
        message: 'Your Pine Connect account cannot access the user connector portal.',
      });
    }

    const parsed = consumeBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'invalid_deep_link_request',
        message: 'Pine Connect could not validate this connector link.',
      });
    }

    const result = await services.deepLinkService.consume({
      token: parsed.data.session,
      userId: currentUser.user.id,
      action: parsed.data.action,
      environment: config.environment,
      providerSlug: parsed.data.providerSlug,
      mcpServerSlug: parsed.data.mcpServerSlug,
    });

    if (result.status !== 'consumed') {
      await writeDeepLinkAuditEvent({
        writer: services.auditWriter,
        requestId: request.id,
        environment: config.environment,
        actorUserId: currentUser.user.id,
        action: parsed.data.action,
        providerSlug: parsed.data.providerSlug,
        mcpServerSlug: parsed.data.mcpServerSlug,
        decision: 'deny',
        reason: result.status,
      });
      return reply.code(410).send({
        valid: false,
        error: 'deep_link_unavailable',
        message: 'This Pine Connect link is no longer available. Start the action again from your AI client or dashboard.',
      });
    }

    await writeDeepLinkAuditEvent({
      writer: services.auditWriter,
      requestId: request.id,
      environment: config.environment,
      actorUserId: currentUser.user.id,
      action: parsed.data.action,
      providerSlug: parsed.data.providerSlug,
      mcpServerSlug: parsed.data.mcpServerSlug,
      decision: 'allow',
      reason: 'deep_link_consumed',
    });

    return reply.send({
      valid: true,
      action: parsed.data.action,
      providerSlug: parsed.data.providerSlug,
      mcpServerSlug: parsed.data.mcpServerSlug,
      connectionPersistenceAvailable: false,
      message:
        parsed.data.action === 'connect_connector'
          ? 'Connector authorization can start here. Provider token storage arrives in Slice 6.'
          : 'Tool permissions can be reviewed here. Permission persistence arrives in Slice 6.',
    });
  });

  return Promise.resolve();
}
```

Remove unused imports after implementation. If `z` is unused, do not keep it.

- [x] **Step 9: Register consume route**

In `apps/api/src/app.ts`, import and register:

```ts
import { registerConnectorDeepLinkRoute } from './routes/connector-deep-link-route.js';
```

Register after connector catalog route:

```ts
await registerConnectorDeepLinkRoute(app, config, {
  authService: serviceBundle.authService,
  deepLinkService: serviceBundle.deepLinkService,
  auditWriter: serviceBundle.auditWriter,
});
```

- [x] **Step 10: Run route tests and API checks**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/connector-route.test.ts src/__tests__/connector-deep-link-route.test.ts --runInBand
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/api lint
```

Expected: all pass.

- [x] **Step 11: Compliance check**

Audit eligibility: applicable because authenticated catalog access and deep-link consume decisions are security-sensitive.

Audit compliance: pass only if tests assert audit writes for allow and deny paths and response bodies do not include raw session tokens.

Observability eligibility: applicable because these are request handlers and security-sensitive allow/deny decisions.

Observability compliance: pass only if route logs remain request-ID based through Fastify and no raw `session`, cookie, or bearer value is logged.

- [x] **Step 12: Commit connector API routes**

Run:

```bash
git add apps/api
git commit -m "feat: add authenticated connector api routes"
```

## Task 4: MCP Gateway Management Link Integration

**Files:**

- Modify: `packages/mcp-gateway/src/mcp-gateway-service.ts`
- Test: `packages/mcp-gateway/src/__tests__/management-tools.test.ts`
- Create: `apps/api/src/deep-links/management-link-provider.ts`
- Modify: `apps/api/src/routes/mcp-route.ts`
- Test: `apps/api/src/__tests__/mcp-route.test.ts`

- [x] **Step 1: Write failing MCP gateway service tests**

Update `packages/mcp-gateway/src/__tests__/management-tools.test.ts`:

```ts
it('returns a real connection deep link when a management link provider is configured', async () => {
  const service = new McpGatewayService({
    catalog,
    managementLinks: {
      createLink: async (input) => ({
        available: true,
        url: `http://localhost:3000/connectors/${input.providerSlug}/${input.mcpServerSlug}/connect?session=opaque-token`,
        expiresAt: new Date('2026-05-07T00:10:00.000Z'),
      }),
    },
  });

  const result = await service.callTool({
    name: 'start_connector_connection',
    arguments: { providerSlug: 'swiggy', mcpServerSlug: 'instamart' },
    context,
  });

  expect(result).toEqual({
    content: [
      {
        type: 'text',
        text: 'Open the Pine Connect link to connect Swiggy Instamart.',
      },
    ],
    structuredContent: {
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      connectionFlowAvailable: true,
      connectionUrl: 'http://localhost:3000/connectors/swiggy/instamart/connect?session=opaque-token',
      expiresAt: '2026-05-07T00:10:00.000Z',
    },
  });
});

it('returns a real permissions deep link when a management link provider is configured', async () => {
  const service = new McpGatewayService({
    catalog,
    managementLinks: {
      createLink: async (input) => ({
        available: true,
        url: `http://localhost:3000/connectors/${input.providerSlug}/${input.mcpServerSlug}/permissions?session=opaque-token`,
        expiresAt: new Date('2026-05-07T00:10:00.000Z'),
      }),
    },
  });

  const result = await service.callTool({
    name: 'manage_connector_permissions',
    arguments: { providerSlug: 'swiggy', mcpServerSlug: 'instamart' },
    context,
  });

  expect(result.structuredContent).toEqual({
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    permissionManagementAvailable: true,
    permissionsUrl: 'http://localhost:3000/connectors/swiggy/instamart/permissions?session=opaque-token',
    expiresAt: '2026-05-07T00:10:00.000Z',
  });
});
```

- [x] **Step 2: Run gateway tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/mcp-gateway test -- src/__tests__/management-tools.test.ts --runInBand
```

Expected: fail because `managementLinks` is not supported.

- [x] **Step 3: Add the management-link port to MCP gateway**

In `packages/mcp-gateway/src/mcp-gateway-service.ts`, add:

```ts
export interface ManagementLinkInput {
  readonly action: 'connect_connector' | 'manage_permissions';
  readonly environment: EndpointEnvironment;
  readonly requestId: string;
  readonly user: GatewayUserContext;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}

export type ManagementLinkResult =
  | { readonly available: true; readonly url: string; readonly expiresAt: Date }
  | { readonly available: false };

export interface ManagementLinkPort {
  createLink(input: ManagementLinkInput): Promise<ManagementLinkResult>;
}
```

Extend `McpGatewayServiceOptions`:

```ts
readonly managementLinks?: ManagementLinkPort;
```

Store the optional port:

```ts
private readonly managementLinks: ManagementLinkPort | undefined;
```

Make `startConnectorConnection` and `manageConnectorPermissions` async, fetch connector details first to produce a friendly name, and call `managementLinks.createLink`. Keep the existing safe deferred-state response when no link provider is configured or the provider returns unavailable.

- [x] **Step 4: Run gateway tests and package checks**

Run:

```bash
pnpm --filter @pine-connect/mcp-gateway test -- src/__tests__/management-tools.test.ts --runInBand
pnpm --filter @pine-connect/mcp-gateway typecheck
pnpm --filter @pine-connect/mcp-gateway lint
```

Expected: all pass.

- [x] **Step 5: Write failing MCP route integration tests**

Update `apps/api/src/__tests__/mcp-route.test.ts`:

```ts
it('returns a real connection deep link from start_connector_connection', async () => {
  const app = await buildApiApp(config, {
    serviceFactory: () =>
      createServices({
        deepLinkService: {
          create: vi.fn(() =>
            Promise.resolve({
              status: 'created',
              token: 'opaque-deep-link-token',
              expiresAt: new Date('2026-05-07T00:10:00.000Z'),
            }),
          ),
          consume: vi.fn(),
        },
      }),
  });

  const response = await app.inject({
    method: 'POST',
    url: '/mcp',
    headers: {
      authorization: 'Bearer signed-session-cookie-value',
      accept: 'application/json, text/event-stream',
    },
    payload: {
      jsonrpc: '2.0',
      id: 'connect-link',
      method: 'tools/call',
      params: {
        name: 'start_connector_connection',
        arguments: { providerSlug: 'swiggy', mcpServerSlug: 'instamart' },
      },
    },
  });

  expect(response.statusCode).toBe(200);
  expect(response.json().result.structuredContent).toMatchObject({
    connectionFlowAvailable: true,
    connectionUrl:
      'http://localhost:3000/connectors/swiggy/instamart/connect?session=opaque-deep-link-token',
  });
  expect(response.body).not.toContain('signed-session-cookie-value');
  await app.close();
});
```

Add the same shape for `manage_connector_permissions` expecting:

```ts
permissionsUrl: 'http://localhost:3000/connectors/swiggy/instamart/permissions?session=opaque-deep-link-token'
```

- [x] **Step 6: Run MCP route tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/mcp-route.test.ts --runInBand
```

Expected: fail because `/mcp` does not wire a management-link provider.

- [x] **Step 7: Implement API management-link provider**

Create `apps/api/src/deep-links/management-link-provider.ts`:

```ts
import type { PineConfig } from '@pine-connect/config';
import type { ManagementLinkInput, ManagementLinkPort, ManagementLinkResult } from '@pine-connect/mcp-gateway';
import { writeDeepLinkAuditEvent } from './deep-link-audit.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

export class ApiManagementLinkProvider implements ManagementLinkPort {
  constructor(
    private readonly config: PineConfig,
    private readonly services: Pick<ApiServiceBundle, 'deepLinkService' | 'auditWriter'>,
  ) {}

  async createLink(input: ManagementLinkInput): Promise<ManagementLinkResult> {
    const result = await this.services.deepLinkService.create({
      userId: input.user.id,
      action: input.action,
      environment: input.environment,
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
    });

    if (result.status !== 'created') {
      await writeDeepLinkAuditEvent({
        writer: this.services.auditWriter,
        requestId: input.requestId,
        environment: this.config.environment,
        actorUserId: input.user.id,
        action: input.action,
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        decision: 'deny',
        reason: result.status,
      });
      return { available: false };
    }

    await writeDeepLinkAuditEvent({
      writer: this.services.auditWriter,
      requestId: input.requestId,
      environment: this.config.environment,
      actorUserId: input.user.id,
      action: input.action,
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      decision: 'allow',
      reason: 'deep_link_created',
    });

    const path =
      input.action === 'connect_connector'
        ? `/connectors/${input.providerSlug}/${input.mcpServerSlug}/connect`
        : `/connectors/${input.providerSlug}/${input.mcpServerSlug}/permissions`;
    const url = new URL(path, this.config.urls.appBaseUrl);
    url.searchParams.set('session', result.token);
    return { available: true, url: url.toString(), expiresAt: result.expiresAt };
  }
}
```

- [x] **Step 8: Wire MCP route**

In `apps/api/src/routes/mcp-route.ts`, update the service pick:

```ts
services: Pick<ApiServiceBundle, 'authService' | 'registryRepository' | 'deepLinkService' | 'auditWriter'>,
```

Create gateway with:

```ts
const gateway = new McpGatewayService({
  catalog: new RegistryConnectorCatalog(services.registryRepository),
  managementLinks: new ApiManagementLinkProvider(config, {
    deepLinkService: services.deepLinkService,
    auditWriter: services.auditWriter,
  }),
});
```

Update `buildApiApp` MCP route registration to pass `deepLinkService` and `auditWriter`.

- [x] **Step 9: Run MCP tests and API checks**

Run:

```bash
pnpm --filter @pine-connect/mcp-gateway test -- src/__tests__/management-tools.test.ts --runInBand
pnpm --filter @pine-connect/api test -- src/__tests__/mcp-route.test.ts --runInBand
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/api lint
```

Expected: all pass.

- [x] **Step 10: Compliance check**

Audit eligibility: applicable because this task creates deep-link sessions from MCP tool calls.

Audit compliance: pass only if creation allow/deny events are emitted and metadata excludes the raw deep-link token.

Observability eligibility: applicable because MCP tool calls are request handling and security-sensitive action starters.

Observability compliance: pass only if existing Fastify request IDs are preserved and raw bearer/cookie/deep-link token values are not logged.

- [x] **Step 11: Commit MCP deep-link integration**

Run:

```bash
git add apps/api packages/mcp-gateway
git commit -m "feat: return connector deep links from mcp tools"
```

## Task 5: User Connector Portal Web App

**Files:**

- Create: `apps/web/src/lib/connector-api-client.ts`
- Create: `apps/web/src/components/user-portal-shell.tsx`
- Create: `apps/web/src/components/connector-catalog-view.tsx`
- Create: `apps/web/src/components/connector-detail-view.tsx`
- Create: `apps/web/src/components/connector-action-view.tsx`
- Create: `apps/web/src/app/connectors/page.tsx`
- Create: `apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/page.tsx`
- Create: `apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/connect/page.tsx`
- Create: `apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/permissions/page.tsx`
- Test: `apps/web/src/components/__tests__/connector-catalog-view.test.tsx`
- Test: `apps/web/src/components/__tests__/connector-detail-view.test.tsx`
- Test: `apps/web/src/components/__tests__/connector-action-view.test.tsx`
- Modify: `apps/web/src/app/page.tsx`
- Modify: `apps/web/src/app/page.test.tsx`
- Modify: `apps/web/src/app/globals.css`

- [x] **Step 1: Write failing connector API client tests through UI components**

Create `apps/web/src/components/__tests__/connector-catalog-view.test.tsx`:

```ts
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectorCatalogView } from '../connector-catalog-view.js';

describe('ConnectorCatalogView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://127.0.0.1:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows the sign-in path when the user is unauthenticated', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ authenticated: false }),
        }),
      ),
    );

    render(<ConnectorCatalogView />);

    expect(await screen.findByRole('heading', { name: 'Connect Pine Connect' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in or create account' }).getAttribute('href')).toBe(
      '/auth/pine-connect',
    );
  });

  it('renders grouped connectors for authenticated end users', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: { id: 'u1', email: 'user@example.com', displayName: 'User', roles: ['end_user'] },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              categories: [
                {
                  categorySlug: 'quick_commerce',
                  providers: [
                    {
                      providerSlug: 'swiggy',
                      providerDisplayName: 'Swiggy',
                      connectors: [
                        {
                          providerSlug: 'swiggy',
                          providerDisplayName: 'Swiggy',
                          mcpServerSlug: 'instamart',
                          mcpServerDisplayName: 'Instamart',
                          description: 'Search grocery products.',
                          categorySlug: 'quick_commerce',
                          authBoundary: 'mcp_server',
                          authType: 'oauth2',
                          transport: 'streamable_http',
                          toolCount: 2,
                        },
                      ],
                    },
                  ],
                },
              ],
            }),
        }),
    );

    render(<ConnectorCatalogView />);

    expect(await screen.findByRole('heading', { name: 'Connectors' })).toBeTruthy();
    expect(screen.getByText('Swiggy')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Instamart/u }).getAttribute('href')).toBe(
      '/connectors/swiggy/instamart',
    );
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith('http://127.0.0.1:4000/auth/session', {
        credentials: 'include',
      });
    });
  });
});
```

- [x] **Step 2: Run catalog component tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/web test -- src/components/__tests__/connector-catalog-view.test.tsx --runInBand
```

Expected: fail because components and API client do not exist.

- [x] **Step 3: Implement browser API client**

Create `apps/web/src/lib/connector-api-client.ts`:

```ts
import { getPublicApiBaseUrl } from './public-runtime-config.js';

export interface SessionResponse {
  readonly authenticated: boolean;
  readonly user?: {
    readonly id: string;
    readonly email: string;
    readonly displayName: string;
    readonly roles: readonly string[];
  };
}

export interface ConnectorCatalogResponse {
  readonly categories: readonly ConnectorCategory[];
}

export interface ConnectorCategory {
  readonly categorySlug: string;
  readonly providers: readonly ConnectorProviderGroup[];
}

export interface ConnectorProviderGroup {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly connectors: readonly ConnectorCatalogItem[];
}

export interface ConnectorCatalogItem {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: string;
  readonly authType: string;
  readonly transport: string;
  readonly toolCount: number;
}

export interface ConnectorDetailResponse {
  readonly connector: ConnectorCatalogItem;
  readonly tools: readonly ConnectorTool[];
}

export interface ConnectorTool {
  readonly name: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly requiredScopes: readonly string[];
  readonly riskLevel: string;
  readonly defaultPermission: string;
}

export interface ConsumeDeepLinkResponse {
  readonly valid: boolean;
  readonly action?: 'connect_connector' | 'manage_permissions';
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly connectionPersistenceAvailable?: boolean;
  readonly message: string;
  readonly error?: string;
}

export async function getSession(): Promise<SessionResponse> {
  return fetchJson('/auth/session');
}

export async function getConnectorCatalog(): Promise<ConnectorCatalogResponse> {
  return fetchJson('/connectors/catalog');
}

export async function getConnectorDetails(
  providerSlug: string,
  mcpServerSlug: string,
): Promise<ConnectorDetailResponse> {
  return fetchJson(`/connectors/${providerSlug}/${mcpServerSlug}`);
}

export async function consumeDeepLink(input: {
  readonly session: string;
  readonly action: 'connect_connector' | 'manage_permissions';
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}): Promise<ConsumeDeepLinkResponse> {
  return fetchJson('/connector-deep-links/consume', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
}

async function fetchJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${getPublicApiBaseUrl()}${path}`, {
    credentials: 'include',
    ...init,
  });
  const body = (await response.json()) as T;
  return body;
}
```

- [x] **Step 4: Implement portal shell and catalog view**

Create `apps/web/src/components/user-portal-shell.tsx`:

```tsx
import type { ReactNode } from 'react';

export function UserPortalShell({ children }: { readonly children: ReactNode }) {
  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <h1>Pine Connect</h1>
        <nav>
          <a href="/connectors">Connectors</a>
          <a href="/auth/pine-connect">Account</a>
        </nav>
      </aside>
      <section className="workspace" aria-label="Connector workspace">
        {children}
      </section>
    </main>
  );
}
```

Create `apps/web/src/components/connector-catalog-view.tsx`:

```tsx
'use client';

import { useEffect, useState } from 'react';
import {
  getConnectorCatalog,
  getSession,
  type ConnectorCatalogResponse,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import { UserPortalShell } from './user-portal-shell.js';

export function ConnectorCatalogView() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [catalog, setCatalog] = useState<ConnectorCatalogResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getSession().then((nextSession) => {
      if (cancelled) return;
      setSession(nextSession);
      if (nextSession.authenticated) {
        void getConnectorCatalog().then((nextCatalog) => {
          if (!cancelled) setCatalog(nextCatalog);
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (session === null) {
    return <UserPortalShell><p className="muted">Loading connectors</p></UserPortalShell>;
  }

  if (!session.authenticated) {
    return (
      <UserPortalShell>
        <header className="workspace-header">
          <p className="eyebrow">Account</p>
          <h2>Connect Pine Connect</h2>
        </header>
        <a className="auth-primary-action" href="/auth/pine-connect">Sign in or create account</a>
      </UserPortalShell>
    );
  }

  return (
    <UserPortalShell>
      <header className="workspace-header">
        <p className="eyebrow">User portal</p>
        <h2>Connectors</h2>
      </header>
      <div className="connector-groups">
        {(catalog?.categories ?? []).map((category) => (
          <section className="connector-section" key={category.categorySlug}>
            <h3>{category.categorySlug.replaceAll('_', ' ')}</h3>
            {category.providers.map((provider) => (
              <section key={provider.providerSlug} className="provider-section">
                <h4>{provider.providerDisplayName}</h4>
                <div className="connector-list">
                  {provider.connectors.map((connector) => (
                    <a
                      className="connector-row"
                      href={`/connectors/${connector.providerSlug}/${connector.mcpServerSlug}`}
                      key={`${connector.providerSlug}/${connector.mcpServerSlug}`}
                    >
                      <strong>{connector.mcpServerDisplayName}</strong>
                      <span>{connector.description ?? 'No description available'}</span>
                      <small>{connector.toolCount} tool(s) · {connector.authType}</small>
                    </a>
                  ))}
                </div>
              </section>
            ))}
          </section>
        ))}
      </div>
    </UserPortalShell>
  );
}
```

- [x] **Step 5: Wire home and catalog pages**

Modify `apps/web/src/app/page.tsx`:

```tsx
import { ConnectorCatalogView } from '../components/connector-catalog-view.js';

export default function HomePage() {
  return <ConnectorCatalogView />;
}
```

Create `apps/web/src/app/connectors/page.tsx`:

```tsx
import { ConnectorCatalogView } from '../../components/connector-catalog-view.js';

export default function ConnectorsPage() {
  return <ConnectorCatalogView />;
}
```

- [x] **Step 6: Run catalog tests and verify green**

Run:

```bash
pnpm --filter @pine-connect/web test -- src/components/__tests__/connector-catalog-view.test.tsx --runInBand
```

Expected: pass.

- [x] **Step 7: Write failing detail and action component tests**

Create `apps/web/src/components/__tests__/connector-detail-view.test.tsx`:

```ts
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectorDetailView } from '../connector-detail-view.js';

describe('ConnectorDetailView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://127.0.0.1:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders connector details and visible tool metadata', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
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
                description: 'Search grocery products.',
                categorySlug: 'quick_commerce',
                authBoundary: 'mcp_server',
                authType: 'oauth2',
                transport: 'streamable_http',
                toolCount: 1,
              },
              tools: [
                {
                  name: 'search_products',
                  wireName: 'swiggy_instamart__search_products',
                  displayName: 'Search products',
                  description: 'Search visible Instamart products.',
                  requiredScopes: ['products.read'],
                  riskLevel: 'low',
                  defaultPermission: 'ask_user',
                },
              ],
            }),
        }),
    );

    render(<ConnectorDetailView providerSlug="swiggy" mcpServerSlug="instamart" />);

    expect(await screen.findByRole('heading', { name: 'Instamart' })).toBeTruthy();
    expect(screen.getByText('Search products')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Connect' }).getAttribute('href')).toBe(
      '/connectors/swiggy/instamart/connect',
    );
    expect(screen.getByRole('link', { name: 'Permissions' }).getAttribute('href')).toBe(
      '/connectors/swiggy/instamart/permissions',
    );
  });
});
```

Create `apps/web/src/components/__tests__/connector-action-view.test.tsx` with:

```ts
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectorActionView } from '../connector-action-view.js';

describe('ConnectorActionView', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://127.0.0.1:4000';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('validates connect deep links without exposing the session token', async () => {
    vi.stubGlobal(
      'fetch',
      vi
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
              connectionPersistenceAvailable: false,
              message: 'Connector authorization can start here. Provider token storage arrives in Slice 6.',
            }),
        }),
    );

    render(
      <ConnectorActionView
        action="connect_connector"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
        sessionToken="opaque-token"
      />,
    );

    expect(await screen.findByText(/Provider token storage arrives in Slice 6/u)).toBeTruthy();
    expect(screen.queryByText('opaque-token')).toBeNull();
    await waitFor(() => {
      expect(fetch).toHaveBeenLastCalledWith(
        'http://127.0.0.1:4000/connector-deep-links/consume',
        expect.objectContaining({ credentials: 'include' }),
      );
    });
  });

  it('shows a safe restart message for invalid links', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ authenticated: true, user: { roles: ['end_user'] } }),
        })
        .mockResolvedValueOnce({
          ok: false,
          json: () =>
            Promise.resolve({
              valid: false,
              error: 'deep_link_unavailable',
              message: 'This Pine Connect link is no longer available. Start the action again from your AI client or dashboard.',
            }),
        }),
    );

    render(
      <ConnectorActionView
        action="manage_permissions"
        providerSlug="swiggy"
        mcpServerSlug="instamart"
        sessionToken="expired-token"
      />,
    );

    expect(await screen.findByText(/no longer available/u)).toBeTruthy();
    expect(screen.queryByText('expired-token')).toBeNull();
  });
});
```

- [x] **Step 8: Run detail/action tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/web test -- src/components/__tests__/connector-detail-view.test.tsx src/components/__tests__/connector-action-view.test.tsx --runInBand
```

Expected: fail because detail and action components do not exist.

- [x] **Step 9: Implement detail and action components**

Create `apps/web/src/components/connector-detail-view.tsx`:

```tsx
'use client';

import { useEffect, useState } from 'react';
import {
  getConnectorDetails,
  getSession,
  type ConnectorDetailResponse,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import { UserPortalShell } from './user-portal-shell.js';

export function ConnectorDetailView(props: { readonly providerSlug: string; readonly mcpServerSlug: string }) {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [details, setDetails] = useState<ConnectorDetailResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getSession().then((nextSession) => {
      if (cancelled) return;
      setSession(nextSession);
      if (nextSession.authenticated) {
        void getConnectorDetails(props.providerSlug, props.mcpServerSlug).then((nextDetails) => {
          if (!cancelled) setDetails(nextDetails);
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [props.providerSlug, props.mcpServerSlug]);

  if (session === null || (session.authenticated && details === null)) {
    return <UserPortalShell><p className="muted">Loading connector</p></UserPortalShell>;
  }

  if (!session.authenticated) {
    return (
      <UserPortalShell>
        <header className="workspace-header">
          <p className="eyebrow">Account</p>
          <h2>Connect Pine Connect</h2>
        </header>
        <a className="auth-primary-action" href="/auth/pine-connect">Sign in or create account</a>
      </UserPortalShell>
    );
  }

  const connector = details.connector;
  return (
    <UserPortalShell>
      <header className="workspace-header">
        <p className="eyebrow">{connector.providerDisplayName}</p>
        <h2>{connector.mcpServerDisplayName}</h2>
        <p>{connector.description ?? 'No description available'}</p>
      </header>
      <section className="connector-actions" aria-label="Connector actions">
        <a className="auth-primary-action" href={`/connectors/${connector.providerSlug}/${connector.mcpServerSlug}/connect`}>Connect</a>
        <a className="auth-secondary-action" href={`/connectors/${connector.providerSlug}/${connector.mcpServerSlug}/permissions`}>Permissions</a>
      </section>
      <section className="status-grid" aria-label="Connector metadata">
        <div className="status-panel"><span>Auth boundary</span><strong>{connector.authBoundary}</strong></div>
        <div className="status-panel"><span>Auth type</span><strong>{connector.authType}</strong></div>
        <div className="status-panel"><span>Transport</span><strong>{connector.transport}</strong></div>
      </section>
      <section className="tool-table" aria-label="Visible tools">
        <h3>Tools</h3>
        {details.tools.map((tool) => (
          <article className="tool-row" key={tool.wireName}>
            <strong>{tool.displayName}</strong>
            <span>{tool.description ?? tool.name}</span>
            <small>{tool.riskLevel} · {tool.defaultPermission}</small>
          </article>
        ))}
      </section>
    </UserPortalShell>
  );
}
```

Create `apps/web/src/components/connector-action-view.tsx`:

```tsx
'use client';

import { useEffect, useState } from 'react';
import {
  consumeDeepLink,
  getSession,
  type ConsumeDeepLinkResponse,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import { UserPortalShell } from './user-portal-shell.js';

export function ConnectorActionView(props: {
  readonly action: 'connect_connector' | 'manage_permissions';
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly sessionToken?: string;
}) {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [result, setResult] = useState<ConsumeDeepLinkResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getSession().then((nextSession) => {
      if (cancelled) return;
      setSession(nextSession);
      if (nextSession.authenticated && props.sessionToken) {
        void consumeDeepLink({
          session: props.sessionToken,
          action: props.action,
          providerSlug: props.providerSlug,
          mcpServerSlug: props.mcpServerSlug,
        }).then((nextResult) => {
          if (!cancelled) setResult(nextResult);
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [props.action, props.providerSlug, props.mcpServerSlug, props.sessionToken]);

  const title = props.action === 'connect_connector' ? 'Connect connector' : 'Manage permissions';

  if (session === null) {
    return <UserPortalShell><p className="muted">Loading action</p></UserPortalShell>;
  }

  if (!session.authenticated) {
    return (
      <UserPortalShell>
        <header className="workspace-header">
          <p className="eyebrow">Account</p>
          <h2>Connect Pine Connect</h2>
        </header>
        <a className="auth-primary-action" href="/auth/pine-connect">Sign in or create account</a>
      </UserPortalShell>
    );
  }

  return (
    <UserPortalShell>
      <header className="workspace-header">
        <p className="eyebrow">{props.providerSlug}/{props.mcpServerSlug}</p>
        <h2>{title}</h2>
      </header>
      <section className="status-panel">
        <span>Status</span>
        <strong>
          {props.sessionToken
            ? result?.message ?? 'Validating Pine Connect link'
            : 'Open this page from ChatGPT, Claude, or another Pine Connect entry point to validate a connector action.'}
        </strong>
      </section>
      <a className="auth-secondary-action" href={`/connectors/${props.providerSlug}/${props.mcpServerSlug}`}>Back to connector</a>
    </UserPortalShell>
  );
}
```

- [x] **Step 10: Wire dynamic pages**

Create `apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/page.tsx`:

```tsx
import { ConnectorDetailView } from '../../../../components/connector-detail-view.js';

export default async function ConnectorDetailPage({
  params,
}: {
  readonly params: Promise<{ readonly providerSlug: string; readonly mcpServerSlug: string }>;
}) {
  const resolved = await params;
  return <ConnectorDetailView providerSlug={resolved.providerSlug} mcpServerSlug={resolved.mcpServerSlug} />;
}
```

Create `apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/connect/page.tsx`:

```tsx
import { ConnectorActionView } from '../../../../../components/connector-action-view.js';

export default async function ConnectorConnectPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ readonly providerSlug: string; readonly mcpServerSlug: string }>;
  readonly searchParams: Promise<{ readonly session?: string | string[] }>;
}) {
  const [resolvedParams, resolvedSearch] = await Promise.all([params, searchParams]);
  const session = Array.isArray(resolvedSearch.session) ? resolvedSearch.session[0] : resolvedSearch.session;
  return (
    <ConnectorActionView
      action="connect_connector"
      providerSlug={resolvedParams.providerSlug}
      mcpServerSlug={resolvedParams.mcpServerSlug}
      sessionToken={session}
    />
  );
}
```

Create `apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/permissions/page.tsx`:

```tsx
import { ConnectorActionView } from '../../../../../components/connector-action-view.js';

export default async function ConnectorPermissionsPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ readonly providerSlug: string; readonly mcpServerSlug: string }>;
  readonly searchParams: Promise<{ readonly session?: string | string[] }>;
}) {
  const [resolvedParams, resolvedSearch] = await Promise.all([params, searchParams]);
  const session = Array.isArray(resolvedSearch.session) ? resolvedSearch.session[0] : resolvedSearch.session;
  return (
    <ConnectorActionView
      action="manage_permissions"
      providerSlug={resolvedParams.providerSlug}
      mcpServerSlug={resolvedParams.mcpServerSlug}
      sessionToken={session}
    />
  );
}
```

- [x] **Step 11: Update CSS**

Extend `apps/web/src/app/globals.css` with dense portal styling:

```css
.muted {
  color: #64748b;
}

.connector-groups,
.connector-section,
.provider-section,
.connector-list,
.tool-table {
  display: grid;
  gap: 14px;
}

.connector-section h3,
.provider-section h4,
.tool-table h3 {
  margin: 0;
}

.connector-row,
.tool-row {
  display: grid;
  gap: 4px;
  padding: 14px 16px;
  border: 1px solid #d8dee9;
  border-radius: 8px;
  background: #ffffff;
}

.connector-row:hover,
.connector-row:focus-visible {
  border-color: #94a3b8;
  outline: none;
}

.connector-row span,
.tool-row span,
.connector-row small,
.tool-row small {
  color: #4b5563;
}

.connector-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
```

- [x] **Step 12: Run web tests and checks**

Run:

```bash
pnpm --filter @pine-connect/web test -- src/components/__tests__/connector-catalog-view.test.tsx src/components/__tests__/connector-detail-view.test.tsx src/components/__tests__/connector-action-view.test.tsx --runInBand
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

Expected: all pass.

- [x] **Step 13: Compliance check**

Audit eligibility: not applicable in the web component code because audit events are emitted by authenticated API routes.

Audit compliance: not applicable for web files.

Observability eligibility: applicable because browser fetch failures affect user action flows.

Observability compliance: pass only if UI presents safe user-actionable status text and never renders raw `session` query values.

- [x] **Step 14: Commit user portal**

Run:

```bash
git add apps/web
git commit -m "feat: add user connector portal"
```

## Task 6: Documentation, End-To-End Verification, And Slice Completion

**Files:**

- Modify: `docs/development/local-runtime.md`
- Modify: `docs/development/mcp-local-testing.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-07-slice-5-connector-web-deep-links.md`

- [x] **Step 1: Update local runtime docs**

In `docs/development/local-runtime.md`, add a section named `Connector Portal And Deep Links` with these commands:

```bash
set -a; . ./.env.example; set +a; pnpm docker:up
set -a; . ./.env.example; set +a; pnpm db:migrate
set -a; . ./.env.example; set +a; pnpm db:seed:registry
set -a; . ./.env.example; set +a; pnpm dev:api
set -a; . ./.env.example; set +a; pnpm dev:web
```

Document local URLs:

```text
Web portal: http://localhost:3000/connectors
Local auth: http://localhost:3000/auth/pine-connect
API session check: http://127.0.0.1:4000/auth/session
```

State that Redis is required for deep-link creation and consumption in local runtime.

- [x] **Step 2: Update MCP local testing docs**

In `docs/development/mcp-local-testing.md`, document that:

- `start_connector_connection` returns a `connectionUrl` when the user is authenticated.
- `manage_connector_permissions` returns a `permissionsUrl` when the user is authenticated.
- Deep-link query values are credentials and must not be copied into logs or screenshots intended for sharing.
- The link expires based on `DEEP_LINK_TTL_SECONDS`.

- [x] **Step 3: Update phase tracker**

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, mark Slice 5 as complete only after all verification commands below pass. Add a short note:

```text
Slice 5 completed the user connector portal, authenticated catalog/detail APIs, Redis-backed deep links, MCP management tool links, and safe deferred states for provider OAuth/token-vault work in Slice 6.
```

- [ ] **Step 4: Run focused package verification**

Run:

```bash
pnpm --filter @pine-connect/deep-links test
pnpm --filter @pine-connect/api test
pnpm --filter @pine-connect/mcp-gateway test
pnpm --filter @pine-connect/web test
```

Expected: all pass.

- [ ] **Step 5: Run full verification**

Run:

```bash
set -a; . ./.env.example; set +a; pnpm verify
set -a; . ./.env.example; set +a; pnpm build
```

Expected: both pass.

- [ ] **Step 6: Manual local smoke test**

Run the API and web in separate terminals:

```bash
set -a; . ./.env.example; set +a; pnpm dev:api
set -a; . ./.env.example; set +a; pnpm dev:web
```

Smoke sequence:

```text
1. Open http://localhost:3000/auth/pine-connect.
2. Continue as local test user.
3. Open http://localhost:3000/connectors.
4. Confirm Local Echo MCP appears from the active local_test/echo endpoint.
5. Use an authenticated MCP request to call start_connector_connection with providerSlug=local_test and mcpServerSlug=echo.
6. Open the returned connectionUrl.
7. Confirm the page validates the link once and does not render the raw session query value.
8. Refresh the same URL and confirm the link is no longer available.
```

Use Swiggy Instamart for this smoke sequence only after Swiggy has an active endpoint for the current `PINE_ENV`. The seeded Swiggy records are example metadata; their endpoints are `environment: dev` and `status: draft`, so they do not appear in the default local connector catalog or MCP management tool tests.

- [ ] **Step 7: Final compliance report**

Record this in the implementation completion message:

```text
Audit eligibility: applicable
Audit compliance: passed
Observability eligibility: applicable
Observability compliance: passed
```

The report must mention:

- Deep-link creation audit events.
- Deep-link consume allow/deny audit events.
- Connector catalog access audit events.
- Raw deep-link tokens are not stored, logged, audited, or rendered.
- Fastify request IDs remain available for API and MCP routes.

- [x] **Step 8: Commit docs and tracker**

Run:

```bash
git add docs
git commit -m "docs: document connector deep-link workflow"
```

## Self-Review Checklist

- Spec coverage: covered direct web dashboard entry, connector catalog, detail pages, MCP-triggered deep links, user-scoped expiring single-use consumption, Redis storage, server-side RBAC, audit, observability, and local testing.
- Scope boundary: provider OAuth callback, provider token vault, durable connections, durable permission grants, and admin registry mutation screens remain outside Slice 5.
- Security: raw deep-link tokens appear only in generated URLs and incoming consume requests; code stores hashes only and excludes raw tokens from responses, logs, and audit metadata.
- Audit: catalog access and deep-link create/consume/deny events are included in API tasks.
- Observability: Fastify request IDs remain the request correlation mechanism; no metrics backend is introduced in Slice 5.
- Type consistency: actions are `connect_connector` and `manage_permissions`; API route uses request body field `session`; web URLs use query parameter `session`.
- Local testing: local dev-auth plus Redis/PostgreSQL from Docker Compose can test the full Slice 5 flow.
