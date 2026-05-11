import type { RuntimeSafetyDenialReason } from './security-ports.js';

/**
 * Supported kill-switch scope levels for emergency runtime disables.
 */
export type KillSwitchScope = 'provider' | 'mcp_server' | 'endpoint' | 'tool';

/**
 * Runtime target identifiers used to match emergency kill switches.
 */
export interface KillSwitchTarget {
  /** Provider registry slug. */
  providerSlug: string;
  /** MCP server registry slug. */
  mcpServerSlug?: string;
  /** Provider endpoint identifier. */
  endpointId?: string;
  /** Tool registry slug. */
  toolSlug?: string;
}

/**
 * Kill-switch record data consumed by the pure policy evaluator.
 */
export interface KillSwitchRecord {
  /** Stable kill-switch identifier. */
  id: string;
  /** Scope level controlled by this kill switch. */
  scope: KillSwitchScope;
  /** Provider registry slug this record applies to. */
  providerSlug: string;
  /** MCP server registry slug this record applies to, when scoped below provider. */
  mcpServerSlug?: string;
  /** Endpoint identifier this record applies to, when endpoint-scoped. */
  endpointId?: string;
  /** Tool slug this record applies to, when tool-scoped. */
  toolSlug?: string;
  /** Whether this emergency control is currently active. */
  active: boolean;
  /** Operator-provided reason retained by storage or audit layers. */
  reason: string;
}

/**
 * Input for evaluating kill-switch records against a runtime target.
 */
export interface EvaluateKillSwitchDecisionInput {
  /** Runtime target being checked. */
  target: KillSwitchTarget;
  /** Candidate kill-switch records from the caller's data source. */
  records: KillSwitchRecord[];
}

/**
 * Allow decision returned when no active matching kill switch applies.
 */
export interface KillSwitchAllowDecision {
  /** Whether the runtime action may proceed. */
  allowed: true;
}

/**
 * Deny decision returned when an active matching kill switch applies.
 */
export interface KillSwitchDenyDecision {
  /** Whether the runtime action may proceed. */
  allowed: false;
  /** Safe policy reason for the denial. */
  reason: Extract<RuntimeSafetyDenialReason, 'emergency_kill_switch_active'>;
  /** Identifier of the kill switch that caused the denial. */
  killSwitchId: string;
  /** Scope level of the kill switch that caused the denial. */
  scope: KillSwitchScope;
}

/**
 * Result of evaluating emergency kill-switch records.
 */
export type KillSwitchDecision = KillSwitchAllowDecision | KillSwitchDenyDecision;

const scopeSpecificity: Record<KillSwitchScope, number> = {
  provider: 1,
  mcp_server: 2,
  endpoint: 3,
  tool: 4,
};

/**
 * Evaluates active kill-switch records and denies with the most specific match.
 */
export function evaluateKillSwitchDecision(
  input: EvaluateKillSwitchDecisionInput,
): KillSwitchDecision {
  const match = input.records
    .filter((record) => record.active && matchesKillSwitch(input.target, record))
    .sort((left, right) => scopeSpecificity[right.scope] - scopeSpecificity[left.scope])[0];

  if (!match) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: 'emergency_kill_switch_active',
    killSwitchId: match.id,
    scope: match.scope,
  };
}

function matchesKillSwitch(target: KillSwitchTarget, record: KillSwitchRecord): boolean {
  if (record.providerSlug !== target.providerSlug) {
    return false;
  }

  if (record.scope === 'provider') {
    return true;
  }

  if (record.mcpServerSlug === undefined || record.mcpServerSlug !== target.mcpServerSlug) {
    return false;
  }

  if (record.scope === 'mcp_server') {
    return true;
  }

  if (record.scope === 'endpoint') {
    return record.endpointId !== undefined && record.endpointId === target.endpointId;
  }

  return record.toolSlug !== undefined && record.toolSlug === target.toolSlug;
}
