import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetPlaygroundRouteRuntimeForTests } from '../../../../../../server/playground-route-runtime.js';
import { hasPlaygroundSecretBearingInput } from '../../../../../../server/playground-secret-redaction.js';

const baseUrl = 'https://playground.example.test/api/playground/runs';

const requiredEnv = {
  PLAYGROUND_PUBLIC_BASE_URL: 'https://playground.example.test',
  PLAYGROUND_API_BASE_URL: 'https://api.example.test',
  PLAYGROUND_SERVICE_AUDIENCE: 'pine-connect-playground-test',
  PLAYGROUND_ENABLED: 'true',
  PLAYGROUND_AUTH_MODE: 'disabled',
  PLAYGROUND_EXECUTION_MODE: 'simulation',
  PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'false',
  PLAYGROUND_MAX_RUN_STEPS: '2',
  PLAYGROUND_MAX_EVIDENCE_BYTES: '262144',
  PLAYGROUND_SANDBOX_DEFAULT_TIMEOUT_MS: '250',
  PLAYGROUND_SANDBOX_TARGETS_JSON: '[]',
} as const;

const sandboxTargetsJson = JSON.stringify([
  {
    id: 'local_mock_catalog',
    label: 'Local mock catalog',
    providerProfile: 'mock_provider',
    transport: 'mock',
    sandboxSafe: true,
    allowedTools: ['mock_record.search'],
    restrictedTools: [],
    timeoutMs: 250,
  },
]);

const originalEnv = { ...process.env };

type RunBodyForTest = {
  readonly ok: true;
  readonly data: {
    readonly run: {
      readonly id: string;
    };
  };
};

type StepBodyForTest = {
  readonly ok: true;
  readonly requestId: string;
  readonly data: {
    readonly run: {
      readonly id: string;
      readonly status: string;
      readonly stepCount: number;
    };
    readonly step: {
      readonly id: string;
      readonly index: number;
      readonly scenarioStepId: string;
      readonly label: string;
      readonly kind: string;
      readonly decision: string;
      readonly reasonCode: string;
      readonly mcpMessages: readonly unknown[];
      readonly trace: readonly unknown[];
      readonly createdAt: string;
    };
  };
};

type ErrorBodyForTest = {
  readonly ok: false;
  readonly requestId: string;
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly safeReason: string;
  };
};

const applyEnv = (overrides: Record<string, string> = {}) => {
  process.env = {
    ...originalEnv,
    ...requiredEnv,
    ...overrides,
  };
};

const createRun = async (requestId = 'step_seed_req') => {
  const { POST } = await import('../../route.js');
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

  return body.data.run.id;
};

const postStep = async (runId: string, body: unknown, requestId: string) => {
  const { POST } = await import('./route.js');

  return POST(
    new Request(`${baseUrl}/${runId}/steps`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-request-id': requestId,
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ runId }) },
  );
};

const readJson = async <T>(response: Response): Promise<T> => {
  const body: unknown = await response.json();

  return body as T;
};

describe('POST /api/playground/runs/[runId]/steps', () => {
  beforeEach(() => {
    applyEnv();
  });

  afterEach(() => {
    resetPlaygroundRouteRuntimeForTests();
    process.env = { ...originalEnv };
  });

  it('appends and returns one deterministic sanitized step for a valid request', async () => {
    const runId = await createRun();

    const response = await postStep(runId, { action: 'simulate_next_step' }, 'step_req_1');
    const body = await readJson<StepBodyForTest>(response);

    expect(response.status).toBe(201);
    expect(response.headers.get('x-playground-request-id')).toBe('step_req_1');
    expect(body.ok).toBe(true);
    expect(body.requestId).toBe('step_req_1');
    expect(body.data.run).toMatchObject({
      id: runId,
      status: 'running',
      stepCount: 1,
    });
    expect(body.data.step).toMatchObject({
      index: 0,
      scenarioStepId: 'client-calls-low-risk-tool',
      label: 'client calls low risk tool',
      kind: 'client_request',
      decision: 'allowed',
      reasonCode: 'permission_and_scope_allowed',
    });
    expect(body.data.step.mcpMessages).toEqual([
      {
        label: 'tools call',
        method: 'tools/call',
        hasRequest: true,
        hasResponse: true,
        hasNotification: false,
      },
    ]);
    expect(body.data.step.trace).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          gate: 'allow',
          outcome: 'passed',
          reasonCode: 'permission_and_scope_allowed',
        }),
      ]),
    );
    expect(hasPlaygroundSecretBearingInput(body)).toBe(false);
    expect(JSON.stringify(body)).not.toMatch(/raw[_-]?prompt|raw[_-]?tool|provider[_-]?payload/iu);
  });

  it('returns playground_invalid_input for invalid actions', async () => {
    const runId = await createRun();

    const response = await postStep(runId, { action: 'run_real_tool' }, 'step_req_2');
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('step_req_2');
    expect(body.error.code).toBe('playground_invalid_input');
    expect(JSON.stringify(body)).not.toMatch(/run_real_tool/iu);
  });

  it('runs a sandbox step in sandbox mode with a safe summary response', async () => {
    applyEnv({
      PLAYGROUND_EXECUTION_MODE: 'sandbox',
      PLAYGROUND_SANDBOX_TARGETS_JSON: sandboxTargetsJson,
    });
    const runId = await createRun();

    const response = await postStep(
      runId,
      {
        action: 'run_sandbox_step',
        targetId: 'local_mock_catalog',
      },
      'step_req_sandbox_1',
    );
    const body = await readJson<StepBodyForTest>(response);

    expect(response.status).toBe(201);
    expect(response.headers.get('x-playground-request-id')).toBe('step_req_sandbox_1');
    expect(body.ok).toBe(true);
    expect(body.requestId).toBe('step_req_sandbox_1');
    expect(body.data.run).toMatchObject({
      id: runId,
      status: 'running',
      stepCount: 1,
    });
    expect(body.data.step).toMatchObject({
      index: 0,
      scenarioStepId: 'client-calls-low-risk-tool',
      label: 'sandbox step summary',
      kind: 'sandbox_execution',
      decision: 'allowed',
      reasonCode: 'permission_and_scope_allowed',
      mcpMessages: [],
    });
    expect(body.data.step.trace).toEqual([
      expect.objectContaining({
        id: 'sandbox-summary',
        status: 'executed',
        targetConfigured: true,
        providerProfile: 'mock_provider',
        toolName: 'mock_record.search',
      }),
    ]);
    expect(hasPlaygroundSecretBearingInput(body)).toBe(false);
    expect(JSON.stringify(body)).not.toMatch(
      /local_mock_catalog|raw[_-]?prompt|raw[_-]?tool|provider[_-]?payload|Bearer|token|cookie/iu,
    );
  });

  it('returns a safe sandbox blocked envelope when sandbox gates block execution', async () => {
    applyEnv({ PLAYGROUND_EXECUTION_MODE: 'sandbox' });
    const runId = await createRun();

    const response = await postStep(
      runId,
      {
        action: 'run_sandbox_step',
      },
      'step_req_sandbox_2',
    );
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(409);
    expect(response.headers.get('x-playground-request-id')).toBe('step_req_sandbox_2');
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('step_req_sandbox_2');
    expect(body.error).toEqual({
      code: 'playground_sandbox_blocked',
      message: 'Playground sandbox execution was blocked.',
      safeReason: 'Sandbox execution was blocked by playground safety gates.',
    });
    expect(JSON.stringify(body)).not.toMatch(/local_mock_catalog|mock_provider|mock_record|run_/iu);
  });

  it('returns playground_not_found for an unknown run', async () => {
    const response = await postStep('missing-run', { action: 'simulate_next_step' }, 'step_req_3');
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(404);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe('playground_not_found');
  });

  it('fails closed before body parsing for disabled, auth-required, and unsafe modes', async () => {
    applyEnv({ PLAYGROUND_ENABLED: 'false' });
    let response = await postStep('any-run', '{malformed', 'step_req_4');
    let body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(403);
    expect(body.error.code).toBe('playground_disabled');

    applyEnv({ PLAYGROUND_AUTH_MODE: 'oauth' });
    response = await postStep('any-run', { action: 'run_real_tool' }, 'step_req_5');
    body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(401);
    expect(body.error.code).toBe('playground_unauthorized');

    applyEnv({ PLAYGROUND_AUTH_MODE: 'service-token' });
    response = await postStep('any-run', '{malformed', 'step_req_6');
    body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(401);
    expect(body.error.code).toBe('playground_unauthorized');

    applyEnv({ PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'true' });
    response = await postStep('any-run', { action: 'simulate_next_step' }, 'step_req_7');
    body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(403);
    expect(body.error.code).toBe('playground_unsafe_mode');
  });

  it('returns playground_max_steps when the configured step limit is reached', async () => {
    const runId = await createRun();

    await postStep(runId, { action: 'simulate_next_step' }, 'step_req_8');
    await postStep(runId, { action: 'simulate_next_step' }, 'step_req_9');

    const response = await postStep(runId, { action: 'simulate_next_step' }, 'step_req_10');
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(409);
    expect(body.error.code).toBe('playground_max_steps');
  });

  it('rejects secret-bearing run IDs before body parsing without echoing them', async () => {
    const response = await postStep('req_auth_code_abc', '{malformed', 'step_req_11');
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('step_req_11');
    expect(body.error.code).toBe('playground_invalid_input');
    expect(JSON.stringify(body)).not.toMatch(/auth_code/iu);
  });

  it('returns a safe JSON error envelope for unsupported methods', async () => {
    const { GET } = await import('./route.js');

    const response = GET(
      new Request(`${baseUrl}/any-run/steps`, {
        method: 'GET',
        headers: { 'x-request-id': 'step_req_12' },
      }),
    );
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(400);
    expect(response.headers.get('x-playground-request-id')).toBe('step_req_12');
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('step_req_12');
    expect(body.error.code).toBe('playground_invalid_input');
  });
});
