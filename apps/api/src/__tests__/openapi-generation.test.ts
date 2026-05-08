import { describe, expect, it } from 'vitest';

import { buildApiApp } from '../app.js';
import { createOpenApiAuthServiceFactory } from '../openapi/openapi-auth-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

interface OpenApiTestDocument {
  readonly openapi: string;
  readonly info: {
    readonly title: string;
  };
  readonly paths: Record<string, unknown>;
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
      expect(JSON.stringify(document)).not.toContain(config.session.secret);
      expect(JSON.stringify(document)).not.toContain(config.keycloak.clientSecret);
      expect(JSON.stringify(document)).not.toContain(config.database.url);
    } finally {
      await app.close();
    }
  });
});
