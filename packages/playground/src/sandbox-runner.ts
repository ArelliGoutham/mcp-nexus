import type {
  PlaygroundRuntimeConfig,
  PlaygroundSandboxTargetConfig,
  PlaygroundSandboxTransport,
} from './config.js';
import { assertPlaygroundMcpJsonValueIsSafe } from './mcp-client-simulator.js';
import type {
  PlaygroundPolicyDecisionKind,
  PlaygroundPolicyReasonCode,
  PlaygroundPolicyRiskLevel,
} from './types.js';

export type { PlaygroundSandboxTargetConfig, PlaygroundSandboxTransport };

export interface PlaygroundSandboxRunInput {
  readonly config: PlaygroundRuntimeConfig;
  readonly targetId?: string | undefined;
  readonly providerProfile: string;
  readonly toolName: string;
  readonly riskLevel: PlaygroundPolicyRiskLevel;
  readonly simulateConfirmation: boolean;
}

interface ResolvedPlaygroundSandboxRunInput {
  readonly enabled: boolean;
  readonly executionMode: PlaygroundRuntimeConfig['executionMode'];
  readonly allowProductionExecution: boolean;
  readonly targets: readonly PlaygroundSandboxTargetConfig[];
  readonly targetId?: string | undefined;
  readonly providerProfile: string;
  readonly toolName: string;
  readonly riskLevel: PlaygroundPolicyRiskLevel;
  readonly simulateConfirmation: boolean;
  readonly defaultTimeoutMs: number;
}

export interface PlaygroundSandboxRunSummary {
  readonly targetId: string;
  readonly providerProfile: string;
  readonly transport: PlaygroundSandboxTransport;
  readonly toolName: string;
  readonly status: 'blocked' | 'executed' | 'timed_out';
  readonly decision: PlaygroundPolicyDecisionKind;
  readonly reasonCode: PlaygroundPolicyReasonCode;
  readonly reason?: 'mock_execution_timeout';
  readonly timeoutMs: number;
  readonly elapsedMs: number;
  readonly safeResultSummary: string;
}

interface PlaygroundSandboxRunTestingOptions {
  readonly mockExecutionDelayMs?: number | undefined;
  readonly mockResultSummary?: string | undefined;
}

type SandboxExecutionResult =
  | {
      readonly status: 'completed';
      readonly safeResultSummary: string;
    }
  | {
      readonly status: 'timed_out';
    };

const maxSummaryLength = 240;
const minTimeoutMs = 1;
const maxTimeoutMs = 5_000;

const boundText = (value: string): string =>
  value.length <= maxSummaryLength ? value : `${value.slice(0, maxSummaryLength - 3)}...`;

const boundedTimeoutMs = (timeoutMs: number): number => {
  if (!Number.isInteger(timeoutMs)) {
    return minTimeoutMs;
  }

  return Math.min(Math.max(timeoutMs, minTimeoutMs), maxTimeoutMs);
};

const elapsedSince = (startedAtMs: number): number => Math.max(0, Date.now() - startedAtMs);

const assertOptionalValueIsSafe = (value: unknown): void => {
  if (value !== undefined) {
    assertPlaygroundMcpJsonValueIsSafe(value);
  }
};

const assertTargetsAreSafe = (targets: readonly PlaygroundSandboxTargetConfig[]): void => {
  assertPlaygroundMcpJsonValueIsSafe(targets);

  for (const target of targets) {
    assertPlaygroundMcpJsonValueIsSafe(target);
  }
};

const createSummary = (
  input: ResolvedPlaygroundSandboxRunInput,
  target: PlaygroundSandboxTargetConfig | undefined,
  status: PlaygroundSandboxRunSummary['status'],
  decision: PlaygroundPolicyDecisionKind,
  reasonCode: PlaygroundPolicyReasonCode,
  safeResultSummary: string,
  startedAtMs: number,
  timeoutMs: number,
  reason?: PlaygroundSandboxRunSummary['reason'],
): PlaygroundSandboxRunSummary => {
  const baseSummary: Omit<PlaygroundSandboxRunSummary, 'reason'> = {
    targetId: target?.id ?? input.targetId ?? 'unconfigured_sandbox_target',
    providerProfile: input.providerProfile,
    transport: target?.transport ?? 'mock',
    toolName: input.toolName,
    status,
    decision,
    reasonCode,
    timeoutMs,
    elapsedMs: elapsedSince(startedAtMs),
    safeResultSummary: boundText(safeResultSummary),
  };

  const summary: PlaygroundSandboxRunSummary =
    reason === undefined
      ? baseSummary
      : {
          ...baseSummary,
          reason,
        };

  assertPlaygroundMcpJsonValueIsSafe(summary);
  return summary;
};

const createBlockedSummary = (
  input: ResolvedPlaygroundSandboxRunInput,
  target: PlaygroundSandboxTargetConfig | undefined,
  decision: PlaygroundPolicyDecisionKind,
  reasonCode: PlaygroundPolicyReasonCode,
  safeResultSummary: string,
  startedAtMs: number,
  timeoutMs: number,
): PlaygroundSandboxRunSummary =>
  createSummary(
    input,
    target,
    'blocked',
    decision,
    reasonCode,
    safeResultSummary,
    startedAtMs,
    timeoutMs,
  );

const buildMockResultSummary = (
  input: ResolvedPlaygroundSandboxRunInput,
  target: PlaygroundSandboxTargetConfig,
  testingOptions: PlaygroundSandboxRunTestingOptions,
): string => {
  const safeResultSummary =
    testingOptions.mockResultSummary ??
    `Mock sandbox executed ${input.toolName} for ${input.providerProfile} using ${target.id}.`;

  assertPlaygroundMcpJsonValueIsSafe(safeResultSummary);
  return boundText(safeResultSummary);
};

const runLocalMockExecution = (
  input: ResolvedPlaygroundSandboxRunInput,
  target: PlaygroundSandboxTargetConfig,
  timeoutMs: number,
  testingOptions: PlaygroundSandboxRunTestingOptions,
): Promise<SandboxExecutionResult> => {
  const delayMs = Math.max(0, testingOptions.mockExecutionDelayMs ?? 0);
  let workTimer: ReturnType<typeof setTimeout> | undefined;
  let timeoutTimer: ReturnType<typeof setTimeout> | undefined;

  const workPromise = new Promise<SandboxExecutionResult>((resolve) => {
    const complete = () =>
      resolve({
        status: 'completed',
        safeResultSummary: buildMockResultSummary(input, target, testingOptions),
      });

    if (delayMs === 0) {
      complete();
      return;
    }

    workTimer = setTimeout(complete, delayMs);
  });

  const timeoutPromise = new Promise<SandboxExecutionResult>((resolve) => {
    timeoutTimer = setTimeout(() => resolve({ status: 'timed_out' }), timeoutMs);
  });

  return Promise.race([workPromise, timeoutPromise]).finally(() => {
    if (workTimer !== undefined) {
      clearTimeout(workTimer);
    }

    if (timeoutTimer !== undefined) {
      clearTimeout(timeoutTimer);
    }
  });
};

export function findPlaygroundSandboxTarget(
  targets: readonly PlaygroundSandboxTargetConfig[],
  input: { readonly targetId?: string | undefined; readonly providerProfile: string },
): PlaygroundSandboxTargetConfig | undefined {
  assertPlaygroundMcpJsonValueIsSafe(input);
  assertTargetsAreSafe(targets);

  return targets.find((target) => {
    if (!target.sandboxSafe || target.providerProfile !== input.providerProfile) {
      return false;
    }

    return input.targetId === undefined || target.id === input.targetId;
  });
}

const findRequestedTarget = (
  targets: readonly PlaygroundSandboxTargetConfig[],
  targetId: string | undefined,
): PlaygroundSandboxTargetConfig | undefined =>
  targetId === undefined ? undefined : targets.find((target) => target.id === targetId);

const runPlaygroundSandboxTargetInternal = async (
  input: ResolvedPlaygroundSandboxRunInput,
  testingOptions: PlaygroundSandboxRunTestingOptions,
): Promise<PlaygroundSandboxRunSummary> => {
  const startedAtMs = Date.now();

  assertTargetsAreSafe(input.targets);
  assertOptionalValueIsSafe(input.targetId);
  assertPlaygroundMcpJsonValueIsSafe(input.providerProfile);
  assertPlaygroundMcpJsonValueIsSafe(input.toolName);
  assertOptionalValueIsSafe(testingOptions.mockResultSummary);

  const targetLookupInput =
    input.targetId === undefined
      ? { providerProfile: input.providerProfile }
      : { targetId: input.targetId, providerProfile: input.providerProfile };
  const target = findPlaygroundSandboxTarget(input.targets, targetLookupInput);
  const requestedTarget = findRequestedTarget(input.targets, input.targetId);
  const timeoutMs = boundedTimeoutMs(target?.timeoutMs ?? input.defaultTimeoutMs);

  if (!input.enabled) {
    return createBlockedSummary(
      input,
      target,
      'playground_disabled',
      'playground_disabled',
      'Sandbox execution blocked because the playground is disabled.',
      startedAtMs,
      timeoutMs,
    );
  }

  if (input.executionMode !== 'sandbox') {
    return createBlockedSummary(
      input,
      target,
      'production_execution_blocked',
      'production_execution_blocked',
      'Sandbox execution blocked because sandbox mode is required.',
      startedAtMs,
      timeoutMs,
    );
  }

  if (input.allowProductionExecution) {
    return createBlockedSummary(
      input,
      target,
      'production_execution_blocked',
      'production_execution_blocked',
      'Sandbox execution blocked because production execution is not allowed.',
      startedAtMs,
      timeoutMs,
    );
  }

  if (target === undefined) {
    if (
      requestedTarget !== undefined &&
      requestedTarget.sandboxSafe &&
      requestedTarget.transport === 'mock' &&
      requestedTarget.providerProfile !== input.providerProfile
    ) {
      return createBlockedSummary(
        input,
        requestedTarget,
        'denied_missing_provider_scope',
        'missing_provider_scope',
        'Sandbox execution blocked because the provider profile does not match.',
        startedAtMs,
        timeoutMs,
      );
    }

    return createBlockedSummary(
      input,
      requestedTarget,
      'denied_missing_provider_scope',
      'missing_provider_scope',
      'Sandbox execution blocked because the target is not sandbox safe.',
      startedAtMs,
      timeoutMs,
    );
  }

  if (target.transport !== 'mock') {
    return createBlockedSummary(
      input,
      target,
      'denied_missing_provider_scope',
      'missing_provider_scope',
      'Sandbox execution blocked because the target is not sandbox safe.',
      startedAtMs,
      timeoutMs,
    );
  }

  if (!target.allowedTools.includes(input.toolName)) {
    return createBlockedSummary(
      input,
      target,
      'denied_missing_permission',
      'missing_tool_permission',
      'Sandbox execution blocked because the tool is not allowed.',
      startedAtMs,
      timeoutMs,
    );
  }

  if (
    (input.riskLevel === 'high' || target.restrictedTools.includes(input.toolName)) &&
    !input.simulateConfirmation
  ) {
    return createBlockedSummary(
      input,
      target,
      'confirmation_required',
      'high_risk_confirmation_required',
      'Sandbox execution blocked because simulated confirmation is required.',
      startedAtMs,
      timeoutMs,
    );
  }

  const executionResult = await runLocalMockExecution(input, target, timeoutMs, testingOptions);

  if (executionResult.status === 'timed_out') {
    return createSummary(
      input,
      target,
      'timed_out',
      'allowed',
      'permission_and_scope_allowed',
      'Sandbox execution timed out before a mock result was available.',
      startedAtMs,
      timeoutMs,
      'mock_execution_timeout',
    );
  }

  return createSummary(
    input,
    target,
    'executed',
    'allowed',
    'permission_and_scope_allowed',
    executionResult.safeResultSummary,
    startedAtMs,
    timeoutMs,
  );
};

const resolvePlaygroundSandboxRunInput = (
  input: PlaygroundSandboxRunInput,
): ResolvedPlaygroundSandboxRunInput => ({
  enabled: input.config.enabled,
  executionMode: input.config.executionMode,
  allowProductionExecution: input.config.allowProductionExecution,
  targets: input.config.sandboxTargets,
  targetId: input.targetId,
  providerProfile: input.providerProfile,
  toolName: input.toolName,
  riskLevel: input.riskLevel,
  simulateConfirmation: input.simulateConfirmation,
  defaultTimeoutMs: input.config.sandboxDefaultTimeoutMs,
});

export async function runPlaygroundSandboxTarget(
  input: PlaygroundSandboxRunInput,
): Promise<PlaygroundSandboxRunSummary> {
  return runPlaygroundSandboxTargetInternal(resolvePlaygroundSandboxRunInput(input), {});
}

export async function runPlaygroundSandboxTargetForTest(
  input: PlaygroundSandboxRunInput,
  testingOptions: PlaygroundSandboxRunTestingOptions = {},
): Promise<PlaygroundSandboxRunSummary> {
  return runPlaygroundSandboxTargetInternal(
    resolvePlaygroundSandboxRunInput(input),
    testingOptions,
  );
}
