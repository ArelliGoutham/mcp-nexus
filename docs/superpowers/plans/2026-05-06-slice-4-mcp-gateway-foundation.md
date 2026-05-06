# Slice 4 MCP Gateway Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Repo standard:** Every worker and reviewer must follow `docs/engineering/agent-development-process.md`. This includes TDD first, server-side authorization checks, audit/observability eligibility checks, SOLID/module-boundary discipline, spec compliance review, code quality review, and final verification.

**Goal:** Expose Pine Connect as an authenticated remote MCP server foundation with registry-backed management helper tools.

**Architecture:** Keep MCP business behavior in a pure `@pine-connect/mcp-gateway` package, adapt it to the official MCP TypeScript SDK at the Fastify API boundary, and reuse the existing Pine Connect session/auth service for authenticated local calls. The gateway lists management helper tools for authenticated users and reads connector metadata from the registry; provider token vault, external provider routing, secure deep-link session storage, and production OAuth access-token issuance stay outside this slice.

**Tech Stack:** TypeScript, Fastify, official `@modelcontextprotocol/sdk` 1.29.0, PostgreSQL, Kysely, Zod, Vitest, existing Pine Connect auth/session packages.

---

## Baseline

Before this plan was written, the Slice 4 worktree was created at:

```text
/Users/arelligoutham/Desktop/pine-connect/.worktrees/slice-4-mcp-gateway-foundation
```

Baseline verification was run with:

```bash
set -a; . ./.env.example; set +a; pnpm verify
```

Expected baseline status for implementation agents: PASS. If this fails before starting a task, stop and report the baseline failure.

## Scope

In scope:

- New pure gateway package for management tool names, schemas, tool definitions, and service orchestration.
- Official MCP SDK dependency and stateless Streamable HTTP `/mcp` endpoint.
- MCP auth middleware that accepts the existing Pine Connect session cookie and a local bearer-session bridge for CLI/tunnel tests.
- Authenticated `tools/list` returning Pine Connect management helper tools.
- Authenticated `tools/call` for management helper tools:
  - `list_connectors`
  - `get_connector_details`
  - `get_connected_connectors`
  - `start_connector_connection`
  - `manage_connector_permissions`
- Registry query support for environment-visible connector catalog data.
- Local testing documentation for session-cookie and bearer-session MCP calls.

Out of scope:

- External partner MCP proxy tool exposure.
- Provider OAuth token vault and refresh.
- Per-tool user permission persistence.
- Secure deep-link token persistence.
- Full MCP OAuth 2.1 authorization server token issuance for AI clients.
- Admin dashboard registry mutation screens.

## File Structure

- Create `packages/mcp-gateway/` for pure gateway domain/service code and tests.
- Modify `packages/db/src/registry/kysely-registry-repository.ts` for registry catalog reads.
- Modify `packages/registry/src/registry-repository.ts` for catalog read port types.
- Modify `apps/api/src/app.ts` to register the MCP route and shared service bundle.
- Create `apps/api/src/runtime/api-service-factory.ts` for shared DB-backed API dependencies.
- Modify `apps/api/src/auth/auth-service-factory.ts` only as needed to keep existing auth type imports stable.
- Create `apps/api/src/mcp/mcp-auth.ts` for MCP request authentication.
- Create `apps/api/src/mcp/mcp-server-factory.ts` for official SDK server registration.
- Create `apps/api/src/routes/mcp-route.ts` for Streamable HTTP transport handling.
- Create `apps/api/src/__tests__/mcp-route.test.ts` for authenticated and unauthenticated MCP contract tests.
- Modify `apps/api/package.json`, `pnpm-lock.yaml`, and `tsconfig.base.json` for workspace/dependency wiring.
- Add `docs/development/mcp-local-testing.md` and link it from `docs/development/local-runtime.md`.
- Modify `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md` only after implementation passes final verification.

## Cross-Cutting Requirements

- Route handlers validate request/auth context and delegate behavior to services.
- Management helper tool responses must not include raw session cookies, bearer values, auth codes, provider tokens, internal session hashes, database URLs, or Keycloak secrets.
- Local bearer-session auth exists only as a Slice 4 bridge: the bearer value is the same signed Pine Connect session value used by the HTTP-only cookie. It is for local CLI/tunnel validation until production MCP OAuth access tokens are added.
- Missing or invalid MCP auth must return a JSON-RPC error without echoing the supplied credential.
- Registry catalog reads must show only active providers, active MCP servers, active endpoints for the current `PINE_ENV`, and active visible tools.
- The official SDK endpoint must be stateless in this slice with `sessionIdGenerator: undefined`.
- Audit eligibility: MCP auth denials and management helper calls are audit-eligible. This slice must record the eligibility decision in review notes. Actual runtime MCP audit event persistence can remain outside this slice because there is no runtime MCP audit event model yet.
- Observability eligibility: `/mcp` request start/end/failure logging is eligible. This slice must use existing Fastify request IDs and redaction rather than adding a new metrics backend.

---

### Task 1: Create MCP Gateway Package And Tool Name Rules

**Files:**

- Create: `packages/mcp-gateway/package.json`
- Create: `packages/mcp-gateway/tsconfig.json`
- Create: `packages/mcp-gateway/tsconfig.build.json`
- Create: `packages/mcp-gateway/vitest.config.ts`
- Create: `packages/mcp-gateway/src/index.ts`
- Create: `packages/mcp-gateway/src/tool-names.ts`
- Create: `packages/mcp-gateway/src/__tests__/tool-names.test.ts`
- Modify: `tsconfig.base.json`
- Modify: `pnpm-lock.yaml`

- [ ] **Step 1: Write failing tool-name tests**

Create `packages/mcp-gateway/src/__tests__/tool-names.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  buildExternalToolWireName,
  externalToolWireNameSchema,
  managementToolNames,
  parseExternalToolWireName,
} from '../tool-names.js';

describe('MCP gateway tool names', () => {
  it('defines the Pine Connect management helper tool names', () => {
    expect(managementToolNames).toEqual([
      'list_connectors',
      'get_connector_details',
      'get_connected_connectors',
      'start_connector_connection',
      'manage_connector_permissions',
    ]);
  });

  it('builds double-underscore provider proxy wire names', () => {
    expect(buildExternalToolWireName('swiggy_instamart', 'search_products')).toBe(
      'swiggy_instamart__search_products',
    );
  });

  it('parses double-underscore provider proxy wire names', () => {
    expect(parseExternalToolWireName('swiggy_instamart__search_products')).toEqual({
      connectorSlug: 'swiggy_instamart',
      nativeToolName: 'search_products',
    });
  });

  it('rejects dotted or unsafe provider proxy wire names', () => {
    expect(() => externalToolWireNameSchema.parse('swiggy.food.search')).toThrow();
    expect(() => externalToolWireNameSchema.parse('swiggy_instamart___search')).toThrow();
    expect(() => externalToolWireNameSchema.parse('Swiggy__Search')).toThrow();
  });
});
```

- [ ] **Step 2: Run focused test and confirm failure**

Run:

```bash
pnpm --filter @pine-connect/mcp-gateway test
```

Expected: FAIL because the package and implementation do not exist yet.

- [ ] **Step 3: Add package scaffolding**

Create `packages/mcp-gateway/package.json`:

```json
{
  "name": "@pine-connect/mcp-gateway",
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
    "zod": "^3.25.0"
  }
}
```

Create `packages/mcp-gateway/tsconfig.json`:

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

Create `packages/mcp-gateway/tsconfig.build.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "rootDir": "src"
  },
  "exclude": ["src/**/*.test.ts", "src/**/__tests__/**", "vitest.config.ts"]
}
```

Create `packages/mcp-gateway/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
  },
});
```

- [ ] **Step 4: Install workspace package links**

Run:

```bash
pnpm install
```

Expected: `pnpm-lock.yaml` includes the new `packages/mcp-gateway` importer and local workspace links are refreshed.

- [ ] **Step 5: Add path alias**

Modify `tsconfig.base.json` paths so local source imports can resolve the new package:

```json
"paths": {
  "@pine-connect/auth": ["packages/auth/src/index.ts"],
  "@pine-connect/audit": ["packages/audit/src/index.ts"],
  "@pine-connect/config": ["packages/config/src/index.ts"],
  "@pine-connect/db": ["packages/db/src/index.ts"],
  "@pine-connect/mcp-gateway": ["packages/mcp-gateway/src/index.ts"],
  "@pine-connect/registry": ["packages/registry/src/index.ts"]
}
```

- [ ] **Step 6: Implement tool-name rules**

Create `packages/mcp-gateway/src/tool-names.ts`:

```ts
import { z } from 'zod';

export const managementToolNames = [
  'list_connectors',
  'get_connector_details',
  'get_connected_connectors',
  'start_connector_connection',
  'manage_connector_permissions',
] as const;

export type ManagementToolName = (typeof managementToolNames)[number];

export const externalToolWireNameSchema = z
  .string()
  .min(3)
  .max(160)
  .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*__[a-z0-9]+(?:_[a-z0-9]+)*$/u);

const wireNamePartSchema = z
  .string()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*$/u);

export interface ExternalToolWireNameParts {
  /** Connector namespace used on the MCP wire, for example `swiggy_instamart`. */
  readonly connectorSlug: string;
  /** Provider-native tool name used after the namespace separator. */
  readonly nativeToolName: string;
}

/**
 * Builds the MCP wire name used for provider proxy tools.
 */
export function buildExternalToolWireName(connectorSlug: string, nativeToolName: string): string {
  const parsedConnectorSlug = wireNamePartSchema.parse(connectorSlug);
  const parsedNativeToolName = wireNamePartSchema.parse(nativeToolName);
  return `${parsedConnectorSlug}__${parsedNativeToolName}`;
}

/**
 * Splits a provider proxy MCP wire name into connector and native tool parts.
 */
export function parseExternalToolWireName(wireName: string): ExternalToolWireNameParts {
  const parsedWireName = externalToolWireNameSchema.parse(wireName);
  const [connectorSlug, nativeToolName] = parsedWireName.split('__');
  if (!connectorSlug || !nativeToolName) {
    throw new Error('Invalid external MCP tool wire name.');
  }

  return { connectorSlug, nativeToolName };
}

/**
 * Returns true when a name belongs to Pine Connect's native management tool set.
 */
export function isManagementToolName(value: string): value is ManagementToolName {
  return managementToolNames.includes(value as ManagementToolName);
}
```

Create `packages/mcp-gateway/src/index.ts`:

```ts
export {
  buildExternalToolWireName,
  externalToolWireNameSchema,
  isManagementToolName,
  managementToolNames,
  parseExternalToolWireName,
  type ExternalToolWireNameParts,
  type ManagementToolName,
} from './tool-names.js';
```

- [ ] **Step 7: Run focused test and confirm pass**

Run:

```bash
pnpm --filter @pine-connect/mcp-gateway test
```

Expected: PASS for `tool-names.test.ts`.

- [ ] **Step 8: Commit package foundation**

```bash
git add tsconfig.base.json pnpm-lock.yaml packages/mcp-gateway
git commit -m "feat: add mcp gateway package foundation"
```

---

### Task 2: Add Management Helper Tool Definitions And Dispatcher

**Files:**

- Create: `packages/mcp-gateway/src/management-tool-schemas.ts`
- Create: `packages/mcp-gateway/src/management-tools.ts`
- Create: `packages/mcp-gateway/src/mcp-gateway-service.ts`
- Create: `packages/mcp-gateway/src/__tests__/management-tools.test.ts`
- Modify: `packages/mcp-gateway/src/index.ts`
- Modify: `packages/mcp-gateway/tsconfig.json`
- Modify: `packages/mcp-gateway/tsconfig.build.json`

- [ ] **Step 1: Write failing management tool tests**

Create `packages/mcp-gateway/src/__tests__/management-tools.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { McpGatewayService } from '../mcp-gateway-service.js';
import { managementToolNames } from '../tool-names.js';

const context = {
  requestId: 'req-mcp-test',
  environment: 'local',
  appBaseUrl: 'http://localhost:3000',
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    roles: ['end_user'],
  },
} as const;

const catalog = {
  listConnectors: () =>
    Promise.resolve([
      {
        providerSlug: 'swiggy',
        providerDisplayName: 'Swiggy',
        mcpServerSlug: 'instamart',
        mcpServerDisplayName: 'Swiggy Instamart',
        description: 'Local grocery connector',
        categorySlug: 'quick_commerce',
        authBoundary: 'provider',
        authType: 'oauth2',
        transport: 'streamable_http',
        toolCount: 2,
      },
    ]),
  getConnectorDetails: () =>
    Promise.resolve({
      provider: {
        slug: 'swiggy',
        displayName: 'Swiggy',
        description: null,
        status: 'active',
      },
      server: {
        slug: 'instamart',
        displayName: 'Swiggy Instamart',
        description: 'Local grocery connector',
        authBoundary: 'provider',
        status: 'active',
      },
      tools: [
        {
          name: 'search_products',
          wireName: 'swiggy_instamart__search_products',
          displayName: 'Search products',
          description: 'Search Instamart products',
          riskLevel: 'low',
          defaultPermission: 'allow_after_connection',
          requiredScopes: ['products.read'],
        },
      ],
    }),
};

describe('McpGatewayService management tools', () => {
  it('lists Pine Connect management tool definitions', () => {
    const service = new McpGatewayService({ catalog });

    expect(service.listToolDefinitions().map((tool) => tool.name)).toEqual(managementToolNames);
  });

  it('lists registry connectors without exposing credentials', async () => {
    const service = new McpGatewayService({ catalog });

    const result = await service.callTool({
      context,
      name: 'list_connectors',
      arguments: {},
    });

    expect(result).toMatchObject({
      content: [
        {
          type: 'text',
        },
      ],
      structuredContent: {
        connectors: [
          {
            providerSlug: 'swiggy',
            mcpServerSlug: 'instamart',
            toolCount: 2,
          },
        ],
      },
    });
    expect(JSON.stringify(result)).not.toContain('token');
    expect(JSON.stringify(result)).not.toContain('cookie');
  });

  it('returns connector details with tool permission metadata', async () => {
    const service = new McpGatewayService({ catalog });

    const result = await service.callTool({
      context,
      name: 'get_connector_details',
      arguments: {
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      },
    });

    expect(result.structuredContent).toMatchObject({
      connector: {
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      },
      tools: [
        {
          wireName: 'swiggy_instamart__search_products',
          riskLevel: 'low',
          defaultPermission: 'allow_after_connection',
        },
      ],
    });
  });

  it('returns safe connection placeholders for connection-state tools in this slice', async () => {
    const service = new McpGatewayService({ catalog });

    await expect(
      service.callTool({
        context,
        name: 'get_connected_connectors',
        arguments: {},
      }),
    ).resolves.toMatchObject({
      structuredContent: {
        connections: [],
        connectionStateAvailable: false,
      },
    });

    await expect(
      service.callTool({
        context,
        name: 'start_connector_connection',
        arguments: {
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
        },
      }),
    ).resolves.toMatchObject({
      structuredContent: {
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        connectionFlowAvailable: false,
        connectorManagementUrl: 'http://localhost:3000/auth/pine-connect',
      },
    });
  });

  it('rejects unknown tools with a safe error result', async () => {
    const service = new McpGatewayService({ catalog });

    await expect(
      service.callTool({
        context,
        name: 'unknown_tool',
        arguments: {},
      }),
    ).resolves.toEqual({
      isError: true,
      content: [
        {
          type: 'text',
          text: 'Pine Connect does not expose the requested tool.',
        },
      ],
    });
  });

  it('treats omitted optional arguments as empty input', async () => {
    const service = new McpGatewayService({ catalog });

    await expect(
      service.callTool({ context, name: 'list_connectors', arguments: undefined }),
    ).resolves.toMatchObject({
      structuredContent: {
        connectors: expect.any(Array),
      },
    });
  });

  it('forwards list filters and request context to the catalog port', async () => {
    const listInputs: unknown[] = [];
    const service = new McpGatewayService({
      catalog: {
        ...catalog,
        listConnectors(input) {
          listInputs.push(input);
          return Promise.resolve([]);
        },
      },
    });

    await service.callTool({
      context,
      name: 'list_connectors',
      arguments: { providerSlug: 'swiggy', categorySlug: 'quick_commerce' },
    });

    expect(listInputs).toEqual([
      {
        environment: 'local',
        requestId: 'req-mcp-test',
        user: context.user,
        providerSlug: 'swiggy',
        categorySlug: 'quick_commerce',
      },
    ]);
  });
});
```

- [ ] **Step 2: Run focused test and confirm failure**

Run:

```bash
pnpm --filter @pine-connect/mcp-gateway test -- management-tools.test.ts
```

Expected: FAIL because schemas, definitions, and service are not implemented.

- [ ] **Step 3: Add tool input schemas**

Create `packages/mcp-gateway/src/management-tool-schemas.ts`:

```ts
import { z } from 'zod';

export const emptyToolInputSchema = z.object({}).strict();

export const connectorRefInputSchema = z
  .object({
    providerSlug: z
      .string()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/u),
    mcpServerSlug: z
      .string()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/u),
  })
  .strict();

export const listConnectorsInputSchema = z
  .object({
    providerSlug: z
      .string()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/u)
      .optional(),
    categorySlug: z
      .string()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/u)
      .optional(),
  })
  .strict();

export type ConnectorRefInput = z.infer<typeof connectorRefInputSchema>;
export type ListConnectorsInput = z.infer<typeof listConnectorsInputSchema>;
```

- [ ] **Step 4: Add management tool definitions**

Create `packages/mcp-gateway/src/management-tools.ts`:

```ts
import { type ManagementToolName, managementToolNames } from './tool-names.js';

export interface GatewayToolDefinition {
  /** MCP tool name exposed to clients. */
  readonly name: ManagementToolName;
  /** Human-readable title shown by MCP clients that support titles. */
  readonly title: string;
  /** Safe description of the tool behavior. */
  readonly description: string;
  /** JSON schema accepted by the MCP tool. */
  readonly inputSchema: Record<string, unknown>;
}

const emptyInputSchema = {
  type: 'object',
  additionalProperties: false,
};

const connectorRefSchema = {
  type: 'object',
  properties: {
    providerSlug: {
      type: 'string',
      minLength: 2,
      maxLength: 80,
      pattern: '^[a-z0-9]+(?:[_-][a-z0-9]+)*$',
    },
    mcpServerSlug: {
      type: 'string',
      minLength: 2,
      maxLength: 80,
      pattern: '^[a-z0-9]+(?:[_-][a-z0-9]+)*$',
    },
  },
  required: ['providerSlug', 'mcpServerSlug'],
  additionalProperties: false,
};

const listConnectorsSchema = {
  type: 'object',
  properties: {
    providerSlug: {
      type: 'string',
      minLength: 2,
      maxLength: 80,
      pattern: '^[a-z0-9]+(?:[_-][a-z0-9]+)*$',
    },
    categorySlug: {
      type: 'string',
      minLength: 2,
      maxLength: 80,
      pattern: '^[a-z0-9]+(?:[_-][a-z0-9]+)*$',
    },
  },
  additionalProperties: false,
};

export const managementToolDefinitions: readonly GatewayToolDefinition[] = [
  {
    name: 'list_connectors',
    title: 'List connectors',
    description: 'List external MCP connectors available through Pine Connect.',
    inputSchema: listConnectorsSchema,
  },
  {
    name: 'get_connector_details',
    title: 'Get connector details',
    description: 'Show tools and metadata for one external MCP connector.',
    inputSchema: connectorRefSchema,
  },
  {
    name: 'get_connected_connectors',
    title: 'Get connected connectors',
    description: 'List external MCP connectors connected for the authenticated Pine Connect user.',
    inputSchema: emptyInputSchema,
  },
  {
    name: 'start_connector_connection',
    title: 'Start connector connection',
    description:
      'Return the Pine Connect web location for starting a connector account connection.',
    inputSchema: connectorRefSchema,
  },
  {
    name: 'manage_connector_permissions',
    title: 'Manage connector permissions',
    description: 'Return the Pine Connect web location for reviewing connector tool permissions.',
    inputSchema: connectorRefSchema,
  },
];

if (
  managementToolDefinitions.map((tool) => tool.name).join('|') !== managementToolNames.join('|')
) {
  throw new Error('Management tool definitions must match management tool names.');
}
```

- [ ] **Step 5: Add gateway service**

Create `packages/mcp-gateway/src/mcp-gateway-service.ts`:

```ts
import type {
  AuthBoundary,
  EndpointAuthType,
  EndpointEnvironment,
  EndpointTransport,
  ProviderStatus,
  ToolDefaultPermission,
  ToolRiskLevel,
} from '@pine-connect/registry';
import { connectorRefInputSchema, listConnectorsInputSchema } from './management-tool-schemas.js';
import { managementToolDefinitions } from './management-tools.js';
import { isManagementToolName } from './tool-names.js';

export interface GatewayUserContext {
  /** Pine Connect user ID resolved from the authenticated session. */
  readonly id: string;
  /** Pine Connect roles attached to the current session. */
  readonly roles: readonly string[];
}

export interface GatewayToolContext {
  /** Request correlation ID. */
  readonly requestId: string;
  /** Runtime environment used for environment-specific registry filtering. */
  readonly environment: EndpointEnvironment;
  /** Public web base URL used for safe management links. */
  readonly appBaseUrl: string;
  /** Authenticated Pine Connect user. */
  readonly user: GatewayUserContext;
}

export interface ConnectorCatalogItem {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly authType: EndpointAuthType;
  readonly transport: EndpointTransport;
  readonly toolCount: number;
}

export interface ConnectorDetailTool {
  readonly name: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly riskLevel: ToolRiskLevel;
  readonly defaultPermission: ToolDefaultPermission;
  readonly requiredScopes: readonly string[];
}

export interface ConnectorDetail {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly providerStatus: ProviderStatus;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly mcpServerStatus: ProviderStatus;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly authType: EndpointAuthType;
  readonly transport: EndpointTransport;
  readonly tools: readonly ConnectorDetailTool[];
}

export interface ConnectorCatalogPort {
  listConnectors(input: ConnectorCatalogListInput): Promise<readonly ConnectorCatalogItem[]>;
  getConnectorDetails(input: ConnectorCatalogDetailInput): Promise<ConnectorDetail | null>;
}

export interface ConnectorCatalogListInput {
  readonly environment: EndpointEnvironment;
  readonly requestId: string;
  readonly user: GatewayUserContext;
  readonly providerSlug?: string;
  readonly categorySlug?: string;
}

export interface ConnectorCatalogDetailInput {
  readonly environment: EndpointEnvironment;
  readonly requestId: string;
  readonly user: GatewayUserContext;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}

export interface GatewayToolCallInput {
  readonly context: GatewayToolContext;
  readonly name: string;
  readonly arguments: unknown;
}

export interface GatewayToolCallResult {
  readonly isError?: boolean;
  readonly content: readonly [{ readonly type: 'text'; readonly text: string }];
  readonly structuredContent?: Record<string, unknown>;
}

export interface McpGatewayServiceOptions {
  /** Catalog port used to read environment-visible registry connector metadata. */
  readonly catalog: ConnectorCatalogPort;
}

/**
 * Application service for Pine Connect's native MCP management helper tools.
 */
export class McpGatewayService {
  private readonly catalog: ConnectorCatalogPort;

  constructor(options: McpGatewayServiceOptions) {
    this.catalog = options.catalog;
  }

  /**
   * Returns the management tools exposed to authenticated MCP clients in this slice.
   */
  listToolDefinitions(): typeof managementToolDefinitions {
    return managementToolDefinitions;
  }

  /**
   * Calls a Pine Connect management helper tool and returns an MCP-compatible content result.
   */
  async callTool(input: GatewayToolCallInput): Promise<GatewayToolCallResult> {
    if (!isManagementToolName(input.name)) {
      return {
        isError: true,
        content: [{ type: 'text', text: 'Pine Connect does not expose the requested tool.' }],
      };
    }

    switch (input.name) {
      case 'list_connectors':
        return this.listConnectors(input);
      case 'get_connector_details':
        return this.getConnectorDetails(input);
      case 'get_connected_connectors':
        return this.getConnectedConnectors();
      case 'start_connector_connection':
        return this.startConnectorConnection(input);
      case 'manage_connector_permissions':
        return this.manageConnectorPermissions(input);
    }
  }

  private async listConnectors(input: GatewayToolCallInput): Promise<GatewayToolCallResult> {
    const parsed = listConnectorsInputSchema.parse(input.arguments ?? {});
    const connectors = await this.catalog.listConnectors({
      environment: input.context.environment,
      requestId: input.context.requestId,
      user: input.context.user,
      ...parsed,
    });

    return {
      content: [{ type: 'text', text: `Pine Connect found ${connectors.length} connector(s).` }],
      structuredContent: { connectors },
    };
  }

  private async getConnectorDetails(input: GatewayToolCallInput): Promise<GatewayToolCallResult> {
    const parsed = connectorRefInputSchema.parse(input.arguments ?? {});
    const detail = await this.catalog.getConnectorDetails({
      environment: input.context.environment,
      requestId: input.context.requestId,
      user: input.context.user,
      providerSlug: parsed.providerSlug,
      mcpServerSlug: parsed.mcpServerSlug,
    });

    if (!detail) {
      return {
        isError: true,
        content: [{ type: 'text', text: 'Pine Connect could not find that connector.' }],
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: `${detail.mcpServerDisplayName} exposes ${detail.tools.length} visible tool(s).`,
        },
      ],
      structuredContent: {
        connector: {
          providerSlug: detail.providerSlug,
          providerDisplayName: detail.providerDisplayName,
          mcpServerSlug: detail.mcpServerSlug,
          mcpServerDisplayName: detail.mcpServerDisplayName,
          authBoundary: detail.authBoundary,
        },
        tools: detail.tools,
      },
    };
  }

  private getConnectedConnectors(): GatewayToolCallResult {
    return {
      content: [
        {
          type: 'text',
          text: 'Connector account state is not available in this Pine Connect slice.',
        },
      ],
      structuredContent: {
        connectionStateAvailable: false,
        connections: [],
      },
    };
  }

  private startConnectorConnection(input: GatewayToolCallInput): GatewayToolCallResult {
    const parsed = connectorRefInputSchema.parse(input.arguments ?? {});
    return {
      content: [
        {
          type: 'text',
          text: 'Connector auth starts from the Pine Connect web app after provider connection storage is enabled.',
        },
      ],
      structuredContent: {
        providerSlug: parsed.providerSlug,
        mcpServerSlug: parsed.mcpServerSlug,
        connectionFlowAvailable: false,
        connectorManagementUrl: new URL('/auth/pine-connect', input.context.appBaseUrl).toString(),
      },
    };
  }

  private manageConnectorPermissions(input: GatewayToolCallInput): GatewayToolCallResult {
    const parsed = connectorRefInputSchema.parse(input.arguments ?? {});
    return {
      content: [
        {
          type: 'text',
          text: 'Connector permission management starts from the Pine Connect web app after permission storage is enabled.',
        },
      ],
      structuredContent: {
        providerSlug: parsed.providerSlug,
        mcpServerSlug: parsed.mcpServerSlug,
        permissionManagementAvailable: false,
        connectorManagementUrl: new URL('/auth/pine-connect', input.context.appBaseUrl).toString(),
      },
    };
  }
}
```

- [ ] **Step 6: Export gateway service APIs**

Modify `packages/mcp-gateway/src/index.ts`:

```ts
export {
  connectorRefInputSchema,
  emptyToolInputSchema,
  listConnectorsInputSchema,
  type ConnectorRefInput,
  type ListConnectorsInput,
} from './management-tool-schemas.js';
export { managementToolDefinitions, type GatewayToolDefinition } from './management-tools.js';
export {
  McpGatewayService,
  type ConnectorCatalogDetailInput,
  type ConnectorCatalogItem,
  type ConnectorCatalogListInput,
  type ConnectorCatalogPort,
  type ConnectorDetail,
  type ConnectorDetailTool,
  type GatewayToolCallInput,
  type GatewayToolCallResult,
  type GatewayToolContext,
  type GatewayUserContext,
  type McpGatewayServiceOptions,
} from './mcp-gateway-service.js';
export {
  buildExternalToolWireName,
  externalToolWireNameSchema,
  isManagementToolName,
  managementToolNames,
  parseExternalToolWireName,
  type ExternalToolWireNameParts,
  type ManagementToolName,
} from './tool-names.js';
```

- [ ] **Step 7: Adjust package TypeScript config for registry type imports**

The gateway service imports public registry types from `@pine-connect/registry`.
Keep local typecheck on source paths, but point build-time package references at the registry declarations.

Modify `packages/mcp-gateway/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist"
  },
  "include": ["src/**/*.ts", "vitest.config.ts"]
}
```

Modify `packages/mcp-gateway/tsconfig.build.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "rootDir": "src",
    "paths": {
      "@pine-connect/registry": ["packages/registry/dist/index.d.ts"]
    }
  },
  "exclude": ["src/**/*.test.ts", "src/**/__tests__/**", "vitest.config.ts"]
}
```

- [ ] **Step 8: Run focused package tests**

Run:

```bash
pnpm --filter @pine-connect/mcp-gateway test
pnpm --filter @pine-connect/mcp-gateway typecheck
```

Expected: PASS.

- [ ] **Step 9: Commit management tool service**

```bash
git add packages/mcp-gateway
git commit -m "feat: add mcp management tool service"
```

---

### Task 3: Add Registry Catalog Read Port

**Files:**

- Modify: `packages/registry/src/registry-repository.ts`
- Modify: `packages/db/src/registry/kysely-registry-repository.ts`
- Modify: `packages/db/src/__tests__/registry-repository.test.ts`

- [ ] **Step 1: Write failing DB repository test**

Append to `packages/db/src/__tests__/registry-repository.test.ts` inside the `KyselyRegistryRepository` describe block:

```ts
it('lists active connector catalog rows for one environment only', async () => {
  const { KyselyRegistryRepository } = await import('../registry/kysely-registry-repository.js');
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
    slug: 'instamart',
    displayName: 'Swiggy Instamart',
    description: 'Groceries and household items',
    categorySlug: 'quick_commerce',
    authBoundary: 'provider',
    status: 'active',
  });
  await repository.upsertMcpEndpoint({
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    environment: 'local',
    endpointUrl: 'http://127.0.0.1:9001/mcp',
    transport: 'streamable_http',
    authType: 'none',
    authConfigRef: null,
    status: 'active',
  });
  await repository.upsertMcpEndpoint({
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    environment: 'uat',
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
  await repository.upsertMcpTool({
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    name: 'internal_reprice',
    wireName: 'swiggy_instamart__internal_reprice',
    displayName: 'Internal reprice',
    description: null,
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    requiredScopes: ['pricing.write'],
    riskLevel: 'restricted',
    defaultPermission: 'deny',
    defaultVisibility: 'hidden',
    status: 'active',
  });

  const rows = await repository.listMcpServerCatalog({ environment: 'local' });

  expect(rows).toEqual([
    {
      providerSlug: 'swiggy',
      providerDisplayName: 'Swiggy',
      mcpServerSlug: 'instamart',
      mcpServerDisplayName: 'Swiggy Instamart',
      description: 'Groceries and household items',
      categorySlug: 'quick_commerce',
      authBoundary: 'provider',
      authType: 'none',
      transport: 'streamable_http',
      toolCount: 1,
    },
  ]);
});
```

- [ ] **Step 2: Run focused DB tests and confirm failure**

Run:

```bash
set -a; . ./.env.example; set +a; RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
```

Expected: FAIL because `listMcpServerCatalog` does not exist. If Docker dependencies are not running, start them with `pnpm docker:up`, rerun migrations, then rerun this command.

- [ ] **Step 3: Add registry catalog types**

Modify `packages/registry/src/registry-repository.ts`:

```ts
export interface McpServerCatalogQuery {
  /** Environment whose active endpoint should make a connector visible. */
  readonly environment: EndpointEnvironment;
  /** Optional provider filter for chat-driven connector lookup. */
  readonly providerSlug?: string;
  /** Optional category filter for browsing. */
  readonly categorySlug?: string;
}

export interface McpServerCatalogRecord {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly authType: EndpointAuthType;
  readonly transport: EndpointTransport;
  readonly toolCount: number;
}
```

Add the method to `RegistryRepository`:

```ts
listMcpServerCatalog(
  query: McpServerCatalogQuery,
): Promise<readonly McpServerCatalogRecord[]>;
```

- [ ] **Step 4: Implement Kysely catalog query**

Modify `packages/db/src/registry/kysely-registry-repository.ts` imports to include the new types:

```ts
type McpServerCatalogQuery,
type McpServerCatalogRecord,
```

Add this method to `KyselyRegistryRepository`:

```ts
async listMcpServerCatalog(
  query: McpServerCatalogQuery,
): Promise<readonly McpServerCatalogRecord[]> {
  let builder = this.db
    .selectFrom('mcp_servers')
    .innerJoin('providers', 'providers.id', 'mcp_servers.provider_id')
    .innerJoin('mcp_endpoints', 'mcp_endpoints.mcp_server_id', 'mcp_servers.id')
    .leftJoin('provider_categories', 'provider_categories.id', 'mcp_servers.category_id')
    .leftJoin('mcp_tools', (join) =>
      join
        .onRef('mcp_tools.mcp_server_id', '=', 'mcp_servers.id')
        .on('mcp_tools.status', '=', 'active')
        .on('mcp_tools.default_visibility', '=', 'visible'),
    )
    .select([
      'providers.slug as providerSlug',
      'providers.display_name as providerDisplayName',
      'mcp_servers.slug as mcpServerSlug',
      'mcp_servers.display_name as mcpServerDisplayName',
      'mcp_servers.description as description',
      'provider_categories.slug as categorySlug',
      'mcp_servers.auth_boundary as authBoundary',
      'mcp_endpoints.auth_type as authType',
      'mcp_endpoints.transport as transport',
    ])
    .select((eb) => eb.fn.count<string>('mcp_tools.id').as('toolCount'))
    .where('providers.status', '=', 'active')
    .where('mcp_servers.status', '=', 'active')
    .where('mcp_endpoints.status', '=', 'active')
    .where('mcp_endpoints.environment', '=', query.environment)
    .groupBy([
      'providers.slug',
      'providers.display_name',
      'mcp_servers.slug',
      'mcp_servers.display_name',
      'mcp_servers.description',
      'provider_categories.slug',
      'mcp_servers.auth_boundary',
      'mcp_endpoints.auth_type',
      'mcp_endpoints.transport',
    ])
    .orderBy('providers.slug', 'asc')
    .orderBy('mcp_servers.slug', 'asc');

  if (query.providerSlug) {
    builder = builder.where('providers.slug', '=', query.providerSlug);
  }
  if (query.categorySlug) {
    builder = builder.where('provider_categories.slug', '=', query.categorySlug);
  }

  const rows = await builder.execute();

  return rows.map((row) => ({
    ...row,
    toolCount: Number(row.toolCount),
  }));
}
```

- [ ] **Step 5: Run DB tests**

Run:

```bash
set -a; . ./.env.example; set +a; RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- registry-repository.test.ts
```

Expected: PASS when Docker PostgreSQL is running.

- [ ] **Step 6: Run package checks**

Run:

```bash
pnpm --filter @pine-connect/registry typecheck
pnpm --filter @pine-connect/db typecheck
pnpm --filter @pine-connect/db lint
```

Expected: PASS.

- [ ] **Step 7: Commit registry catalog read port**

```bash
git add packages/registry/src/registry-repository.ts packages/db/src/registry/kysely-registry-repository.ts packages/db/src/__tests__/registry-repository.test.ts
git commit -m "feat: add registry connector catalog query"
```

---

### Task 4: Adapt Registry Repository To Gateway Catalog Port

**Files:**

- Create: `apps/api/src/mcp/registry-connector-catalog.ts`
- Create: `apps/api/src/__tests__/registry-connector-catalog.test.ts`
- Modify: `apps/api/package.json`
- Modify: `packages/registry/src/registry-repository.ts`
- Modify: `packages/db/src/registry/kysely-registry-repository.ts`
- Modify: `packages/db/src/__tests__/registry-repository.test.ts`

- [ ] **Step 1: Write failing adapter tests**

Create `apps/api/src/__tests__/registry-connector-catalog.test.ts`:

```ts
import type { RegistryRepository } from '@pine-connect/registry';
import { describe, expect, it, vi } from 'vitest';
import { RegistryConnectorCatalog } from '../mcp/registry-connector-catalog.js';

describe('RegistryConnectorCatalog', () => {
  it('maps registry catalog rows to gateway connector items', async () => {
    const repository = {
      listMcpServerCatalog: vi.fn(() =>
        Promise.resolve([
          {
            providerSlug: 'swiggy',
            providerDisplayName: 'Swiggy',
            mcpServerSlug: 'instamart',
            mcpServerDisplayName: 'Swiggy Instamart',
            description: null,
            categorySlug: 'quick_commerce',
            authBoundary: 'provider',
            authType: 'oauth2',
            transport: 'streamable_http',
            toolCount: 2,
          },
        ]),
      ),
      getMcpServerWithTools: vi.fn(),
    } as unknown as RegistryRepository;
    const catalog = new RegistryConnectorCatalog(repository);

    await expect(catalog.listConnectors({ environment: 'local' })).resolves.toEqual([
      {
        providerSlug: 'swiggy',
        providerDisplayName: 'Swiggy',
        mcpServerSlug: 'instamart',
        mcpServerDisplayName: 'Swiggy Instamart',
        description: null,
        categorySlug: 'quick_commerce',
        authBoundary: 'provider',
        authType: 'oauth2',
        transport: 'streamable_http',
        toolCount: 2,
      },
    ]);
  });

  it('filters connector details to active visible tools for the current environment', async () => {
    const repository = {
      listMcpServerCatalog: vi.fn(),
      getMcpServerWithTools: vi.fn(() =>
        Promise.resolve({
          provider: {
            id: 'provider-id',
            slug: 'swiggy',
            displayName: 'Swiggy',
            description: null,
            status: 'active',
          },
          server: {
            id: 'server-id',
            providerId: 'provider-id',
            categoryId: 'category-id',
            slug: 'instamart',
            displayName: 'Swiggy Instamart',
            description: null,
            authBoundary: 'provider',
            status: 'active',
          },
          categorySlug: 'quick_commerce',
          endpoints: [
            {
              id: 'endpoint-id',
              mcpServerId: 'server-id',
              environment: 'local',
              endpointUrl: 'http://127.0.0.1:9001/mcp',
              transport: 'streamable_http',
              authType: 'none',
              authConfigRef: null,
              status: 'active',
            },
          ],
          tools: [
            {
              id: 'tool-1',
              mcpServerId: 'server-id',
              name: 'search_products',
              wireName: 'swiggy_instamart__search_products',
              displayName: 'Search products',
              description: null,
              inputSchema: {},
              outputSchema: {},
              requiredScopes: ['products.read'],
              riskLevel: 'low',
              defaultPermission: 'allow_after_connection',
              defaultVisibility: 'visible',
              status: 'active',
            },
            {
              id: 'tool-2',
              mcpServerId: 'server-id',
              name: 'delete_catalog',
              wireName: 'swiggy_instamart__delete_catalog',
              displayName: 'Delete catalog',
              description: null,
              inputSchema: {},
              outputSchema: {},
              requiredScopes: ['catalog.write'],
              riskLevel: 'restricted',
              defaultPermission: 'deny',
              defaultVisibility: 'hidden',
              status: 'active',
            },
          ],
        }),
      ),
    } as unknown as RegistryRepository;
    const catalog = new RegistryConnectorCatalog(repository);

    await expect(
      catalog.getConnectorDetails({
        environment: 'local',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      }),
    ).resolves.toMatchObject({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      categorySlug: 'quick_commerce',
      tools: [
        {
          wireName: 'swiggy_instamart__search_products',
          defaultPermission: 'allow_after_connection',
        },
      ],
    });
  });
});
```

- [ ] **Step 2: Run focused adapter tests and confirm failure**

Run:

```bash
pnpm --filter @pine-connect/api test -- registry-connector-catalog.test.ts
```

Expected: FAIL because the adapter does not exist and API does not depend on `@pine-connect/mcp-gateway`.

- [ ] **Step 3: Add API package dependency and scripts**

Modify `apps/api/package.json` dependencies:

```json
"@pine-connect/mcp-gateway": "workspace:*",
"@pine-connect/registry": "workspace:*"
```

Also update API scripts so the gateway package is built before API tests, typechecks, and builds:

```json
"build": "pnpm --filter @pine-connect/config build && pnpm --filter @pine-connect/audit build && pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/db build && pnpm --filter @pine-connect/mcp-gateway build && tsc -p tsconfig.build.json",
"test": "pnpm --filter @pine-connect/config build && pnpm --filter @pine-connect/audit build && pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/db build && pnpm --filter @pine-connect/mcp-gateway build && vitest run",
"typecheck": "pnpm --filter @pine-connect/config build && pnpm --filter @pine-connect/audit build && pnpm --filter @pine-connect/auth build && pnpm --filter @pine-connect/db build && pnpm --filter @pine-connect/mcp-gateway build && tsc -p tsconfig.json --noEmit"
```

- [ ] **Step 4: Implement registry catalog adapter**

First extend registry details so connector details can preserve category metadata:

- Add `readonly categorySlug: string | null` to `McpServerWithTools`.
- Populate it in `KyselyRegistryRepository.getMcpServerWithTools`.
- Add or update a DB repository assertion showing categorized server details return the category slug.

Create `apps/api/src/mcp/registry-connector-catalog.ts`:

```ts
import type { ConnectorCatalogPort, ConnectorDetail } from '@pine-connect/mcp-gateway';
import type { RegistryRepository } from '@pine-connect/registry';

/**
 * Adapts registry persistence records to the MCP gateway connector catalog port.
 */
export class RegistryConnectorCatalog implements ConnectorCatalogPort {
  constructor(private readonly repository: RegistryRepository) {}

  async listConnectors(input: Parameters<ConnectorCatalogPort['listConnectors']>[0]) {
    return this.repository.listMcpServerCatalog({
      environment: input.environment,
      ...(input.providerSlug ? { providerSlug: input.providerSlug } : {}),
      ...(input.categorySlug ? { categorySlug: input.categorySlug } : {}),
    });
  }

  async getConnectorDetails(
    input: Parameters<ConnectorCatalogPort['getConnectorDetails']>[0],
  ): Promise<ConnectorDetail | null> {
    const record = await this.repository.getMcpServerWithTools(
      input.providerSlug,
      input.mcpServerSlug,
    );
    if (!record) {
      return null;
    }
    if (record.provider.status !== 'active' || record.server.status !== 'active') {
      return null;
    }
    const activeEndpoint = record.endpoints.find(
      (endpoint) => endpoint.environment === input.environment && endpoint.status === 'active',
    );
    if (!activeEndpoint) {
      return null;
    }

    return {
      providerSlug: record.provider.slug,
      providerDisplayName: record.provider.displayName,
      providerStatus: record.provider.status,
      mcpServerSlug: record.server.slug,
      mcpServerDisplayName: record.server.displayName,
      mcpServerStatus: record.server.status,
      description: record.server.description,
      categorySlug: record.categorySlug,
      authBoundary: record.server.authBoundary,
      authType: activeEndpoint.authType,
      transport: activeEndpoint.transport,
      tools: record.tools
        .filter((tool) => tool.status === 'active' && tool.defaultVisibility === 'visible')
        .map((tool) => ({
          name: tool.name,
          wireName: tool.wireName,
          displayName: tool.displayName,
          description: tool.description,
          riskLevel: tool.riskLevel,
          defaultPermission: tool.defaultPermission,
          requiredScopes: tool.requiredScopes,
        })),
    };
  }
}
```

- [ ] **Step 5: Run adapter tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- registry-connector-catalog.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit gateway catalog adapter**

```bash
git add apps/api/package.json apps/api/src/mcp/registry-connector-catalog.ts apps/api/src/__tests__/registry-connector-catalog.test.ts
git commit -m "feat: adapt registry catalog for mcp gateway"
```

---

### Task 5: Add Shared API Service Factory

**Files:**

- Create: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/app.ts`
- Modify: `apps/api/src/auth/auth-service-factory.ts`
- Modify: `apps/api/src/__tests__/auth-route.test.ts`
- Modify: `apps/api/src/__tests__/server.test.ts`

- [ ] **Step 1: Write failing app wiring test**

Add this test to `apps/api/src/__tests__/server.test.ts` or create a focused test in `apps/api/src/__tests__/api-service-factory.test.ts`:

```ts
import type { PineConfig } from '@pine-connect/config';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';

const config = {
  environment: 'local',
  nodeEnvironment: 'test',
  api: { host: '127.0.0.1', port: 4000 },
  urls: {
    appBaseUrl: 'http://localhost:3000',
    apiPublicUrl: 'http://127.0.0.1:4000',
    mcpPublicUrl: 'http://localhost:4000/mcp',
  },
  database: { url: 'postgres://pine:pinedev@localhost:5432/pine_connect' },
  redis: { url: 'redis://localhost:6379' },
  keycloak: {
    issuerUrl: 'http://localhost:8080/realms/pine-connect',
    clientId: 'pine-connect-web',
    clientSecret: 'local-secret',
  },
  auth: { mode: 'dev', stateTtlSeconds: 600 },
  session: {
    cookieName: 'pine_connect_session',
    secret: 'local-development-session-secret-change-me-0001',
    ttlSeconds: 3600,
    cookieSecure: false,
  },
  logging: { level: 'silent', enabled: false },
} as const satisfies PineConfig;

describe('buildApiApp service bundle wiring', () => {
  it('closes shared API service resources when the app closes', async () => {
    const close = vi.fn(() => Promise.resolve());
    const app = await buildApiApp(config, {
      serviceFactory: () => ({
        authService: {
          continueAsLocalUser: vi.fn(),
          resolveSession: vi.fn(),
          logout: vi.fn(),
        },
        registryRepository: {
          upsertCategory: vi.fn(),
          upsertProvider: vi.fn(),
          upsertMcpServer: vi.fn(),
          upsertMcpEndpoint: vi.fn(),
          upsertMcpTool: vi.fn(),
          listProviderServers: vi.fn(),
          getMcpServerWithTools: vi.fn(),
          listMcpServerCatalog: vi.fn(),
        },
        close,
      }),
    });

    await app.close();

    expect(close).toHaveBeenCalledOnce();
  });
});
```

- [ ] **Step 2: Run focused API test and confirm failure**

Run:

```bash
pnpm --filter @pine-connect/api test -- server.test.ts
```

Expected: FAIL because `serviceFactory` is not accepted by `buildApiApp`.

- [ ] **Step 3: Create shared service factory**

Create `apps/api/src/runtime/api-service-factory.ts`:

```ts
import {
  JoseSessionCodec,
  LocalDevAuthAdapter,
  PineAuthService,
  type PineAuthServiceOptions,
} from '@pine-connect/auth';
import type { PineConfig } from '@pine-connect/config';
import {
  createDatabase,
  KyselyAuditEventWriter,
  KyselyAuthRepository,
  KyselyRegistryRepository,
} from '@pine-connect/db';
import type { RegistryRepository } from '@pine-connect/registry';

export type ApiAuthService = Pick<
  PineAuthService,
  'continueAsLocalUser' | 'resolveSession' | 'logout'
>;

export interface ApiServiceBundle {
  /** Pine Connect auth service used by route handlers. */
  readonly authService: ApiAuthService;
  /** Registry repository used by management and gateway routes. */
  readonly registryRepository: RegistryRepository;
  /** Releases resources created by the factory, such as database pools. */
  readonly close?: () => Promise<void>;
}

export type ApiServiceFactory = () => Promise<ApiServiceBundle> | ApiServiceBundle;

/**
 * Creates production API services backed by one shared database pool.
 */
export function createApiServiceFactory(config: PineConfig): ApiServiceFactory {
  return () => {
    const db = createDatabase(config.database.url);
    const authOptions: PineAuthServiceOptions = {
      repository: new KyselyAuthRepository(db),
      auditWriter: new KyselyAuditEventWriter(db),
      sessionCodec: new JoseSessionCodec(config.session.secret),
      localDevAuthAdapter: new LocalDevAuthAdapter(),
      now: () => new Date(),
      sessionTtlSeconds: config.session.ttlSeconds,
    };

    return {
      authService: new PineAuthService(authOptions),
      registryRepository: new KyselyRegistryRepository(db),
      close: async () => {
        await db.destroy();
      },
    };
  };
}
```

- [ ] **Step 4: Keep auth route type imports stable**

Modify `apps/api/src/auth/auth-service-factory.ts` to re-export auth service types and keep existing imports compiling:

```ts
export {
  createApiServiceFactory as createAuthServiceFactory,
  type ApiAuthService,
  type ApiServiceBundle as ApiAuthServiceFactoryResult,
  type ApiServiceFactory as ApiAuthServiceFactory,
} from '../runtime/api-service-factory.js';
```

- [ ] **Step 5: Wire buildApiApp to serviceFactory**

Modify `apps/api/src/app.ts`:

```ts
import {
  createApiServiceFactory,
  type ApiAuthService,
  type ApiServiceBundle,
  type ApiServiceFactory,
} from './runtime/api-service-factory.js';
```

Change overrides:

```ts
export interface ApiAppOverrides {
  /** Factory for test or production API service dependencies. */
  readonly serviceFactory?: ApiServiceFactory;
  /** Deprecated compatibility override for auth-only tests. */
  readonly authServiceFactory?: ApiServiceFactory;
  /** Keycloak adapter used by auth routes. */
  readonly keycloakAuthAdapter?: KeycloakAuthAdapter;
}
```

Change factory normalization:

```ts
const serviceBundle = await normalizeServiceFactory(
  overrides.serviceFactory ?? overrides.authServiceFactory ?? createApiServiceFactory(config),
);
```

Pass `serviceBundle.authService` into auth routes. Add close hook:

```ts
if (serviceBundle.close) {
  app.addHook('onClose', async () => {
    await serviceBundle.close?.();
  });
}
```

Add helper:

```ts
async function normalizeServiceFactory(factory: ApiServiceFactory): Promise<ApiServiceBundle> {
  return factory();
}
```

Remove the old `normalizeAuthFactory` and `isAuthServiceFactoryResult` helpers after tests are updated.

- [ ] **Step 6: Update existing auth route tests**

In `apps/api/src/__tests__/auth-route.test.ts`, change the test app builder to pass `serviceFactory`:

```ts
return buildApiApp(config, {
  serviceFactory: () => ({
    authService,
    registryRepository: createRegistryRepository(),
  }),
  keycloakAuthAdapter,
});
```

Add this helper in the same test file:

```ts
function createRegistryRepository() {
  return {
    upsertCategory: vi.fn(),
    upsertProvider: vi.fn(),
    upsertMcpServer: vi.fn(),
    upsertMcpEndpoint: vi.fn(),
    upsertMcpTool: vi.fn(),
    listProviderServers: vi.fn(),
    getMcpServerWithTools: vi.fn(),
    listMcpServerCatalog: vi.fn(),
  };
}
```

- [ ] **Step 7: Run API tests**

Run:

```bash
pnpm --filter @pine-connect/api test
pnpm --filter @pine-connect/api typecheck
```

Expected: PASS.

- [ ] **Step 8: Commit service factory wiring**

```bash
git add apps/api/src/runtime/api-service-factory.ts apps/api/src/app.ts apps/api/src/auth/auth-service-factory.ts apps/api/src/__tests__/auth-route.test.ts apps/api/src/__tests__/server.test.ts
git commit -m "refactor: share api service dependencies"
```

---

### Task 6: Add MCP Request Authentication

**Files:**

- Create: `apps/api/src/mcp/mcp-auth.ts`
- Create: `apps/api/src/__tests__/mcp-auth.test.ts`

- [ ] **Step 1: Write failing MCP auth tests**

Create `apps/api/src/__tests__/mcp-auth.test.ts`:

```ts
import type { PineConfig } from '@pine-connect/config';
import { describe, expect, it, vi } from 'vitest';
import { resolveMcpCurrentUser } from '../mcp/mcp-auth.js';

const config = {
  environment: 'local',
  nodeEnvironment: 'test',
  api: { host: '127.0.0.1', port: 4000 },
  urls: {
    appBaseUrl: 'http://localhost:3000',
    apiPublicUrl: 'http://127.0.0.1:4000',
    mcpPublicUrl: 'http://localhost:4000/mcp',
  },
  database: { url: 'postgres://pine:pinedev@localhost:5432/pine_connect' },
  redis: { url: 'redis://localhost:6379' },
  keycloak: {
    issuerUrl: 'http://localhost:8080/realms/pine-connect',
    clientId: 'pine-connect-web',
    clientSecret: 'local-secret',
  },
  auth: { mode: 'dev', stateTtlSeconds: 600 },
  session: {
    cookieName: 'pine_connect_session',
    secret: 'local-development-session-secret-change-me-0001',
    ttlSeconds: 3600,
    cookieSecure: false,
  },
  logging: { level: 'silent', enabled: false },
} as const satisfies PineConfig;

const authService = {
  resolveSession: vi.fn(
    ({ sessionCookieValue }: { readonly sessionCookieValue?: string | null }) => {
      if (sessionCookieValue !== 'signed-session-cookie-value') {
        throw new Error('Invalid Pine Connect session');
      }

      return Promise.resolve({
        user: {
          id: '11111111-1111-4111-8111-111111111111',
          email: 'local-user@pineconnect.local',
          displayName: 'Local Test User',
          roles: ['end_user'],
        },
      });
    },
  ),
};

describe('resolveMcpCurrentUser', () => {
  it('resolves bearer session values for local MCP testing', async () => {
    await expect(
      resolveMcpCurrentUser({
        config,
        authService,
        requestId: 'req-mcp-auth',
        authorizationHeader: 'Bearer signed-session-cookie-value',
        sessionCookieValue: undefined,
      }),
    ).resolves.toEqual({
      authenticated: true,
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'local-user@pineconnect.local',
        displayName: 'Local Test User',
        roles: ['end_user'],
      },
    });
  });

  it('falls back to the Pine Connect session cookie', async () => {
    await expect(
      resolveMcpCurrentUser({
        config,
        authService,
        requestId: 'req-mcp-auth',
        authorizationHeader: undefined,
        sessionCookieValue: 'signed-session-cookie-value',
      }),
    ).resolves.toMatchObject({ authenticated: true });
  });

  it('rejects missing or invalid auth without leaking raw values', async () => {
    await expect(
      resolveMcpCurrentUser({
        config,
        authService,
        requestId: 'req-mcp-auth',
        authorizationHeader: 'Bearer invalid-secret',
        sessionCookieValue: undefined,
      }),
    ).resolves.toEqual({ authenticated: false });
  });
});
```

- [ ] **Step 2: Run focused MCP auth tests and confirm failure**

Run:

```bash
pnpm --filter @pine-connect/api test -- mcp-auth.test.ts
```

Expected: FAIL because `mcp-auth.ts` does not exist.

- [ ] **Step 3: Implement MCP auth resolver**

Create `apps/api/src/mcp/mcp-auth.ts`:

```ts
import type { PineConfig } from '@pine-connect/config';
import type { ApiAuthService } from '../runtime/api-service-factory.js';
import { resolveCurrentUser, type CurrentUser } from '../auth/current-user.js';

export interface ResolveMcpCurrentUserInput {
  readonly config: PineConfig;
  readonly authService: Pick<ApiAuthService, 'resolveSession'>;
  readonly requestId: string;
  readonly authorizationHeader: string | string[] | undefined;
  readonly sessionCookieValue: string | null | undefined;
}

/**
 * Resolves the authenticated Pine Connect user for MCP requests.
 *
 * Slice 4 supports the HTTP-only session cookie and a local bearer-session bridge.
 */
export async function resolveMcpCurrentUser(
  input: ResolveMcpCurrentUserInput,
): Promise<CurrentUser> {
  const bearerSessionValue = parseBearerSessionValue(input.authorizationHeader);
  return resolveCurrentUser({
    config: input.config,
    authService: input.authService,
    requestId: input.requestId,
    sessionCookieValue: bearerSessionValue ?? input.sessionCookieValue,
  });
}

function parseBearerSessionValue(header: string | string[] | undefined): string | null {
  if (typeof header !== 'string') {
    return null;
  }
  const match = /^Bearer\s+(.+)$/iu.exec(header.trim());
  return match?.[1] ? match[1] : null;
}
```

- [ ] **Step 4: Run MCP auth tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- mcp-auth.test.ts
pnpm --filter @pine-connect/api typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit MCP auth resolver**

```bash
git add apps/api/src/mcp/mcp-auth.ts apps/api/src/__tests__/mcp-auth.test.ts
git commit -m "feat: resolve authenticated mcp users"
```

---

### Task 7: Add Official MCP SDK Server And `/mcp` Route

**Files:**

- Modify: `apps/api/package.json`
- Modify: `pnpm-lock.yaml`
- Create: `apps/api/src/mcp/mcp-server-factory.ts`
- Create: `apps/api/src/routes/mcp-route.ts`
- Create: `apps/api/src/__tests__/mcp-route.test.ts`
- Modify: `apps/api/src/app.ts`

- [ ] **Step 1: Add MCP SDK dependency**

Run:

```bash
pnpm add --filter @pine-connect/api @modelcontextprotocol/sdk@1.29.0 zod@^3.25.0
```

Expected: `apps/api/package.json` and `pnpm-lock.yaml` update.

- [ ] **Step 2: Write failing route contract tests**

Create `apps/api/src/__tests__/mcp-route.test.ts`:

```ts
import type { PineConfig } from '@pine-connect/config';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';

const config = {
  environment: 'local',
  nodeEnvironment: 'test',
  api: { host: '127.0.0.1', port: 4000 },
  urls: {
    appBaseUrl: 'http://localhost:3000',
    apiPublicUrl: 'http://127.0.0.1:4000',
    mcpPublicUrl: 'http://localhost:4000/mcp',
  },
  database: { url: 'postgres://pine:pinedev@localhost:5432/pine_connect' },
  redis: { url: 'redis://localhost:6379' },
  keycloak: {
    issuerUrl: 'http://localhost:8080/realms/pine-connect',
    clientId: 'pine-connect-web',
    clientSecret: 'local-secret',
  },
  auth: { mode: 'dev', stateTtlSeconds: 600 },
  session: {
    cookieName: 'pine_connect_session',
    secret: 'local-development-session-secret-change-me-0001',
    ttlSeconds: 3600,
    cookieSecure: false,
  },
  logging: { level: 'silent', enabled: false },
} as const satisfies PineConfig;

function createServices() {
  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      resolveSession: vi.fn(
        ({ sessionCookieValue }: { readonly sessionCookieValue?: string | null }) => {
          if (sessionCookieValue !== 'signed-session-cookie-value') {
            throw new Error('Invalid Pine Connect session');
          }

          return Promise.resolve({
            user: {
              id: '11111111-1111-4111-8111-111111111111',
              email: 'local-user@pineconnect.local',
              displayName: 'Local Test User',
              roles: ['end_user'],
            },
          });
        },
      ),
      logout: vi.fn(),
    },
    registryRepository: {
      upsertCategory: vi.fn(),
      upsertProvider: vi.fn(),
      upsertMcpServer: vi.fn(),
      upsertMcpEndpoint: vi.fn(),
      upsertMcpTool: vi.fn(),
      listProviderServers: vi.fn(),
      getMcpServerWithTools: vi.fn(),
      listMcpServerCatalog: vi.fn(() =>
        Promise.resolve([
          {
            providerSlug: 'swiggy',
            providerDisplayName: 'Swiggy',
            mcpServerSlug: 'instamart',
            mcpServerDisplayName: 'Swiggy Instamart',
            description: null,
            categorySlug: 'quick_commerce',
            authBoundary: 'provider',
            authType: 'oauth2',
            transport: 'streamable_http',
            toolCount: 1,
          },
        ]),
      ),
    },
  };
}

describe('/mcp route', () => {
  it('rejects unauthenticated MCP requests', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      payload: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      jsonrpc: '2.0',
      id: 1,
      error: {
        code: -32001,
        message: 'Pine Connect MCP authentication is required.',
      },
    });
    expect(response.body).not.toContain('signed-session-cookie-value');

    await app.close();
  });

  it('returns management tools for authenticated MCP tools/list', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: 'Bearer signed-session-cookie-value',
        accept: 'application/json, text/event-stream',
      },
      payload: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.result.tools.map((tool: { readonly name: string }) => tool.name)).toEqual([
      'list_connectors',
      'get_connector_details',
      'get_connected_connectors',
      'start_connector_connection',
      'manage_connector_permissions',
    ]);

    await app.close();
  });

  it('calls list_connectors through MCP tools/call', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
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
        id: 2,
        method: 'tools/call',
        params: {
          name: 'list_connectors',
          arguments: {},
        },
      },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.result.structuredContent.connectors).toEqual([
      expect.objectContaining({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      }),
    ]);

    await app.close();
  });
});
```

- [ ] **Step 3: Run focused route tests and confirm failure**

Run:

```bash
pnpm --filter @pine-connect/api test -- mcp-route.test.ts
```

Expected: FAIL because `/mcp` route and SDK server factory do not exist.

- [ ] **Step 4: Create SDK server factory**

Create `apps/api/src/mcp/mcp-server-factory.ts`:

```ts
import {
  McpGatewayService,
  type GatewayToolContext,
  type ManagementToolName,
} from '@pine-connect/mcp-gateway';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import * as z from 'zod/v4';

type SdkInputSchema = Record<string, z.ZodType>;

const slugSchema = z
  .string()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/u);

const connectorRefInputSchema = {
  providerSlug: slugSchema,
  mcpServerSlug: slugSchema,
} satisfies SdkInputSchema;

const inputSchemasByToolName = {
  list_connectors: {
    providerSlug: slugSchema.optional(),
    categorySlug: slugSchema.optional(),
  },
  get_connector_details: connectorRefInputSchema,
  get_connected_connectors: {},
  start_connector_connection: connectorRefInputSchema,
  manage_connector_permissions: connectorRefInputSchema,
} satisfies Record<ManagementToolName, SdkInputSchema>;

export interface CreatePineMcpServerInput {
  readonly gateway: McpGatewayService;
  readonly context: GatewayToolContext;
}

/**
 * Creates a per-request Pine Connect MCP server using the official MCP SDK.
 */
export function createPineMcpServer(input: CreatePineMcpServerInput): McpServer {
  const server = new McpServer({
    name: 'pine-connect',
    version: '0.0.0',
  });

  for (const tool of input.gateway.listToolDefinitions()) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: inputSchemasByToolName[tool.name],
      },
      async (args): Promise<CallToolResult> => {
        const result = await input.gateway.callTool({
          context: input.context,
          name: tool.name,
          arguments: args,
        });

        return {
          ...result,
          content: [...result.content],
        };
      },
    );
  }

  return server;
}
```

- [ ] **Step 5: Create MCP route**

Create `apps/api/src/routes/mcp-route.ts`:

```ts
import { McpGatewayService } from '@pine-connect/mcp-gateway';
import type { PineConfig } from '@pine-connect/config';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { FastifyInstance } from 'fastify';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';
import { resolveMcpCurrentUser } from '../mcp/mcp-auth.js';
import { createPineMcpServer } from '../mcp/mcp-server-factory.js';
import { RegistryConnectorCatalog } from '../mcp/registry-connector-catalog.js';

interface JsonRpcRequestShape {
  readonly id?: string | number | null;
}

export function registerMcpRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: Pick<ApiServiceBundle, 'authService' | 'registryRepository'>,
): Promise<void> {
  app.post('/mcp', async (request, reply) => {
    let currentUser: Awaited<ReturnType<typeof resolveMcpCurrentUser>>;
    try {
      currentUser = await resolveMcpCurrentUser({
        config,
        authService: services.authService,
        requestId: request.id,
        authorizationHeader: request.headers.authorization,
        sessionCookieValue: request.cookies[config.session.cookieName],
      });
    } catch (error) {
      request.log.error({ err: error }, 'mcp_auth_lookup_failed');
      return reply
        .code(503)
        .send(
          jsonRpcError(
            request.body,
            -32002,
            'Pine Connect MCP authentication could not be checked.',
          ),
        );
    }

    if (!currentUser.authenticated) {
      return reply
        .code(401)
        .send(jsonRpcError(request.body, -32001, 'Pine Connect MCP authentication is required.'));
    }

    const gateway = new McpGatewayService({
      catalog: new RegistryConnectorCatalog(services.registryRepository),
    });
    const server = createPineMcpServer({
      gateway,
      context: {
        requestId: request.id,
        environment: config.environment,
        appBaseUrl: config.urls.appBaseUrl,
        user: {
          id: currentUser.user.id,
          roles: currentUser.user.roles,
        },
      },
    });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    reply.hijack();
    try {
      await server.connect(transport);
      await transport.handleRequest(request.raw, reply.raw, request.body);
    } catch (error) {
      request.log.error({ err: error }, 'mcp_request_failed');
      if (!reply.raw.headersSent) {
        reply.raw.writeHead(500, { 'content-type': 'application/json' });
        reply.raw.end(JSON.stringify(jsonRpcError(request.body, -32603, 'Internal server error')));
      }
    } finally {
      await transport.close();
      await server.close();
    }
  });

  app.get('/mcp', async (_request, reply) =>
    reply.code(405).send(jsonRpcError(null, -32000, 'Method not allowed.')),
  );
  app.delete('/mcp', async (_request, reply) =>
    reply.code(405).send(jsonRpcError(null, -32000, 'Method not allowed.')),
  );

  return Promise.resolve();
}

function jsonRpcError(body: unknown, code: number, message: string) {
  return {
    jsonrpc: '2.0',
    id: readJsonRpcId(body),
    error: { code, message },
  };
}

function readJsonRpcId(body: unknown): JsonRpcRequestShape['id'] {
  if (body !== null && typeof body === 'object' && 'id' in body) {
    const id = (body as JsonRpcRequestShape).id;
    if (typeof id === 'string' || typeof id === 'number' || id === null) {
      return id;
    }
  }

  return null;
}
```

- [ ] **Step 6: Register route in API app**

Modify `apps/api/src/app.ts`:

```ts
import { registerMcpRoute } from './routes/mcp-route.js';
```

After `registerAuthRoute`, add:

```ts
await registerMcpRoute(app, config, {
  authService: serviceBundle.authService,
  registryRepository: serviceBundle.registryRepository,
});
```

- [ ] **Step 7: Run MCP route tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- mcp-route.test.ts
pnpm --filter @pine-connect/api typecheck
```

Expected: PASS.

- [ ] **Step 8: Run API lint**

Run:

```bash
pnpm --filter @pine-connect/api lint
```

Expected: PASS.

- [ ] **Step 9: Commit MCP route**

```bash
git add apps/api/package.json pnpm-lock.yaml apps/api/src/mcp/mcp-server-factory.ts apps/api/src/routes/mcp-route.ts apps/api/src/__tests__/mcp-route.test.ts apps/api/src/app.ts
git commit -m "feat: expose authenticated mcp endpoint"
```

---

### Task 8: Document Local MCP Testing

**Files:**

- Create: `docs/development/mcp-local-testing.md`
- Modify: `docs/development/local-runtime.md`

- [ ] **Step 1: Add local MCP testing guide**

Create `docs/development/mcp-local-testing.md`:

````md
# MCP Local Testing

## Purpose

Slice 4 exposes Pine Connect as a remote MCP server at `/mcp`.

The local authentication bridge accepts either:

- The `pine_connect_session` HTTP-only cookie set by local dev-auth.
- A bearer value containing the same signed Pine Connect session value for CLI and tunnel testing.

The bearer-session bridge is local development support. Production MCP OAuth access-token issuance is a separate slice.

## Start Local Runtime

```bash
cp .env.example .env
pnpm install
pnpm docker:up
set -a; . ./.env; set +a; pnpm db:migrate
set -a; . ./.env; set +a; pnpm db:seed:registry
set -a; . ./.env; set +a; pnpm dev:api
```
````

## Get A Local Session

For browser testing, open:

```text
http://localhost:3000/auth/pine-connect
```

Use `Continue as local test user`.

For CLI testing, call local dev-auth and capture the `pine_connect_session` cookie from the response:

```bash
curl -i \
  -X POST http://127.0.0.1:4000/auth/dev/continue \
  -H 'content-type: application/json' \
  -d '{"clientName":"local-mcp-test","clientType":"local_test","requestedScopes":["mcp:tools"]}'
```

Copy only the cookie value from the `set-cookie` header for local bearer testing.

## Call tools/list

```bash
SESSION_VALUE='paste-local-session-cookie-value'

curl -s http://127.0.0.1:4000/mcp \
  -H "authorization: Bearer ${SESSION_VALUE}" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | jq
```

Expected management tools:

```text
list_connectors
get_connector_details
get_connected_connectors
start_connector_connection
manage_connector_permissions
```

## Call list_connectors

```bash
curl -s http://127.0.0.1:4000/mcp \
  -H "authorization: Bearer ${SESSION_VALUE}" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"list_connectors","arguments":{}}}' | jq
```

Expected result: a `structuredContent.connectors` array containing active registry connectors for `PINE_ENV`.

## HTTPS Tunnel

Remote AI-client testing requires a public HTTPS URL. Set:

```dotenv
APP_BASE_URL=https://your-tunnel-host
API_PUBLIC_URL=https://your-tunnel-host
NEXT_PUBLIC_API_BASE_URL=https://your-tunnel-host
MCP_PUBLIC_URL=https://your-tunnel-host/mcp
```

Then restart the API and web app. Use the tunnel `/mcp` URL with the same local bearer-session bridge only for development validation.

````

- [ ] **Step 2: Link from local runtime docs**

Add to `docs/development/local-runtime.md` under "Public Tunnel Note":

```md
See [MCP Local Testing](mcp-local-testing.md) for authenticated `/mcp` curl checks and local HTTPS tunnel validation.
````

- [ ] **Step 3: Commit docs**

```bash
git add docs/development/mcp-local-testing.md docs/development/local-runtime.md
git commit -m "docs: add mcp local testing guide"
```

---

### Task 9: Final Verification And Tracker Update

**Files:**

- Modify: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md` if it tracks slice-level completion.

- [ ] **Step 1: Run full verification**

Run:

```bash
set -a; . ./.env.example; set +a; pnpm verify
set -a; . ./.env.example; set +a; pnpm build
```

Expected: both commands PASS.

- [ ] **Step 2: Run focused MCP contract verification**

Run:

```bash
pnpm --filter @pine-connect/mcp-gateway test
pnpm --filter @pine-connect/api test -- mcp-auth.test.ts mcp-route.test.ts registry-connector-catalog.test.ts
```

Expected: all focused tests PASS.

- [ ] **Step 3: Run compliance review checklist**

Record results in the final implementation notes:

```text
Spec compliance:
- /mcp endpoint exists using official MCP SDK.
- Authenticated tools/list returns management helper tools.
- Unauthenticated MCP requests are rejected.
- Double-underscore provider proxy wire-name rules exist.
- Provider proxy tools remain outside Slice 4.

Audit compliance:
- MCP auth denies and management helper calls are audit-eligible.
- This slice does not add audit event persistence because runtime MCP audit schema is not present yet.
- No auth credential is returned in responses or test snapshots.

Observability compliance:
- /mcp uses Fastify request IDs.
- Errors are logged through request.log with existing redaction.
- No new metrics backend is introduced in this slice.

Security/data masking:
- Authorization header and cookie paths remain covered by Fastify logger redaction.
- JSON-RPC errors do not echo raw credentials.
- Management tool responses contain registry metadata only.
```

- [ ] **Step 4: Update roadmap after verification passes**

In `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`, mark Slice 4 as completed only after Step 1 and Step 2 pass.

- [ ] **Step 5: Commit final tracker update**

```bash
git add docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md docs/product/2026-05-05-pine-connect-phase-tracker.md
git commit -m "docs: mark mcp gateway foundation complete"
```

- [ ] **Step 6: Prepare merge handoff**

Run:

```bash
git status --short
git log --oneline --max-count=8
```

Expected: clean working tree, recent Slice 4 commits visible.

---

## Execution Choice

Plan complete and saved to `docs/superpowers/plans/2026-05-06-slice-4-mcp-gateway-foundation.md`.

Execution options:

1. **Subagent-Driven (recommended)** - Dispatch a fresh subagent per task, review between tasks, fast iteration.
2. **Inline Execution** - Execute tasks in this session using executing-plans, batch execution with checkpoints.

Recommended choice: **1. Subagent-Driven**, because tasks are independent enough to split by package/API/docs while keeping review checkpoints clear.
