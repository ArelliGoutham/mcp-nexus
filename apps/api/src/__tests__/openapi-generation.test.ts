import { describe, expect, it } from 'vitest';

import { buildApiApp } from '../app.js';
import { createOpenApiAuthServiceFactory } from '../openapi/openapi-auth-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

interface OpenApiTestOperation {
  readonly operationId?: string;
  readonly summary?: string;
  readonly tags?: readonly string[];
}

interface OpenApiTestDocument {
  readonly openapi: string;
  readonly info: {
    readonly title: string;
  };
  readonly paths: Record<string, Record<string, OpenApiTestOperation>>;
}

describe('OpenAPI generation', () => {
  it('generates a secret-free OpenAPI document from registered Fastify routes', async () => {
    const config = createApiTestConfig();
    const app = await buildApiApp(config, {
      authServiceFactory: createOpenApiAuthServiceFactory(),
    });

    try {
      await app.ready();
      const document = app.swagger() as OpenApiTestDocument;

      expect(document.openapi).toBe('3.1.0');
      expect(document.info.title).toBe('Pine Connect API');
      expect(document.paths).toHaveProperty('/health');
      expect(document.paths['/health']?.get?.tags).toEqual(['Health']);
      expect(document.paths['/.well-known/oauth-protected-resource']?.get?.tags).toEqual([
        'OAuth',
      ]);
      expect(document.paths['/.well-known/oauth-authorization-server']?.get?.tags).toEqual([
        'OAuth',
      ]);
      expect(document.paths['/oauth/register']?.post?.tags).toEqual(['OAuth']);
      expect(document.paths['/oauth/authorize']?.get?.tags).toEqual(['OAuth']);
      expect(document.paths['/oauth/token']?.post?.tags).toEqual(['OAuth']);
      expect(document.paths['/oauth/jwks']?.get?.tags).toEqual(['OAuth']);
      expect(document.paths['/connectors/catalog']?.get?.tags).toEqual(['Connectors']);
      expect(document.paths['/connectors/{providerSlug}/{mcpServerSlug}']?.get?.tags).toEqual([
        'Connectors',
      ]);
      expect(document.paths['/connector-deep-links/consume']?.post?.tags).toEqual([
        'Connectors',
      ]);
      expect(
        document.paths['/connectors/{providerSlug}/{mcpServerSlug}/connection']?.get?.tags,
      ).toEqual(['Connectors']);
      expect(
        document.paths[
          '/connectors/{providerSlug}/{mcpServerSlug}/connection/local-complete'
        ]?.post?.tags,
      ).toEqual(['Connectors']);
      expect(
        document.paths['/connectors/{providerSlug}/{mcpServerSlug}/permissions']?.get?.tags,
      ).toEqual(['Connectors']);
      expect(
        document.paths['/connectors/{providerSlug}/{mcpServerSlug}/permissions/{toolId}']?.put
          ?.tags,
      ).toEqual(['Connectors']);
      expect(document.paths['/mcp']?.post?.tags).toEqual(['MCP']);
      expect(JSON.stringify(document)).not.toContain(config.session.secret);
      expect(JSON.stringify(document)).not.toContain(config.keycloak.clientSecret);
      expect(JSON.stringify(document)).not.toContain(config.database.url);
    } finally {
      await app.close();
    }
  });

  it('prepares every OpenAPI operation for Docusaurus generation', async () => {
    const config = createApiTestConfig();
    const app = await buildApiApp(config, {
      authServiceFactory: createOpenApiAuthServiceFactory(),
    });

    try {
      await app.ready();
      const document = app.swagger() as OpenApiTestDocument;
      const operationsMissingSummary = Object.entries(document.paths).flatMap(([path, pathItem]) =>
        Object.entries(pathItem)
          .filter(
            ([, operation]) =>
              operation.summary === undefined && operation.operationId === undefined,
          )
          .map(([method]) => `${method.toUpperCase()} ${path}`),
      );

      expect(operationsMissingSummary).toEqual([]);
    } finally {
      await app.close();
    }
  });
});
