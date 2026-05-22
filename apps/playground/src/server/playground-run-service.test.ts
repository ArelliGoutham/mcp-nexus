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
  sandboxDefaultTimeoutMs: 250,
  sandboxTargets: [],
  serviceAudience: 'pine-connect-playground-test',
} as const satisfies PlaygroundRuntimeConfig;

const sandboxTarget = {
  id: 'local_mock_catalog',
  label: 'Local mock catalog',
  providerProfile: 'mock_provider',
  transport: 'mock',
  sandboxSafe: true,
  allowedTools: ['mock_record.search'],
  restrictedTools: [],
  timeoutMs: 250,
} as const;

const sandboxConfig = {
  ...enabledConfig,
  executionMode: 'sandbox',
  sandboxTargets: [sandboxTarget],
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

const expectCodeAsync = async (
  action: () => Promise<unknown>,
  code: PlaygroundApiError['code'],
) => {
  try {
    await action();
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
      () => createService({ ...enabledConfig, authMode: 'oauth' }).simulateNextStep('run_001'),
      'playground_unauthorized',
    );
  });

  it('continues to support list, create, get, and simulated runs when execution mode is sandbox', () => {
    const service = createService(sandboxConfig);

    expect(service.listScenarios().scenarios.length).toBeGreaterThan(0);

    const run = service.createRun({ scenarioId: 'allowed-tools-call' });

    expect(service.getRun(run.run.id)).toEqual(run);

    const response = service.simulateNextStep(run.run.id);

    expect(response.step).toMatchObject({
      scenarioStepId: 'client-calls-low-risk-tool',
      decision: 'allowed',
      reasonCode: 'permission_and_scope_allowed',
    });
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

  it('executes a configured mock sandbox target and stores only a sanitized summary', async () => {
    const service = createService(sandboxConfig);
    const run = service.createRun({
      scenarioId: 'allowed-tools-call',
      clientProfileId: 'chatgpt_connector_like',
    });

    const response = await service.runSandboxStep(run.run.id, {
      action: 'run_sandbox_step',
      targetId: 'local_mock_catalog',
    });
    const serialized = JSON.stringify(response);

    expect(response.run).toMatchObject({
      id: 'run_001',
      status: 'running',
      stepCount: 1,
    });
    expect(response.step).toMatchObject({
      id: 'step_001',
      index: 0,
      scenarioStepId: 'client-calls-low-risk-tool',
      label: 'sandbox step summary',
      kind: 'sandbox_execution',
      decision: 'allowed',
      reasonCode: 'permission_and_scope_allowed',
      mcpMessages: [],
    });
    expect(response.step.trace).toEqual([
      {
        id: 'sandbox-summary',
        status: 'executed',
        decision: 'allowed',
        reasonCode: 'permission_and_scope_allowed',
        transport: 'mock',
        targetConfigured: true,
        providerProfile: 'mock_provider',
        toolName: 'mock_record.search',
        timeoutMs: 250,
        safeResultSummary: 'Mock sandbox target executed successfully.',
      },
    ]);
    expect(serialized).not.toMatch(
      /local_mock_catalog|Bearer|refresh[_-]?token|access[_-]?token|api[_-]?key|set-cookie\s*:|cookie\s*:|password|private\s+key|postgres(?:ql)?:\/\/|rediss?:\/\/|raw[_-]?prompt|raw[_-]?tool|provider[_-]?payload/iu,
    );
  });

  it('selects sandbox targets from runtime config when no target id is supplied', async () => {
    const service = createService(sandboxConfig);
    const run = service.createRun({ scenarioId: 'allowed-tools-call' });

    const response = await service.runSandboxStep(run.run.id, {
      action: 'run_sandbox_step',
    });

    expect(response.step).toMatchObject({
      kind: 'sandbox_execution',
      decision: 'allowed',
      reasonCode: 'permission_and_scope_allowed',
    });
  });

  it('returns playground_sandbox_blocked for missing targets, tool blocks, and confirmation gates', async () => {
    const missingTargetService = createService({
      ...sandboxConfig,
      sandboxTargets: [],
    });
    const missingTargetRun = missingTargetService.createRun({ scenarioId: 'allowed-tools-call' });

    await expectCodeAsync(
      () =>
        missingTargetService.runSandboxStep(missingTargetRun.run.id, {
          action: 'run_sandbox_step',
        }),
      'playground_sandbox_blocked',
    );

    const providerBlockedService = createService({
      ...sandboxConfig,
      sandboxTargets: [
        {
          ...sandboxTarget,
          providerProfile: 'other_mock_provider',
        },
      ],
    });
    const providerBlockedRun = providerBlockedService.createRun({ scenarioId: 'allowed-tools-call' });

    await expectCodeAsync(
      () =>
        providerBlockedService.runSandboxStep(providerBlockedRun.run.id, {
          action: 'run_sandbox_step',
          targetId: 'local_mock_catalog',
        }),
      'playground_sandbox_blocked',
    );

    const toolBlockedService = createService({
      ...sandboxConfig,
      sandboxTargets: [
        {
          ...sandboxTarget,
          allowedTools: ['mock_record.summarize'],
        },
      ],
    });
    const toolBlockedRun = toolBlockedService.createRun({ scenarioId: 'allowed-tools-call' });

    await expectCodeAsync(
      () =>
        toolBlockedService.runSandboxStep(toolBlockedRun.run.id, {
          action: 'run_sandbox_step',
          targetId: 'local_mock_catalog',
        }),
      'playground_sandbox_blocked',
    );

    const confirmationService = createService({
      ...sandboxConfig,
      sandboxTargets: [
        {
          ...sandboxTarget,
          allowedTools: ['mock_record.bulk_change'],
          restrictedTools: ['mock_record.bulk_change'],
        },
      ],
    });
    const confirmationRun = confirmationService.createRun({
      scenarioId: 'high-risk-confirmation-required',
    });

    await expectCodeAsync(
      () =>
        confirmationService.runSandboxStep(confirmationRun.run.id, {
          action: 'run_sandbox_step',
          targetId: 'local_mock_catalog',
        }),
      'playground_sandbox_blocked',
    );

    const confirmedResponse = await confirmationService.runSandboxStep(confirmationRun.run.id, {
      action: 'run_sandbox_step',
      targetId: 'local_mock_catalog',
      simulateConfirmation: true,
    });

    expect(confirmedResponse.step.reasonCode).toBe('permission_and_scope_allowed');
  });
});
