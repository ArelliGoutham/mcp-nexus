import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetPlaygroundRouteRuntimeForTests } from '../../../../server/playground-route-runtime.js';
import { hasPlaygroundSecretBearingInput } from '../../../../server/playground-secret-redaction.js';

const routeUrl = 'https://playground.example.test/api/playground/runs';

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

type RunBodyForTest = {
  readonly ok: true;
  readonly requestId: string;
  readonly data: {
    readonly run: {
      readonly id: string;
      readonly scenarioId: string;
      readonly clientProfileId: string;
      readonly status: string;
      readonly createdAt: string;
      readonly updatedAt: string;
      readonly stepCount: number;
      readonly maxSteps: number;
      readonly evidenceBytes: number;
    };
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

const postRun = async (body: unknown, requestId: string) => {
  const { POST } = await import('./route.js');

  return POST(
    new Request(routeUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-request-id': requestId,
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
};

const readJson = async <T>(response: Response): Promise<T> => {
  const body: unknown = await response.json();

  return body as T;
};

describe('POST /api/playground/runs', () => {
  beforeEach(() => {
    applyEnv();
  });

  afterEach(() => {
    resetPlaygroundRouteRuntimeForTests();
    process.env = { ...originalEnv };
  });

  it('creates a run for a valid request body and returns request IDs', async () => {
    const response = await postRun(
      {
        scenarioId: 'allowed-tools-call',
        clientProfileId: 'chatgpt_connector_like',
      },
      'run_route_req_1',
    );
    const body = await readJson<RunBodyForTest>(response);

    expect(response.status).toBe(201);
    expect(response.headers.get('x-playground-request-id')).toBe('run_route_req_1');
    expect(body.ok).toBe(true);
    expect(body.requestId).toBe('run_route_req_1');
    expect(typeof body.data.run.id).toBe('string');
    expect(body.data.run.scenarioId).toBe('allowed-tools-call');
    expect(body.data.run.clientProfileId).toBe('chatgpt_connector_like');
    expect(body.data.run.status).toBe('created');
    expect(typeof body.data.run.createdAt).toBe('string');
    expect(typeof body.data.run.updatedAt).toBe('string');
    expect(body.data.run.stepCount).toBe(0);
    expect(body.data.run.maxSteps).toBe(3);
    expect(body.data.run.evidenceBytes).toBe(0);
    expect(hasPlaygroundSecretBearingInput(body)).toBe(false);
  });

  it('returns playground_invalid_input for a missing scenario ID', async () => {
    const response = await postRun({ clientProfileId: 'generic_mcp_client' }, 'run_route_req_2');
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(400);
    expect(response.headers.get('x-playground-request-id')).toBe('run_route_req_2');
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('run_route_req_2');
    expect(body.error.code).toBe('playground_invalid_input');
  });

  it('returns playground_not_found for an unknown scenario ID', async () => {
    const response = await postRun({ scenarioId: 'unknown-scenario' }, 'run_route_req_3');
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(404);
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('run_route_req_3');
    expect(body.error.code).toBe('playground_not_found');
  });

  it('fails closed for disabled, auth-required, and unsafe runtime modes', async () => {
    applyEnv({ PLAYGROUND_ENABLED: 'false' });
    let response = await postRun({ scenarioId: 'allowed-tools-call' }, 'run_route_req_4');
    let body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(403);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe('playground_disabled');

    applyEnv({ PLAYGROUND_AUTH_MODE: 'oauth' });
    response = await postRun({ scenarioId: 'allowed-tools-call' }, 'run_route_req_5');
    body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(401);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe('playground_unauthorized');

    applyEnv({ PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'true' });
    response = await postRun({ scenarioId: 'allowed-tools-call' }, 'run_route_req_6');
    body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(403);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe('playground_unsafe_mode');
  });

  it('rejects secret-bearing bodies without echoing the secret', async () => {
    const response = await postRun(
      '{"scenarioId":"allowed-tools-call","access_token":"secret-value"}',
      'run_route_req_7',
    );
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('run_route_req_7');
    expect(body.error.code).toBe('playground_invalid_input');
    expect(JSON.stringify(body)).not.toMatch(/access_token|secret-value/iu);
  });

  it('returns runtime gate errors before parsing invalid or secret-bearing bodies', async () => {
    applyEnv({ PLAYGROUND_ENABLED: 'false' });
    let response = await postRun(
      '{"scenarioId":"allowed-tools-call","access_token":"secret-value"}',
      'run_route_req_8',
    );
    let body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(403);
    expect(body.error.code).toBe('playground_disabled');
    expect(JSON.stringify(body)).not.toMatch(/access_token|secret-value/iu);

    applyEnv({ PLAYGROUND_AUTH_MODE: 'oauth' });
    response = await postRun('{malformed', 'run_route_req_9');
    body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(401);
    expect(body.error.code).toBe('playground_unauthorized');

    applyEnv({ PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'true' });
    response = await postRun(
      '{"scenarioId":"allowed-tools-call","access_token":"secret-value"}',
      'run_route_req_10',
    );
    body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(403);
    expect(body.error.code).toBe('playground_unsafe_mode');
    expect(JSON.stringify(body)).not.toMatch(/access_token|secret-value/iu);
  });

  it('returns a safe JSON error envelope for unsupported methods', async () => {
    const { GET } = await import('./route.js');

    const response = GET(
      new Request(routeUrl, {
        method: 'GET',
        headers: { 'x-request-id': 'run_route_req_11' },
      }),
    );
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(400);
    expect(response.headers.get('x-playground-request-id')).toBe('run_route_req_11');
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('run_route_req_11');
    expect(body.error.code).toBe('playground_invalid_input');
  });
});
