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
    apiPublicUrl: 'http://127.0.0.1:4000',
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
    stateTtlSeconds: 600,
  },
  session: {
    cookieName: 'pine_connect_session',
    secret: 'local-development-session-secret-change-me-0001',
    ttlSeconds: 3600,
    cookieSecure: false,
  },
  logging: {
    level: 'silent',
    enabled: false,
  },
  deepLinks: {
    ttlSeconds: 600,
  },
  mcpOAuth: {
    authCodeTtlSeconds: 300,
    accessTokenTtlSeconds: 3600,
  },
} as const;

describe('GET /health', () => {
  it('allows credentialed browser requests from the configured web origin', async () => {
    const app = await buildApiApp(config);

    const response = await app.inject({
      method: 'OPTIONS',
      url: '/auth/session',
      headers: {
        origin: config.urls.appBaseUrl,
        'access-control-request-method': 'GET',
      },
    });

    expect(response.statusCode).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(config.urls.appBaseUrl);
    expect(response.headers['access-control-allow-credentials']).toBe('true');

    await app.close();
  });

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

  it('preserves a valid incoming request ID', async () => {
    const app = await buildApiApp(config);
    const requestIds: string[] = [];

    app.addHook('onRequest', (request, _reply, done) => {
      requestIds.push(request.id);
      done();
    });

    await app.inject({
      method: 'GET',
      url: '/health',
      headers: {
        'x-request-id': 'request-id-from-client',
      },
    });

    expect(requestIds).toEqual(['request-id-from-client']);

    await app.close();
  });

  it('replaces blank incoming request IDs', async () => {
    const app = await buildApiApp(config);
    const requestIds: string[] = [];

    app.addHook('onRequest', (request, _reply, done) => {
      requestIds.push(request.id);
      done();
    });

    await app.inject({
      method: 'GET',
      url: '/health',
      headers: {
        'x-request-id': '   ',
      },
    });

    expect(requestIds).toHaveLength(1);
    expect(requestIds[0]).not.toBe('   ');
    expect(requestIds[0]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );

    await app.close();
  });

  it('replaces overly long incoming request IDs', async () => {
    const app = await buildApiApp(config);
    const requestIds: string[] = [];
    const overlyLongRequestId = 'a'.repeat(129);

    app.addHook('onRequest', (request, _reply, done) => {
      requestIds.push(request.id);
      done();
    });

    await app.inject({
      method: 'GET',
      url: '/health',
      headers: {
        'x-request-id': overlyLongRequestId,
      },
    });

    expect(requestIds).toHaveLength(1);
    expect(requestIds[0]).not.toBe(overlyLongRequestId);
    expect(requestIds[0]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );

    await app.close();
  });
});
