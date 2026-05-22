import { describe, expect, it } from 'vitest';

import type { PlaygroundRuntimeConfig } from '@pine-connect/playground';

import { PlaygroundApiError } from './playground-api-errors.js';
import { createPlaygroundEvidenceService } from './playground-evidence-service.js';
import { createPlaygroundRunStore } from './playground-run-store.js';
import { createPlaygroundRunService } from './playground-run-service.js';

type EvidenceStepForTest = {
  readonly trace: readonly unknown[];
};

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

const createSeededStore = () => {
  const ids = ['run_001', 'step_001', 'step_002'];
  const timestamps = [
    '2026-05-22T10:00:00.000Z',
    '2026-05-22T10:01:00.000Z',
    '2026-05-22T10:02:00.000Z',
  ];
  const store = createPlaygroundRunStore({
    maxRunSteps: enabledConfig.maxRunSteps,
    idFactory: () => ids.shift() ?? 'unexpected_id',
    now: () => timestamps.shift() ?? '2026-05-22T10:59:00.000Z',
  });
  const runService = createPlaygroundRunService({ config: enabledConfig, store });
  const run = runService.createRun({
    scenarioId: 'allowed-tools-call',
    clientProfileId: 'claude_desktop_like',
  });
  runService.simulateNextStep(run.run.id);

  return { store, runId: run.run.id };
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

describe('playground evidence service', () => {
  it('derives sanitized evidence previews from stored run state only', () => {
    const { store, runId } = createSeededStore();
    const evidenceService = createPlaygroundEvidenceService({
      config: enabledConfig,
      store,
      now: () => '2026-05-22T11:00:00.000Z',
    });

    const response = evidenceService.getEvidencePreview(runId);
    const serialized = JSON.stringify(response);
    const firstEvidenceStep = response.evidence.steps[0] as EvidenceStepForTest;

    expect(response).toEqual({
      run: {
        id: 'run_001',
        scenarioId: 'allowed-tools-call',
        clientProfileId: 'claude_desktop_like',
        status: 'running',
        createdAt: '2026-05-22T10:00:00.000Z',
        updatedAt: '2026-05-22T10:01:00.000Z',
        stepCount: 1,
        maxSteps: 2,
        evidenceBytes: response.evidence.byteLength,
      },
      evidence: {
        title: 'Synthetic evidence preview',
        format: 'playground-sanitized-json',
        byteLength: response.evidence.byteLength,
        generatedAt: '2026-05-22T11:00:00.000Z',
        summary: {
          scenarioId: 'allowed-tools-call',
          clientProfileId: 'claude_desktop_like',
          runId: 'run_001',
          stepCount: 1,
          status: 'running',
        },
        steps: [
          {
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
            trace: firstEvidenceStep.trace,
            createdAt: '2026-05-22T10:01:00.000Z',
          },
        ],
      },
    });
    expect(firstEvidenceStep.trace).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          gate: 'allow',
          outcome: 'passed',
          reasonCode: 'permission_and_scope_allowed',
        }),
      ]),
    );
    expect(response.evidence.byteLength).toBe(
      Buffer.byteLength(JSON.stringify(response.evidence), 'utf8'),
    );
    expect(serialized).not.toMatch(
      /Bearer|raw[_-]?prompt|raw[_-]?tool|provider[_-]?payload|refresh[_-]?token|access[_-]?token|api[_-]?key|set-cookie\s*:|cookie\s*:|password|private\s+key|postgres(?:ql)?:\/\/|rediss?:\/\//iu,
    );
  });

  it('returns not found for unknown runs', () => {
    const { store } = createSeededStore();
    const evidenceService = createPlaygroundEvidenceService({
      config: enabledConfig,
      store,
      now: () => '2026-05-22T11:00:00.000Z',
    });

    expectCode(() => evidenceService.getEvidencePreview('unknown-run'), 'playground_not_found');
  });

  it('allows evidence previews for simulation and sandbox modes', () => {
    const { store, runId } = createSeededStore();

    expect(
      createPlaygroundEvidenceService({
        config: enabledConfig,
        store,
      }).getEvidencePreview(runId).evidence.format,
    ).toBe('playground-sanitized-json');
    expect(
      createPlaygroundEvidenceService({
        config: { ...enabledConfig, executionMode: 'sandbox' },
        store,
      }).getEvidencePreview(runId).evidence.format,
    ).toBe('playground-sanitized-json');
  });

  it('fails closed when evidence preview config gates are not satisfied', () => {
    const { store, runId } = createSeededStore();

    expectCode(
      () =>
        createPlaygroundEvidenceService({
          config: { ...enabledConfig, enabled: false },
          store,
        }).getEvidencePreview(runId),
      'playground_disabled',
    );
    expectCode(
      () =>
        createPlaygroundEvidenceService({
          config: { ...enabledConfig, authMode: 'service-token' },
          store,
        }).getEvidencePreview(runId),
      'playground_unauthorized',
    );
  });

  it('enforces the configured sanitized evidence byte limit', () => {
    const { store, runId } = createSeededStore();
    const evidenceService = createPlaygroundEvidenceService({
      config: { ...enabledConfig, maxEvidenceBytes: 100 },
      store,
      now: () => '2026-05-22T11:00:00.000Z',
    });

    expectCode(() => evidenceService.getEvidencePreview(runId), 'playground_evidence_too_large');
  });
});
