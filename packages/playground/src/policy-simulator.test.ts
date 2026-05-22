import { describe, expect, it } from 'vitest';

import type {
  PlaygroundPolicyConnectorContext,
  PlaygroundPolicyDecisionKind,
  PlaygroundPolicyInput,
} from './index.js';
import { simulatePlaygroundPolicyDecision } from './index.js';

type Assert<T extends true> = T;
type _ConnectorContextExcludesSandboxSafe = Assert<
  'sandboxSafe' extends keyof PlaygroundPolicyConnectorContext ? false : true
>;

const basePolicyInput = {
  playgroundEnabled: true,
  executionMode: 'simulation',
  allowProductionExecution: false,
  actor: {
    id: 'synthetic_actor_operator',
    label: 'Synthetic operator',
    grantedPermissions: ['mock_record_read'],
    grantedProviderScopes: ['mock_records_read'],
  },
  connector: {
    id: 'synthetic_connector_records',
    label: 'Synthetic records connector',
    killSwitchState: 'inactive',
    connectionState: 'connected',
  },
  tool: {
    name: 'mock_search_records',
    label: 'Mock search records',
    requiredPermission: 'mock_record_read',
    requiredProviderScopes: ['mock_records_read'],
    riskLevel: 'low',
  },
  runtime: {
    requestedExecutionEnvironment: 'mock',
    rateLimitState: 'available',
    confirmationState: 'not_required',
  },
  request: {
    scenarioId: 'allowed-tools-call',
    requestLabel: 'mock_policy_request_allowed',
    argumentsProfile: 'synthetic_low_risk_lookup',
  },
} as const satisfies PlaygroundPolicyInput;

type PolicyInputOverrides = Partial<
  Omit<PlaygroundPolicyInput, 'actor' | 'connector' | 'request' | 'runtime' | 'tool'>
> & {
  readonly actor?: Partial<PlaygroundPolicyInput['actor']>;
  readonly connector?: Partial<PlaygroundPolicyInput['connector']>;
  readonly request?: Partial<PlaygroundPolicyInput['request']>;
  readonly runtime?: Partial<PlaygroundPolicyInput['runtime']>;
  readonly tool?: Partial<PlaygroundPolicyInput['tool']>;
};

const makePolicyInput = (overrides: PolicyInputOverrides = {}): PlaygroundPolicyInput => ({
  ...basePolicyInput,
  ...overrides,
  actor: {
    ...basePolicyInput.actor,
    ...overrides.actor,
  },
  connector: {
    ...basePolicyInput.connector,
    ...overrides.connector,
  },
  runtime: {
    ...basePolicyInput.runtime,
    ...overrides.runtime,
  },
  tool: {
    ...basePolicyInput.tool,
    ...overrides.tool,
  },
  request: {
    ...basePolicyInput.request,
    ...overrides.request,
  },
});

type DecisionCase<DecisionKind extends PlaygroundPolicyDecisionKind = PlaygroundPolicyDecisionKind> = {
  readonly name: string;
  readonly input: PlaygroundPolicyInput;
  readonly expectedDecision: DecisionKind;
  readonly expectedReasonCode: ReturnType<typeof simulatePlaygroundPolicyDecision>['reasonCode'];
  readonly expectedRequiredAction: ReturnType<typeof simulatePlaygroundPolicyDecision>['requiredAction'];
  readonly expectedAllowed: boolean;
};

type DecisionCasesByKind = {
  readonly [DecisionKind in PlaygroundPolicyDecisionKind]: DecisionCase<DecisionKind>;
};

const decisionCases = {
  allowed: {
    name: 'allows a safe low-risk simulated call',
    input: makePolicyInput(),
    expectedDecision: 'allowed',
    expectedReasonCode: 'permission_and_scope_allowed',
    expectedRequiredAction: 'none',
    expectedAllowed: true,
  },
  denied_missing_permission: {
    name: 'denies when the actor is missing the required tool permission',
    input: makePolicyInput({
      actor: {
        grantedPermissions: [],
      },
    }),
    expectedDecision: 'denied_missing_permission',
    expectedReasonCode: 'missing_tool_permission',
    expectedRequiredAction: 'grant_tool_permission',
    expectedAllowed: false,
  },
  denied_missing_provider_scope: {
    name: 'denies when the actor is missing a required provider scope',
    input: makePolicyInput({
      actor: {
        grantedProviderScopes: [],
      },
    }),
    expectedDecision: 'denied_missing_provider_scope',
    expectedReasonCode: 'missing_provider_scope',
    expectedRequiredAction: 'grant_provider_scope',
    expectedAllowed: false,
  },
  confirmation_required: {
    name: 'requires confirmation for unconfirmed high-risk calls',
    input: makePolicyInput({
      tool: {
        riskLevel: 'high',
      },
      runtime: {
        confirmationState: 'required_not_confirmed',
      },
    }),
    expectedDecision: 'confirmation_required',
    expectedReasonCode: 'high_risk_confirmation_required',
    expectedRequiredAction: 'confirm_high_risk_action',
    expectedAllowed: false,
  },
  rate_limit_blocked: {
    name: 'blocks when the synthetic rate limit is reached',
    input: makePolicyInput({
      runtime: {
        rateLimitState: 'blocked',
      },
    }),
    expectedDecision: 'rate_limit_blocked',
    expectedReasonCode: 'rate_limit_exceeded',
    expectedRequiredAction: 'wait_for_rate_limit_window',
    expectedAllowed: false,
  },
  kill_switch_blocked: {
    name: 'blocks when the connector kill switch is active',
    input: makePolicyInput({
      connector: {
        killSwitchState: 'active',
      },
    }),
    expectedDecision: 'kill_switch_blocked',
    expectedReasonCode: 'connector_kill_switch_active',
    expectedRequiredAction: 'disable_connector_kill_switch',
    expectedAllowed: false,
  },
  reconnect_required: {
    name: 'blocks when provider reconnect is required',
    input: makePolicyInput({
      connector: {
        connectionState: 'reconnect_required',
      },
    }),
    expectedDecision: 'reconnect_required',
    expectedReasonCode: 'provider_reconnect_required',
    expectedRequiredAction: 'reconnect_provider',
    expectedAllowed: false,
  },
  playground_disabled: {
    name: 'blocks when the playground is disabled',
    input: makePolicyInput({
      playgroundEnabled: false,
    }),
    expectedDecision: 'playground_disabled',
    expectedReasonCode: 'playground_disabled',
    expectedRequiredAction: 'enable_playground',
    expectedAllowed: false,
  },
  production_execution_blocked: {
    name: 'blocks when production execution is requested',
    input: makePolicyInput({
      executionMode: 'production',
      runtime: {
        requestedExecutionEnvironment: 'production',
      },
    }),
    expectedDecision: 'production_execution_blocked',
    expectedReasonCode: 'production_execution_blocked',
    expectedRequiredAction: 'use_simulation_or_sandbox',
    expectedAllowed: false,
  },
} as const satisfies DecisionCasesByKind;

const requiredDecisionKinds = Object.keys(decisionCases) as readonly PlaygroundPolicyDecisionKind[];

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

const expectSafeSerializedPolicyDecision = (value: unknown) => {
  const serialized = JSON.stringify(value);

  for (const unsafePattern of unsafeSerializedPatterns) {
    expect(serialized).not.toMatch(unsafePattern);
  }
};

describe('playground policy simulator contract', () => {
  it('exports every required decision kind through deterministic simulations', () => {
    const decision = simulatePlaygroundPolicyDecision(basePolicyInput);

    expect(requiredDecisionKinds).toContain(decision.decision);
    expect(decision.decision).toBe('allowed');
  });

  it('allows a simulated low-risk tool call when every safety gate passes', () => {
    const decision = simulatePlaygroundPolicyDecision(basePolicyInput);

    expect(decision).toMatchObject({
      decision: 'allowed',
      allowed: true,
      canExecute: true,
      reasonCode: 'permission_and_scope_allowed',
      requiredAction: 'none',
      explanation:
        'The simulated tool call is allowed because playground, execution, connection, quota, permission, provider scope, and confirmation gates passed.',
    });
    expect(decision.trace.map((step) => step.gate)).toEqual([
      'playground_enabled',
      'production_execution',
      'kill_switch',
      'provider_reconnect',
      'rate_limit',
      'tool_permission',
      'provider_scope',
      'confirmation',
      'allow',
    ]);
    expect(decision.trace.map((step) => step.id)).toEqual([
      'trace_001',
      'trace_002',
      'trace_003',
      'trace_004',
      'trace_005',
      'trace_006',
      'trace_007',
      'trace_008',
      'trace_009',
    ]);
  });
});

describe('playground policy simulator decisions', () => {
  it.each(Object.values(decisionCases))(
    '$name',
    ({ input, expectedAllowed, expectedDecision, expectedReasonCode, expectedRequiredAction }) => {
      const decision = simulatePlaygroundPolicyDecision(input);

      expect(decision.decision).toBe(expectedDecision);
      expect(decision.reasonCode).toBe(expectedReasonCode);
      expect(decision.requiredAction).toBe(expectedRequiredAction);
      expect(decision.allowed).toBe(expectedAllowed);
      expect(decision.canExecute).toBe(expectedAllowed);
      expect(decision.explanation).toBeTruthy();
      expect(decision.trace.length).toBeGreaterThan(0);
      expect(decision.trace.at(-1)?.reasonCode).toBe(expectedReasonCode);
    },
  );

  it('blocks production execution even when allowProductionExecution is true', () => {
    const decision = simulatePlaygroundPolicyDecision(
      makePolicyInput({
        allowProductionExecution: true,
      }),
    );

    expect(decision.decision).toBe('production_execution_blocked');
    expect(decision.reasonCode).toBe('production_execution_blocked');
  });

  it('allows a high-risk simulated call after explicit simulated confirmation', () => {
    const decision = simulatePlaygroundPolicyDecision(
      makePolicyInput({
        tool: {
          riskLevel: 'high',
        },
        runtime: {
          confirmationState: 'confirmed',
        },
      }),
    );

    expect(decision.decision).toBe('allowed');
    expect(decision.allowed).toBe(true);
    expect(decision.trace.map((step) => step.gate)).toContain('confirmation');
  });
});

describe('playground policy simulator data hygiene', () => {
  it('returns byte-for-byte deterministic decisions for repeated inputs', () => {
    for (const { input } of Object.values(decisionCases)) {
      const firstDecision = simulatePlaygroundPolicyDecision(input);
      const secondDecision = simulatePlaygroundPolicyDecision(input);

      expect(JSON.stringify(secondDecision)).toBe(JSON.stringify(firstDecision));
    }
  });

  it('serializes every decision without unsafe data patterns', () => {
    for (const { input } of Object.values(decisionCases)) {
      const decision = simulatePlaygroundPolicyDecision(input);

      expectSafeSerializedPolicyDecision(decision);
    }
  });

  it('keeps trace metadata sanitized and synthetic', () => {
    const decision = simulatePlaygroundPolicyDecision(basePolicyInput);

    for (const traceStep of decision.trace) {
      expect(traceStep.metadata).toMatchObject({
        scenarioId: 'allowed-tools-call',
        actorId: 'synthetic_actor_operator',
        connectorId: 'synthetic_connector_records',
        toolName: 'mock_search_records',
      });
      expectSafeSerializedPolicyDecision(traceStep);
    }
  });

  it('rejects unsafe policy input without echoing secret values', () => {
    const unsafeSecret = 'Bearer secret-token-value';
    const unsafeInput = makePolicyInput({
      request: {
        argumentsProfile: unsafeSecret,
      },
    });

    expect(() => simulatePlaygroundPolicyDecision(unsafeInput)).toThrow(
      'Unsafe playground MCP JSON value.',
    );

    try {
      simulatePlaygroundPolicyDecision(unsafeInput);
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).not.toContain(unsafeSecret);
    }
  });

  it('rejects raw prompt, provider payload, and raw tool-argument markers in policy input', () => {
    const unsafeInputs = [
      makePolicyInput({
        request: {
          argumentsProfile: 'raw_prompt',
        },
      }),
      makePolicyInput({
        request: {
          argumentsProfile: 'raw_provider_payload',
        },
      }),
      makePolicyInput({
        request: {
          argumentsProfile: 'raw_tool_args',
        },
      }),
    ];

    for (const unsafeInput of unsafeInputs) {
      expect(() => simulatePlaygroundPolicyDecision(unsafeInput)).toThrow(
        'Unsafe playground MCP JSON value.',
      );
    }
  });
});

describe('playground policy simulator gate precedence', () => {
  it('evaluates playground disabled before production execution', () => {
    const decision = simulatePlaygroundPolicyDecision(
      makePolicyInput({
        playgroundEnabled: false,
        executionMode: 'production',
        runtime: {
          requestedExecutionEnvironment: 'production',
        },
      }),
    );

    expect(decision.decision).toBe('playground_disabled');
    expect(decision.trace.map((step) => step.gate)).toEqual(['playground_enabled']);
  });

  it('evaluates kill switch before reconnect and rate limit gates', () => {
    const decision = simulatePlaygroundPolicyDecision(
      makePolicyInput({
        connector: {
          killSwitchState: 'active',
          connectionState: 'reconnect_required',
        },
        runtime: {
          rateLimitState: 'blocked',
        },
      }),
    );

    expect(decision.decision).toBe('kill_switch_blocked');
    expect(decision.trace.map((step) => step.gate)).toEqual([
      'playground_enabled',
      'production_execution',
      'kill_switch',
    ]);
  });

  it('evaluates missing permission before missing provider scope', () => {
    const decision = simulatePlaygroundPolicyDecision(
      makePolicyInput({
        actor: {
          grantedPermissions: [],
          grantedProviderScopes: [],
        },
      }),
    );

    expect(decision.decision).toBe('denied_missing_permission');
    expect(decision.trace.map((step) => step.gate)).toEqual([
      'playground_enabled',
      'production_execution',
      'kill_switch',
      'provider_reconnect',
      'rate_limit',
      'tool_permission',
    ]);
  });
});
