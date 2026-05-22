# Slice 95 Playground Service Foundation Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Strictly follow
> `docs/engineering/agent-development-process.md`. REQUIRED SUB-SKILL: Use
> `superpowers:subagent-driven-development` only. Execute independent tasks in parallel subagents
> only when their write sets do not overlap. This slice has shared workspace files, so most tasks
> should run sequentially through scoped subagents. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create the standalone MCP Nexus Playground app and playground domain package foundation
without adding Dockerfiles or coupling existing API/web/docs runtime packages to playground code.

**Architecture:** `apps/playground` is a separate Next.js 15 deployable service. It imports
`packages/playground` for playground domain/config logic and talks to MCP Nexus APIs over HTTP in
later slices. Existing `apps/api`, `apps/web`, `apps/docs`, and non-playground runtime packages must
not import `packages/playground`.

**Tech Stack:** Next.js 15, React 19, TypeScript, Vitest, ESLint, Zod, pnpm workspaces,
`packages/playground`, `apps/playground`, `.env.example`, `tsconfig.base.json`, and no Dockerfiles.

---

## Process References

- Phase 13 product spec:
  `docs/product/2026-05-22-pine-connect-phase-13-playground-service.md`
- Phase 13 roadmap:
  `docs/superpowers/plans/2026-05-22-phase-13-playground-service-roadmap.md`
- Required process:
  `docs/engineering/agent-development-process.md`
- Existing package pattern:
  - `packages/security/package.json`
  - `packages/security/tsconfig.json`
  - `packages/security/tsconfig.build.json`
  - `packages/security/vitest.config.ts`
- Existing Next.js app pattern:
  - `apps/web/package.json`
  - `apps/web/tsconfig.json`
  - `apps/web/next.config.mjs`
  - `apps/web/vitest.config.ts`
  - `apps/web/eslint.config.mjs`

## Scope

In scope:

- Add `packages/playground` with a small public API.
- Add playground runtime config parsing and tests.
- Add `apps/playground` as a separate Next.js app.
- Add root workspace wiring and type path wiring.
- Add `.env.example` playground variables.
- Add service-boundary verification that existing runtime apps do not import playground code.
- Establish a starter playground shell that follows the MCP Nexus app UI/UX standards.

Out of scope:

- Dockerfiles.
- Container image build definitions.
- Real MCP execution.
- Playground API routes beyond a static first page.
- Auth integration.
- Calls to the main MCP Nexus API.
- Navigation links from existing portals to playground.
- Production deployment or hostname provisioning.

## Slice 95 Review Reconciliation

The final implementation intentionally tightens the initial runtime-config sketch below:

- `PLAYGROUND_PUBLIC_BASE_URL`, `PLAYGROUND_API_BASE_URL`, and
  `PLAYGROUND_SERVICE_AUDIENCE` are required environment inputs and fail closed when missing,
  empty, malformed, or unsupported.
- Localhost examples remain only in `.env.example` and app tests. Package source must not carry
  localhost, API host, or audience defaults.
- `PLAYGROUND_ALLOW_PRODUCTION_EXECUTION=true` is rejected in Slice 95. A later production
  execution slice must introduce a separate product gate before this can be enabled.
- The playground home route must opt out of static prerendering so runtime environment values are
  read per service request.

## Visual And UX Standards

The playground must not introduce a new product look. Its foundation shell must align with the MCP
Nexus app UI/UX standards already used by the customer, admin, developer, and docs surfaces.

Implementation workers must check `docs/design/mcp-nexus-design-prototype.html` before building
or reviewing playground UI. The first playground shell must use the same dark product shell
language, MCP Nexus logo-mark treatment, border radius scale, cyan primary action treatment,
panel borders, muted metadata labels, and dense technical workbench composition.

The playground may keep its code physically standalone, but the visual language must remain
consistent. If shared UI packages are not introduced in this slice, duplicate only the minimal
design tokens needed for the standalone playground shell and keep their names semantically aligned
with the app surfaces.

Reject the slice if the playground UI looks like a marketing page, a generic starter template, or
a separate visual product.

## File Ownership

Create:

- `packages/playground/package.json`
- `packages/playground/tsconfig.json`
- `packages/playground/tsconfig.build.json`
- `packages/playground/vitest.config.ts`
- `packages/playground/src/index.ts`
- `packages/playground/src/config.ts`
- `packages/playground/src/config.test.ts`
- `apps/playground/package.json`
- `apps/playground/tsconfig.json`
- `apps/playground/next.config.mjs`
- `apps/playground/vitest.config.ts`
- `apps/playground/vitest.setup.ts`
- `apps/playground/eslint.config.mjs`
- `apps/playground/src/app/layout.tsx`
- `apps/playground/src/app/page.tsx`
- `apps/playground/src/app/page.test.tsx`
- `apps/playground/src/app/globals.css`
- `scripts/smoke/phase-13-playground-boundary-report.mjs`
- `scripts/smoke/phase-13-playground-boundary-report.test.mjs`

Modify:

- `package.json`
- `tsconfig.base.json`
- `.env.example`
- `docs/superpowers/plans/2026-05-22-phase-13-playground-service-roadmap.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

Do not create:

- `apps/playground/Dockerfile`
- any Dockerfile under `apps/playground`
- any image build definition for the playground

## Task 1: Package Scaffold

**Files:**

- Create: `packages/playground/package.json`
- Create: `packages/playground/tsconfig.json`
- Create: `packages/playground/tsconfig.build.json`
- Create: `packages/playground/vitest.config.ts`
- Create: `packages/playground/src/index.ts`
- Modify: `tsconfig.base.json`

- [ ] **Step 1: Create the package manifest**

Create `packages/playground/package.json`:

```json
{
  "name": "@pine-connect/playground",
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
    "zod": "^3.25.0"
  }
}
```

- [ ] **Step 2: Create TypeScript configs**

Create `packages/playground/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "rootDir": ".",
    "outDir": "dist"
  },
  "include": ["src/**/*.ts", "vitest.config.ts"]
}
```

Create `packages/playground/tsconfig.build.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "rootDir": "src"
  },
  "exclude": ["src/**/*.test.ts", "src/**/__tests__/**", "vitest.config.ts"]
}
```

- [ ] **Step 3: Create Vitest config**

Create `packages/playground/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
  },
});
```

- [ ] **Step 4: Create the public entry point**

Create `packages/playground/src/index.ts`:

```ts
export type {
  PlaygroundAuthMode,
  PlaygroundExecutionMode,
  PlaygroundRuntimeConfig,
} from './config.js';
export {
  defaultPlaygroundRuntimeConfig,
  loadPlaygroundRuntimeConfig,
  parsePlaygroundBoolean,
  parsePlaygroundInteger,
} from './config.js';
```

- [ ] **Step 5: Wire TypeScript path alias**

Modify `tsconfig.base.json` and add:

```json
"@pine-connect/playground": ["packages/playground/src/index.ts"]
```

Keep the existing paths unchanged.

- [ ] **Step 6: Verify package scaffold**

Run:

```bash
pnpm --filter @pine-connect/playground typecheck
```

Expected before Task 2: FAIL because `packages/playground/src/config.ts` does not exist yet.

## Task 2: Playground Runtime Config

**Files:**

- Create: `packages/playground/src/config.ts`
- Create: `packages/playground/src/config.test.ts`
- Modify: `.env.example`

- [ ] **Step 1: Write config tests first**

Create `packages/playground/src/config.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import {
  defaultPlaygroundRuntimeConfig,
  loadPlaygroundRuntimeConfig,
  parsePlaygroundBoolean,
  parsePlaygroundInteger,
} from './config.js';

describe('playground runtime config', () => {
  it('keeps defaults only for non-deployment values', () => {
    expect(defaultPlaygroundRuntimeConfig).not.toHaveProperty('publicBaseUrl');
    expect(defaultPlaygroundRuntimeConfig).not.toHaveProperty('apiBaseUrl');
    expect(defaultPlaygroundRuntimeConfig).not.toHaveProperty('serviceAudience');
    expect(
      loadPlaygroundRuntimeConfig({
        PLAYGROUND_PUBLIC_BASE_URL: 'https://playground.example.com',
        PLAYGROUND_API_BASE_URL: 'https://api.example.com',
        PLAYGROUND_SERVICE_AUDIENCE: 'pine-connect-playground',
      }),
    ).toMatchObject(defaultPlaygroundRuntimeConfig);
  });

  it('fails closed when required deployment values are missing', () => {
    expect(() => loadPlaygroundRuntimeConfig({})).toThrow(/PLAYGROUND_PUBLIC_BASE_URL/u);
  });

  it('loads explicit playground values from env', () => {
    expect(
      loadPlaygroundRuntimeConfig({
        PLAYGROUND_ENABLED: 'true',
        PLAYGROUND_PUBLIC_BASE_URL: 'https://playground.dev.example.com/',
        PLAYGROUND_API_BASE_URL: 'https://api.dev.example.com/',
        PLAYGROUND_AUTH_MODE: 'oauth',
        PLAYGROUND_EXECUTION_MODE: 'sandbox',
        PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'false',
        PLAYGROUND_EVIDENCE_TTL_DAYS: '3',
        PLAYGROUND_MAX_RUN_STEPS: '25',
        PLAYGROUND_MAX_EVIDENCE_BYTES: '131072',
        PLAYGROUND_SERVICE_AUDIENCE: 'pine-connect-playground-dev',
      }),
    ).toEqual({
      enabled: true,
      publicBaseUrl: 'https://playground.dev.example.com',
      apiBaseUrl: 'https://api.dev.example.com',
      authMode: 'oauth',
      executionMode: 'sandbox',
      allowProductionExecution: false,
      evidenceTtlDays: 3,
      maxRunSteps: 25,
      maxEvidenceBytes: 131072,
      serviceAudience: 'pine-connect-playground-dev',
    });
  });

  it('rejects production execution even when sandbox mode is enabled unless explicitly configured', () => {
    expect(
      loadPlaygroundRuntimeConfig({
        PLAYGROUND_EXECUTION_MODE: 'sandbox',
      }).allowProductionExecution,
    ).toBe(false);
  });

  it('rejects unsupported enum values', () => {
    expect(() =>
      loadPlaygroundRuntimeConfig({
        PLAYGROUND_AUTH_MODE: 'password',
      }),
    ).toThrow(/PLAYGROUND_AUTH_MODE/u);

    expect(() =>
      loadPlaygroundRuntimeConfig({
        PLAYGROUND_EXECUTION_MODE: 'live',
      }),
    ).toThrow(/PLAYGROUND_EXECUTION_MODE/u);
  });

  it('parses booleans strictly', () => {
    expect(parsePlaygroundBoolean(undefined, false, 'PLAYGROUND_ENABLED')).toBe(false);
    expect(parsePlaygroundBoolean('true', false, 'PLAYGROUND_ENABLED')).toBe(true);
    expect(parsePlaygroundBoolean('false', true, 'PLAYGROUND_ENABLED')).toBe(false);
    expect(() => parsePlaygroundBoolean('yes', false, 'PLAYGROUND_ENABLED')).toThrow(
      /PLAYGROUND_ENABLED/u,
    );
  });

  it('parses positive integers with lower and upper bounds', () => {
    expect(parsePlaygroundInteger(undefined, 7, 'PLAYGROUND_EVIDENCE_TTL_DAYS', 1, 30)).toBe(7);
    expect(parsePlaygroundInteger('10', 7, 'PLAYGROUND_EVIDENCE_TTL_DAYS', 1, 30)).toBe(10);
    expect(() => parsePlaygroundInteger('0', 7, 'PLAYGROUND_EVIDENCE_TTL_DAYS', 1, 30)).toThrow(
      /PLAYGROUND_EVIDENCE_TTL_DAYS/u,
    );
    expect(() => parsePlaygroundInteger('31', 7, 'PLAYGROUND_EVIDENCE_TTL_DAYS', 1, 30)).toThrow(
      /PLAYGROUND_EVIDENCE_TTL_DAYS/u,
    );
  });
});
```

- [ ] **Step 2: Run the red test**

Run:

```bash
pnpm --filter @pine-connect/playground test
```

Expected: FAIL because `packages/playground/src/config.ts` does not exist yet.

- [ ] **Step 3: Implement runtime config**

Create `packages/playground/src/config.ts`:

```ts
import { z } from 'zod';

export type PlaygroundAuthMode = 'disabled' | 'oauth' | 'service-token';
export type PlaygroundExecutionMode = 'simulation' | 'sandbox';

export interface PlaygroundRuntimeConfig {
  /** Whether the standalone playground service accepts interactive runs. */
  enabled: boolean;
  /** Public browser-facing origin for the playground service. */
  publicBaseUrl: string;
  /** MCP Nexus API origin used by the playground service over HTTP. */
  apiBaseUrl: string;
  /** Authentication mode for the playground service. */
  authMode: PlaygroundAuthMode;
  /** Execution mode. Simulation never calls sandbox targets. */
  executionMode: PlaygroundExecutionMode;
  /** Production execution remains disabled by default and should stay false in Phase 13. */
  allowProductionExecution: boolean;
  /** Number of days sanitized playground evidence may be retained by future persistence adapters. */
  evidenceTtlDays: number;
  /** Maximum number of steps a single playground run may contain. */
  maxRunSteps: number;
  /** Maximum bytes allowed for one sanitized evidence export. */
  maxEvidenceBytes: number;
  /** Audience identifier used by future service-to-service auth checks. */
  serviceAudience: string;
}

export type PlaygroundRuntimeConfigDefaults = Omit<
  PlaygroundRuntimeConfig,
  'publicBaseUrl' | 'apiBaseUrl' | 'serviceAudience'
>;

export const defaultPlaygroundRuntimeConfig: PlaygroundRuntimeConfigDefaults = {
  enabled: false,
  authMode: 'disabled',
  executionMode: 'simulation',
  allowProductionExecution: false,
  evidenceTtlDays: 7,
  maxRunSteps: 50,
  maxEvidenceBytes: 262_144,
};

const authModeSchema = z.enum(['disabled', 'oauth', 'service-token']);
const executionModeSchema = z.enum(['simulation', 'sandbox']);

export function parsePlaygroundBoolean(
  rawValue: string | undefined,
  defaultValue: boolean,
  variableName: string,
): boolean {
  if (rawValue === undefined || rawValue.trim() === '') {
    return defaultValue;
  }

  if (rawValue === 'true') {
    return true;
  }

  if (rawValue === 'false') {
    return false;
  }

  throw new Error(`${variableName} must be either "true" or "false".`);
}

export function parsePlaygroundInteger(
  rawValue: string | undefined,
  defaultValue: number,
  variableName: string,
  min: number,
  max: number,
): number {
  if (rawValue === undefined || rawValue.trim() === '') {
    return defaultValue;
  }

  const parsedValue = Number.parseInt(rawValue, 10);

  if (!Number.isInteger(parsedValue) || String(parsedValue) !== rawValue) {
    throw new Error(`${variableName} must be an integer.`);
  }

  if (parsedValue < min || parsedValue > max) {
    throw new Error(`${variableName} must be between ${min} and ${max}.`);
  }

  return parsedValue;
}

function parseStringValue(
  rawValue: string | undefined,
  defaultValue: string,
  variableName: string,
): string {
  const value = rawValue?.trim() ?? '';

  if (value.length === 0) {
    return defaultValue;
  }

  if (/\\s/u.test(value)) {
    throw new Error(`${variableName} must not contain whitespace.`);
  }

  return value;
}

function parseRequiredStringValue(rawValue: string | undefined, variableName: string): string {
  const value = rawValue?.trim() ?? '';

  if (value.length === 0) {
    throw new Error(`${variableName} is required.`);
  }

  if (/\\s/u.test(value)) {
    throw new Error(`${variableName} must not contain whitespace.`);
  }

  return value;
}

function parseOriginValue(rawValue: string | undefined, variableName: string): string {
  const value = parseRequiredStringValue(rawValue, variableName);
  const url = new URL(value);

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${variableName} must use http or https.`);
  }

  return url.origin;
}

export function loadPlaygroundRuntimeConfig(
  env: NodeJS.ProcessEnv = process.env,
): PlaygroundRuntimeConfig {
  const authMode = authModeSchema.safeParse(
    parseStringValue(
      env.PLAYGROUND_AUTH_MODE,
      defaultPlaygroundRuntimeConfig.authMode,
      'PLAYGROUND_AUTH_MODE',
    ),
  );

  if (!authMode.success) {
    throw new Error('PLAYGROUND_AUTH_MODE must be disabled, oauth, or service-token.');
  }

  const executionMode = executionModeSchema.safeParse(
    parseStringValue(
      env.PLAYGROUND_EXECUTION_MODE,
      defaultPlaygroundRuntimeConfig.executionMode,
      'PLAYGROUND_EXECUTION_MODE',
    ),
  );

  if (!executionMode.success) {
    throw new Error('PLAYGROUND_EXECUTION_MODE must be simulation or sandbox.');
  }

  return {
    enabled: parsePlaygroundBoolean(
      env.PLAYGROUND_ENABLED,
      defaultPlaygroundRuntimeConfig.enabled,
      'PLAYGROUND_ENABLED',
    ),
    publicBaseUrl: parseOriginValue(
      env.PLAYGROUND_PUBLIC_BASE_URL,
      'PLAYGROUND_PUBLIC_BASE_URL',
    ),
    apiBaseUrl: parseOriginValue(
      env.PLAYGROUND_API_BASE_URL,
      'PLAYGROUND_API_BASE_URL',
    ),
    authMode: authMode.data,
    executionMode: executionMode.data,
    allowProductionExecution: parsePlaygroundBoolean(
      env.PLAYGROUND_ALLOW_PRODUCTION_EXECUTION,
      defaultPlaygroundRuntimeConfig.allowProductionExecution,
      'PLAYGROUND_ALLOW_PRODUCTION_EXECUTION',
    ),
    evidenceTtlDays: parsePlaygroundInteger(
      env.PLAYGROUND_EVIDENCE_TTL_DAYS,
      defaultPlaygroundRuntimeConfig.evidenceTtlDays,
      'PLAYGROUND_EVIDENCE_TTL_DAYS',
      1,
      30,
    ),
    maxRunSteps: parsePlaygroundInteger(
      env.PLAYGROUND_MAX_RUN_STEPS,
      defaultPlaygroundRuntimeConfig.maxRunSteps,
      'PLAYGROUND_MAX_RUN_STEPS',
      1,
      500,
    ),
    maxEvidenceBytes: parsePlaygroundInteger(
      env.PLAYGROUND_MAX_EVIDENCE_BYTES,
      defaultPlaygroundRuntimeConfig.maxEvidenceBytes,
      'PLAYGROUND_MAX_EVIDENCE_BYTES',
      1024,
      1_048_576,
    ),
    serviceAudience: parseRequiredStringValue(
      env.PLAYGROUND_SERVICE_AUDIENCE,
      'PLAYGROUND_SERVICE_AUDIENCE',
    ),
  };
}
```

Final implementation also assigns the parsed production-execution value to a local constant and
throws when it is `true`, because Slice 95 has no production execution approval gate.

- [ ] **Step 4: Add local defaults to `.env.example`**

Append this block near existing local defaults:

```dotenv
# MCP Nexus Playground is a separate deployable service. It is disabled by default.
PLAYGROUND_ENABLED=false
PLAYGROUND_PUBLIC_BASE_URL=http://localhost:3003
PLAYGROUND_API_BASE_URL=http://localhost:4000
PLAYGROUND_AUTH_MODE=disabled
PLAYGROUND_EXECUTION_MODE=simulation
PLAYGROUND_ALLOW_PRODUCTION_EXECUTION=false
PLAYGROUND_EVIDENCE_TTL_DAYS=7
PLAYGROUND_MAX_RUN_STEPS=50
PLAYGROUND_MAX_EVIDENCE_BYTES=262144
PLAYGROUND_SERVICE_AUDIENCE=mcp-nexus-playground
```

- [ ] **Step 5: Run green tests**

Run:

```bash
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground typecheck
pnpm --filter @pine-connect/playground build
```

Expected: all pass.

## Task 3: Standalone Playground App Shell

**Files:**

- Create: `apps/playground/package.json`
- Create: `apps/playground/tsconfig.json`
- Create: `apps/playground/next.config.mjs`
- Create: `apps/playground/vitest.config.ts`
- Create: `apps/playground/vitest.setup.ts`
- Create: `apps/playground/eslint.config.mjs`
- Create: `apps/playground/src/app/layout.tsx`
- Create: `apps/playground/src/app/page.tsx`
- Create: `apps/playground/src/app/page.test.tsx`
- Create: `apps/playground/src/app/globals.css`

- [ ] **Step 1: Create app package manifest**

Create `apps/playground/package.json`:

```json
{
  "name": "@pine-connect/playground-app",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "next dev --port 3003",
    "build": "pnpm --filter @pine-connect/playground build && next build",
    "start": "next start --port 3003",
    "test": "pnpm --filter @pine-connect/playground build && vitest run",
    "test:watch": "vitest",
    "typecheck": "pnpm --filter @pine-connect/playground build && tsc -p tsconfig.json --noEmit",
    "lint": "eslint src vitest.config.ts next.config.mjs eslint.config.mjs"
  },
  "dependencies": {
    "@pine-connect/playground": "workspace:*",
    "next": "^15.5.18",
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@next/eslint-plugin-next": "^15.5.18",
    "@testing-library/jest-dom": "^6.6.0",
    "@testing-library/react": "^16.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@vitejs/plugin-react": "^6.0.1",
    "jsdom": "^25.0.0"
  }
}
```

- [ ] **Step 2: Create app TypeScript config**

Create `apps/playground/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "jsx": "preserve",
    "allowJs": true,
    "noEmit": true,
    "declaration": false,
    "declarationMap": false,
    "incremental": true,
    "tsBuildInfoFile": ".next/cache/tsconfig.tsbuildinfo",
    "plugins": [
      {
        "name": "next"
      }
    ],
    "isolatedModules": true
  },
  "include": [
    "next-env.d.ts",
    "eslint.config.mjs",
    "next.config.mjs",
    "src/**/*.ts",
    "src/**/*.tsx",
    "vitest.config.ts",
    "vitest.setup.ts",
    ".next/types/**/*.ts"
  ],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 3: Create Next config**

Create `apps/playground/next.config.mjs`:

```js
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDirectory = dirname(fileURLToPath(import.meta.url));

function resolveTypeScriptSourceImports(config) {
  const resolveConfig = config.resolve ?? {};

  config.resolve = resolveConfig;
  resolveConfig.extensionAlias = {
    ...(resolveConfig.extensionAlias ?? {}),
    '.js': ['.ts', '.tsx', '.js'],
  };

  return config;
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: join(appDirectory, '../..'),
  webpack(config) {
    return resolveTypeScriptSourceImports(config);
  },
};

export default nextConfig;
```

- [ ] **Step 4: Create Vitest config and setup**

Create `apps/playground/vitest.config.ts`:

```ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    pool: 'threads',
    fileParallelism: false,
    maxWorkers: 1,
    setupFiles: ['./vitest.setup.ts'],
  },
});
```

Create `apps/playground/vitest.setup.ts`:

```ts
import '@testing-library/jest-dom/vitest';
```

- [ ] **Step 5: Create ESLint config**

Create `apps/playground/eslint.config.mjs`:

```js
import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import tseslint from 'typescript-eslint';

export default [
  {
    ignores: ['node_modules/**', 'dist/**', '.next/**', 'coverage/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    plugins: {
      '@next/next': nextPlugin,
    },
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
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
    },
  },
];
```

- [ ] **Step 6: Create app shell page**

Create `apps/playground/src/app/layout.tsx`:

```tsx
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './globals.css';

export const metadata: Metadata = {
  title: 'MCP Nexus Playground',
  description: 'Standalone MCP Nexus simulation and sandbox workbench.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
```

Create `apps/playground/src/app/page.tsx`:

```tsx
import { loadPlaygroundRuntimeConfig } from '@pine-connect/playground';

export default function PlaygroundHomePage() {
  const config = loadPlaygroundRuntimeConfig();
  const serviceState = config.enabled ? 'Enabled' : 'Disabled';
  const productionState = config.allowProductionExecution ? 'Allowed' : 'Blocked';

  return (
    <main className="playground-shell">
      <header className="playground-topbar">
        <a className="playground-brand" href="/" aria-label="MCP Nexus Playground home">
          <span className="playground-brand-mark">MN</span>
          <span>MCP Nexus Playground</span>
        </a>
        <nav className="playground-nav" aria-label="Playground sections">
          <a aria-current="page" href="/">
            Workbench
          </a>
          <a href="/">Scenarios</a>
          <a href="/">Evidence</a>
        </nav>
        <span className="playground-account-pill">Simulation service</span>
      </header>

      <section className="playground-workbench" aria-labelledby="playground-title">
        <div className="playground-hero">
          <p className="playground-eyebrow">MCP Nexus Playground</p>
          <h1 id="playground-title">Simulate MCP access before live execution</h1>
          <p className="playground-copy">
            Run safe MCP client, permission, and policy simulations from a standalone playground
            service. Sandbox execution remains disabled unless explicitly configured for local or
            mock targets.
          </p>
          <div className="playground-actions" aria-label="Playground actions">
            <button type="button">Start scenario</button>
            <button className="secondary" type="button">
              Review evidence
            </button>
          </div>
        </div>

        <dl className="playground-status-grid" aria-label="Playground runtime status">
          <div>
            <dt>Service</dt>
            <dd>{serviceState}</dd>
          </div>
          <div>
            <dt>Execution</dt>
            <dd>{config.executionMode}</dd>
          </div>
          <div>
            <dt>Production execution</dt>
            <dd>{productionState}</dd>
          </div>
        </dl>

        <section className="playground-panel-grid" aria-label="Workbench panels">
          <article className="playground-panel">
            <p className="playground-panel-kicker">Scenario</p>
            <h2>AI client authorization</h2>
            <p>Preview initialize, tools/list, and tools/call behavior before external clients run.</p>
          </article>
          <article className="playground-panel">
            <p className="playground-panel-kicker">Policy trace</p>
            <h2>Decision preview</h2>
            <p>Expose simulated allow, deny, confirmation, rate-limit, and kill-switch decisions.</p>
          </article>
          <article className="playground-panel">
            <p className="playground-panel-kicker">Evidence</p>
            <h2>Sanitized export</h2>
            <p>Generate bounded evidence without raw prompts, tool arguments, provider tokens, or cookies.</p>
          </article>
        </section>
      </section>
    </main>
  );
}
```

Create `apps/playground/src/app/globals.css`:

```css
:root {
  color-scheme: dark;
  --playground-bg: #07111f;
  --playground-bg-soft: #0d1727;
  --playground-panel: #101c2e;
  --playground-border: #2a3a55;
  --playground-text: #f6f8fb;
  --playground-muted: #a9b4c7;
  --playground-accent: #37c8d6;
  --playground-accent-strong: #37c5d2;
  --playground-accent-soft: rgba(55, 200, 214, 0.14);
  --playground-shadow: 0 24px 80px rgba(0, 0, 0, 0.38);
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  color: var(--playground-text);
  background:
    radial-gradient(circle at top right, rgba(55, 200, 214, 0.16), transparent 34rem),
    var(--playground-bg);
  font-family:
    Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

.playground-shell {
  min-height: 100vh;
  background:
    linear-gradient(90deg, rgba(55, 200, 214, 0.08), transparent 28rem),
    var(--playground-bg);
}

.playground-topbar {
  display: grid;
  grid-template-columns: minmax(260px, 1fr) auto minmax(220px, 1fr);
  align-items: center;
  gap: 24px;
  min-height: 84px;
  padding: 0 32px;
  border-bottom: 1px solid var(--playground-border);
  background: rgba(13, 23, 39, 0.94);
}

.playground-brand {
  display: inline-flex;
  align-items: center;
  gap: 14px;
  color: var(--playground-text);
  font-size: 1.15rem;
  font-weight: 900;
  text-decoration: none;
}

.playground-brand-mark {
  display: grid;
  width: 46px;
  height: 46px;
  place-items: center;
  border: 1px solid rgba(55, 200, 214, 0.72);
  border-radius: 12px;
  color: var(--playground-accent);
  background: rgba(55, 200, 214, 0.12);
  font-size: 0.82rem;
  font-weight: 900;
}

.playground-nav {
  display: flex;
  justify-content: center;
  gap: 10px;
}

.playground-nav a,
.playground-account-pill {
  border: 1px solid transparent;
  border-radius: 10px;
  color: var(--playground-muted);
  font-size: 0.95rem;
  font-weight: 800;
  text-decoration: none;
}

.playground-nav a {
  padding: 12px 16px;
}

.playground-nav a:hover,
.playground-nav a[aria-current='page'] {
  border-color: rgba(55, 200, 214, 0.48);
  color: var(--playground-accent);
  background: var(--playground-accent-soft);
}

.playground-account-pill {
  justify-self: end;
  padding: 12px 18px;
  border: 1px solid var(--playground-border);
  background: rgba(255, 255, 255, 0.03);
}

.playground-workbench {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(280px, 0.65fr);
  gap: 18px;
  padding: 36px;
}

.playground-hero,
.playground-status-grid div,
.playground-panel {
  border: 1px solid var(--playground-border);
  background: rgba(16, 28, 46, 0.88);
  box-shadow: var(--playground-shadow);
}

.playground-hero {
  min-height: 420px;
  padding: 44px;
  border-radius: 22px;
  background:
    linear-gradient(120deg, rgba(55, 200, 214, 0.14), transparent 55%),
    rgba(16, 28, 46, 0.92);
}

.playground-eyebrow {
  margin: 0 0 16px;
  color: var(--playground-accent);
  font-size: 0.8rem;
  font-weight: 800;
  letter-spacing: 0;
  text-transform: uppercase;
}

.playground-hero h1 {
  max-width: 720px;
  margin: 0;
  font-size: clamp(2.35rem, 5vw, 4.5rem);
  line-height: 1;
  letter-spacing: 0;
}

.playground-copy {
  max-width: 760px;
  margin: 24px 0 0;
  color: var(--playground-muted);
  font-size: 1.125rem;
  line-height: 1.6;
}

.playground-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 32px;
}

.playground-actions button {
  min-height: 48px;
  padding: 0 22px;
  border: 1px solid var(--playground-accent-strong);
  border-radius: 10px;
  color: #05111f;
  background: var(--playground-accent-strong);
  font: inherit;
  font-weight: 900;
}

.playground-actions button.secondary {
  color: var(--playground-text);
  background: transparent;
  border-color: var(--playground-border);
}

.playground-status-grid {
  display: grid;
  gap: 16px;
  margin: 0;
}

.playground-status-grid div {
  min-height: 120px;
  padding: 20px;
  border-radius: 16px;
}

.playground-status-grid dt {
  color: var(--playground-muted);
  font-size: 0.78rem;
  font-weight: 800;
  letter-spacing: 0;
  text-transform: uppercase;
}

.playground-status-grid dd {
  margin: 8px 0 0;
  font-size: 1.3rem;
  font-weight: 800;
  text-transform: capitalize;
}

.playground-panel-grid {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}

.playground-panel {
  min-height: 190px;
  padding: 24px;
  border-radius: 18px;
}

.playground-panel-kicker {
  margin: 0 0 12px;
  color: var(--playground-muted);
  font-size: 0.78rem;
  font-weight: 900;
  letter-spacing: 0;
  text-transform: uppercase;
}

.playground-panel h2 {
  margin: 0;
  font-size: 1.4rem;
}

.playground-panel p:not(.playground-panel-kicker) {
  margin: 14px 0 0;
  color: var(--playground-muted);
  line-height: 1.55;
}

@media (max-width: 900px) {
  .playground-topbar,
  .playground-workbench,
  .playground-panel-grid {
    grid-template-columns: 1fr;
  }

  .playground-topbar {
    align-items: start;
    padding: 20px;
  }

  .playground-nav {
    justify-content: start;
    overflow-x: auto;
  }

  .playground-account-pill {
    justify-self: start;
  }

  .playground-workbench {
    padding: 20px;
  }

  .playground-hero {
    min-height: auto;
    padding: 28px;
  }
}
```

- [ ] **Step 7: Create shell test**

Create `apps/playground/src/app/page.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import PlaygroundHomePage from './page.js';

describe('PlaygroundHomePage', () => {
  it('renders the standalone playground shell and disabled default state', () => {
    render(<PlaygroundHomePage />);

    expect(screen.getByRole('heading', { name: /simulate mcp access before live execution/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /mcp nexus playground home/i })).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeInTheDocument();
    expect(screen.getByText('simulation')).toBeInTheDocument();
    expect(screen.getByText('Blocked')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start scenario/i })).toBeInTheDocument();
  });
});
```

- [ ] **Step 8: Verify app shell**

Run:

```bash
pnpm --filter @pine-connect/playground-app test
pnpm --filter @pine-connect/playground-app typecheck
pnpm --filter @pine-connect/playground-app lint
```

Expected: all pass.

## Task 4: Boundary Smoke Report

**Files:**

- Create: `scripts/smoke/phase-13-playground-boundary-report.test.mjs`
- Create: `scripts/smoke/phase-13-playground-boundary-report.mjs`
- Modify: `package.json`

- [ ] **Step 1: Write boundary report tests first**

Create `scripts/smoke/phase-13-playground-boundary-report.test.mjs`:

```js
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildPhase13PlaygroundBoundaryReport,
  phase13PlaygroundForbiddenRuntimeImportRoots,
  phase13PlaygroundRequiredFiles,
  runPhase13PlaygroundBoundaryReport,
} from './phase-13-playground-boundary-report.mjs';

test('phase 13 playground required files are declared', () => {
  assert.deepEqual(phase13PlaygroundRequiredFiles, [
    'apps/playground/package.json',
    'apps/playground/src/app/page.tsx',
    'packages/playground/package.json',
    'packages/playground/src/index.ts',
    'packages/playground/src/config.ts',
  ]);
});

test('phase 13 playground forbidden runtime roots are declared', () => {
  assert.deepEqual(phase13PlaygroundForbiddenRuntimeImportRoots, [
    'apps/api',
    'apps/web',
    'apps/docs',
  ]);
});

test('phase 13 playground boundary report passes for the repository', async () => {
  const report = await buildPhase13PlaygroundBoundaryReport();

  assert.equal(report.status, 'pass');
  assert.equal(report.dockerfilesAdded, false);
  assert.equal(report.reverseRuntimeImports.length, 0);
  assert.equal(report.requiredFilesMissing.length, 0);
});

test('phase 13 playground boundary report can write evidence', async () => {
  const report = await runPhase13PlaygroundBoundaryReport({
    outputPath: '.tmp/phase-13-playground-boundary-evidence.md',
  });

  assert.equal(report.status, 'pass');
});
```

- [ ] **Step 2: Run the red boundary test**

Run:

```bash
node --test scripts/smoke/phase-13-playground-boundary-report.test.mjs
```

Expected: FAIL because `scripts/smoke/phase-13-playground-boundary-report.mjs` does not exist yet.

- [ ] **Step 3: Implement boundary report**

Create `scripts/smoke/phase-13-playground-boundary-report.mjs`:

```js
import fs from 'node:fs/promises';
import path from 'node:path';

export const phase13PlaygroundRequiredFiles = [
  'apps/playground/package.json',
  'apps/playground/src/app/page.tsx',
  'packages/playground/package.json',
  'packages/playground/src/index.ts',
  'packages/playground/src/config.ts',
];

export const phase13PlaygroundForbiddenRuntimeImportRoots = ['apps/api', 'apps/web', 'apps/docs'];

const forbiddenImportPatterns = [
  '@pine-connect/playground',
  'packages/playground',
  '../../packages/playground',
  '../../../packages/playground',
];

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function collectFiles(root) {
  const entries = await fs.readdir(root, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(root, entry.name);

    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === 'dist') {
      continue;
    }

    if (entry.isDirectory()) {
      files.push(...(await collectFiles(entryPath)));
      continue;
    }

    if (/\\.(ts|tsx|js|mjs|cjs|json)$/u.test(entry.name)) {
      files.push(entryPath);
    }
  }

  return files;
}

async function findReverseRuntimeImports() {
  const matches = [];

  for (const root of phase13PlaygroundForbiddenRuntimeImportRoots) {
    if (!(await fileExists(root))) {
      continue;
    }

    const files = await collectFiles(root);

    for (const file of files) {
      const content = await fs.readFile(file, 'utf8');
      const matchedPattern = forbiddenImportPatterns.find((pattern) => content.includes(pattern));

      if (matchedPattern) {
        matches.push({ file, matchedPattern });
      }
    }
  }

  return matches;
}

async function findPlaygroundDockerfiles() {
  const dockerfilePaths = [
    'apps/playground/Dockerfile',
    'apps/playground/dockerfile',
    'apps/playground/Dockerfile.local',
    'apps/playground/Dockerfile.prod',
  ];

  const existingDockerfiles = [];

  for (const dockerfilePath of dockerfilePaths) {
    if (await fileExists(dockerfilePath)) {
      existingDockerfiles.push(dockerfilePath);
    }
  }

  return existingDockerfiles;
}

export async function buildPhase13PlaygroundBoundaryReport() {
  const requiredFilesMissing = [];

  for (const requiredFile of phase13PlaygroundRequiredFiles) {
    if (!(await fileExists(requiredFile))) {
      requiredFilesMissing.push(requiredFile);
    }
  }

  const reverseRuntimeImports = await findReverseRuntimeImports();
  const playgroundDockerfiles = await findPlaygroundDockerfiles();
  const status =
    requiredFilesMissing.length === 0 &&
    reverseRuntimeImports.length === 0 &&
    playgroundDockerfiles.length === 0
      ? 'pass'
      : 'fail';

  return {
    status,
    requiredFilesMissing,
    reverseRuntimeImports,
    dockerfilesAdded: playgroundDockerfiles.length > 0,
    playgroundDockerfiles,
  };
}

function renderEvidence(report) {
  return [
    '# Phase 13 Playground Boundary Evidence',
    '',
    `Status: ${report.status}`,
    `Dockerfiles added: ${report.dockerfilesAdded ? 'yes' : 'no'}`,
    `Missing required files: ${report.requiredFilesMissing.length}`,
    `Reverse runtime imports: ${report.reverseRuntimeImports.length}`,
    '',
    'This evidence verifies only local service-boundary scaffolding. It does not prove deployment,',
    'public hostname availability, live MCP execution, or production readiness.',
    '',
  ].join('\\n');
}

export async function runPhase13PlaygroundBoundaryReport(options = {}) {
  const outputPath = options.outputPath ?? '.tmp/phase-13-playground-boundary-evidence.md';
  const report = await buildPhase13PlaygroundBoundaryReport();

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, renderEvidence(report));

  if (report.status !== 'pass') {
    throw new Error(`Phase 13 playground boundary report failed: ${JSON.stringify(report)}`);
  }

  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase13PlaygroundBoundaryReport()
    .then((report) => {
      console.log(`Phase 13 playground boundary: ${report.status}`);
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}
```

- [ ] **Step 4: Add root script**

Modify root `package.json` scripts:

```json
"smoke:phase13:playground-boundary": "node scripts/smoke/phase-13-playground-boundary-report.mjs"
```

- [ ] **Step 5: Verify boundary report**

Run:

```bash
node --test scripts/smoke/phase-13-playground-boundary-report.test.mjs
pnpm smoke:phase13:playground-boundary
```

Expected: all pass and `.tmp/phase-13-playground-boundary-evidence.md` is generated but not tracked.

## Task 5: Documentation Reconciliation

**Files:**

- Modify: `docs/superpowers/plans/2026-05-22-phase-13-playground-service-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`

- [ ] **Step 1: Update Phase 13 roadmap Slice 95 section**

Mark Slice 95 implementation evidence in
`docs/superpowers/plans/2026-05-22-phase-13-playground-service-roadmap.md`:

```markdown
Status: Complete.

Evidence:

- Created standalone `apps/playground` workspace app.
- Created `packages/playground` domain package.
- Added disabled-by-default playground runtime config.
- Added service-boundary smoke report.
- Confirmed no Dockerfile or image build definition was added.
- Confirmed existing API/web/docs runtime apps do not import playground code.
```

- [ ] **Step 2: Update phase tracker**

Add a Slice 95 note to `docs/product/2026-05-05-pine-connect-phase-tracker.md`:

```markdown
- Slice 95 adds the standalone playground service foundation with `apps/playground`,
  `packages/playground`, disabled-by-default runtime configuration, a boundary smoke report, and
  explicit no-Dockerfile enforcement. Scenario catalog, MCP simulation, policy simulation, sandbox
  runner, UI workbench, and release evidence remain later Phase 13 slices.
```

- [ ] **Step 3: Verify docs**

Run:

```bash
pnpm --filter @pine-connect/docs check
git diff --check
```

Expected: all pass.

## Final Slice 95 Verification

Run:

```bash
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground typecheck
pnpm --filter @pine-connect/playground build
pnpm --filter @pine-connect/playground-app test
pnpm --filter @pine-connect/playground-app typecheck
pnpm --filter @pine-connect/playground-app lint
node --test scripts/smoke/phase-13-playground-boundary-report.test.mjs
pnpm smoke:phase13:playground-boundary
pnpm --filter @pine-connect/docs check
git diff --check
git ls-files '.tmp/**' 'outputs/**' '*.tgz' '*.tar.gz'
```

Expected:

- all commands pass;
- no tracked `.tmp`, `outputs`, tarball, or generated evidence artifacts;
- no Dockerfile under `apps/playground`;
- no reverse runtime imports from `apps/api`, `apps/web`, or `apps/docs` into playground code.

## Required Reviews Before Completion

Every Slice 95 subagent must report:

```text
Spec compliance: passed
SDK impact: not applicable unless SDK contracts were changed
Security impact: applicable
Security compliance: passed
Audit eligibility: not applicable for runtime audit events in this foundation slice
Observability eligibility: applicable for release/boundary evidence
Code quality: passed
Verification: <commands run>
Residual risk: scenario simulation, sandbox execution, auth, API calls, and release evidence are later slices
```

Final reviewer must verify:

- no inline implementation was used for Slice 95 execution;
- every implementation task used subagents;
- no Dockerfile was added;
- package boundaries match Phase 13;
- no hardcoded changing environment values were introduced;
- no secret-bearing evidence or logs were introduced.
