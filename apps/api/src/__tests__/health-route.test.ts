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
      headers: {
        authorization: 'Bearer raw-token',
        'x-request-id': 'request-id-from-client',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      service: 'pine-connect-api',
      environment: 'local',
    });
    expect(response.body).not.toContain('local-secret');
    expect(response.body).not.toContain('pinedev');
    expect(response.body).not.toContain('authorization');
    expect(response.body).not.toContain('raw-token');
    expect(response.body).not.toContain(config.keycloak.clientSecret);
    expect(response.body).not.toContain(config.database.url);

    await app.close();
  });
});
