import { describe, expect, it } from 'vitest';

import { PlaygroundApiError } from './playground-api-errors.js';
import { hasPlaygroundSecretBearingInput } from './playground-secret-redaction.js';
import { createPlaygroundRunStore } from './playground-run-store.js';

const createDeterministicStore = () => {
  const ids = ['run_001', 'step_001', 'step_002', 'step_003'];
  const timestamps = [
    '2026-05-22T10:00:00.000Z',
    '2026-05-22T10:01:00.000Z',
    '2026-05-22T10:02:00.000Z',
    '2026-05-22T10:03:00.000Z',
  ];

  return createPlaygroundRunStore({
    maxRunSteps: 2,
    idFactory: () => ids.shift() ?? 'unexpected_id',
    now: () => timestamps.shift() ?? '2026-05-22T10:59:00.000Z',
  });
};

const createEvictingStore = () => {
  const ids = ['run_001', 'run_002', 'run_003'];

  return createPlaygroundRunStore({
    maxRunSteps: 2,
    maxRuns: 2,
    idFactory: () => ids.shift() ?? 'unexpected_id',
    now: () => '2026-05-22T10:00:00.000Z',
  });
};

describe('playground run store', () => {
  it('creates deterministic bounded run summaries with zero steps and evidence bytes', () => {
    const store = createDeterministicStore();

    const run = store.createRun({
      scenarioId: 'scenario.basic',
      clientProfileId: 'generic_mcp_client',
    });

    expect(run).toEqual({
      id: 'run_001',
      scenarioId: 'scenario.basic',
      clientProfileId: 'generic_mcp_client',
      status: 'created',
      createdAt: '2026-05-22T10:00:00.000Z',
      updatedAt: '2026-05-22T10:00:00.000Z',
      stepCount: 0,
      maxSteps: 2,
      evidenceBytes: 0,
      steps: [],
    });
  });

  it('returns copies that callers cannot mutate into stored state', () => {
    const store = createDeterministicStore();
    const run = store.createRun({
      scenarioId: 'scenario.copy',
      clientProfileId: 'claude_desktop_like',
    });

    store.addStep(run.id, {
      scenarioStepId: 'scenario-step-1',
      label: 'Open synthetic connector',
      kind: 'simulation',
      decision: 'allowed',
      reasonCode: 'synthetic_allow',
      mcpMessages: [{ type: 'safe_summary', text: 'metadata only' }],
      trace: [{ event: 'simulated' }],
    });

    const returnedRun = store.getRun(run.id);

    expect(returnedRun).not.toBeUndefined();
    if (!returnedRun) {
      throw new Error('expected run to exist');
    }

    returnedRun.status = 'blocked';
    returnedRun.steps[0]!.label = 'mutated label';
    returnedRun.steps[0]!.mcpMessages[0] = { token: 'Bearer unsafe' };

    const storedRun = store.getRun(run.id);

    expect(storedRun?.status).toBe('running');
    expect(storedRun?.steps[0]?.label).toBe('Open synthetic connector');
    expect(storedRun?.steps[0]?.mcpMessages).toEqual([
      { type: 'safe_summary', text: 'metadata only' },
    ]);
  });

  it('adds steps, increments counts, and updates timestamps', () => {
    const store = createDeterministicStore();
    const run = store.createRun({
      scenarioId: 'scenario.steps',
      clientProfileId: 'chatgpt_connector_like',
    });

    const step = store.addStep(run.id, {
      scenarioStepId: 'scenario-step-1',
      label: 'Evaluate synthetic permission',
      kind: 'policy_simulation',
      decision: 'allowed',
      reasonCode: 'synthetic_policy_allow',
      mcpMessages: [{ role: 'assistant', content: 'safe summary only' }],
      trace: [{ stage: 'policy', outcome: 'allowed' }],
    });

    expect(step).toEqual({
      id: 'step_001',
      index: 0,
      scenarioStepId: 'scenario-step-1',
      label: 'Evaluate synthetic permission',
      kind: 'policy_simulation',
      decision: 'allowed',
      reasonCode: 'synthetic_policy_allow',
      mcpMessages: [{ role: 'assistant', content: 'safe summary only' }],
      trace: [{ stage: 'policy', outcome: 'allowed' }],
      createdAt: '2026-05-22T10:01:00.000Z',
    });

    expect(store.getRun(run.id)).toMatchObject({
      id: 'run_001',
      status: 'running',
      updatedAt: '2026-05-22T10:01:00.000Z',
      stepCount: 1,
      evidenceBytes: 0,
    });
  });

  it('throws playground_max_steps when a run would exceed the configured limit', () => {
    const store = createDeterministicStore();
    const run = store.createRun({
      scenarioId: 'scenario.max',
      clientProfileId: 'generic_mcp_client',
    });
    const stepInput = {
      scenarioStepId: 'scenario-step',
      label: 'Synthetic step',
      kind: 'simulation',
      decision: 'allowed',
      reasonCode: 'synthetic_allow',
      mcpMessages: [],
      trace: [],
    };

    store.addStep(run.id, stepInput);
    store.addStep(run.id, stepInput);

    expect(() => store.addStep(run.id, stepInput)).toThrow(PlaygroundApiError);
    expect(() => store.addStep(run.id, stepInput)).toThrow('Playground run step limit reached.');

    try {
      store.addStep(run.id, stepInput);
    } catch (error) {
      expect(error).toBeInstanceOf(PlaygroundApiError);
      expect((error as PlaygroundApiError).code).toBe('playground_max_steps');
    }
  });

  it('evicts the oldest run when the configured run count bound is reached', () => {
    const store = createEvictingStore();
    const firstRun = store.createRun({
      scenarioId: 'scenario.first',
      clientProfileId: 'generic_mcp_client',
    });
    const secondRun = store.createRun({
      scenarioId: 'scenario.second',
      clientProfileId: 'generic_mcp_client',
    });
    const thirdRun = store.createRun({
      scenarioId: 'scenario.third',
      clientProfileId: 'generic_mcp_client',
    });

    expect(store.getRun(firstRun.id)).toBeUndefined();
    expect(store.getRun(secondRun.id)?.scenarioId).toBe('scenario.second');
    expect(store.getRun(thirdRun.id)?.scenarioId).toBe('scenario.third');
  });

  it('keeps stored serialized run output free of secret-bearing patterns', () => {
    const store = createDeterministicStore();
    const run = store.createRun({
      scenarioId: 'scenario.sanitized',
      clientProfileId: 'generic_mcp_client',
    });

    store.addStep(run.id, {
      scenarioStepId: 'scenario-step-1',
      label: 'Synthetic safe summary',
      kind: 'simulation',
      decision: 'blocked',
      reasonCode: 'synthetic_policy_block',
      mcpMessages: [{ type: 'summary', content: 'redacted metadata only' }],
      trace: [{ event: 'blocked_without_external_call' }],
    });

    const serialized = JSON.stringify(store.getRun(run.id));

    expect(hasPlaygroundSecretBearingInput(serialized)).toBe(false);
    expect(serialized).not.toMatch(
      /Bearer|refresh[_-]?token|access[_-]?token|api[_-]?key|set-cookie\s*:|cookie\s*:|password|private\s+key|postgres(?:ql)?:\/\/|rediss?:\/\//iu,
    );
  });

  it('rejects oversized run fields before storage', () => {
    const store = createDeterministicStore();

    expect(() =>
      store.createRun({
        scenarioId: 'x'.repeat(121),
        clientProfileId: 'generic_mcp_client',
      }),
    ).toThrow(PlaygroundApiError);
  });

  it('rejects oversized step fields and payload summaries before storage', () => {
    const store = createDeterministicStore();
    const run = store.createRun({
      scenarioId: 'scenario.bounds',
      clientProfileId: 'generic_mcp_client',
    });

    expect(() =>
      store.addStep(run.id, {
        scenarioStepId: 'scenario-step-1',
        label: 'x'.repeat(241),
        kind: 'simulation',
        decision: 'allowed',
        reasonCode: 'synthetic_allow',
        mcpMessages: [],
        trace: [],
      }),
    ).toThrow(PlaygroundApiError);

    expect(() =>
      store.addStep(run.id, {
        scenarioStepId: 'scenario-step-1',
        label: 'Synthetic safe summary',
        kind: 'simulation',
        decision: 'allowed',
        reasonCode: 'synthetic_allow',
        mcpMessages: [{ content: 'x'.repeat(8_200) }],
        trace: [],
      }),
    ).toThrow(PlaygroundApiError);
  });

  it('rejects non-json step payload summaries with a safe error', () => {
    const store = createDeterministicStore();
    const run = store.createRun({
      scenarioId: 'scenario.json',
      clientProfileId: 'generic_mcp_client',
    });
    const circularPayload: { self?: unknown } = {};
    circularPayload.self = circularPayload;

    expect(() =>
      store.addStep(run.id, {
        scenarioStepId: 'scenario-step-1',
        label: 'Synthetic safe summary',
        kind: 'simulation',
        decision: 'allowed',
        reasonCode: 'synthetic_allow',
        mcpMessages: [1n],
        trace: [],
      }),
    ).toThrow(PlaygroundApiError);

    expect(() =>
      store.addStep(run.id, {
        scenarioStepId: 'scenario-step-1',
        label: 'Synthetic safe summary',
        kind: 'simulation',
        decision: 'allowed',
        reasonCode: 'synthetic_allow',
        mcpMessages: [],
        trace: [circularPayload],
      }),
    ).toThrow(PlaygroundApiError);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid maxRunSteps option %s',
    (maxRunSteps) => {
      expect(() =>
        createPlaygroundRunStore({
          maxRunSteps,
          idFactory: () => 'run_001',
          now: () => '2026-05-22T10:00:00.000Z',
        }),
      ).toThrow(PlaygroundApiError);
    },
  );

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, 10_001])(
    'rejects invalid maxRuns option %s',
    (maxRuns) => {
      expect(() =>
        createPlaygroundRunStore({
          maxRunSteps: 2,
          maxRuns,
          idFactory: () => 'run_001',
          now: () => '2026-05-22T10:00:00.000Z',
        }),
      ).toThrow(PlaygroundApiError);
    },
  );
});
