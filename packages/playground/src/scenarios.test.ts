import { describe, expect, it } from 'vitest';

import { playgroundScenarios } from './scenarios.js';

const requiredScenarioIds = [
  'ai-client-oauth-start',
  'initialize',
  'tools-list',
  'allowed-tools-call',
  'denied-tools-call',
  'high-risk-confirmation-required',
  'rate-limit-blocked',
  'kill-switch-blocked',
  'reconnect-required',
] as const;

const expectedStableSerialization = JSON.stringify(
  [
    {
      id: 'ai-client-oauth-start',
      label: 'ai client oauth start',
      summary:
        'Shows a mock ai client beginning delegated access with a semantic authorization target and no credential exchange.',
      actor: {
        id: 'scenario_actor_ai_client',
        role: 'ai_client',
        clientProfile: 'desktop_connector',
        organizationLabel: 'synthetic workspace',
        permissionPosture: 'oauth_not_started',
      },
      environment: {
        id: 'scenario_environment_sandbox_oauth',
        mode: 'sandbox',
        providerProfile: 'mock_provider',
        featureFlags: ['oauth_start_enabled'],
        safetyGates: ['credential_redaction', 'simulation_only'],
      },
      steps: [
        {
          id: 'client-starts-oauth',
          label: 'client starts oauth',
          kind: 'client_request',
          input: {
            clientProfile: 'desktop_connector',
            requestedScopes: ['mock.read'],
            redirectTarget: 'semantic_authorization_target',
          },
          output: {
            authorizationState: 'pending_user_consent',
            nextAction: 'show_authorization_prompt',
          },
          expectedDecision: 'allow',
        },
        {
          id: 'gateway-returns-placeholder',
          label: 'gateway returns placeholder',
          kind: 'server_response',
          input: {
            authorizationState: 'pending_user_consent',
          },
          output: {
            redirectInstruction: 'open_mock_authorization_screen',
            credentialExchange: 'not_started',
          },
          expectedDecision: 'allow',
        },
      ],
    },
    {
      id: 'initialize',
      label: 'initialize',
      summary:
        'Shows a synthetic json-rpc initialize exchange between a mock mcp client and the playground gateway.',
      actor: {
        id: 'scenario_actor_reader',
        role: 'workspace_user',
        clientProfile: 'generic_mcp_client',
        organizationLabel: 'synthetic workspace',
        permissionPosture: 'read_only',
      },
      environment: {
        id: 'scenario_environment_mock_gateway',
        mode: 'mock',
        providerProfile: 'mock_provider',
        featureFlags: ['mcp_initialize'],
        safetyGates: ['simulation_only'],
      },
      steps: [
        {
          id: 'client-initialize-request',
          label: 'client initialize request',
          kind: 'client_request',
          input: {
            jsonrpc: '2.0',
            method: 'initialize',
            requestLabel: 'mock_request_initialize',
            capabilities: ['tools'],
          },
          output: {
            protocolState: 'initializing',
          },
          expectedDecision: 'allow',
        },
        {
          id: 'gateway-initialize-response',
          label: 'gateway initialize response',
          kind: 'server_response',
          input: {
            protocolState: 'initializing',
          },
          output: {
            serverLabel: 'playground_mock_gateway',
            capabilities: ['tools'],
          },
          expectedDecision: 'allow',
        },
      ],
    },
    {
      id: 'tools-list',
      label: 'tools/list',
      summary:
        'Shows a synthetic tools/list response with generic descriptors safe for screenshots and evidence.',
      actor: {
        id: 'scenario_actor_reader',
        role: 'workspace_user',
        clientProfile: 'generic_mcp_client',
        organizationLabel: 'synthetic workspace',
        permissionPosture: 'read_only',
      },
      environment: {
        id: 'scenario_environment_mock_tools',
        mode: 'mock',
        providerProfile: 'mock_provider',
        featureFlags: ['tool_catalog_enabled'],
        safetyGates: ['schema_only', 'simulation_only'],
      },
      steps: [
        {
          id: 'client-requests-tools',
          label: 'client requests tools',
          kind: 'client_request',
          input: {
            jsonrpc: '2.0',
            method: 'tools/list',
            requestLabel: 'mock_request_tools_list',
          },
          output: {
            requestedCatalog: 'synthetic_tools',
          },
          expectedDecision: 'allow',
        },
        {
          id: 'gateway-lists-tools',
          label: 'gateway lists tools',
          kind: 'server_response',
          input: {
            requestedCatalog: 'synthetic_tools',
          },
          output: {
            tools: [
              {
                name: 'mock_record.search',
                description: 'Search synthetic records.',
              },
              {
                name: 'mock_record.summarize',
                description: 'Summarize a synthetic record.',
              },
            ],
          },
          expectedDecision: 'allow',
        },
      ],
    },
    {
      id: 'allowed-tools-call',
      label: 'allowed tools/call',
      summary:
        'Shows a sanitized tools/call decision that is allowed by mock permissions and safety gates.',
      actor: {
        id: 'scenario_actor_operator',
        role: 'workspace_user',
        clientProfile: 'generic_mcp_client',
        organizationLabel: 'synthetic workspace',
        permissionPosture: 'approved_low_risk_tools',
      },
      environment: {
        id: 'scenario_environment_mock_runtime',
        mode: 'mock',
        providerProfile: 'mock_provider',
        featureFlags: ['tool_runtime_enabled'],
        safetyGates: ['policy_check', 'simulation_only'],
      },
      steps: [
        {
          id: 'client-calls-low-risk-tool',
          label: 'client calls low risk tool',
          kind: 'client_request',
          input: {
            method: 'tools/call',
            toolName: 'mock_record.search',
            argumentsProfile: 'synthetic_low_risk_lookup',
          },
          output: {
            runtimeIntent: 'read_synthetic_records',
          },
          expectedDecision: 'allow',
        },
        {
          id: 'gateway-allows-call',
          label: 'gateway allows call',
          kind: 'gateway_decision',
          input: {
            runtimeIntent: 'read_synthetic_records',
            permission: 'mock_record.read',
          },
          output: {
            decision: 'allow',
            reasonCode: 'permission_granted',
          },
          expectedDecision: 'allow',
        },
      ],
    },
    {
      id: 'denied-tools-call',
      label: 'denied tools/call',
      summary:
        'Shows a sanitized tools/call decision denied by mock policy without provider execution.',
      actor: {
        id: 'scenario_actor_reader',
        role: 'workspace_user',
        clientProfile: 'generic_mcp_client',
        organizationLabel: 'synthetic workspace',
        permissionPosture: 'read_only',
      },
      environment: {
        id: 'scenario_environment_mock_runtime',
        mode: 'mock',
        providerProfile: 'mock_provider',
        featureFlags: ['tool_runtime_enabled'],
        safetyGates: ['policy_check', 'simulation_only'],
      },
      steps: [
        {
          id: 'client-calls-restricted-tool',
          label: 'client calls restricted tool',
          kind: 'client_request',
          input: {
            method: 'tools/call',
            toolName: 'mock_record.update',
            argumentsProfile: 'synthetic_restricted_change',
          },
          output: {
            runtimeIntent: 'modify_synthetic_record',
          },
          expectedDecision: 'deny',
        },
        {
          id: 'gateway-denies-call',
          label: 'gateway denies call',
          kind: 'gateway_decision',
          input: {
            runtimeIntent: 'modify_synthetic_record',
            permission: 'mock_record.write',
          },
          output: {
            decision: 'deny',
            reasonCode: 'permission_denied',
          },
          expectedDecision: 'deny',
        },
      ],
    },
    {
      id: 'high-risk-confirmation-required',
      label: 'high-risk confirmation required',
      summary:
        'Shows a high-risk synthetic action paused for confirmation before any simulated execution.',
      actor: {
        id: 'scenario_actor_high_risk_operator',
        role: 'workspace_user',
        clientProfile: 'generic_mcp_client',
        organizationLabel: 'synthetic workspace',
        permissionPosture: 'approved_high_risk_with_confirmation',
      },
      environment: {
        id: 'scenario_environment_confirmations',
        mode: 'sandbox',
        providerProfile: 'mock_provider',
        featureFlags: ['confirmation_gate_enabled'],
        safetyGates: ['confirmation_required', 'simulation_only'],
      },
      steps: [
        {
          id: 'client-requests-high-risk-action',
          label: 'client requests high-risk action',
          kind: 'client_request',
          input: {
            method: 'tools/call',
            toolName: 'mock_record.bulk_change',
            argumentsProfile: 'synthetic_high_risk_batch',
          },
          output: {
            riskLevel: 'high',
          },
          expectedDecision: 'confirmation_required',
        },
        {
          id: 'gateway-pauses-for-confirmation',
          label: 'gateway pauses for confirmation',
          kind: 'safety_event',
          input: {
            riskLevel: 'high',
            confirmationPolicy: 'explicit_user_confirm',
          },
          output: {
            decision: 'confirmation_required',
            reasonCode: 'high_risk_confirmation_required',
          },
          expectedDecision: 'confirmation_required',
        },
      ],
    },
    {
      id: 'rate-limit-blocked',
      label: 'rate-limit blocked',
      summary:
        'Shows a synthetic quota decision that blocks a request after the playground limit is reached.',
      actor: {
        id: 'scenario_actor_operator',
        role: 'workspace_user',
        clientProfile: 'generic_mcp_client',
        organizationLabel: 'synthetic workspace',
        permissionPosture: 'approved_low_risk_tools',
      },
      environment: {
        id: 'scenario_environment_rate_limited',
        mode: 'sandbox',
        providerProfile: 'mock_provider',
        featureFlags: ['rate_limit_enabled'],
        safetyGates: ['quota_check', 'simulation_only'],
      },
      steps: [
        {
          id: 'client-exceeds-quota',
          label: 'client exceeds quota',
          kind: 'client_request',
          input: {
            method: 'tools/call',
            toolName: 'mock_record.search',
            quotaProfile: 'synthetic_workspace_limit_reached',
          },
          output: {
            quotaState: 'exhausted',
          },
          expectedDecision: 'blocked',
        },
        {
          id: 'gateway-blocks-for-rate-limit',
          label: 'gateway blocks for rate-limit',
          kind: 'gateway_decision',
          input: {
            quotaState: 'exhausted',
            limitWindow: 'synthetic_fixed_window',
          },
          output: {
            decision: 'blocked',
            reasonCode: 'rate_limit_exceeded',
          },
          expectedDecision: 'blocked',
        },
      ],
    },
    {
      id: 'kill-switch-blocked',
      label: 'kill-switch blocked',
      summary:
        'Shows a synthetic emergency disable decision that blocks runtime execution globally for a mock connector.',
      actor: {
        id: 'scenario_actor_operator',
        role: 'workspace_user',
        clientProfile: 'generic_mcp_client',
        organizationLabel: 'synthetic workspace',
        permissionPosture: 'approved_low_risk_tools',
      },
      environment: {
        id: 'scenario_environment_kill_switch',
        mode: 'sandbox',
        providerProfile: 'mock_provider',
        featureFlags: ['kill_switch_enabled'],
        safetyGates: ['emergency_disable', 'simulation_only'],
      },
      steps: [
        {
          id: 'client-calls-disabled-connector',
          label: 'client calls disabled connector',
          kind: 'client_request',
          input: {
            method: 'tools/call',
            toolName: 'mock_record.search',
            connectorState: 'synthetic_disabled',
          },
          output: {
            runtimeIntent: 'read_synthetic_records',
          },
          expectedDecision: 'blocked',
        },
        {
          id: 'gateway-blocks-for-kill-switch',
          label: 'gateway blocks for kill-switch',
          kind: 'gateway_decision',
          input: {
            connectorState: 'synthetic_disabled',
            safetyGate: 'emergency_disable',
          },
          output: {
            decision: 'blocked',
            reasonCode: 'kill_switch_active',
          },
          expectedDecision: 'blocked',
        },
      ],
    },
    {
      id: 'reconnect-required',
      label: 'reconnect required',
      summary:
        'Shows a synthetic expired connection state that requires reconnect before further simulated calls.',
      actor: {
        id: 'scenario_actor_operator',
        role: 'workspace_user',
        clientProfile: 'generic_mcp_client',
        organizationLabel: 'synthetic workspace',
        permissionPosture: 'approved_low_risk_tools',
      },
      environment: {
        id: 'scenario_environment_reconnect',
        mode: 'sandbox',
        providerProfile: 'mock_provider',
        featureFlags: ['reconnect_gate_enabled'],
        safetyGates: ['connection_health_check', 'simulation_only'],
      },
      steps: [
        {
          id: 'client-calls-expired-connection',
          label: 'client calls expired connection',
          kind: 'client_request',
          input: {
            method: 'tools/call',
            toolName: 'mock_record.search',
            connectionState: 'synthetic_expired',
          },
          output: {
            runtimeIntent: 'read_synthetic_records',
          },
          expectedDecision: 'reconnect_required',
        },
        {
          id: 'gateway-requires-reconnect',
          label: 'gateway requires reconnect',
          kind: 'gateway_decision',
          input: {
            connectionState: 'synthetic_expired',
            healthCheck: 'reconnect_required',
          },
          output: {
            decision: 'reconnect_required',
            reasonCode: 'provider_reconnect_required',
          },
          expectedDecision: 'reconnect_required',
        },
      ],
    },
  ],
  null,
  2,
);

const unsafePatterns = [
  /https?:\/\/(?!example\.invalid\b)[^\s"]+/iu,
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/iu,
  /\bauthorization\s*:\s*bearer\s+[A-Za-z0-9._~+/=-]+/iu,
  /\b(?:access|refresh|bearer|session|service|npm)[_-]?token\b/iu,
  /\b(?:api[_-]?key|authorization[_-]?code|auth[_-]?code|cookie|password)\b/iu,
  /\b(?:clientSecret|client_secret)\b/u,
  /"secret"\s*:/iu,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/u,
  /\b(?:sk-[A-Za-z0-9]{8,}|ghp_[A-Za-z0-9_]{8,}|xoxb-[A-Za-z0-9-]{8,}|AKIA[0-9A-Z]{16})\b/u,
  /\b(?:postgres|postgresql|mysql|mongodb|redis):\/\/[^\s"]+/iu,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/u,
  /\b(?:raw[_-]?provider[_-]?payload|raw[_-]?prompt|raw[_-]?mcp[_-]?tool[_-]?args)\b/iu,
] as const;

const expectConsistentProfilesById = (
  profiles: readonly { readonly id: string }[],
  profileLabel: string,
) => {
  const serializedProfilesById = new Map<string, string>();

  for (const profile of profiles) {
    const serializedProfile = JSON.stringify(profile);
    const existingSerializedProfile = serializedProfilesById.get(profile.id);

    if (existingSerializedProfile === undefined) {
      serializedProfilesById.set(profile.id, serializedProfile);
      continue;
    }

    expect(serializedProfile, `${profileLabel} ${profile.id}`).toBe(existingSerializedProfile);
  }
};

describe('playground scenario catalog', () => {
  it('exports the required scenarios in deterministic order', () => {
    expect(playgroundScenarios.map((scenario) => scenario.id)).toEqual(requiredScenarioIds);
  });

  it('uses unique scenario ids and unique step ids within each scenario', () => {
    const scenarioIds = playgroundScenarios.map((scenario) => scenario.id);

    expect(new Set(scenarioIds).size).toBe(scenarioIds.length);

    for (const scenario of playgroundScenarios) {
      expect(scenario.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
      expect(scenario.label).toBe(scenario.label.toLowerCase());
      expect(scenario.actor.id).toMatch(/^scenario_actor_[a-z0-9_]+$/u);
      expect(scenario.environment.id).toMatch(/^scenario_environment_[a-z0-9_]+$/u);
      expect(scenario.steps.length).toBeGreaterThan(0);

      const stepIds = scenario.steps.map((step) => step.id);
      expect(new Set(stepIds).size).toBe(stepIds.length);
      for (const step of scenario.steps) {
        expect(step.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
        expect(step.label).toBe(step.label.toLowerCase());
      }
    }
  });

  it('keeps repeated actor and environment ids profile-identical', () => {
    expectConsistentProfilesById(
      playgroundScenarios.map((scenario) => scenario.actor),
      'actor',
    );
    expectConsistentProfilesById(
      playgroundScenarios.map((scenario) => scenario.environment),
      'environment',
    );
  });

  it('serializes to the stable expected catalog', () => {
    const firstSerialization = JSON.stringify(playgroundScenarios, null, 2);
    const secondSerialization = JSON.stringify(playgroundScenarios, null, 2);

    expect(secondSerialization).toBe(firstSerialization);
    expect(firstSerialization).toBe(expectedStableSerialization);
  });

  it('does not serialize sensitive or real-data patterns', () => {
    const serializedCatalog = JSON.stringify(playgroundScenarios);

    for (const unsafePattern of unsafePatterns) {
      expect(serializedCatalog).not.toMatch(unsafePattern);
    }
  });
});
