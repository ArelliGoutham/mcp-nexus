import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetPlaygroundRouteRuntimeForTests } from '../../../../server/playground-route-runtime.js';
import { hasPlaygroundSecretBearingInput } from '../../../../server/playground-secret-redaction.js';

const routeUrl = 'https://playground.example.test/api/playground/scenarios';

const requiredEnv = {
  PLAYGROUND_PUBLIC_BASE_URL: 'https://playground.example.test',
  PLAYGROUND_API_BASE_URL: 'https://api.example.test',
  PLAYGROUND_SERVICE_AUDIENCE: 'pine-connect-playground-test',
  PLAYGROUND_ENABLED: 'true',
  PLAYGROUND_AUTH_MODE: 'disabled',
  PLAYGROUND_EXECUTION_MODE: 'simulation',
  PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'false',
  PLAYGROUND_MAX_RUN_STEPS: '3',
  PLAYGROUND_MAX_EVIDENCE_BYTES: '262144',
} as const;

const originalEnv = { ...process.env };

type ScenarioSummaryForTest = {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly actor: unknown;
  readonly environment: unknown;
  readonly stepCount: number;
};

type ScenarioListBodyForTest = {
  readonly ok: true;
  readonly requestId: string;
  readonly data: {
    readonly scenarios: readonly ScenarioSummaryForTest[];
  };
};

type ErrorBodyForTest = {
  readonly ok: false;
  readonly requestId: string;
  readonly error: {
    readonly code: string;
  };
};

const applyEnv = (overrides: Record<string, string> = {}) => {
  process.env = {
    ...originalEnv,
    ...requiredEnv,
    ...overrides,
  };
};

const readJson = async <T>(response: Response): Promise<T> => {
  const body: unknown = await response.json();

  return body as T;
};

describe('GET /api/playground/scenarios', () => {
  beforeEach(() => {
    applyEnv();
  });

  afterEach(() => {
    resetPlaygroundRouteRuntimeForTests();
    process.env = { ...originalEnv };
  });

  it('returns enabled scenario summaries with request IDs and no secret-bearing output', async () => {
    const { GET } = await import('./route.js');

    const response = GET(new Request(routeUrl, { headers: { 'x-request-id': 'route_req_1' } }));
    const body = await readJson<ScenarioListBodyForTest>(response);
    const scenario = body.data.scenarios.find((item) => item.id === 'allowed-tools-call');

    expect(response.status).toBe(200);
    expect(response.headers.get('x-playground-request-id')).toBe('route_req_1');
    expect(body.ok).toBe(true);
    expect(body.requestId).toBe('route_req_1');
    expect(scenario).toBeDefined();
    expect(typeof scenario?.label).toBe('string');
    expect(typeof scenario?.summary).toBe('string');
    expect(typeof scenario?.actor).toBe('object');
    expect(typeof scenario?.environment).toBe('object');
    expect(typeof scenario?.stepCount).toBe('number');
    expect(hasPlaygroundSecretBearingInput(body)).toBe(false);
  });

  it('returns playground_disabled when the playground is disabled', async () => {
    applyEnv({ PLAYGROUND_ENABLED: 'false' });
    const { GET } = await import('./route.js');

    const response = GET(new Request(routeUrl, { headers: { 'x-request-id': 'route_req_2' } }));
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(403);
    expect(response.headers.get('x-playground-request-id')).toBe('route_req_2');
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('route_req_2');
    expect(body.error.code).toBe('playground_disabled');
  });

  it('returns playground_unauthorized when auth mode is not disabled', async () => {
    applyEnv({ PLAYGROUND_AUTH_MODE: 'service-token' });
    const { GET } = await import('./route.js');

    const response = GET(new Request(routeUrl, { headers: { 'x-request-id': 'route_req_3' } }));
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(401);
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('route_req_3');
    expect(body.error.code).toBe('playground_unauthorized');
  });

  it('returns playground_unsafe_mode when production execution is requested', async () => {
    applyEnv({ PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'true' });
    const { GET } = await import('./route.js');

    const response = GET(new Request(routeUrl, { headers: { 'x-request-id': 'route_req_4' } }));
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(403);
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('route_req_4');
    expect(body.error.code).toBe('playground_unsafe_mode');
  });

  it('returns a safe JSON error envelope for unsupported methods', async () => {
    const { POST } = await import('./route.js');

    const response = POST(
      new Request(routeUrl, {
        method: 'POST',
        headers: { 'x-request-id': 'route_req_5' },
      }),
    );
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(400);
    expect(response.headers.get('x-playground-request-id')).toBe('route_req_5');
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('route_req_5');
    expect(body.error.code).toBe('playground_invalid_input');
  });
});
