# Slice 1 Repository And Runtime Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create the Pine Connect modular monolith foundation with a TypeScript workspace, Fastify API, Next.js web app, validated environment config, Kysely database migration plumbing, local Docker runtime, health checks, and baseline verification commands.

**Architecture:** Build a modular monolith using `apps/*` for deployable surfaces and `packages/*` for shared boundaries. Slice 1 must not implement MCP routing, OAuth flows, provider registry tables, token vault, permissions, or Swiggy behavior; it creates the runtime surface those slices build on. Configuration is parsed once through a typed Zod module and consumed through explicit package dependencies.

**Tech Stack:** TypeScript, Node.js, pnpm workspaces, Fastify, Next.js, React, PostgreSQL, Kysely, node-postgres, Redis, Keycloak local container, Zod, Vitest, ESLint flat config, Prettier, Docker Compose.

---

## Scope

This plan creates the first executable foundation for Pine Connect. It produces a working local developer loop:

- Install dependencies with pnpm.
- Start PostgreSQL, Redis, and Keycloak with Docker Compose.
- Run a Fastify API health endpoint.
- Run a Next.js dashboard shell.
- Parse environment variables through `@pine-connect/config`.
- Run Kysely migrations through `@pine-connect/db`.
- Run baseline `pnpm test`, `pnpm typecheck`, and `pnpm lint`.

Slice 1 intentionally excludes:

- MCP protocol endpoints.
- Pine Connect OAuth.
- Keycloak JWT validation.
- Provider registry domain tables.
- User connections, token vault, permissions, routing, audit events, and provider calls.

## Required Repo Standards For Workers

Before executing any task in this plan, every inline agent, background worker, and Superpowers subagent must read and follow `docs/engineering/agent-development-process.md`. That document is the Pine Connect engineering standard for implementation behavior, even when a Superpowers execution skill is also active.

Required process points:

- Use TDD for feature and bugfix work: write the failing test, run it, implement the smallest coherent change, and rerun the focused test.
- Keep module boundaries clean: route/controller to application service to domain policy/service to repository or adapter.
- Apply SOLID and low-level design patterns where they reduce coupling and keep modules split-ready.
- Add TSDoc for exported functions, classes, interfaces, and cross-package types.
- Run spec compliance review against the active product, phase tracker, architecture spec, and implementation plan.
- Run audit and observability eligibility checks for every change.
- Run code quality review before completion.
- Run verification before making completion claims.
- Commit focused changes and report files changed, behavior implemented, verification evidence, audit compliance, observability compliance, working tree state, and residual risk.

## Files To Create

Root workspace:

- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `tsconfig.base.json`
- Create: `eslint.config.mjs`
- Create: `.prettierrc.json`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `docker-compose.yml`
- Create: `infra/keycloak/pine-connect-realm.json`
- Create: `docs/development/local-runtime.md`
- Create: `docs/engineering/module-boundaries.md`

Config package:

- Create: `packages/config/package.json`
- Create: `packages/config/tsconfig.json`
- Create: `packages/config/vitest.config.ts`
- Create: `packages/config/src/index.ts`
- Create: `packages/config/src/config-schema.ts`
- Create: `packages/config/src/__tests__/config-schema.test.ts`

Database package:

- Create: `packages/db/package.json`
- Create: `packages/db/tsconfig.json`
- Create: `packages/db/vitest.config.ts`
- Create: `packages/db/src/index.ts`
- Create: `packages/db/src/database.ts`
- Create: `packages/db/src/migrator.ts`
- Create: `packages/db/src/cli/migrate.ts`
- Create: `packages/db/src/migrations/0001_create_runtime_metadata.ts`
- Create: `packages/db/src/__tests__/migration-provider.test.ts`
- Create: `packages/db/src/__tests__/migration-smoke.test.ts`

API app:

- Create: `apps/api/package.json`
- Create: `apps/api/tsconfig.json`
- Create: `apps/api/vitest.config.ts`
- Create: `apps/api/src/app.ts`
- Create: `apps/api/src/server.ts`
- Create: `apps/api/src/routes/health-route.ts`
- Create: `apps/api/src/__tests__/health-route.test.ts`

Web app:

- Create: `apps/web/package.json`
- Create: `apps/web/tsconfig.json`
- Create: `apps/web/vitest.config.ts`
- Create: `apps/web/vitest.setup.ts`
- Create: `apps/web/next-env.d.ts`
- Create: `apps/web/src/app/layout.tsx`
- Create: `apps/web/src/app/page.tsx`
- Create: `apps/web/src/app/globals.css`
- Create: `apps/web/src/app/page.test.tsx`

## Package Boundary Rules

- `apps/api` may depend on `packages/config` and `packages/db`.
- `apps/web` may depend on `packages/config` only when server-side config is needed.
- `packages/db` may depend on `packages/config` for connection settings.
- `packages/config` must not depend on any Pine Connect package.
- Business logic does not belong in routes or React components.
- Exported functions, exported interfaces, and exported classes require TSDoc.

## Task 1: Create Workspace Baseline

**Files:**

- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `tsconfig.base.json`
- Create: `eslint.config.mjs`
- Create: `.prettierrc.json`
- Create: `.gitignore`

- [ ] **Step 1: Create the root workspace manifest**

Create `package.json`:

```json
{
  "name": "pine-connect",
  "private": true,
  "packageManager": "pnpm@10.10.0",
  "engines": {
    "node": ">=22.0.0",
    "pnpm": ">=9.0.0"
  },
  "scripts": {
    "build": "pnpm -r --if-present build",
    "test": "pnpm -r --if-present test",
    "test:watch": "pnpm -r --if-present test:watch",
    "typecheck": "pnpm -r --if-present typecheck",
    "lint": "pnpm -r --if-present lint",
    "format": "prettier --write .",
    "dev:api": "pnpm --filter @pine-connect/api dev",
    "dev:web": "pnpm --filter @pine-connect/web dev",
    "db:migrate": "pnpm --filter @pine-connect/db migrate",
    "docker:up": "docker compose up -d",
    "docker:down": "docker compose down",
    "verify": "pnpm test && pnpm typecheck && pnpm lint"
  },
  "devDependencies": {}
}
```

- [ ] **Step 2: Create workspace package matching**

Create `pnpm-workspace.yaml`:

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

- [ ] **Step 3: Create the shared TypeScript config**

Create `tsconfig.base.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "baseUrl": ".",
    "paths": {
      "@pine-connect/config": ["packages/config/src/index.ts"],
      "@pine-connect/db": ["packages/db/src/index.ts"]
    }
  }
}
```

- [ ] **Step 4: Add shared formatter and ignore files**

Create `.prettierrc.json`:

```json
{
  "singleQuote": true,
  "semi": true,
  "trailingComma": "all",
  "printWidth": 100
}
```

Create `.gitignore`:

```gitignore
node_modules
.next
dist
coverage
.turbo
.env
.env.local
.env.*.local
pnpm-debug.log
npm-debug.log
yarn-debug.log
Dockerfile.local
```

- [ ] **Step 5: Install root development dependencies**

Run:

```bash
pnpm add -w -D typescript tsx vitest @vitest/coverage-v8 eslint @eslint/js typescript-eslint prettier @types/node
```

Expected: command exits with code `0` and writes `pnpm-lock.yaml`.

- [ ] **Step 6: Create ESLint flat config**

Create `eslint.config.mjs`:

```js
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default [
  {
    ignores: ['node_modules/**', 'dist/**', '.next/**', 'coverage/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
];
```

- [ ] **Step 7: Run the empty workspace commands**

Run:

```bash
pnpm test
pnpm typecheck
pnpm lint
```

Expected: each command exits with code `0`. The commands can report no matching package scripts because package implementations do not exist yet.

- [ ] **Step 8: Commit the baseline workspace**

Run:

```bash
git add package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json eslint.config.mjs .prettierrc.json .gitignore
git commit -m "chore: add workspace baseline"
```

Expected: commit succeeds.

## Task 2: Add Validated Config Package

**Files:**

- Create: `packages/config/package.json`
- Create: `packages/config/tsconfig.json`
- Create: `packages/config/vitest.config.ts`
- Create: `packages/config/src/index.ts`
- Create: `packages/config/src/config-schema.ts`
- Create: `packages/config/src/__tests__/config-schema.test.ts`

- [ ] **Step 1: Create the config package manifest**

Create `packages/config/package.json`:

```json
{
  "name": "@pine-connect/config",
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
    "build": "tsc -p tsconfig.json",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "lint": "eslint ."
  },
  "dependencies": {
    "zod": "^3.25.0"
  },
  "devDependencies": {}
}
```

- [ ] **Step 2: Install config dependencies**

Run:

```bash
pnpm install
```

Expected: command exits with code `0`.

- [ ] **Step 3: Add config TypeScript and Vitest config**

Create `packages/config/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src",
    "lib": ["ES2022"]
  },
  "include": ["src/**/*.ts"]
}
```

Create `packages/config/vitest.config.ts`:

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

- [ ] **Step 4: Write failing config tests**

Create `packages/config/src/__tests__/config-schema.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { loadConfigFromEnv } from '../config-schema.js';

const validEnv = {
  PINE_ENV: 'local',
  NODE_ENV: 'development',
  API_HOST: '127.0.0.1',
  API_PORT: '4000',
  APP_BASE_URL: 'http://localhost:3000',
  MCP_PUBLIC_URL: 'http://localhost:4000/mcp',
  DATABASE_URL: 'postgres://pine:pinedev@localhost:5432/pine_connect',
  REDIS_URL: 'redis://localhost:6379',
  KEYCLOAK_ISSUER_URL: 'http://localhost:8080/realms/pine-connect',
  KEYCLOAK_CLIENT_ID: 'pine-connect-web',
  KEYCLOAK_CLIENT_SECRET: 'local-secret',
  AUTH_MODE: 'dev',
  LOG_LEVEL: 'debug',
  LOGGING_ENABLED: 'false',
};

describe('loadConfigFromEnv', () => {
  it('parses a complete local environment', () => {
    const config = loadConfigFromEnv(validEnv);

    expect(config.environment).toBe('local');
    expect(config.api.port).toBe(4000);
    expect(config.auth.mode).toBe('dev');
    expect(config.logging.enabled).toBe(false);
    expect(config.urls.appBaseUrl).toBe('http://localhost:3000');
  });

  it('rejects invalid public MCP URL values', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        MCP_PUBLIC_URL: 'localhost:4000/mcp',
      }),
    ).toThrow(/MCP_PUBLIC_URL/);
  });

  it('requires Keycloak-backed auth outside local environment', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'prod',
        NODE_ENV: 'production',
        AUTH_MODE: 'dev',
      }),
    ).toThrow(/AUTH_MODE=dev is allowed only when PINE_ENV=local/);
  });
});
```

- [ ] **Step 5: Run config tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/config test
```

Expected: FAIL because `../config-schema.js` does not exist.

- [ ] **Step 6: Implement the config schema**

Create `packages/config/src/config-schema.ts`:

```ts
import { z } from 'zod';

const environmentSchema = z.enum(['local', 'dev', 'uat', 'prod']);
const nodeEnvironmentSchema = z.enum(['development', 'test', 'production']).default('development');
const authModeSchema = z.enum(['dev', 'keycloak']);
const logLevelSchema = z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);

const rawConfigSchema = z
  .object({
    PINE_ENV: environmentSchema,
    NODE_ENV: nodeEnvironmentSchema,
    API_HOST: z.string().min(1),
    API_PORT: z.coerce.number().int().positive(),
    APP_BASE_URL: z.string().url(),
    MCP_PUBLIC_URL: z.string().url(),
    DATABASE_URL: z.string().url(),
    REDIS_URL: z.string().url(),
    KEYCLOAK_ISSUER_URL: z.string().url(),
    KEYCLOAK_CLIENT_ID: z.string().min(1),
    KEYCLOAK_CLIENT_SECRET: z.string().min(1),
    AUTH_MODE: authModeSchema,
    LOG_LEVEL: logLevelSchema.default('info'),
    LOGGING_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
  })
  .superRefine((value, ctx) => {
    if (value.PINE_ENV !== 'local' && value.AUTH_MODE === 'dev') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AUTH_MODE'],
        message: 'AUTH_MODE=dev is allowed only when PINE_ENV=local',
      });
    }
  });

export type PineEnvironment = z.infer<typeof environmentSchema>;
export type AuthMode = z.infer<typeof authModeSchema>;

export interface PineConfig {
  readonly environment: PineEnvironment;
  readonly nodeEnvironment: 'development' | 'test' | 'production';
  readonly api: {
    readonly host: string;
    readonly port: number;
  };
  readonly urls: {
    readonly appBaseUrl: string;
    readonly mcpPublicUrl: string;
  };
  readonly database: {
    readonly url: string;
  };
  readonly redis: {
    readonly url: string;
  };
  readonly keycloak: {
    readonly issuerUrl: string;
    readonly clientId: string;
    readonly clientSecret: string;
  };
  readonly auth: {
    readonly mode: AuthMode;
  };
  readonly logging: {
    readonly level: z.infer<typeof logLevelSchema>;
    readonly enabled: boolean;
  };
}

/**
 * Parses and validates Pine Connect runtime configuration from environment variables.
 */
export function loadConfigFromEnv(env: NodeJS.ProcessEnv | Record<string, string>): PineConfig {
  const parsed = rawConfigSchema.parse(env);

  return {
    environment: parsed.PINE_ENV,
    nodeEnvironment: parsed.NODE_ENV,
    api: {
      host: parsed.API_HOST,
      port: parsed.API_PORT,
    },
    urls: {
      appBaseUrl: parsed.APP_BASE_URL,
      mcpPublicUrl: parsed.MCP_PUBLIC_URL,
    },
    database: {
      url: parsed.DATABASE_URL,
    },
    redis: {
      url: parsed.REDIS_URL,
    },
    keycloak: {
      issuerUrl: parsed.KEYCLOAK_ISSUER_URL,
      clientId: parsed.KEYCLOAK_CLIENT_ID,
      clientSecret: parsed.KEYCLOAK_CLIENT_SECRET,
    },
    auth: {
      mode: parsed.AUTH_MODE,
    },
    logging: {
      level: parsed.LOG_LEVEL,
      enabled: parsed.LOGGING_ENABLED,
    },
  };
}
```

Create `packages/config/src/index.ts`:

```ts
export type { AuthMode, PineConfig, PineEnvironment } from './config-schema.js';
export { loadConfigFromEnv } from './config-schema.js';
```

- [ ] **Step 7: Run config tests and typecheck**

Run:

```bash
pnpm --filter @pine-connect/config test
pnpm --filter @pine-connect/config typecheck
```

Expected: both commands exit with code `0`.

- [ ] **Step 8: Commit the config package**

Run:

```bash
git add packages/config package.json pnpm-lock.yaml
git commit -m "feat: add validated config package"
```

Expected: commit succeeds.

## Task 3: Add Fastify API Health Surface

**Files:**

- Create: `apps/api/package.json`
- Create: `apps/api/tsconfig.json`
- Create: `apps/api/vitest.config.ts`
- Create: `apps/api/src/app.ts`
- Create: `apps/api/src/server.ts`
- Create: `apps/api/src/routes/health-route.ts`
- Create: `apps/api/src/__tests__/health-route.test.ts`

- [ ] **Step 1: Create the API package manifest**

Create `apps/api/package.json`:

```json
{
  "name": "@pine-connect/api",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "build": "tsc -p tsconfig.json",
    "start": "node dist/server.js",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "lint": "eslint ."
  },
  "dependencies": {
    "@fastify/cors": "^10.0.0",
    "@fastify/helmet": "^12.0.0",
    "@pine-connect/config": "workspace:*",
    "fastify": "^5.0.0",
    "pino": "^9.0.0"
  },
  "devDependencies": {}
}
```

- [ ] **Step 2: Install API dependencies**

Run:

```bash
pnpm install
```

Expected: command exits with code `0`.

- [ ] **Step 3: Add API TypeScript and Vitest config**

Create `apps/api/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src",
    "lib": ["ES2022"]
  },
  "include": ["src/**/*.ts"]
}
```

Create `apps/api/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
```

- [ ] **Step 4: Write the failing health route test**

Create `apps/api/src/__tests__/health-route.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildApiApp } from '../app.js';

const config = {
  environment: 'local',
  nodeEnvironment: 'test',
  api: {
    host: '127.0.0.1',
    port: 4000,
  },
  urls: {
    appBaseUrl: 'http://localhost:3000',
    mcpPublicUrl: 'http://localhost:4000/mcp',
  },
  database: {
    url: 'postgres://pine:pinedev@localhost:5432/pine_connect',
  },
  redis: {
    url: 'redis://localhost:6379',
  },
  keycloak: {
    issuerUrl: 'http://localhost:8080/realms/pine-connect',
    clientId: 'pine-connect-web',
    clientSecret: 'local-secret',
  },
  auth: {
    mode: 'dev',
  },
  logging: {
    level: 'silent',
    enabled: false,
  },
} as const;

describe('GET /health', () => {
  it('returns runtime health without secrets', async () => {
    const app = await buildApiApp(config);

    const response = await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      service: 'pine-connect-api',
      environment: 'local',
    });
    expect(response.body).not.toContain('local-secret');
    expect(response.body).not.toContain('pinedev');

    await app.close();
  });
});
```

- [ ] **Step 5: Run API tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/api test
```

Expected: FAIL because `../app.js` does not exist.

- [ ] **Step 6: Implement the health route**

Create `apps/api/src/routes/health-route.ts`:

```ts
import type { FastifyInstance } from 'fastify';
import type { PineConfig } from '@pine-connect/config';

interface HealthResponse {
  readonly status: 'ok';
  readonly service: 'pine-connect-api';
  readonly environment: PineConfig['environment'];
}

/**
 * Registers operational health routes that expose no sensitive configuration values.
 */
export async function registerHealthRoute(app: FastifyInstance, config: PineConfig): Promise<void> {
  app.get<{ Reply: HealthResponse }>('/health', async () => ({
    status: 'ok',
    service: 'pine-connect-api',
    environment: config.environment,
  }));
}
```

Create `apps/api/src/app.ts`:

```ts
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import Fastify from 'fastify';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { PineConfig } from '@pine-connect/config';
import { registerHealthRoute } from './routes/health-route.js';

/**
 * Builds the Fastify API app with plugins and routes registered.
 */
export async function buildApiApp(config: PineConfig): Promise<FastifyInstance> {
  const app = Fastify({
    logger: config.logging.enabled
      ? {
          level: config.logging.level,
          redact: ['req.headers.authorization', '*.token', '*.secret', '*.password'],
        }
      : false,
    genReqId: (request) => {
      const requestId = request.headers['x-request-id'];
      return typeof requestId === 'string' ? requestId : randomUUID();
    },
  });

  await app.register(helmet);
  await app.register(cors, {
    origin: config.urls.appBaseUrl,
  });
  await registerHealthRoute(app, config);

  return app;
}
```

Create `apps/api/src/server.ts`:

```ts
import { loadConfigFromEnv } from '@pine-connect/config';
import { buildApiApp } from './app.js';

const config = loadConfigFromEnv(process.env);
const app = await buildApiApp(config);

try {
  await app.listen({
    host: config.api.host,
    port: config.api.port,
  });
} catch (error) {
  app.log.error({ error }, 'API startup failed');
  process.exitCode = 1;
}
```

- [ ] **Step 7: Run API tests and typecheck**

Run:

```bash
pnpm --filter @pine-connect/api test
pnpm --filter @pine-connect/api typecheck
```

Expected: both commands exit with code `0`.

- [ ] **Step 8: Commit the API health surface**

Run:

```bash
git add apps/api package.json pnpm-lock.yaml
git commit -m "feat: add api health surface"
```

Expected: commit succeeds.

## Task 4: Add Kysely Database Package And Migration Plumbing

**Files:**

- Create: `packages/db/package.json`
- Create: `packages/db/tsconfig.json`
- Create: `packages/db/vitest.config.ts`
- Create: `packages/db/src/index.ts`
- Create: `packages/db/src/database.ts`
- Create: `packages/db/src/migrator.ts`
- Create: `packages/db/src/cli/migrate.ts`
- Create: `packages/db/src/migrations/0001_create_runtime_metadata.ts`
- Create: `packages/db/src/__tests__/migration-provider.test.ts`
- Create: `packages/db/src/__tests__/migration-smoke.test.ts`

- [ ] **Step 1: Create the database package manifest**

Create `packages/db/package.json`:

```json
{
  "name": "@pine-connect/db",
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
    "build": "tsc -p tsconfig.json",
    "migrate": "tsx src/cli/migrate.ts",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "lint": "eslint ."
  },
  "dependencies": {
    "@pine-connect/config": "workspace:*",
    "kysely": "^0.27.0",
    "pg": "^8.13.0"
  },
  "devDependencies": {
    "@types/pg": "^8.11.0"
  }
}
```

- [ ] **Step 2: Install database dependencies**

Run:

```bash
pnpm install
```

Expected: command exits with code `0`.

- [ ] **Step 3: Add database TypeScript and Vitest config**

Create `packages/db/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src",
    "lib": ["ES2022"]
  },
  "include": ["src/**/*.ts"]
}
```

Create `packages/db/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
```

- [ ] **Step 4: Write failing migration provider tests**

Create `packages/db/src/__tests__/migration-provider.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createMigrationProvider } from '../migrator.js';

describe('createMigrationProvider', () => {
  it('exposes the runtime metadata migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();

    expect(Object.keys(migrations)).toContain('0001_create_runtime_metadata');
    expect(migrations['0001_create_runtime_metadata']).toEqual(
      expect.objectContaining({
        up: expect.any(Function),
        down: expect.any(Function),
      }),
    );
  });
});
```

- [ ] **Step 5: Run database tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/db test
```

Expected: FAIL because `../migrator.js` does not exist.

- [ ] **Step 6: Implement database connection and migration provider**

Create `packages/db/src/database.ts`:

```ts
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';

export interface RuntimeMetadataTable {
  readonly key: string;
  readonly value: string;
  readonly created_at: Date;
}

export interface PineDatabase {
  readonly pine_runtime_metadata: RuntimeMetadataTable;
}

/**
 * Creates a PostgreSQL-backed Kysely database instance.
 */
export function createDatabase(databaseUrl: string): Kysely<PineDatabase> {
  return new Kysely<PineDatabase>({
    dialect: new PostgresDialect({
      pool: new Pool({
        connectionString: databaseUrl,
        max: 10,
      }),
    }),
  });
}
```

Create `packages/db/src/migrations/0001_create_runtime_metadata.ts`:

```ts
import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates the minimal runtime metadata table used to prove migration plumbing.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('pine_runtime_metadata')
    .ifNotExists()
    .addColumn('key', 'text', (column) => column.primaryKey())
    .addColumn('value', 'text', (column) => column.notNull())
    .addColumn('created_at', 'timestamptz', (column) =>
      column.notNull().defaultTo(sql`now()`),
    )
    .execute();

  await sql`
    insert into pine_runtime_metadata (key, value)
    values ('schema_foundation', 'slice_1')
    on conflict (key) do nothing
  `.execute(db);
}

/**
 * Removes the runtime metadata table.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('pine_runtime_metadata').ifExists().execute();
}
```

Create `packages/db/src/migrator.ts`:

```ts
import { Migrator } from 'kysely';
import type { Kysely, Migration, MigrationProvider } from 'kysely';
import * as runtimeMetadataMigration from './migrations/0001_create_runtime_metadata.js';
import type { PineDatabase } from './database.js';

/**
 * Creates the static migration provider used by the Kysely migrator.
 */
export function createMigrationProvider(): MigrationProvider {
  return {
    async getMigrations(): Promise<Record<string, Migration>> {
      return {
        '0001_create_runtime_metadata': runtimeMetadataMigration,
      };
    },
  };
}

/**
 * Creates a Kysely migrator for Pine Connect database migrations.
 */
export function createMigrator(db: Kysely<PineDatabase>): Migrator {
  return new Migrator({
    db,
    provider: createMigrationProvider(),
  });
}
```

Create `packages/db/src/index.ts`:

```ts
export type { PineDatabase, RuntimeMetadataTable } from './database.js';
export { createDatabase } from './database.js';
export { createMigrationProvider, createMigrator } from './migrator.js';
```

Create `packages/db/src/cli/migrate.ts`:

```ts
import { loadConfigFromEnv } from '@pine-connect/config';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';

const config = loadConfigFromEnv(process.env);
const db = createDatabase(config.database.url);
const migrator = createMigrator(db);
const { error, results } = await migrator.migrateToLatest();

for (const result of results || []) {
  console.log(`${result.migrationName}: ${result.status}`);
}

await db.destroy();

if (error) {
  console.error(error);
  process.exitCode = 1;
}
```

- [ ] **Step 7: Add optional database smoke test**

Create `packages/db/src/__tests__/migration-smoke.test.ts`:

```ts
import { Kysely, sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import type { PineDatabase } from '../database.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL || 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('database migrations', () => {
  let db: Kysely<PineDatabase>;

  beforeEach(() => {
    db = createDatabase(databaseUrl);
  });

  afterEach(async () => {
    await db.destroy();
  });

  it('runs the runtime metadata migration against PostgreSQL', async () => {
    const migrator = createMigrator(db);

    const result = await migrator.migrateToLatest();
    expect(result.error).toBeUndefined();

    const rows = await sql<{ key: string; value: string }>`
      select key, value from pine_runtime_metadata where key = 'schema_foundation'
    `.execute(db);

    expect(rows.rows).toEqual([{ key: 'schema_foundation', value: 'slice_1' }]);
  });
});
```

- [ ] **Step 8: Run database tests and typecheck**

Run:

```bash
pnpm --filter @pine-connect/db test
pnpm --filter @pine-connect/db typecheck
```

Expected: both commands exit with code `0`. The smoke test is skipped unless `RUN_DB_TESTS=true`.

- [ ] **Step 9: Commit database migration plumbing**

Run:

```bash
git add packages/db package.json pnpm-lock.yaml
git commit -m "feat: add database migration foundation"
```

Expected: commit succeeds.

## Task 5: Add Next.js Web Dashboard Shell

**Files:**

- Create: `apps/web/package.json`
- Create: `apps/web/tsconfig.json`
- Create: `apps/web/vitest.config.ts`
- Create: `apps/web/vitest.setup.ts`
- Create: `apps/web/next-env.d.ts`
- Create: `apps/web/src/app/layout.tsx`
- Create: `apps/web/src/app/page.tsx`
- Create: `apps/web/src/app/globals.css`
- Create: `apps/web/src/app/page.test.tsx`

- [ ] **Step 1: Create the web package manifest**

Create `apps/web/package.json`:

```json
{
  "name": "@pine-connect/web",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "next dev --port 3000",
    "build": "next build",
    "start": "next start --port 3000",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "lint": "eslint ."
  },
  "dependencies": {
    "next": "^15.0.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.6.0",
    "@testing-library/react": "^16.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "jsdom": "^25.0.0"
  }
}
```

- [ ] **Step 2: Install web dependencies**

Run:

```bash
pnpm install
```

Expected: command exits with code `0`.

- [ ] **Step 3: Add web TypeScript and Vitest config**

Create `apps/web/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "jsx": "preserve",
    "allowJs": true,
    "noEmit": true,
    "incremental": true,
    "plugins": [
      {
        "name": "next"
      }
    ]
  },
  "include": ["next-env.d.ts", "src/**/*.ts", "src/**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

Create `apps/web/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.tsx'],
    setupFiles: ['./vitest.setup.ts'],
  },
});
```

Create `apps/web/vitest.setup.ts`:

```ts
import '@testing-library/jest-dom/vitest';
```

Create `apps/web/next-env.d.ts`:

```ts
/// <reference types="next" />
/// <reference types="next/image-types/global" />
```

- [ ] **Step 4: Write the failing dashboard shell test**

Create `apps/web/src/app/page.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HomePage from './page.js';

describe('HomePage', () => {
  it('renders the Pine Connect management shell', () => {
    render(<HomePage />);

    expect(screen.getByRole('heading', { name: 'Pine Connect' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Connectors' })).toHaveAttribute(
      'href',
      '/connectors',
    );
    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin');
  });
});
```

- [ ] **Step 5: Run web tests and verify red**

Run:

```bash
pnpm --filter @pine-connect/web test
```

Expected: FAIL because `./page.js` does not exist.

- [ ] **Step 6: Implement the dashboard shell**

Create `apps/web/src/app/layout.tsx`:

```tsx
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Pine Connect',
  description: 'Secure MCP connector management for Pine Connect users and admins.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
```

Create `apps/web/src/app/page.tsx`:

```tsx
const navigation = [
  { href: '/connectors', label: 'Connectors' },
  { href: '/connections', label: 'Connections' },
  { href: '/admin', label: 'Admin' },
] as const;

export default function HomePage() {
  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <h1>Pine Connect</h1>
        <nav>
          {navigation.map((item) => (
            <a key={item.href} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>
      </aside>
      <section className="workspace" aria-label="Workspace">
        <header>
          <p className="eyebrow">Gateway foundation</p>
          <h2>Connector operations</h2>
        </header>
        <div className="status-grid">
          <section>
            <span>Runtime</span>
            <strong>Local</strong>
          </section>
          <section>
            <span>Registry</span>
            <strong>Not configured</strong>
          </section>
          <section>
            <span>Auth mode</span>
            <strong>Dev</strong>
          </section>
        </div>
      </section>
    </main>
  );
}
```

Create `apps/web/src/app/globals.css`:

```css
:root {
  color: #1d2433;
  background: #f5f7fb;
  font-family:
    Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
}

a {
  color: inherit;
  text-decoration: none;
}

.app-shell {
  display: grid;
  grid-template-columns: minmax(220px, 260px) 1fr;
  min-height: 100vh;
}

.sidebar {
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 24px;
  color: #f8fafc;
  background: #1f2937;
}

.sidebar h1 {
  margin: 0;
  font-size: 24px;
  line-height: 1.2;
}

.sidebar nav {
  display: grid;
  gap: 8px;
}

.sidebar a {
  min-height: 40px;
  padding: 10px 12px;
  border-radius: 6px;
  color: #dbeafe;
}

.sidebar a:hover {
  background: #374151;
}

.workspace {
  display: grid;
  align-content: start;
  gap: 24px;
  padding: 32px;
}

.workspace h2,
.workspace p {
  margin: 0;
}

.eyebrow {
  color: #4b5563;
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
}

.status-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(160px, 1fr));
  gap: 16px;
}

.status-grid section {
  display: grid;
  gap: 6px;
  padding: 16px;
  border: 1px solid #d8dee9;
  border-radius: 8px;
  background: #ffffff;
}

.status-grid span {
  color: #4b5563;
  font-size: 14px;
}

.status-grid strong {
  font-size: 18px;
}

@media (max-width: 760px) {
  .app-shell {
    grid-template-columns: 1fr;
  }

  .sidebar {
    min-height: auto;
  }

  .status-grid {
    grid-template-columns: 1fr;
  }
}
```

- [ ] **Step 7: Run web tests and typecheck**

Run:

```bash
pnpm --filter @pine-connect/web test
pnpm --filter @pine-connect/web typecheck
```

Expected: both commands exit with code `0`.

- [ ] **Step 8: Commit the web shell**

Run:

```bash
git add apps/web package.json pnpm-lock.yaml
git commit -m "feat: add web dashboard shell"
```

Expected: commit succeeds.

## Task 6: Add Local Runtime, Environment Example, And Development Docs

**Files:**

- Create: `.env.example`
- Create: `docker-compose.yml`
- Create: `infra/keycloak/pine-connect-realm.json`
- Create: `docs/development/local-runtime.md`
- Create: `docs/engineering/module-boundaries.md`

- [ ] **Step 1: Create local environment example**

Create `.env.example`:

```dotenv
PINE_ENV=local
NODE_ENV=development
API_HOST=127.0.0.1
API_PORT=4000
APP_BASE_URL=http://localhost:3000
MCP_PUBLIC_URL=http://localhost:4000/mcp
DATABASE_URL=postgres://pine:pinedev@localhost:5432/pine_connect
REDIS_URL=redis://localhost:6379
KEYCLOAK_ISSUER_URL=http://localhost:8080/realms/pine-connect
KEYCLOAK_CLIENT_ID=pine-connect-web
KEYCLOAK_CLIENT_SECRET=local-secret
AUTH_MODE=dev
LOG_LEVEL=debug
LOGGING_ENABLED=false
```

- [ ] **Step 2: Create Docker Compose runtime**

Create `docker-compose.yml`:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: pine-connect-postgres
    environment:
      POSTGRES_USER: pine
      POSTGRES_PASSWORD: pinedev
      POSTGRES_DB: pine_connect
    ports:
      - "5432:5432"
    volumes:
      - pine-connect-postgres:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U pine -d pine_connect"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: pine-connect-redis
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

  keycloak:
    image: quay.io/keycloak/keycloak:26.2
    container_name: pine-connect-keycloak
    command: ["start-dev", "--import-realm"]
    environment:
      KC_BOOTSTRAP_ADMIN_USERNAME: admin
      KC_BOOTSTRAP_ADMIN_PASSWORD: admin
    ports:
      - "8080:8080"
    volumes:
      - ./infra/keycloak/pine-connect-realm.json:/opt/keycloak/data/import/pine-connect-realm.json:ro
    depends_on:
      postgres:
        condition: service_healthy

volumes:
  pine-connect-postgres:
```

- [ ] **Step 3: Create local Keycloak realm seed**

Create `infra/keycloak/pine-connect-realm.json`:

```json
{
  "realm": "pine-connect",
  "enabled": true,
  "roles": {
    "realm": [
      {
        "name": "end_user",
        "description": "Default Pine Connect end user"
      },
      {
        "name": "pine_admin",
        "description": "Registry management administrator"
      },
      {
        "name": "pine_security_admin",
        "description": "Security and audit administrator"
      },
      {
        "name": "pine_readonly_admin",
        "description": "Read-only administrator"
      }
    ]
  },
  "clients": [
    {
      "clientId": "pine-connect-web",
      "name": "Pine Connect Web",
      "enabled": true,
      "publicClient": false,
      "secret": "local-secret",
      "redirectUris": ["http://localhost:3000/*"],
      "webOrigins": ["http://localhost:3000"],
      "standardFlowEnabled": true,
      "directAccessGrantsEnabled": false
    },
    {
      "clientId": "pine-connect-api",
      "name": "Pine Connect API",
      "enabled": true,
      "publicClient": false,
      "secret": "local-api-secret",
      "redirectUris": [],
      "webOrigins": [],
      "standardFlowEnabled": false,
      "directAccessGrantsEnabled": false
    }
  ],
  "users": [
    {
      "username": "local-user",
      "enabled": true,
      "emailVerified": true,
      "email": "local-user@pineconnect.local",
      "firstName": "Local",
      "lastName": "User",
      "credentials": [
        {
          "type": "password",
          "value": "local-password",
          "temporary": false
        }
      ],
      "realmRoles": ["end_user"]
    }
  ]
}
```

- [ ] **Step 4: Create local runtime documentation**

Create `docs/development/local-runtime.md`:

```md
# Local Runtime

## Purpose

Slice 1 gives developers a local Pine Connect runtime with PostgreSQL, Redis, Keycloak, an API health endpoint, a web dashboard shell, and validated configuration.

## Prerequisites

- Node.js `>=22.0.0`
- pnpm `>=9.0.0`
- Docker Desktop or Docker Engine with Compose

## Start Dependencies

```bash
cp .env.example .env
pnpm install
pnpm docker:up
```

## Run Database Migrations

```bash
set -a
. ./.env
set +a
pnpm db:migrate
```

Expected migration output:

```text
0001_create_runtime_metadata: Success
```

## Run Apps

In one terminal:

```bash
set -a
. ./.env
set +a
pnpm dev:api
```

In another terminal:

```bash
pnpm dev:web
```

## Verify Health

```bash
curl http://127.0.0.1:4000/health
```

Expected response:

```json
{"status":"ok","service":"pine-connect-api","environment":"local"}
```

## Local Auth Note

`AUTH_MODE=dev` is valid only with `PINE_ENV=local`. Keycloak is available locally so Slice 3 can add real OIDC behavior without changing the local runtime shape.

## Public Tunnel Note

ChatGPT and Claude remote MCP testing requires a public HTTPS URL. When tunnel testing is active, set:

```dotenv
APP_BASE_URL=https://your-tunnel-host
MCP_PUBLIC_URL=https://your-tunnel-host/mcp
```

Real provider OAuth works locally only when the provider allows the tunnel callback URL.
```

- [ ] **Step 5: Create module boundary documentation**

Create `docs/engineering/module-boundaries.md`:

```md
# Pine Connect Module Boundaries

## Runtime Shape

Pine Connect starts as a modular monolith. Deployable apps live in `apps/*`. Reusable internal modules live in `packages/*`. Each package owns one responsibility and exposes a small public API through `src/index.ts`.

## Dependency Direction

```text
apps/api
  -> packages/config
  -> packages/db

apps/web
  -> packages/config when server-side runtime config is required

packages/db
  -> packages/config for database URL loading in CLI entry points

packages/config
  -> external validation libraries only
```

## Route And Service Rule

Routes parse requests and call application services. Routes do not own business decisions, permission checks, provider token handling, or external MCP routing. Those responsibilities are added through focused packages in later slices.

## Documentation Rule

Every exported function, interface, class, and cross-package type must have TSDoc that explains its purpose. Comments are reserved for policy-heavy, security-sensitive, concurrency-sensitive, and non-obvious implementation choices.

## Split-Ready Design

Packages must avoid hidden global state and hardcoded environment assumptions. Future service extraction should be possible by moving a package behind HTTP, queue, or RPC adapters without rewriting domain logic.
```

- [ ] **Step 6: Run local runtime checks**

Run:

```bash
pnpm docker:up
pnpm db:migrate
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test
```

Expected: Docker services are healthy, migration command exits with code `0`, and the database smoke test passes.

- [ ] **Step 7: Commit local runtime documentation**

Run:

```bash
git add .env.example docker-compose.yml infra/keycloak docs/development/local-runtime.md docs/engineering/module-boundaries.md package.json pnpm-lock.yaml
git commit -m "chore: add local runtime foundation"
```

Expected: commit succeeds.

## Task 7: Run Full Slice Verification

**Files:**

- Modify only if verification exposes a concrete defect in files created by Tasks 1-6.

- [ ] **Step 1: Run unit tests**

Run:

```bash
pnpm test
```

Expected: all non-skipped tests pass.

- [ ] **Step 2: Run typecheck**

Run:

```bash
pnpm typecheck
```

Expected: command exits with code `0`.

- [ ] **Step 3: Run lint**

Run:

```bash
pnpm lint
```

Expected: command exits with code `0`.

- [ ] **Step 4: Run build**

Run:

```bash
pnpm build
```

Expected: command exits with code `0`.

- [ ] **Step 5: Verify API health locally**

Run:

```bash
pnpm dev:api
```

In a second terminal run:

```bash
curl http://127.0.0.1:4000/health
```

Expected response:

```json
{"status":"ok","service":"pine-connect-api","environment":"local"}
```

Stop the API process after the health response is verified.

- [ ] **Step 6: Verify web app locally**

Run:

```bash
pnpm dev:web
```

Open:

```text
http://localhost:3000
```

Expected: the Pine Connect dashboard shell loads with navigation links for `Connectors`, `Connections`, and `Admin`.

Stop the web process after the page is verified.

- [ ] **Step 7: Run compliance gate for Slice 1**

Record this in the implementation notes:

```text
Audit eligibility: not applicable because Slice 1 creates runtime foundation only and does not add user auth, provider registry mutation, token handling, permission changes, or tool-call decisions.
Audit compliance: not applicable.
Observability eligibility: applicable because Slice 1 adds request handling, health checks, startup logging controls, and database migration plumbing.
Observability compliance: passed when /health omits secrets, Fastify request IDs are configured, log redaction includes authorization and secret-like fields, and local logging can be disabled through LOGGING_ENABLED=false.
```

- [ ] **Step 8: Run documentation and diff checks**

Run:

```bash
git diff --check
git status --short
```

Expected: `git diff --check` exits with code `0`. `git status --short` shows only intentional Slice 1 files before the final commit.

- [ ] **Step 9: Commit final verification fixes**

If verification required changes, run:

```bash
git add package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json eslint.config.mjs .prettierrc.json .gitignore .env.example docker-compose.yml apps/api apps/web packages/config packages/db infra/keycloak docs/development/local-runtime.md docs/engineering/module-boundaries.md
git commit -m "fix: stabilize slice 1 foundation"
```

Expected: commit succeeds when there are verification fixes. If there are no changes, no commit is needed.

## Task 8: Update Tracking And Handoff

**Files:**

- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md` only if the build order status is updated after Slice 1 execution.

- [ ] **Step 1: Mark Slice 1 plan creation complete**

Update `docs/product/2026-05-05-pine-connect-phase-tracker.md`:

```md
- [x] Create Slice 1 detailed implementation plan.
```

- [ ] **Step 2: Mark Slice 1 build complete after implementation verification**

After Tasks 1-7 are implemented and verified, update `docs/product/2026-05-05-pine-connect-phase-tracker.md`:

```md
- [x] Build phase 1 foundation.
```

- [ ] **Step 3: Commit tracker changes**

Run:

```bash
git add docs/product/2026-05-05-pine-connect-phase-tracker.md docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md
git commit -m "docs: update slice 1 tracker"
```

Expected: commit succeeds.

## Self-Review Checklist

- [ ] The plan creates a deployable modular monolith foundation without adding deferred Slice 2-8 behavior.
- [ ] The plan includes exact file paths for every created file.
- [ ] Every implementation task follows a red, green, verification, commit flow.
- [ ] Config is environment-driven and validated with Zod.
- [ ] Local `AUTH_MODE=dev` is blocked outside `PINE_ENV=local`.
- [ ] API health response does not leak database passwords, Keycloak client secrets, tokens, or auth headers.
- [ ] Fastify request IDs and log redaction are configured in the foundation.
- [ ] Database migration plumbing can run against local PostgreSQL.
- [ ] Docker Compose starts PostgreSQL, Redis, and Keycloak.
- [ ] The web app is an operational shell, not a marketing landing page.
- [ ] TSDoc is required for exported functions and cross-package types.
- [ ] Every worker has followed `docs/engineering/agent-development-process.md`.
- [ ] Audit eligibility is recorded as not applicable for Slice 1 runtime foundation behavior.
- [ ] Observability eligibility is recorded as applicable and covered by request IDs, safe health response, redacted logs, and environment-controlled logging.
- [ ] The final execution report includes commands run, audit/observability compliance, working tree state, and residual risk.

## Execution Options

Plan complete and saved to `docs/superpowers/plans/2026-05-06-slice-1-repository-runtime-foundation.md`.

1. Subagent-Driven: dispatch a fresh worker per task, require each worker to follow `docs/engineering/agent-development-process.md`, review between tasks, and keep commits focused.
2. Inline Execution: execute tasks in this session while following `docs/engineering/agent-development-process.md`, with checkpoints after each task group.
