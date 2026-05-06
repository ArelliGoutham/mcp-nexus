# Slice 2 Registry Domain Model Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Repo standard:** Every worker and reviewer must follow `docs/engineering/agent-development-process.md`. This includes TDD first, server-side authorization thinking, audit/observability eligibility checks, SOLID/module-boundary discipline, spec compliance review, code quality review, and final verification.

**Goal:** Implement the Pine Connect registry model for provider companies, multiple MCP servers per provider, MCP endpoints, MCP tools, categories, local no-auth fixtures, and Swiggy example fixtures.

**Architecture:** Keep Slice 2 as a modular-monolith foundation. Add a pure `@pine-connect/registry` package for domain schemas, enums, repository contracts, and seed fixtures; implement PostgreSQL persistence in `@pine-connect/db` through Kysely migrations and a Kysely-backed repository adapter. This slice does not implement user auth, provider OAuth, vault storage, MCP routing, or portal UI flows.

**Tech Stack:** TypeScript, pnpm workspaces, Zod, Kysely, PostgreSQL, Vitest, ESLint, Prettier, Docker Compose.

---

## Scope Boundaries

Implement in this slice:

- Registry domain enums and Zod validation.
- Provider category, provider, MCP server, MCP endpoint, and MCP tool table types.
- PostgreSQL migration `0002_create_registry`, plus a retrofit constraint migration for existing local databases that already applied Slice 2.
- Kysely registry repository functions.
- Seed data and a seed CLI for local no-auth MCP and Swiggy example MCP servers.
- Tests proving one company can own multiple MCP servers and that auth can be provider-level or MCP-server-level.
- Documentation update for the accepted portal split: end-user portal and admin portal are separate web surfaces using the same Keycloak identity system and server-side policies.

Do not implement in this slice:

- Keycloak login or session validation.
- External provider OAuth flows.
- Token vault records.
- User tool permissions.
- Runtime MCP gateway routing.
- End-user or admin portal pages beyond documentation.

## File Structure

Create:

- `packages/registry/package.json` - workspace package metadata.
- `packages/registry/tsconfig.json` - registry package TypeScript config.
- `packages/registry/tsconfig.build.json` - build-only TypeScript config.
- `packages/registry/vitest.config.ts` - registry package Vitest config.
- `packages/registry/src/registry-schemas.ts` - domain enums, Zod schemas, and DTO/record types.
- `packages/registry/src/registry-repository.ts` - repository interface and read-model types.
- `packages/registry/src/registry-seed-fixtures.ts` - deterministic local and Swiggy seed data.
- `packages/registry/src/index.ts` - public exports.
- `packages/registry/src/__tests__/registry-schemas.test.ts` - validation tests.
- `packages/registry/src/__tests__/registry-seed-fixtures.test.ts` - fixture behavior tests.
- `packages/db/src/migrations/0002_create_registry.ts` - PostgreSQL registry schema migration.
- `packages/db/src/migrations/0003_constrain_registry_auth_config_refs.ts` - retrofit auth config reference check constraint for databases that already applied the original registry migration.
- `packages/db/src/registry/kysely-registry-repository.ts` - Kysely implementation of the registry repository.
- `packages/db/src/registry/registry-seed.ts` - seed orchestration using the repository.
- `packages/db/src/cli/seed-registry.ts` - local registry seed CLI.
- `packages/db/src/__tests__/registry-migration-provider.test.ts` - migration provider coverage.
- `packages/db/src/__tests__/registry-repository.test.ts` - PostgreSQL repository smoke tests gated by `RUN_DB_TESTS=true`.

Modify:

- `packages/db/src/database.ts` - add registry table types.
- `packages/db/src/migrator.ts` - register migration `0002_create_registry` and `0003_constrain_registry_auth_config_refs`.
- `packages/db/src/index.ts` - export registry adapter and seed functions.
- `packages/db/package.json` - add registry dependency and scripts.
- `package.json` - add root `db:seed:registry` script.
- `docs/product/2026-05-05-pine-connect-phase-tracker.md` - record separate user/admin portal decision.
- `docs/product/2026-05-05-pine-connect-product.md` - record separate user/admin portal responsibility.
- `docs/superpowers/specs/2026-05-06-phase-1-mcp-gateway-architecture-design.md` - clarify portal auth model.
- `docs/development/local-runtime.md` - document registry seed command.

---

## Task 1: Document Accepted Portal Split

**Files:**

- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/product/2026-05-05-pine-connect-product.md`
- Modify: `docs/superpowers/specs/2026-05-06-phase-1-mcp-gateway-architecture-design.md`

- [ ] **Step 1: Update phase tracker decisions**

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, replace this current decision:

```markdown
- Same portal versus separate developer dashboard: Deferred.
```

with:

```markdown
- End-user connector management and Pine Connect admin management are separate portal responsibilities.
- Initial deployment should use separate web surfaces for the user portal and admin portal while sharing the same Keycloak realm and Pine Connect API.
- Same portal versus separate developer dashboard for external provider self-serve onboarding: Deferred.
```

- [ ] **Step 2: Update product documentation**

In `docs/product/2026-05-05-pine-connect-product.md`, under `### Pine Connect Admin / Management`, add:

```markdown
The admin dashboard is a separate management surface from the end-user connector portal. Both surfaces use the same Pine Connect identity system, but admin access requires admin roles and server-side authorization policies. Admin roles are not granted by self-service end-user signup.
```

Under `## End User Stories`, add:

```markdown
The end-user portal is the canonical user-facing surface for connector discovery, provider OAuth starts, provider reconnect flows, and tool permission management. It must not expose admin registry mutation screens to users with only the `end_user` role.
```

- [ ] **Step 3: Update architecture spec**

In `docs/superpowers/specs/2026-05-06-phase-1-mcp-gateway-architecture-design.md`, replace the first paragraph under `## Dashboard Authentication And RBAC` with:

```markdown
Pine Connect has two web portal responsibilities: an end-user connector portal and an admin management portal. They can be deployed as separate Next.js apps or separate web surfaces, but they share the same Pine Connect identity system. Users authenticate through Keycloak-backed OIDC in dev, UAT, and prod. Local development can use dev-auth mode or local Keycloak depending on the test scenario.
```

Then add this paragraph after the role list:

```markdown
The end-user portal accepts users with the `end_user` role for their own connector, connection, and permission workflows. The admin portal requires one of `pine_admin`, `pine_security_admin`, or `pine_readonly_admin` before any admin route data is returned. The React UI may hide unavailable navigation, but the API and application services are the security boundary.
```

- [ ] **Step 4: Review docs diff**

Run:

```bash
git diff -- docs/product/2026-05-05-pine-connect-phase-tracker.md docs/product/2026-05-05-pine-connect-product.md docs/superpowers/specs/2026-05-06-phase-1-mcp-gateway-architecture-design.md
```

Expected: the diff only records the accepted portal split. It does not change the registry model or implementation roadmap.

- [ ] **Step 5: Commit**

Run:

```bash
git add docs/product/2026-05-05-pine-connect-phase-tracker.md docs/product/2026-05-05-pine-connect-product.md docs/superpowers/specs/2026-05-06-phase-1-mcp-gateway-architecture-design.md
git commit -m "docs: clarify user and admin portal split"
```

---

## Task 2: Add Registry Domain Package

**Files:**

- Create: `packages/registry/package.json`
- Create: `packages/registry/tsconfig.json`
- Create: `packages/registry/tsconfig.build.json`
- Create: `packages/registry/vitest.config.ts`
- Create: `packages/registry/src/registry-schemas.ts`
- Create: `packages/registry/src/registry-repository.ts`
- Create: `packages/registry/src/index.ts`
- Create: `packages/registry/src/__tests__/registry-schemas.test.ts`

- [ ] **Step 1: Write failing registry schema tests**

Create `packages/registry/src/__tests__/registry-schemas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  mcpEndpointInputSchema,
  mcpServerInputSchema,
  mcpToolInputSchema,
  providerInputSchema,
} from '../registry-schemas.js';

describe('registry schemas', () => {
  it('accepts provider-level and mcp-server-level auth boundaries', () => {
    expect(
      mcpServerInputSchema.parse({
        providerSlug: 'swiggy',
        slug: 'food',
        displayName: 'Swiggy Food',
        description: 'Food ordering MCP server.',
        categorySlug: 'food_delivery',
        authBoundary: 'provider',
        status: 'active',
      }).authBoundary,
    ).toBe('provider');

    expect(
      mcpServerInputSchema.parse({
        providerSlug: 'swiggy',
        slug: 'dineout',
        displayName: 'Swiggy Dineout',
        description: 'Dining discovery MCP server.',
        categorySlug: 'dining',
        authBoundary: 'mcp_server',
        status: 'active',
      }).authBoundary,
    ).toBe('mcp_server');
  });

  it('normalizes display inputs without accepting unsafe slugs', () => {
    expect(
      providerInputSchema.parse({
        slug: 'swiggy',
        displayName: '  Swiggy  ',
        description: '  Consumer services  ',
        status: 'active',
      }),
    ).toMatchObject({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: 'Consumer services',
      status: 'active',
    });

    expect(() =>
      providerInputSchema.parse({
        slug: 'Swiggy Food',
        displayName: 'Swiggy',
        status: 'active',
      }),
    ).toThrow();
  });

  it('applies provider and tool defaults while normalizing blank descriptions', () => {
    expect(
      providerInputSchema.parse({
        slug: 'swiggy',
        displayName: 'Swiggy',
        description: '   ',
      }),
    ).toMatchObject({
      description: null,
      status: 'draft',
    });

    expect(
      mcpToolInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: '   ',
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
      }),
    ).toMatchObject({
      description: null,
      inputSchema: {},
      outputSchema: {},
      requiredScopes: [],
      defaultVisibility: 'visible',
      status: 'draft',
    });
  });

  it('blocks no-auth production endpoints at registry validation', () => {
    expect(() =>
      mcpEndpointInputSchema.parse({
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
        environment: 'prod',
        endpointUrl: 'https://local.example.invalid/mcp',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: null,
        status: 'active',
      }),
    ).toThrow();
  });

  it('accepts local http endpoint URLs for local registry validation', () => {
    expect(
      mcpEndpointInputSchema.parse({
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
        environment: 'local',
        endpointUrl: 'http://127.0.0.1:5050/mcp',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: null,
        status: 'active',
      }).endpointUrl,
    ).toBe('http://127.0.0.1:5050/mcp');
  });

  it('rejects non-http endpoint URL schemes', () => {
    for (const endpointUrl of ['ftp://example.com/mcp', 'mailto:test@example.com']) {
      expect(() =>
        mcpEndpointInputSchema.parse({
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          environment: 'dev',
          endpointUrl,
          transport: 'streamable_http',
          authType: 'oauth2',
          authConfigRef: 'provider-auth-config:swiggy',
          status: 'active',
        }),
      ).toThrow();
    }
  });

  it('rejects endpoint URLs that embed credentials', () => {
    expect(() =>
      mcpEndpointInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'dev',
        endpointUrl: 'https://user:pass@example.com/mcp',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:swiggy',
        status: 'active',
      }),
    ).toThrow();
  });

  it('accepts tool schemas, required scopes, and permission defaults', () => {
    const tool = mcpToolInputSchema.parse({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      name: 'search_products',
      wireName: 'swiggy_instamart__search_products',
      displayName: 'Search products',
      description: 'Searches grocery products.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string' },
        },
        required: ['query'],
      },
      outputSchema: { type: 'object' },
      requiredScopes: ['products.read'],
      riskLevel: 'low',
      defaultPermission: 'allow_after_connection',
      defaultVisibility: 'visible',
      status: 'active',
    });

    expect(tool.requiredScopes).toEqual(['products.read']);
    expect(tool.wireName).toBe('swiggy_instamart__search_products');
  });

  it('rejects non-json values inside tool schemas', () => {
    expect(() =>
      mcpToolInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: 'Searches grocery products.',
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: undefined },
          },
        },
        outputSchema: { type: 'object' },
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
      }),
    ).toThrow();

    expect(() =>
      mcpToolInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: 'Searches grocery products.',
        inputSchema: {
          type: 'object',
          validate: () => true,
        },
        outputSchema: { type: 'object' },
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
      }),
    ).toThrow();
  });

  it('rejects built-in object instances inside tool schemas', () => {
    expect(() =>
      mcpToolInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: 'Searches grocery products.',
        inputSchema: /not-json/u,
        outputSchema: { type: 'object' },
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
      }),
    ).toThrow();

    expect(() =>
      mcpToolInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: 'Searches grocery products.',
        inputSchema: {
          type: 'object',
          generatedAt: new Date('2026-05-06T00:00:00.000Z'),
        },
        outputSchema: { type: 'object' },
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
      }),
    ).toThrow();
  });
});
```

- [ ] **Step 2: Run the failing test**

Run:

```bash
pnpm --filter @pine-connect/registry test
```

Expected: FAIL because `@pine-connect/registry` does not exist.

- [ ] **Step 3: Create package metadata**

Create `packages/registry/package.json`:

```json
{
  "name": "@pine-connect/registry",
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

Create `packages/registry/tsconfig.json`:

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

Create `packages/registry/tsconfig.build.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "rootDir": "src"
  },
  "exclude": ["src/**/*.test.ts", "src/**/__tests__/**", "vitest.config.ts"]
}
```

Create `packages/registry/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
  },
});
```

- [ ] **Step 4: Implement schemas and types**

Create `packages/registry/src/registry-schemas.ts`:

```ts
import { z } from 'zod';

export const providerStatuses = ['draft', 'active', 'disabled', 'archived'] as const;
export const authBoundaries = ['provider', 'mcp_server'] as const;
export const endpointEnvironments = ['local', 'dev', 'uat', 'prod'] as const;
export const endpointTransports = ['streamable_http', 'sse'] as const;
export const endpointAuthTypes = ['none', 'oauth2'] as const;
export const toolRiskLevels = ['low', 'medium', 'high', 'restricted'] as const;
export const toolDefaultPermissions = ['allow_after_connection', 'ask_user', 'deny'] as const;
export const toolDefaultVisibilities = ['visible', 'hidden'] as const;

export type ProviderStatus = (typeof providerStatuses)[number];
export type AuthBoundary = (typeof authBoundaries)[number];
export type EndpointEnvironment = (typeof endpointEnvironments)[number];
export type EndpointTransport = (typeof endpointTransports)[number];
export type EndpointAuthType = (typeof endpointAuthTypes)[number];
export type ToolRiskLevel = (typeof toolRiskLevels)[number];
export type ToolDefaultPermission = (typeof toolDefaultPermissions)[number];
export type ToolDefaultVisibility = (typeof toolDefaultVisibilities)[number];

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];
export interface JsonObject {
  readonly [key: string]: JsonValue;
}

const trimmedText = z.string().trim().min(1).max(240);
const optionalDescription = z
  .string()
  .trim()
  .max(2000)
  .transform((value) => (value.length === 0 ? null : value))
  .nullable()
  .optional()
  .default(null);

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/u);

export const wireNameSchema = z
  .string()
  .trim()
  .min(3)
  .max(160)
  .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*__[a-z0-9]+(?:_[a-z0-9]+)*$/u);

export const authConfigRefSchema = z
  .string()
  .min(1)
  .max(240)
  .regex(/^(?:provider-auth-config|mcp-auth-config):[a-z0-9]+(?:[_-][a-z0-9]+)*$/u);

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype: object | null = Reflect.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

const jsonValueSchema: z.ZodType<JsonValue, z.ZodTypeDef, unknown> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z
      .custom<Record<string, unknown>>(isPlainObject, { message: 'JSON objects must be plain objects.' })
      .pipe(z.record(z.string(), jsonValueSchema)),
  ]),
);

export const jsonObjectSchema: z.ZodType<JsonObject, z.ZodTypeDef, unknown> = z
  .custom<Record<string, unknown>>(isPlainObject, { message: 'JSON objects must be plain objects.' })
  .pipe(z.record(z.string(), jsonValueSchema));

const httpEndpointUrlSchema = z
  .string()
  .url()
  .max(2048)
  .refine(
    (value) => {
      try {
        const url = new URL(value);
        return (
          (url.protocol === 'http:' || url.protocol === 'https:') &&
          url.username.length === 0 &&
          url.password.length === 0
        );
      } catch {
        return false;
      }
    },
    { message: 'Endpoint URL must use http or https and must not include credentials.' },
  );

export const providerCategoryInputSchema = z.object({
  slug: slugSchema,
  displayName: trimmedText,
  description: optionalDescription,
  status: z.enum(providerStatuses).default('active'),
});

export const providerInputSchema = z.object({
  slug: slugSchema,
  displayName: trimmedText,
  description: optionalDescription,
  status: z.enum(providerStatuses).default('draft'),
});

export const mcpServerInputSchema = z.object({
  providerSlug: slugSchema,
  slug: slugSchema,
  displayName: trimmedText,
  description: optionalDescription,
  categorySlug: slugSchema.nullable().optional().default(null),
  authBoundary: z.enum(authBoundaries),
  status: z.enum(providerStatuses).default('draft'),
});

export const mcpEndpointInputSchema = z
  .object({
    providerSlug: slugSchema,
    mcpServerSlug: slugSchema,
    environment: z.enum(endpointEnvironments),
    endpointUrl: httpEndpointUrlSchema,
    transport: z.enum(endpointTransports),
    authType: z.enum(endpointAuthTypes),
    authConfigRef: authConfigRefSchema.nullable().optional().default(null),
    status: z.enum(providerStatuses).default('draft'),
  })
  .superRefine((value, context) => {
    if (value.environment === 'prod' && value.authType === 'none') {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['authType'],
        message: 'No-auth MCP endpoints are not allowed in prod.',
      });
    }
  });

export const mcpToolInputSchema = z.object({
  providerSlug: slugSchema,
  mcpServerSlug: slugSchema,
  name: slugSchema,
  wireName: wireNameSchema,
  displayName: trimmedText,
  description: optionalDescription,
  inputSchema: jsonObjectSchema.default({}),
  outputSchema: jsonObjectSchema.default({}),
  requiredScopes: z.array(z.string().trim().min(1).max(160)).default([]),
  riskLevel: z.enum(toolRiskLevels),
  defaultPermission: z.enum(toolDefaultPermissions),
  defaultVisibility: z.enum(toolDefaultVisibilities).default('visible'),
  status: z.enum(providerStatuses).default('draft'),
});

export type ProviderCategoryInput = z.infer<typeof providerCategoryInputSchema>;
export type ProviderInput = z.infer<typeof providerInputSchema>;
export type McpServerInput = z.infer<typeof mcpServerInputSchema>;
export type McpEndpointInput = z.infer<typeof mcpEndpointInputSchema>;
export type McpToolInput = z.infer<typeof mcpToolInputSchema>;
```

- [ ] **Step 5: Add repository contract**

Create `packages/registry/src/registry-repository.ts`:

```ts
import type {
  AuthBoundary,
  EndpointAuthType,
  EndpointEnvironment,
  EndpointTransport,
  JsonObject,
  McpEndpointInput,
  McpServerInput,
  McpToolInput,
  ProviderCategoryInput,
  ProviderInput,
  ProviderStatus,
  ToolDefaultPermission,
  ToolDefaultVisibility,
  ToolRiskLevel,
} from './registry-schemas.js';

export interface ProviderCategoryRecord {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly status: ProviderStatus;
}

export interface ProviderRecord {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly status: ProviderStatus;
}

export interface McpServerRecord {
  readonly id: string;
  readonly providerId: string;
  readonly categoryId: string | null;
  readonly slug: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly authBoundary: AuthBoundary;
  readonly status: ProviderStatus;
}

export interface McpEndpointRecord {
  readonly id: string;
  readonly mcpServerId: string;
  readonly environment: EndpointEnvironment;
  readonly endpointUrl: string;
  readonly transport: EndpointTransport;
  readonly authType: EndpointAuthType;
  readonly authConfigRef: string | null;
  readonly status: ProviderStatus;
}

export interface McpToolRecord {
  readonly id: string;
  readonly mcpServerId: string;
  readonly name: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly inputSchema: JsonObject;
  readonly outputSchema: JsonObject;
  readonly requiredScopes: readonly string[];
  readonly riskLevel: ToolRiskLevel;
  readonly defaultPermission: ToolDefaultPermission;
  readonly defaultVisibility: ToolDefaultVisibility;
  readonly status: ProviderStatus;
}

export interface ProviderServerSummary {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly serverSlug: string;
  readonly serverDisplayName: string;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly status: ProviderStatus;
}

export interface McpServerWithTools {
  readonly provider: ProviderRecord;
  readonly server: McpServerRecord;
  readonly endpoints: readonly McpEndpointRecord[];
  readonly tools: readonly McpToolRecord[];
}

export interface RegistryRepository {
  upsertCategory(input: ProviderCategoryInput): Promise<ProviderCategoryRecord>;
  upsertProvider(input: ProviderInput): Promise<ProviderRecord>;
  upsertMcpServer(input: McpServerInput): Promise<McpServerRecord>;
  upsertMcpEndpoint(input: McpEndpointInput): Promise<McpEndpointRecord>;
  upsertMcpTool(input: McpToolInput): Promise<McpToolRecord>;
  listProviderServers(providerSlug: string): Promise<readonly ProviderServerSummary[]>;
  getMcpServerWithTools(
    providerSlug: string,
    mcpServerSlug: string,
  ): Promise<McpServerWithTools | null>;
}
```

- [ ] **Step 6: Add package exports**

Create `packages/registry/src/index.ts`:

```ts
export * from './registry-repository.js';
export * from './registry-schemas.js';
```

- [ ] **Step 7: Run registry tests**

Run:

```bash
pnpm install --frozen-lockfile
pnpm --filter @pine-connect/registry test
```

Expected: PASS with 10 registry schema tests, including local HTTP endpoint acceptance, credential-bearing endpoint URL rejection, and built-in object instance rejection for JSON schemas.

- [ ] **Step 8: Commit**

Run:

```bash
git add pnpm-lock.yaml packages/registry
git commit -m "feat: add registry domain package"
```

---

## Task 3: Add Registry Seed Fixtures

**Files:**

- Create: `packages/registry/src/registry-seed-fixtures.ts`
- Create: `packages/registry/src/__tests__/registry-seed-fixtures.test.ts`
- Modify: `packages/registry/src/index.ts`

- [ ] **Step 1: Write failing fixture tests**

Create `packages/registry/src/__tests__/registry-seed-fixtures.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  defaultRegistrySeeds,
  localRegistrySeed,
  swiggyRegistrySeed,
} from '../registry-seed-fixtures.js';
import {
  mcpEndpointInputSchema,
  mcpServerInputSchema,
  mcpToolInputSchema,
  providerCategoryInputSchema,
  providerInputSchema,
} from '../registry-schemas.js';

describe('registry seed fixtures', () => {
  it('models Swiggy as one provider with three MCP servers', () => {
    expect(swiggyRegistrySeed.provider.slug).toBe('swiggy');
    expect(swiggyRegistrySeed.servers.map((server) => server.slug).sort()).toEqual([
      'dineout',
      'food',
      'instamart',
    ]);
  });

  it('covers provider-level and mcp-server-level auth boundaries', () => {
    const boundaries = swiggyRegistrySeed.servers.map((server) => [
      server.slug,
      server.authBoundary,
    ]);

    expect(boundaries).toContainEqual(['food', 'provider']);
    expect(boundaries).toContainEqual(['instamart', 'provider']);
    expect(boundaries).toContainEqual(['dineout', 'mcp_server']);
  });

  it('keeps local no-auth endpoint constrained to local', () => {
    expect(localRegistrySeed.endpoints).toEqual([
      expect.objectContaining({
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
        environment: 'local',
        authType: 'none',
      }),
    ]);
  });

  it('parses every default seed fixture through registry input schemas', () => {
    for (const seed of defaultRegistrySeeds) {
      for (const category of seed.categories) {
        providerCategoryInputSchema.parse(category);
      }

      providerInputSchema.parse(seed.provider);

      for (const server of seed.servers) {
        mcpServerInputSchema.parse(server);
      }

      for (const endpoint of seed.endpoints) {
        mcpEndpointInputSchema.parse(endpoint);
      }

      for (const tool of seed.tools) {
        mcpToolInputSchema.parse(tool);
      }
    }
  });

  it('defines deterministic tool wire names', () => {
    expect(
      [...localRegistrySeed.tools, ...swiggyRegistrySeed.tools]
        .map((tool) => tool.wireName)
        .sort(),
    ).toEqual([
      'local_test_echo__echo',
      'swiggy_dineout__search_restaurants',
      'swiggy_food__search_restaurants',
      'swiggy_instamart__search_products',
    ]);
  });
});
```

- [ ] **Step 2: Run failing fixture test**

Run:

```bash
pnpm --filter @pine-connect/registry test -- registry-seed-fixtures
```

Expected: FAIL because `registry-seed-fixtures.ts` does not exist.

Review hardening update: after Task 3 implementation exists, rerunning this focused test may pass immediately. In that case the schema-parse loop is a characterization/safety test proving all exported default categories, providers, servers, endpoints, and tools continue to satisfy the registry input schemas, including hardened schema refinements. The deterministic wire-name assertion covers the local fixture wire name `local_test_echo__echo` plus the three Swiggy wire names.

- [ ] **Step 3: Implement fixtures**

Create `packages/registry/src/registry-seed-fixtures.ts`:

```ts
import type {
  McpEndpointInput,
  McpServerInput,
  McpToolInput,
  ProviderCategoryInput,
  ProviderInput,
} from './registry-schemas.js';

export interface RegistrySeedFixture {
  readonly categories: readonly ProviderCategoryInput[];
  readonly provider: ProviderInput;
  readonly servers: readonly McpServerInput[];
  readonly endpoints: readonly McpEndpointInput[];
  readonly tools: readonly McpToolInput[];
}

export const localRegistrySeed: RegistrySeedFixture = {
  categories: [
    {
      slug: 'local_testing',
      displayName: 'Local Testing',
      description: 'Local-only MCP servers used for developer validation.',
      status: 'active',
    },
  ],
  provider: {
    slug: 'local_test',
    displayName: 'Local Test Provider',
    description: 'Internal provider for no-auth local MCP validation.',
    status: 'active',
  },
  servers: [
    {
      providerSlug: 'local_test',
      slug: 'echo',
      displayName: 'Local Echo MCP',
      description: 'Local no-auth MCP fixture for request routing validation.',
      categorySlug: 'local_testing',
      authBoundary: 'mcp_server',
      status: 'active',
    },
  ],
  endpoints: [
    {
      providerSlug: 'local_test',
      mcpServerSlug: 'echo',
      environment: 'local',
      endpointUrl: 'http://127.0.0.1:5050/mcp',
      transport: 'streamable_http',
      authType: 'none',
      authConfigRef: null,
      status: 'active',
    },
  ],
  tools: [
    {
      providerSlug: 'local_test',
      mcpServerSlug: 'echo',
      name: 'echo',
      wireName: 'local_test_echo__echo',
      displayName: 'Echo',
      description: 'Returns the provided input for local validation.',
      inputSchema: {
        type: 'object',
        properties: {
          message: { type: 'string' },
        },
        required: ['message'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          message: { type: 'string' },
        },
      },
      requiredScopes: [],
      riskLevel: 'low',
      defaultPermission: 'allow_after_connection',
      defaultVisibility: 'visible',
      status: 'active',
    },
  ],
};

export const swiggyRegistrySeed: RegistrySeedFixture = {
  categories: [
    {
      slug: 'food_delivery',
      displayName: 'Food Delivery',
      description: 'Restaurant discovery and food ordering MCP servers.',
      status: 'active',
    },
    {
      slug: 'quick_commerce',
      displayName: 'Quick Commerce',
      description: 'Fast grocery and convenience catalog MCP servers.',
      status: 'active',
    },
    {
      slug: 'dining',
      displayName: 'Dining',
      description: 'Dining discovery and reservation MCP servers.',
      status: 'active',
    },
  ],
  provider: {
    slug: 'swiggy',
    displayName: 'Swiggy',
    description: 'Swiggy-hosted MCP server examples for Phase 1 validation.',
    status: 'active',
  },
  servers: [
    {
      providerSlug: 'swiggy',
      slug: 'food',
      displayName: 'Swiggy Food',
      description: 'Food restaurant search and ordering MCP server.',
      categorySlug: 'food_delivery',
      authBoundary: 'provider',
      status: 'active',
    },
    {
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Swiggy Instamart',
      description: 'Instamart product catalog MCP server.',
      categorySlug: 'quick_commerce',
      authBoundary: 'provider',
      status: 'active',
    },
    {
      providerSlug: 'swiggy',
      slug: 'dineout',
      displayName: 'Swiggy Dineout',
      description: 'Dining discovery MCP server with isolated auth metadata.',
      categorySlug: 'dining',
      authBoundary: 'mcp_server',
      status: 'active',
    },
  ],
  endpoints: [
    {
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
      environment: 'dev',
      endpointUrl: 'https://mcp.swiggy.example/food',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'draft',
    },
    {
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'dev',
      endpointUrl: 'https://mcp.swiggy.example/instamart',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'draft',
    },
    {
      providerSlug: 'swiggy',
      mcpServerSlug: 'dineout',
      environment: 'dev',
      endpointUrl: 'https://mcp.swiggy.example/dineout',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'mcp-auth-config:swiggy-dineout',
      status: 'draft',
    },
  ],
  tools: [
    {
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
      name: 'search_restaurants',
      wireName: 'swiggy_food__search_restaurants',
      displayName: 'Search restaurants',
      description: 'Searches restaurants available to the user.',
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: ['restaurants.read'],
      riskLevel: 'low',
      defaultPermission: 'allow_after_connection',
      defaultVisibility: 'visible',
      status: 'active',
    },
    {
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      name: 'search_products',
      wireName: 'swiggy_instamart__search_products',
      displayName: 'Search products',
      description: 'Searches Instamart products available to the user.',
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: ['products.read'],
      riskLevel: 'low',
      defaultPermission: 'allow_after_connection',
      defaultVisibility: 'visible',
      status: 'active',
    },
    {
      providerSlug: 'swiggy',
      mcpServerSlug: 'dineout',
      name: 'search_restaurants',
      wireName: 'swiggy_dineout__search_restaurants',
      displayName: 'Search dining restaurants',
      description: 'Searches dining restaurants available to the user.',
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: ['dining.read'],
      riskLevel: 'low',
      defaultPermission: 'ask_user',
      defaultVisibility: 'visible',
      status: 'active',
    },
  ],
};

export const defaultRegistrySeeds = [localRegistrySeed, swiggyRegistrySeed] as const;
```

- [ ] **Step 4: Export fixtures**

Modify `packages/registry/src/index.ts`:

```ts
export * from './registry-repository.js';
export * from './registry-schemas.js';
export * from './registry-seed-fixtures.js';
```

- [ ] **Step 5: Run registry tests**

Run:

```bash
pnpm --filter @pine-connect/registry test
```

Expected: PASS with registry schema and fixture tests.

- [ ] **Step 6: Commit**

Run:

```bash
git add packages/registry
git commit -m "feat: add registry seed fixtures"
```

---

## Task 4: Add Registry Migration And Table Types

**Files:**

- Create: `packages/db/src/migrations/0002_create_registry.ts`
- Create: `packages/db/src/migrations/0003_constrain_registry_auth_config_refs.ts`
- Create: `packages/db/src/__tests__/registry-migration-provider.test.ts`
- Modify: `packages/db/src/database.ts`
- Modify: `packages/db/src/migrator.ts`
- Modify: `packages/db/package.json`

- [ ] **Step 1: Write failing migration provider test**

Create `packages/db/src/__tests__/registry-migration-provider.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createMigrationProvider } from '../migrator.js';

describe('registry migrations', () => {
  it('exposes the registry schema migration after the runtime metadata migration', async () => {
    const migrations = await createMigrationProvider().getMigrations();

    expect(Object.keys(migrations)).toEqual([
      '0001_create_runtime_metadata',
      '0002_create_registry',
      '0003_constrain_registry_auth_config_refs',
    ]);
    expect(typeof migrations['0002_create_registry']?.up).toBe('function');
    expect(typeof migrations['0002_create_registry']?.down).toBe('function');
    expect(typeof migrations['0003_constrain_registry_auth_config_refs']?.up).toBe('function');
    expect(typeof migrations['0003_constrain_registry_auth_config_refs']?.down).toBe('function');
  });
});
```

- [ ] **Step 2: Run failing db test**

Run:

```bash
pnpm --filter @pine-connect/db test -- registry-migration-provider
```

Expected: FAIL because migration `0002_create_registry` and the follow-up auth config reference constraint migration are not registered.

- [ ] **Step 3: Add registry dependency and script order**

Modify `packages/db/package.json` so dependencies include registry and scripts build registry before DB code that imports it:

```json
{
  "dependencies": {
    "@pine-connect/config": "workspace:*",
    "@pine-connect/registry": "workspace:*",
    "kysely": "^0.27.0",
    "pg": "^8.13.0"
  },
  "scripts": {
    "build": "pnpm --filter @pine-connect/config build && pnpm --filter @pine-connect/registry build && tsc -p tsconfig.build.json",
    "migrate": "tsx src/cli/migrate.ts",
    "seed:registry": "pnpm --filter @pine-connect/config build && pnpm --filter @pine-connect/registry build && tsx src/cli/seed-registry.ts",
    "test": "pnpm --filter @pine-connect/config build && pnpm --filter @pine-connect/registry build && vitest run",
    "test:watch": "vitest",
    "typecheck": "pnpm --filter @pine-connect/config build && pnpm --filter @pine-connect/registry build && tsc -p tsconfig.json --noEmit",
    "lint": "eslint src vitest.config.ts"
  }
}
```

Keep existing package metadata fields unchanged.

- [ ] **Step 4: Add table types**

Modify `packages/db/src/database.ts` to include registry table shapes. Keep `RuntimeMetadataTable` and `createDatabase` intact.

```ts
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type {
  AuthBoundary,
  EndpointAuthType,
  EndpointEnvironment,
  EndpointTransport,
  JsonObject,
  ProviderStatus,
  ToolDefaultPermission,
  ToolDefaultVisibility,
  ToolRiskLevel,
} from '@pine-connect/registry';
import type { ColumnType, Generated } from 'kysely';

export type TimestampColumn = ColumnType<Date, Date | undefined, Date | undefined>;
export type JsonObjectColumn = ColumnType<JsonObject, JsonObject | undefined, JsonObject>;
export type StringArrayColumn = ColumnType<
  readonly string[],
  readonly string[] | undefined,
  readonly string[]
>;

/**
 * Row shape for Pine Connect runtime metadata values created by foundational migrations.
 */
export interface RuntimeMetadataTable {
  readonly key: string;
  readonly value: string;
  readonly created_at: Date;
}

export interface ProviderCategoryTable {
  readonly id: Generated<string>;
  readonly slug: string;
  readonly display_name: string;
  readonly description: string | null;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

export interface ProviderTable {
  readonly id: Generated<string>;
  readonly slug: string;
  readonly display_name: string;
  readonly description: string | null;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

export interface McpServerTable {
  readonly id: Generated<string>;
  readonly provider_id: string;
  readonly category_id: string | null;
  readonly slug: string;
  readonly display_name: string;
  readonly description: string | null;
  readonly auth_boundary: AuthBoundary;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

export interface McpEndpointTable {
  readonly id: Generated<string>;
  readonly mcp_server_id: string;
  readonly environment: EndpointEnvironment;
  readonly endpoint_url: string;
  readonly transport: EndpointTransport;
  readonly auth_type: EndpointAuthType;
  readonly auth_config_ref: string | null;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

export interface McpToolTable {
  readonly id: Generated<string>;
  readonly mcp_server_id: string;
  readonly name: string;
  readonly wire_name: string;
  readonly display_name: string;
  readonly description: string | null;
  readonly input_schema: JsonObjectColumn;
  readonly output_schema: JsonObjectColumn;
  readonly required_scopes: StringArrayColumn;
  readonly risk_level: ToolRiskLevel;
  readonly default_permission: ToolDefaultPermission;
  readonly default_visibility: ToolDefaultVisibility;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Database schema known to the Pine Connect database package.
 */
export interface PineDatabase {
  readonly pine_runtime_metadata: RuntimeMetadataTable;
  readonly provider_categories: ProviderCategoryTable;
  readonly providers: ProviderTable;
  readonly mcp_servers: McpServerTable;
  readonly mcp_endpoints: McpEndpointTable;
  readonly mcp_tools: McpToolTable;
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

- [ ] **Step 5: Add migration**

Create `packages/db/src/migrations/0002_create_registry.ts`:

```ts
import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates registry tables for provider companies, MCP servers, endpoints, and tools.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`create extension if not exists pgcrypto`.execute(db);

  await sql`
    create table if not exists provider_categories (
      id uuid primary key default gen_random_uuid(),
      slug text not null unique check (slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$'),
      display_name text not null,
      description text,
      status text not null check (status in ('draft', 'active', 'disabled', 'archived')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create table if not exists providers (
      id uuid primary key default gen_random_uuid(),
      slug text not null unique check (slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$'),
      display_name text not null,
      description text,
      status text not null check (status in ('draft', 'active', 'disabled', 'archived')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create table if not exists mcp_servers (
      id uuid primary key default gen_random_uuid(),
      provider_id uuid not null references providers(id) on delete restrict,
      category_id uuid references provider_categories(id) on delete set null,
      slug text not null check (slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$'),
      display_name text not null,
      description text,
      auth_boundary text not null check (auth_boundary in ('provider', 'mcp_server')),
      status text not null check (status in ('draft', 'active', 'disabled', 'archived')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (provider_id, slug)
    )
  `.execute(db);

  await sql`
    create table if not exists mcp_endpoints (
      id uuid primary key default gen_random_uuid(),
      mcp_server_id uuid not null references mcp_servers(id) on delete cascade,
      environment text not null check (environment in ('local', 'dev', 'uat', 'prod')),
      endpoint_url text not null,
      transport text not null check (transport in ('streamable_http', 'sse')),
      auth_type text not null check (auth_type in ('none', 'oauth2')),
      auth_config_ref text constraint mcp_endpoints_auth_config_ref_check check (
        auth_config_ref is null
        or auth_config_ref ~ '^(provider-auth-config|mcp-auth-config):[a-z0-9]+([_-][a-z0-9]+)*$'
      ),
      status text not null check (status in ('draft', 'active', 'disabled', 'archived')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (mcp_server_id, environment)
    )
  `.execute(db);

  await sql`
    do $$
    begin
      if not exists (
        select 1
        from pg_constraint
        where conname = 'mcp_endpoints_auth_config_ref_check'
          and conrelid = 'mcp_endpoints'::regclass
      ) then
        alter table mcp_endpoints
          add constraint mcp_endpoints_auth_config_ref_check
          check (
            auth_config_ref is null
            or auth_config_ref ~ '^(provider-auth-config|mcp-auth-config):[a-z0-9]+([_-][a-z0-9]+)*$'
          );
      end if;
    end $$;
  `.execute(db);

  await sql`
    create table if not exists mcp_tools (
      id uuid primary key default gen_random_uuid(),
      mcp_server_id uuid not null references mcp_servers(id) on delete cascade,
      name text not null check (name ~ '^[a-z0-9]+([_-][a-z0-9]+)*$'),
      wire_name text not null unique check (wire_name ~ '^[a-z0-9]+(_[a-z0-9]+)*__[a-z0-9]+(_[a-z0-9]+)*$'),
      display_name text not null,
      description text,
      input_schema jsonb not null default '{}'::jsonb,
      output_schema jsonb not null default '{}'::jsonb,
      required_scopes jsonb not null default '[]'::jsonb check (jsonb_typeof(required_scopes) = 'array'),
      risk_level text not null check (risk_level in ('low', 'medium', 'high', 'restricted')),
      default_permission text not null check (default_permission in ('allow_after_connection', 'ask_user', 'deny')),
      default_visibility text not null check (default_visibility in ('visible', 'hidden')),
      status text not null check (status in ('draft', 'active', 'disabled', 'archived')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (mcp_server_id, name)
    )
  `.execute(db);

  await sql`create index if not exists mcp_servers_provider_id_idx on mcp_servers(provider_id)`.execute(
    db,
  );
  await sql`create index if not exists mcp_endpoints_server_env_idx on mcp_endpoints(mcp_server_id, environment)`.execute(
    db,
  );
  await sql`create index if not exists mcp_tools_server_id_idx on mcp_tools(mcp_server_id)`.execute(
    db,
  );
}

/**
 * Removes registry tables in dependency order.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists mcp_tools`.execute(db);
  await sql`drop table if exists mcp_endpoints`.execute(db);
  await sql`drop table if exists mcp_servers`.execute(db);
  await sql`drop table if exists providers`.execute(db);
  await sql`drop table if exists provider_categories`.execute(db);
}
```

- [ ] **Step 6: Register migration**

Modify `packages/db/src/migrator.ts`:

```ts
import { Migrator } from 'kysely';
import type { Kysely, Migration, MigrationProvider } from 'kysely';
import type { PineDatabase } from './database.js';
import * as runtimeMetadataMigration from './migrations/0001_create_runtime_metadata.js';
import * as registryMigration from './migrations/0002_create_registry.js';
import * as registryAuthConfigRefConstraintMigration from './migrations/0003_constrain_registry_auth_config_refs.js';

/**
 * Creates the static migration provider used by the Kysely migrator.
 */
export function createMigrationProvider(): MigrationProvider {
  return {
    getMigrations(): Promise<Record<string, Migration>> {
      return Promise.resolve({
        '0001_create_runtime_metadata': runtimeMetadataMigration,
        '0002_create_registry': registryMigration,
        '0003_constrain_registry_auth_config_refs': registryAuthConfigRefConstraintMigration,
      });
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

- [ ] **Step 7: Run tests**

Run:

```bash
pnpm --filter @pine-connect/db test -- registry-migration-provider
pnpm --filter @pine-connect/db typecheck
```

Expected: migration provider test passes and DB package typecheck passes.

- [ ] **Step 8: Commit**

Run:

```bash
git add packages/db pnpm-lock.yaml
git commit -m "feat: add registry database schema"
```

---

## Task 5: Implement Kysely Registry Repository

**Files:**

- Create: `packages/db/src/registry/kysely-registry-repository.ts`
- Create: `packages/db/src/__tests__/registry-repository.test.ts`
- Modify: `packages/db/src/index.ts`

- [ ] **Step 1: Write PostgreSQL repository smoke test**

Create `packages/db/src/__tests__/registry-repository.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import { KyselyRegistryRepository } from '../registry/kysely-registry-repository.js';
import type { Kysely } from 'kysely';
import type { PineDatabase } from '../database.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyRegistryRepository', () => {
  let db: Kysely<PineDatabase>;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    await createMigrator(db).migrateToLatest();
  });

  afterEach(async () => {
    await db.deleteFrom('mcp_tools').execute();
    await db.deleteFrom('mcp_endpoints').execute();
    await db.deleteFrom('mcp_servers').execute();
    await db.deleteFrom('providers').execute();
    await db.deleteFrom('provider_categories').execute();
    await db.destroy();
  });

  it('stores one provider with multiple MCP servers and auth boundaries', async () => {
    const repository = new KyselyRegistryRepository(db);

    await repository.upsertCategory({
      slug: 'quick_commerce',
      displayName: 'Quick Commerce',
      description: null,
      status: 'active',
    });
    await repository.upsertProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    await repository.upsertMcpServer({
      providerSlug: 'swiggy',
      slug: 'food',
      displayName: 'Swiggy Food',
      description: null,
      categorySlug: 'quick_commerce',
      authBoundary: 'provider',
      status: 'active',
    });
    await repository.upsertMcpServer({
      providerSlug: 'swiggy',
      slug: 'dineout',
      displayName: 'Swiggy Dineout',
      description: null,
      categorySlug: 'quick_commerce',
      authBoundary: 'mcp_server',
      status: 'active',
    });

    const servers = await repository.listProviderServers('swiggy');

    expect(servers.map((server) => [server.serverSlug, server.authBoundary])).toEqual([
      ['dineout', 'mcp_server'],
      ['food', 'provider'],
    ]);
  });

  it('stores endpoint and tool metadata for one MCP server', async () => {
    const repository = new KyselyRegistryRepository(db);

    await repository.upsertProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    await repository.upsertMcpServer({
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Swiggy Instamart',
      description: null,
      categorySlug: null,
      authBoundary: 'provider',
      status: 'active',
    });
    await repository.upsertMcpEndpoint({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'dev',
      endpointUrl: 'https://mcp.swiggy.example/instamart',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'draft',
    });
    await repository.upsertMcpTool({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      name: 'search_products',
      wireName: 'swiggy_instamart__search_products',
      displayName: 'Search products',
      description: null,
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: ['products.read'],
      riskLevel: 'low',
      defaultPermission: 'allow_after_connection',
      defaultVisibility: 'visible',
      status: 'active',
    });

    const server = await repository.getMcpServerWithTools('swiggy', 'instamart');

    expect(server?.provider.slug).toBe('swiggy');
    expect(server?.server.slug).toBe('instamart');
    expect(server?.endpoints).toHaveLength(1);
    expect(server?.tools.map((tool) => tool.wireName)).toEqual([
      'swiggy_instamart__search_products',
    ]);
  });
});
```

- [ ] **Step 2: Run skipped test to verify it is registered**

Run:

```bash
pnpm --filter @pine-connect/db test -- registry-repository
```

Expected: PASS with the file skipped unless `RUN_DB_TESTS=true`.

- [ ] **Step 3: Implement repository adapter**

Create `packages/db/src/registry/kysely-registry-repository.ts`.

Implementation requirements:

- Export class `KyselyRegistryRepository implements RegistryRepository`.
- Constructor signature: `constructor(private readonly db: Kysely<PineDatabase>)`.
- Parse every input with the corresponding registry Zod schema before writing.
- Resolve provider by slug before server writes.
- Resolve MCP server by provider slug and server slug before endpoint/tool writes.
- Resolve category by slug only when a category slug is provided.
- Upsert idempotently on natural keys:
  - category slug
  - provider slug
  - provider plus server slug
  - server plus endpoint environment
  - server plus tool name
- Map snake_case database rows to camelCase domain records.
- `listProviderServers('swiggy')` must sort by server slug ascending.
- `getMcpServerWithTools('swiggy', 'instamart')` must return provider, server, endpoints sorted by environment, and tools sorted by wire name.
- Throw `Error('Provider not found: <slug>')` when a required provider is missing.
- Throw `Error('MCP server not found: <providerSlug>/<serverSlug>')` when a required server is missing.
- Do not return raw auth secrets. `authConfigRef` is constrained reference metadata only, using `provider-auth-config:<slug>` for provider-boundary servers or `mcp-auth-config:<slug>` for MCP-server-boundary servers. OAuth endpoints require a reference, and no-auth endpoints require `authConfigRef: null`.

- [ ] **Step 4: Export repository adapter**

Modify `packages/db/src/index.ts`:

```ts
export type {
  McpEndpointTable,
  McpServerTable,
  McpToolTable,
  PineDatabase,
  ProviderCategoryTable,
  ProviderTable,
  RuntimeMetadataTable,
} from './database.js';
export { createDatabase } from './database.js';
export { createMigrationProvider, createMigrator } from './migrator.js';
export { KyselyRegistryRepository } from './registry/kysely-registry-repository.js';
```

- [ ] **Step 5: Run DB package tests and typecheck**

Run:

```bash
pnpm --filter @pine-connect/db test
pnpm --filter @pine-connect/db typecheck
pnpm --filter @pine-connect/db lint
```

Expected: PASS. The repository integration tests remain skipped unless `RUN_DB_TESTS=true`.

- [ ] **Step 6: Run PostgreSQL repository test**

Start runtime services:

```bash
pnpm docker:up
```

Then run:

```bash
set -a; . ./.env; set +a; RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository
```

Expected: PASS with repository tests against PostgreSQL.

- [ ] **Step 7: Stop runtime services**

Run:

```bash
pnpm docker:down
```

Expected: PostgreSQL, Redis, and Keycloak containers stop cleanly.

- [ ] **Step 8: Commit**

Run:

```bash
git add packages/db
git commit -m "feat: add registry repository adapter"
```

---

## Task 6: Add Registry Seed CLI

**Files:**

- Create: `packages/db/src/registry/registry-seed.ts`
- Create: `packages/db/src/cli/seed-registry.ts`
- Modify: `packages/db/src/index.ts`
- Modify: `packages/db/package.json`
- Modify: `package.json`
- Modify: `docs/development/local-runtime.md`

- [ ] **Step 1: Write failing seed smoke test**

Add this test case to `packages/db/src/__tests__/registry-repository.test.ts` inside the `describe.skipIf(!runDatabaseTests)` block:

```ts
it('seeds local and Swiggy registry fixtures idempotently', async () => {
  const repository = new KyselyRegistryRepository(db);

  const { seedDefaultRegistry } = await import('../registry/registry-seed.js');

  await seedDefaultRegistry(repository);
  await seedDefaultRegistry(repository);

  const swiggyServers = await repository.listProviderServers('swiggy');
  const localServers = await repository.listProviderServers('local_test');

  expect(swiggyServers.map((server) => server.serverSlug).sort()).toEqual([
    'dineout',
    'food',
    'instamart',
  ]);
  expect(localServers).toEqual([
    expect.objectContaining({
      providerSlug: 'local_test',
      serverSlug: 'echo',
      authBoundary: 'mcp_server',
    }),
  ]);
});
```

- [ ] **Step 2: Run test to verify missing seed**

Run:

```bash
pnpm --filter @pine-connect/db test -- registry-repository
```

Expected: PASS with skipped tests by default. When run with `RUN_DB_TESTS=true`, FAIL because `registry-seed.ts` does not exist.

- [ ] **Step 3: Implement seed orchestration**

Create `packages/db/src/registry/registry-seed.ts`:

```ts
import { defaultRegistrySeeds, type RegistryRepository } from '@pine-connect/registry';

/**
 * Seeds the deterministic local and Swiggy registry fixtures through a repository.
 */
export async function seedDefaultRegistry(repository: RegistryRepository): Promise<void> {
  for (const fixture of defaultRegistrySeeds) {
    for (const category of fixture.categories) {
      await repository.upsertCategory(category);
    }

    await repository.upsertProvider(fixture.provider);

    for (const server of fixture.servers) {
      await repository.upsertMcpServer(server);
    }

    for (const endpoint of fixture.endpoints) {
      await repository.upsertMcpEndpoint(endpoint);
    }

    for (const tool of fixture.tools) {
      await repository.upsertMcpTool(tool);
    }
  }
}
```

- [ ] **Step 4: Implement CLI**

Create `packages/db/src/cli/seed-registry.ts`:

```ts
import { loadConfig } from '@pine-connect/config';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import { KyselyRegistryRepository } from '../registry/kysely-registry-repository.js';
import { seedDefaultRegistry } from '../registry/registry-seed.js';

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const db = createDatabase(config.database.url);

  try {
    const migrationResult = await createMigrator(db).migrateToLatest();

    if (migrationResult.error) {
      throw migrationResult.error;
    }

    await seedDefaultRegistry(new KyselyRegistryRepository(db));
    console.info('Registry seed completed');
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
```

- [ ] **Step 5: Export seed function**

Modify `packages/db/src/index.ts` to add:

```ts
export { seedDefaultRegistry } from './registry/registry-seed.js';
```

- [ ] **Step 6: Add scripts**

In `packages/db/package.json`, ensure the script exists:

```json
"seed:registry": "pnpm --filter @pine-connect/config build && pnpm --filter @pine-connect/registry build && tsx src/cli/seed-registry.ts"
```

In root `package.json`, add:

```json
"db:seed:registry": "pnpm --filter @pine-connect/db seed:registry"
```

- [ ] **Step 7: Document local seed command**

In `docs/development/local-runtime.md`, add a registry seed section after the migration section:

````markdown
## Seed Registry Fixtures

After migrations, seed deterministic local registry fixtures:

```bash
set -a; . ./.env; set +a; pnpm db:seed:registry
```
````

The seed adds a local no-auth MCP fixture for local-only validation and Swiggy example registry records for Food, Instamart, and Dineout. Swiggy endpoint URLs are non-secret example metadata and must be replaced through admin-managed registry configuration before live validation.

````

- [ ] **Step 8: Run seed locally against PostgreSQL**

Run:

```bash
cp .env.example .env
pnpm docker:up
set -a; . ./.env; set +a; pnpm db:seed:registry
set -a; . ./.env; set +a; RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository
pnpm docker:down
````

Expected: seed command prints `Registry seed completed`; repository tests pass against PostgreSQL; containers stop cleanly.

- [ ] **Step 9: Commit**

Run:

```bash
git add package.json packages/db docs/development/local-runtime.md
git commit -m "feat: add registry seed command"
```

---

## Task 7: Final Verification And Tracker Update

**Files:**

- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`

- [ ] **Step 1: Mark Slice 2 complete in roadmap**

In `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`, change:

```markdown
- [ ] Slice 2: Registry Domain Model
```

to:

```markdown
- [x] Slice 2: Registry Domain Model
```

- [ ] **Step 2: Run full verification**

Run:

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm build
git diff --check
```

Expected: all commands exit 0.

- [ ] **Step 3: Run database integration verification**

Run:

```bash
pnpm docker:up
set -a; . ./.env; set +a; pnpm db:migrate
set -a; . ./.env; set +a; pnpm db:seed:registry
set -a; . ./.env; set +a; RUN_DB_TESTS=true pnpm --filter @pine-connect/db test
pnpm docker:down
```

Expected: migrations run, seed completes, DB tests pass, and containers stop cleanly.

- [ ] **Step 4: Audit and observability compliance check**

Review this slice against `docs/engineering/agent-development-process.md`:

- Registry configuration is audit-eligible when exposed through authenticated admin APIs. Slice 2 repository and seed writes have no actor, request, or session boundary, so they do not emit audit events yet; future admin mutation paths must audit registry changes.
- Logging remains limited to migration and seed CLI success/error messages and must not include secrets, raw OAuth tokens, auth codes, API keys, raw database URLs, provider credentials, or arbitrary error payloads.
- `authConfigRef` stores only constrained reference metadata with the prefix matching the MCP server auth boundary, not a secret value, raw URL, bearer/JWT-like value, or API key. OAuth endpoints require a reference, and no-auth endpoints require `authConfigRef: null`.
- No-auth production endpoint validation is enforced at registry input validation.

Record these points in the final implementation summary.

- [ ] **Step 5: Commit tracker update**

Run:

```bash
git add docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md
git commit -m "docs: mark slice 2 registry model complete"
```

- [ ] **Step 6: Request code review**

Use `superpowers:requesting-code-review` and ask reviewers to check:

- Spec compliance against Slice 2 deliverables.
- Code quality and module boundaries.
- DB migration correctness and idempotency.
- Validation of provider-level and MCP-server-level auth metadata.
- Audit/observability eligibility reasoning.

- [ ] **Step 7: Final branch handling**

Use `superpowers:finishing-a-development-branch` after all reviews and verification pass. Present merge, PR, keep, or discard options.

---

## Self-Review Checklist

- Spec coverage: Slice 2 deliverables are covered by Tasks 2 through 7. The accepted portal split clarification is covered by Task 1.
- TDD coverage: Each implementation task starts with a failing or skipped test before implementation.
- Type consistency: Domain inputs use camelCase. Database tables use snake_case. Repository records return camelCase.
- Security scope: No raw provider secrets are stored. `authConfigRef` is constrained metadata only in `<prefix>:<slug>` form, where the prefix must match the MCP server auth boundary and the value must be null for no-auth endpoints.
- Environment policy: `authType: 'none'` with `environment: 'prod'` is rejected by Zod validation.
- Local testing: PostgreSQL integration is gated by `RUN_DB_TESTS=true` and uses the existing Docker Compose runtime.
