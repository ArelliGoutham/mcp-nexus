# Slice 11A Documentation Portal And Generated OpenAPI Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. All implementer and reviewer agents must follow `docs/engineering/agent-development-process.md`.

**Goal:** Add a Docusaurus documentation portal and generate Pine Connect API reference documentation from Fastify route schemas.

**Architecture:** Add `apps/docs` as an independent Docusaurus app in the existing pnpm workspace. Add `@fastify/swagger` to `apps/api` in dynamic OpenAPI mode, register it before routes, attach route schemas to documented endpoints, generate a deterministic OpenAPI JSON artifact, and feed that artifact into the Docusaurus API reference.

**Tech Stack:** TypeScript, pnpm workspaces, Docusaurus `3.10.1`, `docusaurus-plugin-openapi-docs` `5.0.2`, `docusaurus-theme-openapi-docs` `5.0.2`, Fastify `5`, `@fastify/swagger` `9.7.0`, Vitest.

---

## Execution Setup

Work in an isolated worktree before implementing:

```bash
git worktree add .worktrees/slice-11a-docs-openapi-foundation -b slice-11a-docs-openapi-foundation
cd .worktrees/slice-11a-docs-openapi-foundation
pnpm install
```

Use one fresh subagent per implementation task where possible. Workers are not alone in the codebase: they must not revert edits made by other workers, and they must adapt to already-merged task changes.

## Files And Responsibilities

- `apps/docs/package.json`: Docusaurus app scripts and dependencies.
- `apps/docs/docusaurus.config.ts`: Docusaurus site configuration, docs sidebar, OpenAPI plugin, and theme wiring.
- `apps/docs/sidebars.ts`: Documentation navigation.
- `apps/docs/src/css/custom.css`: Minimal Pine Connect docs styling.
- `apps/docs/docs/**`: Product, architecture, developer, operations, validation, and API guide pages.
- `apps/docs/static/openapi/.gitkeep`: Keeps the OpenAPI artifact directory present before generation.
- `apps/api/package.json`: Adds OpenAPI generation dependency and script.
- `apps/api/src/openapi/openapi-plugin.ts`: Registers Fastify Swagger/OpenAPI with Pine Connect metadata.
- `apps/api/src/openapi/openapi-auth-service-factory.ts`: Provides no-op route dependencies for OpenAPI generation without connecting to PostgreSQL, Redis, or Keycloak.
- `apps/api/src/openapi/generate-openapi.ts`: Builds the API app, reads `app.swagger()`, and writes `apps/docs/static/openapi/pine-connect-api.json`.
- `apps/api/src/openapi/http-schemas.ts`: Shared Fastify JSON schemas for documented HTTP routes.
- `apps/api/src/__tests__/openapi-generation.test.ts`: Verifies OpenAPI generation, route coverage, and secret-free artifacts.
- Existing route files under `apps/api/src/routes`, `apps/api/src/oauth`, and `apps/api/src/connections`: Attach route schemas without changing runtime behavior.
- Root `package.json`: Adds `dev:docs`, `build:docs`, and `docs:openapi` scripts.
- `docs/development/local-runtime.md`: Adds Docusaurus/OpenAPI local commands.
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`: Marks Slice 11A complete only after verification passes.

## Task 1: Scaffold The Docusaurus Docs App

**Files:**
- Create: `apps/docs/package.json`
- Create: `apps/docs/docusaurus.config.ts`
- Create: `apps/docs/sidebars.ts`
- Create: `apps/docs/src/css/custom.css`
- Create: `apps/docs/docs/intro.md`
- Create: `apps/docs/docs/architecture/overview.md`
- Create: `apps/docs/docs/developer-guide/local-setup.md`
- Create: `apps/docs/docs/api-reference/overview.md`
- Create: `apps/docs/docs/operations/overview.md`
- Create: `apps/docs/docs/validation/overview.md`
- Create: `apps/docs/static/openapi/.gitkeep`
- Modify: `package.json`

- [ ] **Step 1: Run the missing docs build to confirm the app does not exist**

```bash
pnpm --filter @pine-connect/docs build
```

Expected: FAIL with a workspace filter or package-not-found error for `@pine-connect/docs`.

- [ ] **Step 2: Create `apps/docs/package.json`**

```json
{
  "name": "@pine-connect/docs",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "docusaurus start --host 0.0.0.0 --port 3002",
    "build": "pnpm --filter @pine-connect/api openapi:generate && docusaurus gen-api-docs all && docusaurus build",
    "serve": "docusaurus serve --host 0.0.0.0 --port 3002",
    "clear": "docusaurus clear",
    "openapi:docs": "docusaurus gen-api-docs all",
    "typecheck": "tsc -p tsconfig.json --noEmit"
  },
  "dependencies": {
    "@docusaurus/core": "3.10.1",
    "@docusaurus/preset-classic": "3.10.1",
    "@docusaurus/theme-common": "3.10.1",
    "@mdx-js/react": "^3.0.0",
    "docusaurus-plugin-openapi-docs": "5.0.2",
    "docusaurus-plugin-sass": "^0.2.3",
    "docusaurus-theme-openapi-docs": "5.0.2",
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@docusaurus/types": "3.10.1",
    "@types/react": "^19.0.0",
    "typescript": "^5.9.3"
  }
}
```

- [ ] **Step 3: Create `apps/docs/docusaurus.config.ts`**

```ts
import type { Config } from '@docusaurus/types';
import type { Preset } from '@docusaurus/types';

const config: Config = {
  title: 'Pine Connect',
  tagline: 'Secure MCP gateway and registry documentation',
  favicon: 'img/favicon.ico',
  url: 'https://docs.pine-connect.local',
  baseUrl: '/',
  organizationName: 'pine-connect',
  projectName: 'pine-connect',
  onBrokenLinks: 'throw',
  onBrokenMarkdownLinks: 'warn',
  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },
  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          routeBasePath: '/',
          editUrl: undefined,
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],
  plugins: [
    [
      'docusaurus-plugin-openapi-docs',
      {
        id: 'api',
        docsPluginId: 'classic',
        config: {
          pineConnectApi: {
            specPath: 'static/openapi/pine-connect-api.json',
            outputDir: 'docs/api-reference/generated',
            sidebarOptions: {
              groupPathsBy: 'tag',
            },
          },
        },
      },
    ],
  ],
  themes: ['docusaurus-theme-openapi-docs'],
  themeConfig: {
    navbar: {
      title: 'Pine Connect',
      items: [
        { type: 'docSidebar', sidebarId: 'mainSidebar', position: 'left', label: 'Docs' },
        { to: '/api-reference/overview', label: 'API', position: 'left' },
        { to: '/validation/overview', label: 'Validation', position: 'left' },
      ],
    },
    footer: {
      style: 'dark',
      copyright: `Copyright © ${new Date().getFullYear()} Pine Connect.`,
    },
  },
};

export default config;
```

- [ ] **Step 4: Create `apps/docs/sidebars.ts`**

```ts
import type { SidebarsConfig } from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  mainSidebar: [
    'intro',
    {
      type: 'category',
      label: 'Architecture',
      items: ['architecture/overview'],
    },
    {
      type: 'category',
      label: 'Developer Guide',
      items: ['developer-guide/local-setup'],
    },
    {
      type: 'category',
      label: 'API Reference',
      items: ['api-reference/overview'],
    },
    {
      type: 'category',
      label: 'Operations',
      items: ['operations/overview'],
    },
    {
      type: 'category',
      label: 'Validation',
      items: ['validation/overview'],
    },
  ],
};

export default sidebars;
```

- [ ] **Step 5: Create minimal docs pages**

`apps/docs/docs/intro.md`:

```md
---
title: Pine Connect
---

Pine Connect is a secure MCP gateway and registry. A user connects Pine Connect once from an AI client, then Pine Connect exposes approved tools from registered external MCP servers through policy, permission, audit, masking, and routing controls.

Phase 1 is focused on the controlled secure gateway MVP.
```

`apps/docs/docs/architecture/overview.md`:

```md
---
title: Architecture Overview
---

Pine Connect is implemented as a modular monolith. The API owns MCP gateway behavior, OAuth flows, connector management APIs, routing policy, audit writes, and generated OpenAPI documentation. The web app owns the user connector portal. The docs app owns human-readable service documentation and generated API reference pages.
```

`apps/docs/docs/developer-guide/local-setup.md`:

```md
---
title: Local Setup
---

Use the repository local runtime docs for the canonical setup sequence:

- `docs/development/local-runtime.md`
- `docs/development/auth-local-testing.md`
- `docs/development/mcp-local-testing.md`

The Docusaurus app runs on port `3002`.
```

`apps/docs/docs/api-reference/overview.md`:

````md
---
title: API Reference
---

Pine Connect API reference pages are generated from Fastify route schemas through OpenAPI.

The generated OpenAPI artifact is published at:

```text
/openapi/pine-connect-api.json
```

MCP tool contracts are exposed by MCP tool metadata. The `/mcp` HTTP endpoint is documented here as the JSON-RPC transport boundary.
````

`apps/docs/docs/operations/overview.md`:

```md
---
title: Operations Overview
---

Operations documentation covers environment separation, migrations, logging, audit, data masking, and production readiness. Sensitive values must not be copied into docs, screenshots, tickets, or generated examples.
```

`apps/docs/docs/validation/overview.md`:

```md
---
title: Validation Overview
---

Slice 11B uses these docs and the generated OpenAPI contract as the runbook for local no-auth MCP validation, Swiggy validation, UAT readiness, and production readiness.
```

- [ ] **Step 6: Create minimal CSS and OpenAPI static directory marker**

`apps/docs/src/css/custom.css`:

```css
:root {
  --ifm-color-primary: #172133;
  --ifm-color-primary-dark: #111827;
  --ifm-color-primary-darker: #0f172a;
  --ifm-color-primary-light: #243149;
  --ifm-font-family-base: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

.navbar__title {
  font-weight: 700;
}
```

Create `apps/docs/static/openapi/.gitkeep` as an empty file.

- [ ] **Step 7: Add root docs scripts**

Modify the root `package.json` scripts:

```json
{
  "dev:docs": "pnpm --filter @pine-connect/docs dev",
  "build:docs": "pnpm --filter @pine-connect/docs build",
  "docs:openapi": "pnpm --filter @pine-connect/api openapi:generate && pnpm --filter @pine-connect/docs openapi:docs"
}
```

Keep all existing scripts unchanged.

- [ ] **Step 8: Run install and build check**

```bash
pnpm install
pnpm --filter @pine-connect/docs typecheck
pnpm --filter @pine-connect/docs build
```

Expected before Task 2: docs typecheck passes; docs build may fail because `@pine-connect/api openapi:generate` is not implemented yet. Commit only after Task 2 adds the generator or temporarily run `pnpm --filter @pine-connect/docs typecheck`.

## Task 2: Add Fastify OpenAPI Registration And Generator

**Files:**
- Modify: `apps/api/package.json`
- Create: `apps/api/src/openapi/openapi-plugin.ts`
- Create: `apps/api/src/openapi/openapi-auth-service-factory.ts`
- Create: `apps/api/src/openapi/generate-openapi.ts`
- Create: `apps/api/src/__tests__/openapi-generation.test.ts`
- Modify: `apps/api/src/app.ts`

- [ ] **Step 1: Write the failing OpenAPI generation test**

Create `apps/api/src/__tests__/openapi-generation.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildApiApp } from '../app.js';
import { createOpenApiAuthServiceFactory } from '../openapi/openapi-auth-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

describe('OpenAPI generation', () => {
  it('generates a secret-free OpenAPI document from registered Fastify routes', async () => {
    const config = createApiTestConfig();
    const app = await buildApiApp(config, {
      authServiceFactory: createOpenApiAuthServiceFactory(),
    });

    await app.ready();
    const document = app.swagger();

    expect(document.openapi).toBe('3.1.0');
    expect(document.info.title).toBe('Pine Connect API');
    expect(document.paths).toHaveProperty('/health');
    expect(JSON.stringify(document)).not.toContain(config.session.secret);
    expect(JSON.stringify(document)).not.toContain(config.keycloak.clientSecret);
    expect(JSON.stringify(document)).not.toContain(config.database.url);

    await app.close();
  });
});
```

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/openapi-generation.test.ts
```

Expected: FAIL because `openapi-auth-service-factory.js` does not exist or `app.swagger` is not registered.

- [ ] **Step 2: Add the API dependency and script**

Modify `apps/api/package.json`:

```json
{
  "scripts": {
    "openapi:generate": "tsx src/openapi/generate-openapi.ts"
  },
  "dependencies": {
    "@fastify/swagger": "9.7.0"
  }
}
```

Keep existing scripts and dependencies.

- [ ] **Step 3: Create `apps/api/src/openapi/openapi-plugin.ts`**

```ts
import swagger from '@fastify/swagger';
import type { FastifyInstance } from 'fastify';
import type { PineConfig } from '@pine-connect/config';

/**
 * Registers OpenAPI generation before route registration.
 *
 * @param app - Fastify app that will receive route schemas.
 * @param config - Runtime configuration used to describe public servers.
 */
export async function registerOpenApi(app: FastifyInstance, config: PineConfig): Promise<void> {
  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Pine Connect API',
        version: '0.0.0',
        description:
          'HTTP and MCP transport boundary documentation for the Pine Connect secure MCP gateway.',
      },
      servers: [
        {
          url: config.urls.apiPublicUrl,
          description: `${config.environment} API base URL`,
        },
      ],
      tags: [
        { name: 'Health', description: 'Operational health endpoints.' },
        { name: 'Auth', description: 'Pine Connect user authentication endpoints.' },
        { name: 'OAuth', description: 'Remote MCP OAuth endpoints.' },
        { name: 'Connectors', description: 'End-user connector management endpoints.' },
        { name: 'MCP', description: 'MCP JSON-RPC HTTP transport endpoint.' },
      ],
      components: {
        securitySchemes: {
          PineConnectSession: {
            type: 'apiKey',
            in: 'cookie',
            name: config.session.cookieName,
            description: 'HTTP-only Pine Connect browser session cookie.',
          },
          PineConnectMcpBearer: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'Pine Connect MCP OAuth access token.',
          },
        },
      },
    },
  });
}
```

- [ ] **Step 4: Create `apps/api/src/openapi/openapi-auth-service-factory.ts`**

```ts
import type { ApiAuthServiceFactory } from '../auth/auth-service-factory.js';

const unsupported = async (): Promise<never> => {
  throw new Error('OpenAPI generation auth service must not execute route handlers.');
};

/**
 * Creates no-op auth dependencies for OpenAPI generation.
 *
 * @returns An auth service factory that satisfies app construction without opening infrastructure clients.
 */
export function createOpenApiAuthServiceFactory(): ApiAuthServiceFactory {
  return () => ({
    authService: {
      continueAsLocalUser: unsupported,
      continueWithIdentity: unsupported,
      resolveSession: unsupported,
      logout: unsupported,
    },
  });
}
```

- [ ] **Step 5: Register OpenAPI before all routes**

Modify `apps/api/src/app.ts`:

```ts
import { registerOpenApi } from './openapi/openapi-plugin.js';
```

Then call it before `registerHealthRoute`:

```ts
  await app.register(formbody);
  await registerOpenApi(app, config);
  await registerHealthRoute(app, config);
```

- [ ] **Step 6: Create `apps/api/src/openapi/generate-openapi.ts`**

```ts
import { loadConfigFromEnv } from '@pine-connect/config';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApiApp } from '../app.js';
import { createOpenApiAuthServiceFactory } from './openapi-auth-service-factory.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outputPath = resolve(
  __dirname,
  '../../../../apps/docs/static/openapi/pine-connect-api.json',
);

const config = loadConfigFromEnv(process.env);
const app = await buildApiApp(config, {
  authServiceFactory: createOpenApiAuthServiceFactory(),
});

await app.ready();
const document = app.swagger();
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(`${outputPath}.tmp`, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
await app.close();
```

- [ ] **Step 7: Run focused tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/openapi-generation.test.ts
```

Expected: PASS after at least `/health` has route metadata. If it still fails because no paths are emitted, continue to Task 3 before committing.

## Task 3: Add Shared HTTP Schemas And Health/OAuth Route Documentation

**Files:**
- Create: `apps/api/src/openapi/http-schemas.ts`
- Modify: `apps/api/src/routes/health-route.ts`
- Modify: `apps/api/src/oauth/mcp-oauth-route.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`

- [ ] **Step 1: Extend the OpenAPI test for Health and OAuth paths**

Add assertions to `openapi-generation.test.ts`:

```ts
expect(document.paths['/health']?.get?.tags).toEqual(['Health']);
expect(document.paths['/.well-known/oauth-protected-resource']?.get?.tags).toEqual(['OAuth']);
expect(document.paths['/.well-known/oauth-authorization-server']?.get?.tags).toEqual(['OAuth']);
expect(document.paths['/oauth/register']?.post?.tags).toEqual(['OAuth']);
expect(document.paths['/oauth/authorize']?.get?.tags).toEqual(['OAuth']);
expect(document.paths['/oauth/token']?.post?.tags).toEqual(['OAuth']);
expect(document.paths['/oauth/jwks']?.get?.tags).toEqual(['OAuth']);
```

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/openapi-generation.test.ts
```

Expected: FAIL until schemas are attached.

- [ ] **Step 2: Create `apps/api/src/openapi/http-schemas.ts`**

```ts
export const errorResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['error', 'message'],
  properties: {
    error: { type: 'string' },
    message: { type: 'string' },
  },
} as const;

export const healthResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'service', 'environment'],
  properties: {
    status: { type: 'string', const: 'ok' },
    service: { type: 'string', const: 'pine-connect-api' },
    environment: { type: 'string', enum: ['local', 'dev', 'uat', 'prod'] },
  },
} as const;

export const oauthScopeSchema = {
  type: 'string',
  example: 'mcp:tools.read mcp:tools.call',
} as const;

export const clientRegistrationRequestJsonSchema = {
  type: 'object',
  additionalProperties: true,
  required: ['client_name', 'redirect_uris'],
  properties: {
    client_name: { type: 'string', minLength: 1, maxLength: 200 },
    redirect_uris: {
      type: 'array',
      minItems: 1,
      items: { type: 'string', format: 'uri' },
    },
    scope: oauthScopeSchema,
  },
} as const;

export const clientRegistrationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'client_id',
    'client_name',
    'redirect_uris',
    'grant_types',
    'response_types',
    'token_endpoint_auth_method',
    'scope',
    'client_id_issued_at',
  ],
  properties: {
    client_id: { type: 'string' },
    client_name: { type: 'string' },
    redirect_uris: { type: 'array', items: { type: 'string' } },
    grant_types: { type: 'array', items: { type: 'string' } },
    response_types: { type: 'array', items: { type: 'string' } },
    token_endpoint_auth_method: { type: 'string', const: 'none' },
    scope: oauthScopeSchema,
    client_id_issued_at: { type: 'integer' },
  },
} as const;

export const authorizationQueryJsonSchema = {
  type: 'object',
  additionalProperties: true,
  required: [
    'response_type',
    'client_id',
    'redirect_uri',
    'code_challenge',
    'code_challenge_method',
    'resource',
    'scope',
  ],
  properties: {
    response_type: { type: 'string', const: 'code' },
    client_id: { type: 'string' },
    redirect_uri: { type: 'string', format: 'uri' },
    code_challenge: { type: 'string' },
    code_challenge_method: { type: 'string', const: 'S256' },
    resource: { type: 'string', format: 'uri' },
    scope: oauthScopeSchema,
    state: { type: 'string' },
  },
} as const;

export const tokenRequestJsonSchema = {
  type: 'object',
  additionalProperties: true,
  required: ['grant_type', 'code', 'client_id', 'redirect_uri', 'code_verifier', 'resource'],
  properties: {
    grant_type: { type: 'string', const: 'authorization_code' },
    code: { type: 'string', description: 'Authorization code. Do not log or share.' },
    client_id: { type: 'string' },
    redirect_uri: { type: 'string', format: 'uri' },
    code_verifier: { type: 'string', description: 'PKCE verifier. Do not log or share.' },
    resource: { type: 'string', format: 'uri' },
  },
} as const;

export const tokenResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['access_token', 'token_type', 'expires_in', 'scope'],
  properties: {
    access_token: { type: 'string', description: 'Bearer token. Never copy into logs or docs.' },
    token_type: { type: 'string', const: 'Bearer' },
    expires_in: { type: 'integer' },
    scope: oauthScopeSchema,
  },
} as const;
```

- [ ] **Step 3: Attach schema to `GET /health`**

Modify `apps/api/src/routes/health-route.ts`:

```ts
import { healthResponseSchema } from '../openapi/http-schemas.js';
```

Register route with schema:

```ts
  app.get<{ Reply: HealthResponse }>(
    '/health',
    {
      schema: {
        tags: ['Health'],
        summary: 'Read API health',
        response: {
          200: healthResponseSchema,
        },
      },
    },
    () => ({
      status: 'ok',
      service: 'pine-connect-api',
      environment: config.environment,
    }),
  );
```

- [ ] **Step 4: Attach schema to OAuth routes**

Modify `apps/api/src/oauth/mcp-oauth-route.ts` to import the schemas:

```ts
import {
  authorizationQueryJsonSchema,
  clientRegistrationRequestJsonSchema,
  clientRegistrationResponseJsonSchema,
  errorResponseSchema,
  tokenRequestJsonSchema,
  tokenResponseJsonSchema,
} from '../openapi/http-schemas.js';
```

Use route options with `attachValidation: true` where request schemas are present so existing Zod/custom error handling remains in control:

```ts
  app.get('/.well-known/oauth-protected-resource', {
    schema: {
      tags: ['OAuth'],
      summary: 'Read MCP OAuth protected resource metadata',
    },
  }, () => ({ /* existing body */ }));

  app.get('/.well-known/oauth-authorization-server', {
    schema: {
      tags: ['OAuth'],
      summary: 'Read MCP OAuth authorization server metadata',
    },
  }, () => ({ /* existing body */ }));

  app.get('/oauth/jwks', {
    schema: {
      tags: ['OAuth'],
      summary: 'Read Pine Connect OAuth JWKS',
    },
  }, () => ({ keys: [] }));

  app.post('/oauth/register', {
    attachValidation: true,
    schema: {
      tags: ['OAuth'],
      summary: 'Register a public MCP OAuth client',
      body: clientRegistrationRequestJsonSchema,
      response: {
        201: clientRegistrationResponseJsonSchema,
        400: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    // existing handler body
  });

  app.get('/oauth/authorize', {
    attachValidation: true,
    schema: {
      tags: ['OAuth'],
      summary: 'Authorize MCP client access to Pine Connect',
      querystring: authorizationQueryJsonSchema,
      response: {
        400: errorResponseSchema,
        503: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    // existing handler body
  });

  app.post('/oauth/token', {
    attachValidation: true,
    schema: {
      tags: ['OAuth'],
      summary: 'Exchange MCP OAuth authorization code for access token',
      body: tokenRequestJsonSchema,
      response: {
        200: tokenResponseJsonSchema,
        400: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    // existing handler body
  });
```

Keep the existing handler logic unchanged.

- [ ] **Step 5: Run focused API tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/openapi-generation.test.ts src/__tests__/health-route.test.ts src/__tests__/mcp-oauth-route.test.ts
```

Expected: PASS. If a route behavior test changes because Fastify validation returned early, add `attachValidation: true` to that route and keep the existing Zod/custom response.

## Task 4: Add Connector And MCP Endpoint OpenAPI Coverage

**Files:**
- Modify: `apps/api/src/openapi/http-schemas.ts`
- Modify: `apps/api/src/routes/connector-route.ts`
- Modify: `apps/api/src/routes/connector-deep-link-route.ts`
- Modify: `apps/api/src/connections/connector-connection-route.ts`
- Modify: `apps/api/src/connections/connector-permission-route.ts`
- Modify: `apps/api/src/routes/mcp-route.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`

- [ ] **Step 1: Extend the OpenAPI test for connector and MCP paths**

Add assertions:

```ts
expect(document.paths['/connectors/catalog']?.get?.tags).toEqual(['Connectors']);
expect(document.paths['/connectors/{providerSlug}/{mcpServerSlug}']?.get?.tags).toEqual([
  'Connectors',
]);
expect(document.paths['/connector-deep-links/consume']?.post?.tags).toEqual(['Connectors']);
expect(
  document.paths['/connectors/{providerSlug}/{mcpServerSlug}/connection']?.get?.tags,
).toEqual(['Connectors']);
expect(
  document.paths['/connectors/{providerSlug}/{mcpServerSlug}/connection/local-complete']?.post
    ?.tags,
).toEqual(['Connectors']);
expect(
  document.paths['/connectors/{providerSlug}/{mcpServerSlug}/permissions']?.get?.tags,
).toEqual(['Connectors']);
expect(
  document.paths['/connectors/{providerSlug}/{mcpServerSlug}/permissions/{toolId}']?.put?.tags,
).toEqual(['Connectors']);
expect(document.paths['/mcp']?.post?.tags).toEqual(['MCP']);
```

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/openapi-generation.test.ts
```

Expected: FAIL until schemas are attached.

- [ ] **Step 2: Add shared connector schemas**

Append to `apps/api/src/openapi/http-schemas.ts`:

```ts
export const connectorParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerSlug', 'mcpServerSlug'],
  properties: {
    providerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 80 },
  },
} as const;

export const toolParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerSlug', 'mcpServerSlug', 'toolId'],
  properties: {
    providerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    toolId: { type: 'string', format: 'uuid' },
  },
} as const;

export const setPermissionBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['permission'],
  properties: {
    permission: { type: 'string', enum: ['allow', 'deny'] },
  },
} as const;

export const mcpJsonRpcRequestSchema = {
  type: 'object',
  additionalProperties: true,
  required: ['jsonrpc', 'id', 'method'],
  properties: {
    jsonrpc: { type: 'string', const: '2.0' },
    id: { oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'null' }] },
    method: { type: 'string' },
    params: { type: 'object', additionalProperties: true },
  },
} as const;
```

- [ ] **Step 3: Attach connector catalog/detail route schemas**

In `apps/api/src/routes/connector-route.ts`, import:

```ts
import { connectorParamsJsonSchema, errorResponseSchema } from '../openapi/http-schemas.js';
```

Attach schemas:

```ts
  app.get('/connectors/catalog', {
    schema: {
      tags: ['Connectors'],
      summary: 'List connector catalog for the authenticated end user',
      security: [{ PineConnectSession: [] }],
      response: {
        401: errorResponseSchema,
        403: errorResponseSchema,
        503: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    // existing handler body
  });

  app.get('/connectors/:providerSlug/:mcpServerSlug', {
    attachValidation: true,
    schema: {
      tags: ['Connectors'],
      summary: 'Read connector details and tools',
      security: [{ PineConnectSession: [] }],
      params: connectorParamsJsonSchema,
      response: {
        401: errorResponseSchema,
        403: errorResponseSchema,
        404: errorResponseSchema,
        503: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    // existing handler body
  });
```

- [ ] **Step 4: Attach deep-link, connection, and permission route schemas**

Use the same pattern:

```ts
{
  attachValidation: true,
  schema: {
    tags: ['Connectors'],
    summary: 'Short human-readable operation summary',
    security: [{ PineConnectSession: [] }],
    params: connectorParamsJsonSchema,
    body: setPermissionBodyJsonSchema,
    response: {
      400: errorResponseSchema,
      401: errorResponseSchema,
      403: errorResponseSchema,
      404: errorResponseSchema,
      410: errorResponseSchema,
      503: errorResponseSchema,
    },
  },
}
```

Use `toolParamsJsonSchema` for `permissions/:toolId`. Do not replace existing Zod parsing or service error mapping.

- [ ] **Step 5: Attach MCP route schema**

In `apps/api/src/routes/mcp-route.ts`, import:

```ts
import { errorResponseSchema, mcpJsonRpcRequestSchema } from '../openapi/http-schemas.js';
```

Attach schema to `/mcp`:

```ts
  app.post('/mcp', {
    attachValidation: true,
    schema: {
      tags: ['MCP'],
      summary: 'Handle MCP JSON-RPC over HTTP',
      description:
        'Accepts MCP JSON-RPC requests. Tool contracts are exposed through MCP tools/list metadata.',
      security: [{ PineConnectMcpBearer: [] }],
      body: mcpJsonRpcRequestSchema,
      response: {
        401: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    // existing handler body
  });
```

- [ ] **Step 6: Run affected route tests**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/openapi-generation.test.ts src/__tests__/connector-route.test.ts src/__tests__/connector-deep-link-route.test.ts src/__tests__/connector-connection-route.test.ts src/__tests__/connector-permission-route.test.ts src/__tests__/mcp-route.test.ts
```

Expected: PASS.

## Task 5: Generate API Reference Pages In Docusaurus

**Files:**
- Modify: `apps/docs/docusaurus.config.ts`
- Create: `apps/docs/docs/api-reference/mcp-endpoint.md`
- Modify: `apps/docs/docs/api-reference/overview.md`
- Modify: `apps/docs/sidebars.ts`
- Generate: `apps/docs/static/openapi/pine-connect-api.json`
- Generate: `apps/docs/docs/api-reference/generated/**`

- [ ] **Step 1: Generate the OpenAPI artifact**

```bash
set -a; . ./.env; set +a; pnpm --filter @pine-connect/api openapi:generate
```

Expected: `apps/docs/static/openapi/pine-connect-api.json` exists and contains `openapi`, `info`, `paths`, and `components`.

- [ ] **Step 2: Generate Docusaurus API docs from OpenAPI**

```bash
pnpm --filter @pine-connect/docs openapi:docs
```

Expected: `apps/docs/docs/api-reference/generated` exists and contains generated API docs grouped by route tags.

- [ ] **Step 3: Add MCP endpoint notes**

Create `apps/docs/docs/api-reference/mcp-endpoint.md`:

```md
---
title: MCP Endpoint Notes
---

`POST /mcp` is the remote MCP HTTP transport endpoint. It accepts MCP JSON-RPC requests and requires a Pine Connect MCP bearer token issued by the Pine Connect OAuth flow.

The OpenAPI page documents the HTTP boundary. Runtime MCP tools and input schemas are discovered through MCP `tools/list` and are policy-filtered per authenticated user.

Never copy MCP access tokens, session cookies, auth codes, deep-link sessions, or provider tokens into docs, tickets, screenshots, or logs.
```

- [ ] **Step 4: Link generated docs from the sidebar**

Modify `apps/docs/sidebars.ts` so API reference includes:

```ts
{
  type: 'category',
  label: 'API Reference',
  items: [
    'api-reference/overview',
    'api-reference/mcp-endpoint',
    {
      type: 'autogenerated',
      dirName: 'api-reference/generated',
    },
  ],
}
```

- [ ] **Step 5: Build the docs site**

```bash
pnpm --filter @pine-connect/docs build
```

Expected: PASS and Docusaurus reports a production build under `apps/docs/build`.

## Task 6: Add Documentation Runbooks And Local Runtime References

**Files:**
- Create: `apps/docs/docs/developer-guide/openapi-docs.md`
- Create: `apps/docs/docs/validation/slice-11b-runbook.md`
- Modify: `apps/docs/sidebars.ts`
- Modify: `docs/development/local-runtime.md`

- [ ] **Step 1: Create OpenAPI docs runbook**

`apps/docs/docs/developer-guide/openapi-docs.md`:

````md
---
title: OpenAPI Documentation
---

Pine Connect generates OpenAPI from Fastify route schemas.

```bash
set -a; . ./.env; set +a; pnpm docs:openapi
pnpm build:docs
```

Route schemas live with the API route modules and shared schema helpers under `apps/api/src/openapi`. Add or update route schemas whenever an endpoint request, response, status code, security model, or local-only behavior changes.

Generated examples must not contain real tokens, auth codes, cookies, callback state, deep-link session values, ciphertext, database URLs, Redis URLs, Keycloak client secrets, provider client secrets, or Swiggy credentials.
````

- [ ] **Step 2: Create Slice 11B validation runbook shell**

`apps/docs/docs/validation/slice-11b-runbook.md`:

```md
---
title: Slice 11B Validation Runbook
---

Slice 11B validates Pine Connect end to end after the documentation portal and OpenAPI foundation are in place.

Validation scope:

- Local no-auth MCP can be registered and called in local/dev.
- Local no-auth MCP is blocked in prod configuration.
- Live Swiggy MCP can be configured for the target environment.
- A user can connect Swiggy auth where credentials and callback allow-lists are available.
- A user can grant Swiggy tool permissions.
- An approved Swiggy tool call can route through Pine Connect.
- An unapproved Swiggy tool call is blocked before the downstream provider.
- Audit events and logs remain masked.

Do not record real Swiggy credentials or tokens in this document.
```

- [ ] **Step 3: Update the sidebar**

Add `developer-guide/openapi-docs` under Developer Guide and `validation/slice-11b-runbook` under Validation.

- [ ] **Step 4: Update local runtime docs**

Add to `docs/development/local-runtime.md`:

````md
## Documentation Portal

The documentation portal runs as a separate Docusaurus app:

```bash
set -a; . ./.env; set +a; pnpm docs:openapi
pnpm dev:docs
```

Local docs URL:

```text
http://localhost:3002
```

The generated OpenAPI artifact is written to:

```text
apps/docs/static/openapi/pine-connect-api.json
```
````

- [ ] **Step 5: Build docs again**

```bash
pnpm build:docs
```

Expected: PASS.

## Task 7: Compliance, Review, And Final Verification

**Files:**
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Review: all files changed by Slice 11A

- [ ] **Step 1: Run full focused verification**

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/openapi-generation.test.ts
pnpm --filter @pine-connect/api test -- src/__tests__/health-route.test.ts src/__tests__/mcp-oauth-route.test.ts src/__tests__/connector-route.test.ts src/__tests__/connector-deep-link-route.test.ts src/__tests__/connector-connection-route.test.ts src/__tests__/connector-permission-route.test.ts src/__tests__/mcp-route.test.ts
pnpm docs:openapi
pnpm build:docs
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/docs typecheck
pnpm --filter @pine-connect/api lint
```

Expected: all commands pass.

- [ ] **Step 2: Run sensitive-value scan on generated docs artifacts**

```bash
rg -n "local-secret|pinedev|postgres://|redis://|access_token.*eyJ|refresh_token|client_secret|deep-link|session=" apps/docs/static/openapi apps/docs/docs/api-reference/generated
```

Expected: no matches for real secrets or token-shaped values. Descriptive phrases such as `access_token` in schema property names are acceptable only when no real value is present.

- [ ] **Step 3: Audit and observability compliance check**

Record in the implementation summary:

```text
Audit eligibility: Slice 11A changes documentation generation and route schemas. It does not add new runtime decisions or new business events. Existing route audit behavior remains unchanged.

Observability eligibility: Slice 11A adds docs/OpenAPI generation. It does not add new runtime service paths requiring metrics or traces. Existing request logging and masking remain unchanged.
```

If any implementation change adds a new runtime route, runtime decision, or operational failure mode, add tests and audit/observability handling before completing the slice.

- [ ] **Step 4: Spec compliance review**

Check against `docs/superpowers/specs/2026-05-08-slice-11-docs-openapi-and-validation-design.md`:

```text
Slice 11A Docusaurus app exists.
Route schemas generate OpenAPI dynamically.
OpenAPI artifact is deterministic.
Docusaurus API reference uses generated OAS.
Docs include product, architecture, developer, operations, validation, and API sections.
Sensitive values are excluded.
Slice 11B remains validation-only follow-up work.
```

- [ ] **Step 5: Code quality review**

Review:

```bash
git diff -- apps/api/src/openapi apps/api/src/routes apps/api/src/oauth apps/api/src/connections apps/docs package.json apps/api/package.json docs/development/local-runtime.md
```

Confirm:

```text
OpenAPI helpers are isolated under apps/api/src/openapi.
Route behavior remains unchanged.
Schemas use attachValidation where handlers keep custom Zod responses.
Docusaurus config is small and focused.
Generated files are deterministic.
No unrelated refactors are included.
```

- [ ] **Step 6: Update tracker**

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, mark only:

```md
- [x] Complete Slice 11A documentation portal and generated OpenAPI foundation.
```

Keep Slice 11B validation items unchecked.

- [ ] **Step 7: Final verification before completion**

Run:

```bash
pnpm verify
pnpm build:docs
git status --short
```

Expected:

```text
pnpm verify exits 0
pnpm build:docs exits 0
git status shows only intended Slice 11A files before commit, then clean after commit
```

- [ ] **Step 8: Commit Slice 11A**

```bash
git add apps/docs apps/api package.json docs/development/local-runtime.md docs/product/2026-05-05-pine-connect-phase-tracker.md
git commit -m "feat: add docs portal and generated openapi"
```

## Self-Review

Spec coverage:

- Docusaurus documentation portal: Task 1 and Task 6.
- Generated OpenAPI from Fastify route schemas: Task 2, Task 3, Task 4, and Task 5.
- API reference in Docusaurus: Task 5.
- Security and sensitive-value constraints: Task 7.
- Audit and observability eligibility check: Task 7.
- Slice 11B kept separate: Task 6 and Task 7.

Banned-term scan:

- No incomplete-marker terms or open-ended implementation gaps are intended in this plan.
- Generated API reference files are created by `docusaurus gen-api-docs all`; the exact filenames are tool output and are verified by build and sidebar generation.

Type consistency:

- OpenAPI helper names are introduced in `apps/api/src/openapi/http-schemas.ts` before route tasks import them.
- `createOpenApiAuthServiceFactory` returns the existing `ApiAuthServiceFactory` type.
- Docusaurus scripts call package scripts defined in the same plan.
