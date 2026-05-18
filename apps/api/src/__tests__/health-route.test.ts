import { describe, expect, it } from 'vitest';
import { buildApiApp } from '../app.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();

function buildHealthApp() {
  return buildApiApp(config, {
    authServiceFactory: () => ({
      continueAsLocalUser: () =>
        Promise.reject(new Error('Health route test must not call continueAsLocalUser.')),
      continueWithIdentity: () =>
        Promise.reject(new Error('Health route test must not call continueWithIdentity.')),
      resolveSession: () =>
        Promise.reject(new Error('Health route test must not call resolveSession.')),
      logout: () => Promise.reject(new Error('Health route test must not call logout.')),
    }),
  });
}

describe('GET /health', () => {
  it('allows credentialed browser requests from the configured web origin', async () => {
    const app = await buildHealthApp();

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
    const app = await buildHealthApp();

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
    const app = await buildHealthApp();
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
    const app = await buildHealthApp();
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
    const app = await buildHealthApp();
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
