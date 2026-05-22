import { describe, expect, it } from 'vitest';

import { playgroundScenarios, type PlaygroundRuntimeConfig } from '@pine-connect/playground';

import { PlaygroundApiError } from './playground-api-errors.js';
import { createPlaygroundRunStore } from './playground-run-store.js';
import {
  createPlaygroundRunService,
  type PlaygroundRunService,
} from './playground-run-service.js';

const enabledConfig = {
  enabled: true,
  publicBaseUrl: 'https://playground.example.test',
  apiBaseUrl: 'https://api.example.test',
  authMode: 'disabled',
  executionMode: 'simulation',
  allowProductionExecution: false,
  evidenceTtlDays: 7,
  maxRunSteps: 2,
  maxEvidenceBytes: 262_144,
  serviceAudience: 'pine-connect-playground-test',
} as const satisfies PlaygroundRuntimeConfig;

const createService = (
  config: PlaygroundRuntimeConfig = enabledConfig,
): PlaygroundRunService => {
  const ids = ['run_001', 'step_001', 'step_002', 'step_003'];
  const timestamps = [
    '2026-05-22T10:00:00.000Z',
    '2026-05-22T10:01:00.000Z',
    '2026-05-22T10:02:00.000Z',
    '2026-05-22T10:03:00.000Z',
  ];

  return createPlaygroundRunService({
    config,
    store: createPlaygroundRunStore({
      maxRunSteps: config.maxRunSteps,
      idFactory: () => ids.shift() ?? 'unexpected_id',
      now: () => timestamps.shift() ?? '2026-05-22T10:59:00.000Z',
    }),
  });
};

const expectCode = (action: () => unknown, code: PlaygroundApiError['code']) => {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(PlaygroundApiError);
    expect((error as PlaygroundApiError).code).toBe(code);
    return;
  }

  throw new Error(`Expected ${code}`);
};

describe('playground run service', () => {
  it('serves scenario summaries from the public playground scenario catalog', () => {
    const service = createService();

    expect(service.listScenarios()).toEqual({
      scenarios: playgroundScenarios.map((scenario) => ({
        id: scenario.id,
        label: scenario.label,
        summary: scenario.summary,
        actor: scenario.actor,
        environment: scenario.environment,
        stepCount: scenario.steps.length,
      })),
    });
  });

  it('fails closed when disabled, unsafe, or auth is not disabled', () => {
    expectCode(
      () => createService({ ...enabledConfig, enabled: false }).listScenarios(),
      'playground_disabled',
    );
    expectCode(
      () =>
        createService({ ...enabledConfig, allowProductionExecution: true }).createRun({
          scenarioId: 'initialize',
        }),
      'playground_unsafe_mode',
    );
    expectCode(
      () => createService({ ...enabledConfig, executionMode: 'sandbox' }).getRun('run_001'),
      'playground_unsafe_mode',
    );
    expectCode(
      () => createService({ ...enabledConfig, authMode: 'oauth' }).simulateNextStep('run_001'),
      'playground_unauthorized',
    );
  });

  it('returns not found for unknown scenario IDs and run IDs', () => {
    const service = createService();

    expectCode(() => service.createRun({ scenarioId: 'unknown-scenario' }), 'playground_not_found');
    expectCode(() => service.getRun('unknown-run'), 'playground_not_found');
    expectCode(() => service.simulateNextStep('unknown-run'), 'playground_not_found');
  });

  it('creates runs with the default client profile and returns persisted summaries', () => {
    const service = createService();

    const created = service.createRun({ scenarioId: 'allowed-tools-call' });

    expect(created.run).toEqual({
      id: 'run_001',
      scenarioId: 'allowed-tools-call',
      clientProfileId: 'generic_mcp_client',
      status: 'created',
      createdAt: '2026-05-22T10:00:00.000Z',
      updatedAt: '2026-05-22T10:00:00.000Z',
      stepCount: 0,
      maxSteps: 2,
      evidenceBytes: 0,
    });
    expect(service.getRun(created.run.id)).toEqual(created);
  });

  it('appends deterministic sanitized step summaries without external calls', () => {
    const service = createService();
    const run = service.createRun({
      scenarioId: 'allowed-tools-call',
      clientProfileId: 'chatgpt_connector_like',
    });

    const response = service.simulateNextStep(run.run.id);
    const serialized = JSON.stringify(response);

    expect(response.run).toMatchObject({
      id: 'run_001',
      status: 'running',
      updatedAt: '2026-05-22T10:01:00.000Z',
      stepCount: 1,
    });
    expect(response.step).toEqual({
      id: 'step_001',
      index: 0,
      scenarioStepId: 'client-calls-low-risk-tool',
      label: 'client calls low risk tool',
      kind: 'client_request',
      decision: 'allowed',
      reasonCode: 'permission_and_scope_allowed',
      mcpMessages: [
        {
          label: 'tools call',
          method: 'tools/call',
          hasRequest: true,
          hasResponse: true,
          hasNotification: false,
        },
      ],
      trace: response.step.trace,
      createdAt: '2026-05-22T10:01:00.000Z',
    });
    expect(response.step.trace).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          gate: 'allow',
          outcome: 'passed',
          reasonCode: 'permission_and_scope_allowed',
        }),
      ]),
    );
    expect(serialized).not.toMatch(
      /Bearer|refresh[_-]?token|access[_-]?token|api[_-]?key|set-cookie\s*:|cookie\s*:|password|private\s+key|postgres(?:ql)?:\/\/|rediss?:\/\//iu,
    );
  });

  it('does not invent MCP transcript summaries for gateway decision steps', () => {
    const service = createService();
    const run = service.createRun({ scenarioId: 'allowed-tools-call' });

    service.simulateNextStep(run.run.id);
    const response = service.simulateNextStep(run.run.id);

    expect(response.step).toMatchObject({
      scenarioStepId: 'gateway-allows-call',
      kind: 'gateway_decision',
      decision: 'allowed',
      reasonCode: 'permission_and_scope_allowed',
      mcpMessages: [],
    });
  });

  it('returns playground_max_steps when the configured run store limit is reached', () => {
    const service = createService();
    const run = service.createRun({ scenarioId: 'allowed-tools-call' });

    service.simulateNextStep(run.run.id);
    service.simulateNextStep(run.run.id);

    expectCode(() => service.simulateNextStep(run.run.id), 'playground_max_steps');
  });
});
