import {
  createPlaygroundMcpConversationExample,
  playgroundScenarios,
  simulatePlaygroundPolicyDecision,
} from '@pine-connect/playground';

import type { PlaygroundExecutionMode, PlaygroundScenario } from '@pine-connect/playground';

type WorkbenchModelInput = {
  enabled: boolean;
  executionMode: PlaygroundExecutionMode;
  allowProductionExecution: boolean;
};

const selectedScenarioId = 'allowed-tools-call' as const;

const connector = {
  id: 'mock_records_connector',
  label: 'Mock records connector',
  connectionState: 'connected',
} as const;

const tool = {
  name: 'mock_search_records',
  label: 'Mock search records',
  requiredPermission: 'mock_record_read',
  requiredProviderScopes: ['mock_records_read'],
  riskLevel: 'low',
} as const;

const normalizeScenarioValue = (value: unknown): unknown => {
  if (value === 'mock_record.search') {
    return tool.name;
  }

  if (value === 'mock_record.read') {
    return tool.requiredPermission;
  }

  if (Array.isArray(value)) {
    return value.map(normalizeScenarioValue);
  }

  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, normalizeScenarioValue(item)]),
    );
  }

  return value;
};

const normalizeDisplayScenario = (scenario: PlaygroundScenario): PlaygroundScenario => ({
  ...scenario,
  steps: scenario.steps.map((step) => ({
    ...step,
    input: normalizeScenarioValue(step.input) as typeof step.input,
    output: normalizeScenarioValue(step.output) as typeof step.output,
  })),
});

/**
 * Creates deterministic, sanitized display data for the standalone playground workbench.
 */
export const createPlaygroundWorkbenchModel = (input: WorkbenchModelInput) => {
  const scenarios = playgroundScenarios.map(normalizeDisplayScenario);
  const scenario = scenarios.find((item) => item.id === selectedScenarioId) ?? scenarios[0];
  if (!scenario) {
    throw new Error('Playground workbench requires at least one display scenario.');
  }

  const transcript = createPlaygroundMcpConversationExample('generic_mcp_client');
  const requestedExecutionEnvironment = input.executionMode === 'sandbox' ? 'sandbox' : 'mock';
  const decision = simulatePlaygroundPolicyDecision({
    playgroundEnabled: input.enabled,
    executionMode: input.executionMode,
    allowProductionExecution: input.allowProductionExecution,
    actor: {
      id: scenario.actor.id,
      label: scenario.actor.role,
      grantedPermissions: ['mock_record_read'],
      grantedProviderScopes: ['mock_records_read'],
    },
    connector: {
      id: connector.id,
      label: connector.label,
      killSwitchState: 'inactive',
      connectionState: 'connected',
    },
    tool,
    runtime: {
      requestedExecutionEnvironment,
      rateLimitState: 'available',
      confirmationState: 'not_required',
    },
    request: {
      scenarioId: scenario.id,
      requestLabel: 'synthetic_preview_request',
      argumentsProfile: 'synthetic_low_risk_lookup',
    },
  });

  return {
    selectedScenarioId: scenario.id,
    scenario,
    scenarios,
    actorContext: scenario.actor,
    environmentContext: scenario.environment,
    connector,
    tool,
    transcript,
    executionMode: input.executionMode,
    jsonRpcPreview: transcript.messages.map((message) => ({
      label: message.label,
      request: message.request,
      notification: message.notification,
      response: message.response,
    })),
    decision,
    executionModeLabel:
      input.executionMode === 'sandbox' ? 'Sandbox local/mock mode' : 'Simulation preview',
    executionModeTone: input.executionMode === 'sandbox' ? 'is-sandbox' : 'is-simulation',
    executionModeDetail:
      input.executionMode === 'sandbox'
        ? 'Sandbox local/mock mode uses local mock data only; production providers remain blocked.'
        : 'Simulation preview is read-only and shows deterministic policy and transcript output.',
    disabledState: {
      enabled: input.enabled,
      label: input.enabled ? 'Playground enabled' : 'Playground disabled',
      detail: input.enabled
        ? 'Controls and actions are preview-only until server routes are added.'
        : 'Set PLAYGROUND_ENABLED=true to show enabled status; controls remain preview-only until server routes are added.',
    },
    productionExecutionLabel: input.allowProductionExecution
      ? 'Production execution rejected'
      : 'Production execution blocked',
    evidencePreview: {
      title: 'Synthetic evidence preview',
      summary:
        'Preview includes scenario id, client profile, policy reason code, and sanitized trace count. It excludes raw prompts, raw tool arguments, provider payloads, tokens, and cookies.',
      traceCount: decision.trace.length,
    },
  };
};

export type PlaygroundWorkbenchModel = ReturnType<typeof createPlaygroundWorkbenchModel>;
