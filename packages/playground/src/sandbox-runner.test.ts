import { describe, expect, it } from 'vitest';

import type { PlaygroundRuntimeConfig } from './config.js';
import type { PlaygroundSandboxRunInput, PlaygroundSandboxTargetConfig } from './sandbox-runner.js';
import {
  findPlaygroundSandboxTarget,
  runPlaygroundSandboxTargetForTest,
  runPlaygroundSandboxTarget,
} from './sandbox-runner.js';

const safeTarget = {
  id: 'local_mock_catalog',
  label: 'Local mock catalog',
  providerProfile: 'mock_provider',
  transport: 'mock',
  sandboxSafe: true,
  allowedTools: ['mock_search_records', 'mock_delete_record'],
  restrictedTools: ['mock_delete_record'],
  timeoutMs: 250,
} as const satisfies PlaygroundSandboxTargetConfig;

const otherProviderTarget = {
  ...safeTarget,
  id: 'local_mock_cases',
  providerProfile: 'mock_cases',
  allowedTools: ['mock_search_cases'],
  restrictedTools: [],
} as const satisfies PlaygroundSandboxTargetConfig;

const sandboxConfig = {
  enabled: true,
  publicBaseUrl: 'https://playground.example.test',
  apiBaseUrl: 'https://api.example.test',
  authMode: 'disabled',
  executionMode: 'sandbox',
  allowProductionExecution: false,
  evidenceTtlDays: 7,
  maxRunSteps: 2,
  maxEvidenceBytes: 262_144,
  sandboxDefaultTimeoutMs: 400,
  sandboxTargets: [safeTarget],
  serviceAudience: 'pine-connect-playground-test',
} as const satisfies PlaygroundRuntimeConfig;

const makeRunInput = (
  overrides: Partial<PlaygroundSandboxRunInput> = {},
): PlaygroundSandboxRunInput => ({
  config: sandboxConfig,
  targetId: safeTarget.id,
  providerProfile: 'mock_provider',
  toolName: 'mock_search_records',
  riskLevel: 'low',
  simulateConfirmation: false,
  ...overrides,
});

const unsafeSerializedPatterns = [
  /https?:\/\/[^\s"]+/iu,
  /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/iu,
  /\blocalhost\b/iu,
  /\b(?:127\.0\.0\.1|0\.0\.0\.0|::1)\b/u,
  /\b(?:10|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d{1,3}\.\d{1,3}\b/u,
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/u,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/u,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/u,
  /\b(?:postgres|postgresql|mysql|redis|rediss):\/\/[^\s"]+/iu,
  /\b(?:access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|auth[_-]?code)\b/iu,
  /\b(?:cookie|set-cookie|password|private[_-]?key|client[_-]?secret|session)\b/iu,
  /\b(?:provider_response|upstream_payload|raw_payload|raw[_-]?provider[_-]?payload)\b/iu,
  /\b(?:system_prompt|developer_prompt|user_prompt|raw[_-]?prompt|conversation)\b/iu,
  /\b(?:raw_args|toolArgs|argumentsFromUser|raw[_-]?tool[_-]?args|realToolArgs)\b/u,
] as const;

const expectSafeSerializedSummary = (value: unknown) => {
  const serialized = JSON.stringify(value);

  for (const unsafePattern of unsafeSerializedPatterns) {
    expect(serialized).not.toMatch(unsafePattern);
  }
};

describe('playground sandbox target lookup', () => {
  it('finds an explicitly configured sandbox target for the requested provider profile', () => {
    expect(
      findPlaygroundSandboxTarget([otherProviderTarget, safeTarget], {
        targetId: safeTarget.id,
        providerProfile: 'mock_provider',
      }),
    ).toEqual(safeTarget);
  });

  it('does not return a target when the configured provider profile differs', () => {
    expect(
      findPlaygroundSandboxTarget([safeTarget], {
        targetId: safeTarget.id,
        providerProfile: 'mock_cases',
      }),
    ).toBeUndefined();
  });

  it('finds the first sandbox-safe provider target when no target id is requested', () => {
    expect(
      findPlaygroundSandboxTarget([otherProviderTarget, safeTarget], {
        providerProfile: 'mock_provider',
      }),
    ).toEqual(safeTarget);
  });
});

describe('playground sandbox runner', () => {
  it('executes a safe mock target and returns only a bounded sanitized summary', async () => {
    const summary = await runPlaygroundSandboxTarget(makeRunInput());

    expect(summary).toEqual({
      targetId: 'local_mock_catalog',
      providerProfile: 'mock_provider',
      transport: 'mock',
      toolName: 'mock_search_records',
      status: 'executed',
      decision: 'allowed',
      reasonCode: 'permission_and_scope_allowed',
      timeoutMs: 250,
      elapsedMs: expect.any(Number),
      safeResultSummary:
        'Mock sandbox executed mock_search_records for mock_provider using local_mock_catalog.',
    });
    expect(summary.safeResultSummary.length).toBeLessThanOrEqual(240);
    expectSafeSerializedSummary(summary);
  });

  it('blocks disabled playground runs', async () => {
    await expect(
      runPlaygroundSandboxTarget(
        makeRunInput({
          config: { ...sandboxConfig, enabled: false },
        }),
      ),
    ).resolves.toMatchObject({
      status: 'blocked',
      decision: 'playground_disabled',
      reasonCode: 'playground_disabled',
      safeResultSummary: 'Sandbox execution blocked because the playground is disabled.',
    });
  });

  it('blocks non-sandbox execution mode', async () => {
    await expect(
      runPlaygroundSandboxTarget(
        makeRunInput({
          config: { ...sandboxConfig, executionMode: 'simulation' },
        }),
      ),
    ).resolves.toMatchObject({
      status: 'blocked',
      decision: 'production_execution_blocked',
      reasonCode: 'production_execution_blocked',
      safeResultSummary: 'Sandbox execution blocked because sandbox mode is required.',
    });
  });

  it('blocks production execution opt-in attempts', async () => {
    await expect(
      runPlaygroundSandboxTarget(
        makeRunInput({
          config: { ...sandboxConfig, allowProductionExecution: true },
        }),
      ),
    ).resolves.toMatchObject({
      status: 'blocked',
      decision: 'production_execution_blocked',
      reasonCode: 'production_execution_blocked',
      safeResultSummary: 'Sandbox execution blocked because production execution is not allowed.',
    });
  });

  it('blocks missing and unsafe targets', async () => {
    await expect(
      runPlaygroundSandboxTarget(
        makeRunInput({
          config: { ...sandboxConfig, sandboxTargets: [] },
        }),
      ),
    ).resolves.toMatchObject({
      status: 'blocked',
      decision: 'denied_missing_provider_scope',
      reasonCode: 'missing_provider_scope',
      safeResultSummary: 'Sandbox execution blocked because the target is not sandbox safe.',
    });

    await expect(
      runPlaygroundSandboxTarget(
        makeRunInput({
          config: {
            ...sandboxConfig,
            sandboxTargets: [
              {
                ...safeTarget,
                sandboxSafe: false,
              },
            ],
          },
        }),
      ),
    ).resolves.toMatchObject({
      status: 'blocked',
      decision: 'denied_missing_provider_scope',
      reasonCode: 'missing_provider_scope',
      safeResultSummary: 'Sandbox execution blocked because the target is not sandbox safe.',
    });
  });

  it('blocks provider profile mismatch', async () => {
    await expect(
      runPlaygroundSandboxTarget(makeRunInput({ providerProfile: 'mock_cases' })),
    ).resolves.toMatchObject({
      status: 'blocked',
      decision: 'denied_missing_provider_scope',
      reasonCode: 'missing_provider_scope',
      safeResultSummary: 'Sandbox execution blocked because the provider profile does not match.',
    });
  });

  it('blocks tools that are not explicitly allowed by the target', async () => {
    await expect(
      runPlaygroundSandboxTarget(makeRunInput({ toolName: 'mock_export_records' })),
    ).resolves.toMatchObject({
      status: 'blocked',
      decision: 'denied_missing_permission',
      reasonCode: 'missing_tool_permission',
      safeResultSummary: 'Sandbox execution blocked because the tool is not allowed.',
    });
  });

  it('blocks restricted and high-risk tools unless confirmation is simulated', async () => {
    await expect(
      runPlaygroundSandboxTarget(makeRunInput({ toolName: 'mock_delete_record' })),
    ).resolves.toMatchObject({
      status: 'blocked',
      decision: 'confirmation_required',
      reasonCode: 'high_risk_confirmation_required',
    });

    await expect(
      runPlaygroundSandboxTarget(makeRunInput({ riskLevel: 'high' })),
    ).resolves.toMatchObject({
      status: 'blocked',
      decision: 'confirmation_required',
      reasonCode: 'high_risk_confirmation_required',
    });

    await expect(
      runPlaygroundSandboxTarget(
        makeRunInput({
          toolName: 'mock_delete_record',
          riskLevel: 'high',
          simulateConfirmation: true,
        }),
      ),
    ).resolves.toMatchObject({
      status: 'executed',
      decision: 'allowed',
      reasonCode: 'permission_and_scope_allowed',
    });
  });

  it('times out when mock execution exceeds the configured timeout', async () => {
    await expect(
      runPlaygroundSandboxTargetForTest(
        makeRunInput({
          config: {
            ...sandboxConfig,
            sandboxTargets: [{ ...safeTarget, timeoutMs: 1 }],
          },
        }),
        {
          mockExecutionDelayMs: 20,
        },
      ),
    ).resolves.toMatchObject({
      status: 'timed_out',
      reason: 'mock_execution_timeout',
      timeoutMs: 1,
      safeResultSummary: 'Sandbox execution timed out before a mock result was available.',
    });
  });

  it('uses the configured default timeout when the target has no timeout override', async () => {
    const { timeoutMs: _timeoutMs, ...targetWithoutTimeout } = safeTarget;

    await expect(
      runPlaygroundSandboxTargetForTest(
        makeRunInput({
          config: {
            ...sandboxConfig,
            sandboxDefaultTimeoutMs: 1,
            sandboxTargets: [targetWithoutTimeout],
          },
        }),
        {
          mockExecutionDelayMs: 20,
        },
      ),
    ).resolves.toMatchObject({
      status: 'timed_out',
      reason: 'mock_execution_timeout',
      timeoutMs: 1,
    });
  });

  it('rejects secret-bearing target and result values with a safe error', async () => {
    await expect(
      runPlaygroundSandboxTarget(
        makeRunInput({
          config: {
            ...sandboxConfig,
            sandboxTargets: [
              {
                ...safeTarget,
                label: 'Bearer abcdefghijklmnop',
              },
            ],
          },
        }),
      ),
    ).rejects.toThrow('Unsafe playground MCP JSON value.');

    await expect(
      runPlaygroundSandboxTargetForTest(
        makeRunInput(),
        {
          mockResultSummary: 'Result includes api_key for testing.',
        },
      ),
    ).rejects.toThrow('Unsafe playground MCP JSON value.');
  });
});
