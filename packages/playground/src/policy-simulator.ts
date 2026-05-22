import type {
  PlaygroundMcpSafeJsonObject,
  PlaygroundPolicyDecision,
  PlaygroundPolicyDecisionKind,
  PlaygroundPolicyDecisionTraceStep,
  PlaygroundPolicyGate,
  PlaygroundPolicyInput,
  PlaygroundPolicyReasonCode,
  PlaygroundPolicyRequiredAction,
  PlaygroundPolicyTraceOutcome,
} from './types.js';
import { assertPlaygroundMcpJsonValueIsSafe } from './mcp-client-simulator.js';

const decisionExplanations = {
  allowed:
    'The simulated tool call is allowed because playground, execution, connection, quota, permission, provider scope, and confirmation gates passed.',
  denied_missing_permission:
    'The simulated tool call is denied because the actor is missing the required playground tool permission.',
  denied_missing_provider_scope:
    'The simulated tool call is denied because the actor connection is missing a required synthetic provider scope.',
  confirmation_required:
    'The simulated tool call is paused because high-risk actions require explicit simulated confirmation before execution.',
  rate_limit_blocked:
    'The simulated tool call is blocked because the synthetic playground rate limit has been reached.',
  kill_switch_blocked:
    'The simulated tool call is blocked because the connector kill switch is active.',
  reconnect_required:
    'The simulated tool call is blocked until the synthetic provider connection is reconnected.',
  playground_disabled:
    'The simulated tool call is blocked because the playground is disabled.',
  production_execution_blocked:
    'The simulated tool call is blocked because production execution is not allowed in the playground.',
} as const satisfies Record<PlaygroundPolicyDecisionKind, string>;

type DecisionDefinition = {
  readonly decision: PlaygroundPolicyDecisionKind;
  readonly reasonCode: PlaygroundPolicyReasonCode;
  readonly requiredAction: PlaygroundPolicyRequiredAction;
  readonly gate: PlaygroundPolicyGate;
  readonly outcome: PlaygroundPolicyTraceOutcome;
};

const decisionDefinitions = {
  allowed: {
    decision: 'allowed',
    reasonCode: 'permission_and_scope_allowed',
    requiredAction: 'none',
    gate: 'allow',
    outcome: 'passed',
  },
  denied_missing_permission: {
    decision: 'denied_missing_permission',
    reasonCode: 'missing_tool_permission',
    requiredAction: 'grant_tool_permission',
    gate: 'tool_permission',
    outcome: 'blocked',
  },
  denied_missing_provider_scope: {
    decision: 'denied_missing_provider_scope',
    reasonCode: 'missing_provider_scope',
    requiredAction: 'grant_provider_scope',
    gate: 'provider_scope',
    outcome: 'blocked',
  },
  confirmation_required: {
    decision: 'confirmation_required',
    reasonCode: 'high_risk_confirmation_required',
    requiredAction: 'confirm_high_risk_action',
    gate: 'confirmation',
    outcome: 'requires_action',
  },
  rate_limit_blocked: {
    decision: 'rate_limit_blocked',
    reasonCode: 'rate_limit_exceeded',
    requiredAction: 'wait_for_rate_limit_window',
    gate: 'rate_limit',
    outcome: 'blocked',
  },
  kill_switch_blocked: {
    decision: 'kill_switch_blocked',
    reasonCode: 'connector_kill_switch_active',
    requiredAction: 'disable_connector_kill_switch',
    gate: 'kill_switch',
    outcome: 'blocked',
  },
  reconnect_required: {
    decision: 'reconnect_required',
    reasonCode: 'provider_reconnect_required',
    requiredAction: 'reconnect_provider',
    gate: 'provider_reconnect',
    outcome: 'blocked',
  },
  playground_disabled: {
    decision: 'playground_disabled',
    reasonCode: 'playground_disabled',
    requiredAction: 'enable_playground',
    gate: 'playground_enabled',
    outcome: 'blocked',
  },
  production_execution_blocked: {
    decision: 'production_execution_blocked',
    reasonCode: 'production_execution_blocked',
    requiredAction: 'use_simulation_or_sandbox',
    gate: 'production_execution',
    outcome: 'blocked',
  },
} as const satisfies Record<PlaygroundPolicyDecisionKind, DecisionDefinition>;

const hasEveryValue = (availableValues: readonly string[], requiredValues: readonly string[]) =>
  requiredValues.every((requiredValue) => availableValues.includes(requiredValue));

const createTraceMetadata = (input: PlaygroundPolicyInput): PlaygroundMcpSafeJsonObject => ({
  scenarioId: input.request.scenarioId,
  actorId: input.actor.id,
  connectorId: input.connector.id,
  toolName: input.tool.name,
  permission: input.tool.requiredPermission,
  riskLevel: input.tool.riskLevel,
  executionMode: input.executionMode,
  requestedExecutionEnvironment: input.runtime.requestedExecutionEnvironment,
  requiredProviderScopes: input.tool.requiredProviderScopes,
  grantedProviderScopes: input.actor.grantedProviderScopes,
  rateLimitState: input.runtime.rateLimitState,
  killSwitchState: input.connector.killSwitchState,
  connectionState: input.connector.connectionState,
  confirmationState: input.runtime.confirmationState,
});

const createTraceStep = (
  traceIndex: number,
  gate: PlaygroundPolicyGate,
  outcome: PlaygroundPolicyTraceOutcome,
  reasonCode: PlaygroundPolicyReasonCode,
  explanation: string,
  metadata: PlaygroundMcpSafeJsonObject,
): PlaygroundPolicyDecisionTraceStep => ({
  id: `trace_${String(traceIndex).padStart(3, '0')}`,
  gate,
  outcome,
  reasonCode,
  explanation,
  metadata,
});

const createDecision = (
  input: PlaygroundPolicyInput,
  definition: DecisionDefinition,
  trace: readonly PlaygroundPolicyDecisionTraceStep[],
): PlaygroundPolicyDecision => {
  const explanation = decisionExplanations[definition.decision];
  const decision: PlaygroundPolicyDecision = {
    decision: definition.decision,
    allowed: definition.decision === 'allowed',
    canExecute: definition.decision === 'allowed',
    reasonCode: definition.reasonCode,
    explanation,
    requiredAction: definition.requiredAction,
    trace,
    safeSummary: {
      decision: definition.decision,
      reasonCode: definition.reasonCode,
      scenarioId: input.request.scenarioId,
      requestLabel: input.request.requestLabel,
      connectorId: input.connector.id,
      toolName: input.tool.name,
      argumentsProfile: input.request.argumentsProfile,
    },
  };

  assertPlaygroundMcpJsonValueIsSafe(decision);
  return decision;
};

/** Simulates local playground permission and runtime safety decisions without external execution. */
export const simulatePlaygroundPolicyDecision = (input: PlaygroundPolicyInput): PlaygroundPolicyDecision => {
  assertPlaygroundMcpJsonValueIsSafe(input);

  const metadata = createTraceMetadata(input);
  const trace: PlaygroundPolicyDecisionTraceStep[] = [];
  const addTrace = (
    gate: PlaygroundPolicyGate,
    outcome: PlaygroundPolicyTraceOutcome,
    reasonCode: PlaygroundPolicyReasonCode,
    explanation: string,
  ) => {
    trace.push(createTraceStep(trace.length + 1, gate, outcome, reasonCode, explanation, metadata));
  };
  const block = (decisionKind: PlaygroundPolicyDecisionKind): PlaygroundPolicyDecision => {
    const definition = decisionDefinitions[decisionKind];
    addTrace(definition.gate, definition.outcome, definition.reasonCode, decisionExplanations[decisionKind]);
    return createDecision(input, definition, trace);
  };
  const pass = (gate: PlaygroundPolicyGate): void => {
    addTrace(gate, 'passed', 'permission_and_scope_allowed', `${gate} gate passed.`);
  };

  if (!input.playgroundEnabled) {
    return block('playground_disabled');
  }
  pass('playground_enabled');

  if (
    input.executionMode === 'production' ||
    input.runtime.requestedExecutionEnvironment === 'production' ||
    input.allowProductionExecution
  ) {
    return block('production_execution_blocked');
  }
  pass('production_execution');

  if (input.connector.killSwitchState === 'active') {
    return block('kill_switch_blocked');
  }
  pass('kill_switch');

  if (input.connector.connectionState === 'reconnect_required') {
    return block('reconnect_required');
  }
  pass('provider_reconnect');

  if (input.runtime.rateLimitState === 'blocked') {
    return block('rate_limit_blocked');
  }
  pass('rate_limit');

  if (!input.actor.grantedPermissions.includes(input.tool.requiredPermission)) {
    return block('denied_missing_permission');
  }
  pass('tool_permission');

  if (!hasEveryValue(input.actor.grantedProviderScopes, input.tool.requiredProviderScopes)) {
    return block('denied_missing_provider_scope');
  }
  pass('provider_scope');

  if (input.tool.riskLevel === 'high' && input.runtime.confirmationState !== 'confirmed') {
    return block('confirmation_required');
  }
  pass('confirmation');

  const allowDefinition = decisionDefinitions.allowed;
  addTrace(allowDefinition.gate, allowDefinition.outcome, allowDefinition.reasonCode, decisionExplanations.allowed);
  return createDecision(input, allowDefinition, trace);
};
