import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { buildApiApp } from '../app.js';
import type { ReadinessResponse } from '../readiness/readiness-service.js';
import { registerHealthRoute } from '../routes/health-route.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();

function buildHealthApp(appConfig = config) {
  return buildApiApp(appConfig, {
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
  it('uses the configured request body limit before route handlers run', async () => {
    const app = await buildHealthApp(
      createApiTestConfig({
        http: {
          bodyLimitBytes: 64,
          rateLimitEnabled: false,
        },
      }),
    );

    const response = await app.inject({
      method: 'POST',
      url: '/oauth/register',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        client_name: 'x'.repeat(160),
        redirect_uris: ['https://chat.openai.com/aip/plugin/callback'],
        grant_types: ['authorization_code'],
        response_types: ['code'],
      }),
    });

    expect(response.statusCode).toBe(413);

    await app.close();
  });

  it('does not rate-limit health probes', async () => {
    const app = await buildHealthApp(
      createApiTestConfig({
        http: {
          rateLimitMaxRequests: 1,
          rateLimitWindowSeconds: 60,
        },
      }),
    );

    const firstResponse = await app.inject({ method: 'GET', url: '/health' });
    const secondResponse = await app.inject({ method: 'GET', url: '/health' });

    expect(firstResponse.statusCode).toBe(200);
    expect(secondResponse.statusCode).toBe(200);

    await app.close();
  });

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

describe('GET /ready', () => {
  it('rate-limits non-health endpoints by client IP', async () => {
    const app = await buildHealthApp(
      createApiTestConfig({
        http: {
          rateLimitMaxRequests: 1,
          rateLimitWindowSeconds: 60,
        },
      }),
    );

    const firstResponse = await app.inject({ method: 'GET', url: '/ready' });
    const secondResponse = await app.inject({ method: 'GET', url: '/ready' });

    expect(firstResponse.statusCode).toBe(200);
    expect(secondResponse.statusCode).toBe(429);
    expect(secondResponse.headers['retry-after']).toBe('60');
    expect(secondResponse.json()).toEqual({
      error: 'rate_limit_exceeded',
      message: 'Too many requests.',
    });

    await app.close();
  });

  it('returns safe local readiness summaries without leaking infrastructure secrets', async () => {
    const app = await buildHealthApp();

    const response = await app.inject({
      method: 'GET',
      url: '/ready',
      headers: {
        authorization: 'Bearer raw-token',
        'x-request-id': 'readiness-request-id',
      },
    });

    const readiness = response.json<ReadinessResponse>();

    expect(response.statusCode).toBe(200);
    expect(readiness).toMatchObject({
      status: 'degraded',
      service: 'pine-connect-api',
      environment: 'local',
    });
    expect(readiness.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'config_contract',
          component: 'config',
          status: 'pass',
        }),
        expect.objectContaining({
          id: 'database',
          component: 'database',
          status: 'pass',
        }),
        expect.objectContaining({
          id: 'keycloak_discovery',
          component: 'identity_provider',
          status: 'warn',
        }),
      ]),
    );
    expect(response.body).not.toContain('local-secret');
    expect(response.body).not.toContain('pinedev');
    expect(response.body).not.toContain('authorization');
    expect(response.body).not.toContain('raw-token');
    expect(response.body).not.toContain(config.keycloak.clientSecret);
    expect(response.body).not.toContain(config.database.url);
    expect(response.body).not.toContain(config.redis.url);
    expect(response.body).not.toContain(config.keycloak.issuerUrl);

    await app.close();
  });

  it('returns ready for production-grade readiness configuration', async () => {
    const productionConfig = createApiTestConfig({
      environment: 'prod',
      nodeEnvironment: 'production',
      urls: {
        appBaseUrl: 'https://app.mcp-nexus.example.com',
        apiPublicUrl: 'https://api.mcp-nexus.example.com',
        mcpPublicUrl: 'https://api.mcp-nexus.example.com/mcp',
      },
      auth: { mode: 'keycloak' },
      session: { cookieSecure: true },
      logging: { enabled: true },
      audit: {
        enabled: true,
        immutable: {
          sink: 'file',
          failClosed: true,
          filePath: '/var/log/mcp-nexus/audit.log',
        },
      },
      alerting: {
        sink: 'file',
        filePath: '/var/log/mcp-nexus/alerts.log',
      },
      provider: {
        allowNoAuthMcp: false,
      },
      runtimeSafety: {
        policySource: 'database',
        counterAdapter: 'redis',
      },
      highRiskConfirmation: {
        store: 'redis',
      },
      endpointValidation: {
        queueAdapter: 'bullmq',
      },
      vault: {
        encryptionMode: 'kms',
        localSecret: null,
        keyVersion: 'prod-kms-v1',
        kms: {
          provider: 'aws',
          keyId: 'prod-key-reference',
        },
      },
    });
    const app = await buildApiApp(productionConfig, {
      authServiceFactory: () => ({
        continueAsLocalUser: () =>
          Promise.reject(new Error('Ready route test must not call continueAsLocalUser.')),
        continueWithIdentity: () =>
          Promise.reject(new Error('Ready route test must not call continueWithIdentity.')),
        resolveSession: () =>
          Promise.reject(new Error('Ready route test must not call resolveSession.')),
        logout: () => Promise.reject(new Error('Ready route test must not call logout.')),
      }),
    });

    const response = await app.inject({ method: 'GET', url: '/ready' });

    const readiness = response.json<ReadinessResponse>();

    expect(response.statusCode).toBe(200);
    expect(readiness).toMatchObject({
      status: 'ready',
      service: 'pine-connect-api',
      environment: 'prod',
    });
    expect(readiness.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'kms_token_encryption',
          component: 'kms',
          status: 'pass',
        }),
        expect.objectContaining({
          id: 'audit_sink',
          component: 'audit',
          status: 'pass',
        }),
        expect.objectContaining({
          id: 'runtime_safety',
          component: 'runtime',
          status: 'pass',
        }),
      ]),
    );
    expect(response.body).not.toContain(productionConfig.database.url);
    expect(response.body).not.toContain(productionConfig.redis.url);
    expect(response.body).not.toContain(productionConfig.keycloak.clientSecret);
    expect(response.body).not.toContain('prod-key-reference');

    await app.close();
  });

  it('returns 503 when an injected readiness probe is blocked', async () => {
    const app = Fastify();
    await registerHealthRoute(app, config, {
      probes: [
        {
          id: 'deployment_gate',
          component: 'config',
          check: () =>
            Promise.resolve({
              id: 'deployment_gate',
              component: 'config',
              status: 'blocked',
              summary: 'Deployment gate is blocked by sanitized operator evidence.',
            }),
        },
      ],
    });

    const response = await app.inject({ method: 'GET', url: '/ready' });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      status: 'blocked',
      service: 'pine-connect-api',
      environment: 'local',
      checks: [
        {
          id: 'deployment_gate',
          component: 'config',
          status: 'blocked',
          summary: 'Deployment gate is blocked by sanitized operator evidence.',
        },
      ],
    });

    await app.close();
  });
});
