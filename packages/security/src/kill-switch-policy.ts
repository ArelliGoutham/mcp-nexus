import type { RuntimeSafetyDenialReason } from './security-ports.js';
import { z } from 'zod';

const killSwitchScopes = ['provider', 'mcp_server', 'endpoint', 'tool'] as const;
const identifierSchema = z
  .string()
  .trim()
  .min(1)
  .max(240)
  .regex(/^[A-Za-z0-9_-]+$/u);
const toolWireNameSchema = z
  .string()
  .trim()
  .min(3)
  .max(240)
  .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*__[a-z0-9]+(?:_[a-z0-9]+)*$/u);

/**
 * Zod schema for emergency kill-switch scope levels.
 */
export const killSwitchScopeSchema = z.enum(killSwitchScopes);

/**
 * Zod schema for safe runtime identifiers used to match kill switches.
 */
export const killSwitchTargetSchema = z
  .object({
    providerSlug: identifierSchema,
    mcpServerSlug: identifierSchema.optional(),
    endpointId: identifierSchema.optional(),
    toolWireName: toolWireNameSchema.optional(),
  })
  .strict();

/**
 * Zod schema for kill-switch records consumed by policy evaluation.
 */
export const killSwitchRecordSchema = z
  .object({
    id: identifierSchema,
    scope: killSwitchScopeSchema,
    providerSlug: identifierSchema,
    mcpServerSlug: identifierSchema.optional(),
    endpointId: identifierSchema.optional(),
    toolWireName: toolWireNameSchema.optional(),
    active: z.boolean(),
    reason: z.string().trim().min(1).max(1000),
  })
  .strict();

/**
 * Supported kill-switch scope levels for emergency runtime disables.
 */
export type KillSwitchScope = z.infer<typeof killSwitchScopeSchema>;

/**
 * Runtime target identifiers used to match emergency kill switches.
 */
export interface KillSwitchTarget {
  /** Provider registry slug. */
  readonly providerSlug: string;
  /** MCP server registry slug. */
  readonly mcpServerSlug?: string;
  /** Provider endpoint identifier. */
  readonly endpointId?: string;
  /** Registry tool wire name used by router runtime calls. */
  readonly toolWireName?: string;
}

/**
 * Kill-switch record data consumed by the pure policy evaluator.
 */
export interface KillSwitchRecord {
  /** Stable kill-switch identifier. */
  readonly id: string;
  /** Scope level controlled by this kill switch. */
  readonly scope: KillSwitchScope;
  /** Provider registry slug this record applies to. */
  readonly providerSlug: string;
  /** MCP server registry slug this record applies to, when scoped below provider. */
  readonly mcpServerSlug?: string;
  /** Endpoint identifier this record applies to, when endpoint-scoped. */
  readonly endpointId?: string;
  /** Registry tool wire name this record applies to, when tool-scoped. */
  readonly toolWireName?: string;
  /** Whether this emergency control is currently active. */
  readonly active: boolean;
  /** Operator-provided reason retained by storage or audit layers. */
  readonly reason: string;
}

/**
 * Input for evaluating kill-switch records against a runtime target.
 */
export interface EvaluateKillSwitchDecisionInput {
  /** Runtime target being checked. */
  readonly target: KillSwitchTarget;
  /** Candidate kill-switch records from the caller's data source. */
  readonly records: readonly KillSwitchRecord[];
}

/**
 * Allow decision returned when no active matching kill switch applies.
 */
export interface KillSwitchAllowDecision {
  /** Whether the runtime action may proceed. */
  readonly allowed: true;
}

/**
 * Deny decision returned when an active matching kill switch applies.
 */
export interface KillSwitchDenyDecision {
  /** Whether the runtime action may proceed. */
  readonly allowed: false;
  /** Safe policy reason for the denial. */
  readonly reason: Extract<RuntimeSafetyDenialReason, 'emergency_kill_switch_active'>;
  /** Identifier of the kill switch that caused the denial. */
  readonly killSwitchId: string;
  /** Scope level of the kill switch that caused the denial. */
  readonly scope: KillSwitchScope;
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

  return record.toolWireName !== undefined && record.toolWireName === target.toolWireName;
}
