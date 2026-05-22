import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetPlaygroundRouteRuntimeForTests } from '../../../../../server/playground-route-runtime.js';
import { hasPlaygroundSecretBearingInput } from '../../../../../server/playground-secret-redaction.js';

const baseUrl = 'https://playground.example.test/api/playground/runs';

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

const createRun = async (requestId = 'get_run_seed_req') => {
  const { POST } = await import('../route.js');
  const response = await POST(
    new Request(baseUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-request-id': requestId,
      },
      body: JSON.stringify({
        scenarioId: 'allowed-tools-call',
        clientProfileId: 'chatgpt_connector_like',
      }),
    }),
  );
  const body = (await response.json()) as RunBodyForTest;

  return body.data.run;
};

const getRun = async (runId: string, requestId: string) => {
  const { GET } = await import('./route.js');

  return GET(
    new Request(`${baseUrl}/${runId}`, {
      method: 'GET',
      headers: {
        'x-request-id': requestId,
      },
    }),
    { params: Promise.resolve({ runId }) },
  );
};

const readJson = async <T>(response: Response): Promise<T> => {
  const body: unknown = await response.json();

  return body as T;
};

describe('GET /api/playground/runs/[runId]', () => {
  beforeEach(() => {
    applyEnv();
  });

  afterEach(() => {
    resetPlaygroundRouteRuntimeForTests();
    process.env = { ...originalEnv };
  });

  it('returns an existing run summary with request IDs', async () => {
    const run = await createRun();

    const response = await getRun(run.id, 'get_run_req_1');
    const body = await readJson<RunBodyForTest>(response);

    expect(response.status).toBe(200);
    expect(response.headers.get('x-playground-request-id')).toBe('get_run_req_1');
    expect(body.ok).toBe(true);
    expect(body.requestId).toBe('get_run_req_1');
    expect(body.data.run).toEqual(run);
    expect(hasPlaygroundSecretBearingInput(body)).toBe(false);
  });

  it('returns playground_not_found for an unknown run', async () => {
    const response = await getRun('missing-run', 'get_run_req_2');
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(404);
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('get_run_req_2');
    expect(body.error.code).toBe('playground_not_found');
  });

  it('fails closed for disabled, auth-required, and unsafe runtime modes', async () => {
    applyEnv({ PLAYGROUND_ENABLED: 'false' });
    let response = await getRun('any-run', 'get_run_req_3');
    let body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(403);
    expect(body.error.code).toBe('playground_disabled');

    applyEnv({ PLAYGROUND_AUTH_MODE: 'service-token' });
    response = await getRun('any-run', 'get_run_req_4');
    body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(401);
    expect(body.error.code).toBe('playground_unauthorized');

    applyEnv({ PLAYGROUND_AUTH_MODE: 'oauth' });
    response = await getRun('any-run', 'get_run_req_5');
    body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(401);
    expect(body.error.code).toBe('playground_unauthorized');

    applyEnv({ PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'true' });
    response = await getRun('any-run', 'get_run_req_6');
    body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(403);
    expect(body.error.code).toBe('playground_unsafe_mode');
  });

  it('rejects secret-bearing run IDs before lookup without echoing them', async () => {
    const response = await getRun('run_authorization_code_1', 'get_run_req_7');
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('get_run_req_7');
    expect(body.error.code).toBe('playground_invalid_input');
    expect(JSON.stringify(body)).not.toMatch(/authorization_code/iu);
  });

  it('returns a safe JSON error envelope for unsupported methods', async () => {
    const { POST } = await import('./route.js');

    const response = POST(
      new Request(`${baseUrl}/any-run`, {
        method: 'POST',
        headers: { 'x-request-id': 'get_run_req_8' },
      }),
    );
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(400);
    expect(response.headers.get('x-playground-request-id')).toBe('get_run_req_8');
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('get_run_req_8');
    expect(body.error.code).toBe('playground_invalid_input');
  });
});
