import {
  createPlaygroundMcpConversationExample,
  findPlaygroundSandboxTarget,
  playgroundScenarios,
  runPlaygroundSandboxTarget,
  simulatePlaygroundPolicyDecision,
  type PlaygroundMcpClientProfileId,
  type PlaygroundPolicyConnectionState,
  type PlaygroundPolicyConfirmationState,
  type PlaygroundPolicyInput,
  type PlaygroundPolicyKillSwitchState,
  type PlaygroundPolicyRateLimitState,
  type PlaygroundPolicyRiskLevel,
  type PlaygroundRuntimeConfig,
  type PlaygroundSandboxRunSummary,
  type PlaygroundScenario,
  type PlaygroundScenarioExpectedDecision,
  type PlaygroundScenarioStep,
} from '@pine-connect/playground';

import type {
  PlaygroundCreateStepRequest,
  PlaygroundCreateRunRequest,
  PlaygroundRunResponse,
  PlaygroundScenarioListResponse,
  PlaygroundStepResponse,
} from './playground-api-contracts.js';
import { PlaygroundApiError } from './playground-api-errors.js';
import {
  createPlaygroundRunStore,
  type PlaygroundRunStore,
  type PlaygroundStoredRun,
  type PlaygroundStoredRunStep,
} from './playground-run-store.js';
import { assertNoPlaygroundSecretBearingInput } from './playground-secret-redaction.js';

/** Dependencies for the playground run service. */
export type PlaygroundRunServiceOptions = {
  readonly config: PlaygroundRuntimeConfig;
  readonly store?: PlaygroundRunStore;
};

/** Playground-local run use cases consumed by route handlers. */
export type PlaygroundRunService = {
  readonly listScenarios: () => PlaygroundScenarioListResponse;
  readonly createRun: (input: PlaygroundCreateRunRequest) => PlaygroundRunResponse;
  readonly getRun: (runId: string) => PlaygroundRunResponse;
  readonly simulateNextStep: (runId: string) => PlaygroundStepResponse;
  readonly runSandboxStep: (
    runId: string,
    input: Extract<PlaygroundCreateStepRequest, { readonly action: 'run_sandbox_step' }>,
  ) => Promise<PlaygroundStepResponse>;
};

const getScenario = (scenarioId: string): PlaygroundScenario => {
  const scenario = playgroundScenarios.find((item) => item.id === scenarioId);

  if (!scenario) {
    throw new PlaygroundApiError('playground_not_found');
  }

  return scenario;
};

export const assertPlaygroundRunRuntimeGate = (config: PlaygroundRuntimeConfig): void => {
  if (!config.enabled) {
    throw new PlaygroundApiError('playground_disabled');
  }

  if (config.allowProductionExecution) {
    throw new PlaygroundApiError('playground_unsafe_mode');
  }

  if (config.authMode !== 'disabled') {
    throw new PlaygroundApiError('playground_unauthorized');
  }
};

const toRunResponse = (run: PlaygroundStoredRun): PlaygroundRunResponse => ({
  run: {
    id: run.id,
    scenarioId: run.scenarioId,
    clientProfileId: run.clientProfileId,
    status: run.status,
    createdAt: run.createdAt,
    updatedAt: run.updatedAt,
    stepCount: run.stepCount,
    maxSteps: run.maxSteps,
    evidenceBytes: run.evidenceBytes,
  },
});

const toStepResponse = (
  run: PlaygroundStoredRun,
  step: PlaygroundStoredRunStep,
): PlaygroundStepResponse => ({
  ...toRunResponse(run),
  step,
});

const getNextScenarioStep = (
  scenario: PlaygroundScenario,
  run: PlaygroundStoredRun,
): PlaygroundScenarioStep => {
  const scenarioStep = scenario.steps[run.stepCount % scenario.steps.length];

  if (!scenarioStep) {
    throw new PlaygroundApiError('playground_not_found');
  }

  return scenarioStep;
};

const decisionKindByScenarioDecision = {
  allow: 'allowed',
  deny: 'denied_missing_permission',
  confirmation_required: 'confirmation_required',
  reconnect_required: 'reconnect_required',
} as const satisfies Partial<
  Record<PlaygroundScenarioExpectedDecision, ReturnType<typeof simulatePlaygroundPolicyDecision>['decision']>
>;

const getBlockedScenarioDecisionKind = (
  scenario: PlaygroundScenario,
): ReturnType<typeof simulatePlaygroundPolicyDecision>['decision'] =>
  scenario.id === 'kill-switch-blocked' ? 'kill_switch_blocked' : 'rate_limit_blocked';

const makePolicyInput = (
  config: PlaygroundRuntimeConfig,
  scenario: PlaygroundScenario,
  scenarioStep: PlaygroundScenarioStep,
): PlaygroundPolicyInput => {
  const decisionKind =
    scenarioStep.expectedDecision === 'blocked'
      ? getBlockedScenarioDecisionKind(scenario)
      : decisionKindByScenarioDecision[scenarioStep.expectedDecision] ?? 'allowed';
  const isMissingPermission = decisionKind === 'denied_missing_permission';
  const isConfirmationRequired = decisionKind === 'confirmation_required';
  const isRateLimited = decisionKind === 'rate_limit_blocked';
  const isKillSwitchBlocked = decisionKind === 'kill_switch_blocked';
  const isReconnectRequired = decisionKind === 'reconnect_required';
  const riskLevel: PlaygroundPolicyRiskLevel = isConfirmationRequired ? 'high' : 'low';
  const confirmationState: PlaygroundPolicyConfirmationState = isConfirmationRequired
    ? 'required_not_confirmed'
    : 'not_required';
  const rateLimitState: PlaygroundPolicyRateLimitState = isRateLimited ? 'blocked' : 'available';
  const killSwitchState: PlaygroundPolicyKillSwitchState = isKillSwitchBlocked
    ? 'active'
    : 'inactive';
  const connectionState: PlaygroundPolicyConnectionState = isReconnectRequired
    ? 'reconnect_required'
    : 'connected';

  return {
    playgroundEnabled: config.enabled,
    executionMode: config.executionMode,
    allowProductionExecution: config.allowProductionExecution,
    actor: {
      id: scenario.actor.id,
      label: scenario.actor.role,
      grantedPermissions: isMissingPermission ? [] : ['mock_record_read'],
      grantedProviderScopes: ['mock_records_read'],
    },
    connector: {
      id: scenario.environment.providerProfile,
      label: 'Mock playground provider',
      killSwitchState,
      connectionState,
    },
    tool: {
      name: 'mock_search_records',
      label: 'Mock search records',
      requiredPermission: 'mock_record_read',
      requiredProviderScopes: ['mock_records_read'],
      riskLevel,
    },
    runtime: {
      requestedExecutionEnvironment: scenario.environment.mode,
      rateLimitState,
      confirmationState,
    },
    request: {
      scenarioId: scenario.id,
      requestLabel: scenarioStep.id,
      argumentsProfile: 'synthetic_playground_summary',
    },
  };
};

const summarizeMcpMessage = (
  clientProfileId: PlaygroundMcpClientProfileId,
  scenarioStep: PlaygroundScenarioStep,
) => {
  if (scenarioStep.kind !== 'client_request') {
    return [];
  }

  const example = createPlaygroundMcpConversationExample(clientProfileId);
  const method =
    scenarioStep.input.method === 'tools/call'
      ? 'tools/call'
      : scenarioStep.input.method === 'tools/list'
        ? 'tools/list'
        : 'initialize';
  const message =
    example.messages.find((item) => item.method === method) ?? example.messages[0];

  if (!message) {
    return [];
  }

  return [
    {
      label: message.label,
      method: message.method,
      hasRequest: message.request !== undefined,
      hasResponse: message.response !== undefined,
      hasNotification: message.notification !== undefined,
    },
  ];
};

const createStepSummary = (
  config: PlaygroundRuntimeConfig,
  run: PlaygroundStoredRun,
  scenario: PlaygroundScenario,
  scenarioStep: PlaygroundScenarioStep,
) => {
  const decision = simulatePlaygroundPolicyDecision(makePolicyInput(config, scenario, scenarioStep));
  const stepSummary = {
    scenarioStepId: scenarioStep.id,
    label: scenarioStep.label,
    kind: scenarioStep.kind,
    decision: decision.decision,
    reasonCode: decision.reasonCode,
    mcpMessages: summarizeMcpMessage(
      run.clientProfileId as PlaygroundMcpClientProfileId,
      scenarioStep,
    ),
    trace: decision.trace.map((traceStep) => ({
      id: traceStep.id,
      gate: traceStep.gate,
      outcome: traceStep.outcome,
      reasonCode: traceStep.reasonCode,
    })),
  };

  assertNoPlaygroundSecretBearingInput(stepSummary);

  return stepSummary;
};

const safeToolNamePattern = /^[A-Za-z0-9_.:-]{1,128}$/u;
const sandboxFallbackToolName = 'playground_sandbox_step';

const getSandboxToolName = (scenarioStep: PlaygroundScenarioStep): string => {
  const method = scenarioStep.input.method;
  const toolName = scenarioStep.input.toolName;

  if (
    method === 'tools/call' &&
    typeof toolName === 'string' &&
    safeToolNamePattern.test(toolName)
  ) {
    return toolName;
  }

  return sandboxFallbackToolName;
};

const hasHighRiskValue = (value: unknown): boolean => {
  if (value === 'high') {
    return true;
  }

  if (Array.isArray(value)) {
    return value.some(hasHighRiskValue);
  }

  if (value === null || typeof value !== 'object') {
    return false;
  }

  return Object.values(value).some(hasHighRiskValue);
};

const getSandboxRiskLevel = (scenarioStep: PlaygroundScenarioStep): PlaygroundPolicyRiskLevel =>
  scenarioStep.expectedDecision === 'confirmation_required' ||
  hasHighRiskValue(scenarioStep.input) ||
  hasHighRiskValue(scenarioStep.output)
    ? 'high'
    : 'low';

const unresolvedSandboxTargetId = 'unconfigured_sandbox_target';

const resolveSandboxTargetId = (
  config: PlaygroundRuntimeConfig,
  providerProfile: string,
  requestedTargetId: string | undefined,
): string => {
  if (requestedTargetId !== undefined) {
    return requestedTargetId;
  }

  const target = findPlaygroundSandboxTarget(config.sandboxTargets, { providerProfile });

  return target?.id ?? unresolvedSandboxTargetId;
};

const createSandboxTraceSummary = (summary: PlaygroundSandboxRunSummary) => {
  const safeTrace = [
    {
      id: 'sandbox-summary',
      status: summary.status,
      decision: summary.decision,
      reasonCode: summary.reasonCode,
      transport: summary.transport,
      targetConfigured: summary.status === 'executed',
      providerProfile: summary.providerProfile,
      toolName: summary.toolName,
      timeoutMs: summary.timeoutMs,
      safeResultSummary: 'Mock sandbox target executed successfully.',
    },
  ];

  assertNoPlaygroundSecretBearingInput(safeTrace);
  return safeTrace;
};

const throwForSandboxRunnerStatus = (summary: PlaygroundSandboxRunSummary): void => {
  if (summary.status === 'blocked') {
    throw new PlaygroundApiError('playground_sandbox_blocked');
  }

  if (summary.status === 'timed_out') {
    throw new PlaygroundApiError('playground_sandbox_timeout');
  }
};

/** Creates a playground-local run service with process-local in-memory storage by default. */
export const createPlaygroundRunService = (
  options: PlaygroundRunServiceOptions,
): PlaygroundRunService => {
  const store =
    options.store ??
    createPlaygroundRunStore({
      maxRunSteps: options.config.maxRunSteps,
    });

  return {
    listScenarios() {
      assertPlaygroundRunRuntimeGate(options.config);

      return {
        scenarios: playgroundScenarios.map((scenario) => ({
          id: scenario.id,
          label: scenario.label,
          summary: scenario.summary,
          actor: scenario.actor,
          environment: scenario.environment,
          stepCount: scenario.steps.length,
        })),
      };
    },

    createRun(input) {
      assertPlaygroundRunRuntimeGate(options.config);
      getScenario(input.scenarioId);

      return toRunResponse(
        store.createRun({
          scenarioId: input.scenarioId,
          clientProfileId: input.clientProfileId ?? 'generic_mcp_client',
        }),
      );
    },

    getRun(runId) {
      assertPlaygroundRunRuntimeGate(options.config);

      const run = store.getRun(runId);

      if (!run) {
        throw new PlaygroundApiError('playground_not_found');
      }

      return toRunResponse(run);
    },

    simulateNextStep(runId) {
      assertPlaygroundRunRuntimeGate(options.config);

      const run = store.getRun(runId);

      if (!run) {
        throw new PlaygroundApiError('playground_not_found');
      }

      const scenario = getScenario(run.scenarioId);
      const scenarioStep = getNextScenarioStep(scenario, run);
      const step = store.addStep(
        run.id,
        createStepSummary(options.config, run, scenario, scenarioStep),
      );
      const updatedRun = store.getRun(run.id);

      if (!updatedRun) {
        throw new PlaygroundApiError('playground_not_found');
      }

      return toStepResponse(updatedRun, step);
    },

    async runSandboxStep(runId, input) {
      assertPlaygroundRunRuntimeGate(options.config);
      assertNoPlaygroundSecretBearingInput(runId);
      assertNoPlaygroundSecretBearingInput(input);

      const run = store.getRun(runId);

      if (!run) {
        throw new PlaygroundApiError('playground_not_found');
      }

      if (run.stepCount >= run.maxSteps) {
        throw new PlaygroundApiError('playground_max_steps');
      }

      const scenario = getScenario(run.scenarioId);
      const scenarioStep = getNextScenarioStep(scenario, run);
      const summary = await runPlaygroundSandboxTarget({
        enabled: options.config.enabled,
        executionMode: options.config.executionMode,
        allowProductionExecution: options.config.allowProductionExecution,
        targets: options.config.sandboxTargets,
        targetId: resolveSandboxTargetId(
          options.config,
          scenario.environment.providerProfile,
          input.targetId,
        ),
        providerProfile: scenario.environment.providerProfile,
        toolName: getSandboxToolName(scenarioStep),
        riskLevel: getSandboxRiskLevel(scenarioStep),
        simulateConfirmation: input.simulateConfirmation ?? false,
        defaultTimeoutMs: options.config.sandboxDefaultTimeoutMs,
      });

      throwForSandboxRunnerStatus(summary);

      const step = store.addStep(run.id, {
        scenarioStepId: scenarioStep.id,
        label: 'sandbox step summary',
        kind: 'sandbox_execution',
        decision: summary.decision,
        reasonCode: summary.reasonCode,
        mcpMessages: [],
        trace: createSandboxTraceSummary(summary),
      });
      const updatedRun = store.getRun(run.id);

      if (!updatedRun) {
        throw new PlaygroundApiError('playground_not_found');
      }

      return toStepResponse(updatedRun, step);
    },
  };
};
