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
  PLAYGROUND_MAX_RUN_STEPS: '3',
  PLAYGROUND_MAX_EVIDENCE_BYTES: '262144',
} as const;

const originalEnv = { ...process.env };

type RunBodyForTest = {
  readonly ok: true;
  readonly data: {
    readonly run: {
      readonly id: string;
    };
  };
};

type EvidenceBodyForTest = {
  readonly ok: true;
  readonly requestId: string;
  readonly data: {
    readonly run: {
      readonly id: string;
      readonly evidenceBytes: number;
    };
    readonly evidence: {
      readonly title: string;
      readonly format: string;
      readonly byteLength: number;
      readonly generatedAt: string;
      readonly summary: {
        readonly runId: string;
        readonly scenarioId: string;
        readonly clientProfileId: string;
        readonly stepCount: number;
        readonly status: string;
      };
      readonly steps: readonly {
        readonly index: number;
        readonly scenarioStepId: string;
        readonly decision: string;
        readonly reasonCode: string;
        readonly mcpMessages: readonly unknown[];
        readonly trace: readonly unknown[];
      }[];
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

const createRun = async (requestId = 'evidence_seed_req') => {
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

const postStep = async (runId: string, requestId: string) => {
  const { POST } = await import('../steps/route.js');

  return POST(
    new Request(`${baseUrl}/${runId}/steps`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-request-id': requestId,
      },
      body: JSON.stringify({ action: 'simulate_next_step' }),
    }),
    { params: Promise.resolve({ runId }) },
  );
};

const getEvidence = async (runId: string, requestId: string) => {
  const { GET } = await import('./route.js');

  return GET(
    new Request(`${baseUrl}/${runId}/evidence`, {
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

describe('GET /api/playground/runs/[runId]/evidence', () => {
  beforeEach(() => {
    applyEnv();
  });

  afterEach(() => {
    resetPlaygroundRouteRuntimeForTests();
    process.env = { ...originalEnv };
  });

  it('returns a synthetic evidence preview with byte length and request IDs', async () => {
    const runId = await createRun();

    await postStep(runId, 'evidence_step_req_0');

    const response = await getEvidence(runId, 'evidence_req_1');
    const body = await readJson<EvidenceBodyForTest>(response);

    expect(response.status).toBe(200);
    expect(response.headers.get('x-playground-request-id')).toBe('evidence_req_1');
    expect(body.ok).toBe(true);
    expect(body.requestId).toBe('evidence_req_1');
    expect(body.data.run.id).toBe(runId);
    expect(body.data.run.evidenceBytes).toBe(body.data.evidence.byteLength);
    expect(body.data.evidence).toMatchObject({
      title: 'Synthetic evidence preview',
      format: 'playground-sanitized-json',
      summary: {
        runId,
        scenarioId: 'allowed-tools-call',
        clientProfileId: 'chatgpt_connector_like',
        stepCount: 1,
        status: 'running',
      },
    });
    expect(body.data.evidence.steps[0]).toMatchObject({
      index: 0,
      scenarioStepId: 'client-calls-low-risk-tool',
      decision: 'allowed',
      reasonCode: 'permission_and_scope_allowed',
    });
    expect(body.data.evidence.steps[0]?.mcpMessages).toEqual([
      {
        label: 'tools call',
        method: 'tools/call',
        hasRequest: true,
        hasResponse: true,
        hasNotification: false,
      },
    ]);
    expect(body.data.evidence.byteLength).toBe(
      Buffer.byteLength(JSON.stringify(body.data.evidence), 'utf8'),
    );
    expect(hasPlaygroundSecretBearingInput(body)).toBe(false);
    expect(JSON.stringify(body)).not.toMatch(
      /raw[_-]?prompt|raw[_-]?tool|provider[_-]?payload|Bearer|token|cookie|auth[_-]?code|password|private\s+key|postgres(?:ql)?:\/\/|rediss?:\/\//iu,
    );
  });

  it('returns playground_not_found for an unknown run', async () => {
    const response = await getEvidence('missing-run', 'evidence_req_2');
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(404);
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('evidence_req_2');
    expect(body.error.code).toBe('playground_not_found');
  });

  it('fails closed for disabled, auth-required, and unsafe runtime modes', async () => {
    applyEnv({ PLAYGROUND_ENABLED: 'false' });
    let response = await getEvidence('any-run', 'evidence_req_3');
    let body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(403);
    expect(body.error.code).toBe('playground_disabled');

    applyEnv({ PLAYGROUND_AUTH_MODE: 'oauth' });
    response = await getEvidence('any-run', 'evidence_req_4');
    body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(401);
    expect(body.error.code).toBe('playground_unauthorized');

    applyEnv({ PLAYGROUND_AUTH_MODE: 'service-token' });
    response = await getEvidence('any-run', 'evidence_req_5');
    body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(401);
    expect(body.error.code).toBe('playground_unauthorized');

    applyEnv({ PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'true' });
    response = await getEvidence('any-run', 'evidence_req_6');
    body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(403);
    expect(body.error.code).toBe('playground_unsafe_mode');
  });

  it('returns playground_evidence_too_large when the preview exceeds the configured limit', async () => {
    const runId = await createRun();

    await postStep(runId, 'evidence_step_req_1');
    await postStep(runId, 'evidence_step_req_2');
    await postStep(runId, 'evidence_step_req_3');
    applyEnv({ PLAYGROUND_MAX_EVIDENCE_BYTES: '1024' });

    const response = await getEvidence(runId, 'evidence_req_7');
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(413);
    expect(body.error.code).toBe('playground_evidence_too_large');
  });

  it('rejects secret-bearing run IDs before lookup without echoing them', async () => {
    const response = await getEvidence('req_access_token_abc', 'evidence_req_8');
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('evidence_req_8');
    expect(body.error.code).toBe('playground_invalid_input');
    expect(JSON.stringify(body)).not.toMatch(/access_token/iu);
  });

  it('returns a safe JSON error envelope for unsupported methods', async () => {
    const { POST } = await import('./route.js');

    const response = POST(
      new Request(`${baseUrl}/any-run/evidence`, {
        method: 'POST',
        headers: { 'x-request-id': 'evidence_req_9' },
      }),
    );
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(400);
    expect(response.headers.get('x-playground-request-id')).toBe('evidence_req_9');
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('evidence_req_9');
    expect(body.error.code).toBe('playground_invalid_input');
  });
});
