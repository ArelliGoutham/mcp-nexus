import {
  configuredRateLimitRuleSchema,
  killSwitchRecordSchema,
  runtimeSafetyEnvironmentSchema,
  runtimeSafetyTargetSchema,
  type ConfiguredRateLimitRule,
  type KillSwitchRecord,
  type RuntimeSafetyEnvironment,
  type RuntimeSafetyPolicyRepository,
  type RuntimeSafetyPolicyRepositoryInput,
} from '@pine-connect/security';
import { sql, type Kysely } from 'kysely';
import type { PineDatabase } from '../database.js';

interface RuntimeKillSwitchLookupRow {
  readonly id: string;
  readonly scope: KillSwitchRecord['scope'];
  readonly provider_slug: string;
  readonly mcp_server_slug: string | null;
  readonly endpoint_id: string | null;
  readonly tool_wire_name: string | null;
  readonly active: boolean;
}

interface RuntimeRateLimitRuleLookupRow {
  readonly id: string;
  readonly scope_kind: ConfiguredRateLimitRule['scopeKind'];
  readonly limit_count: number;
  readonly window_seconds: number;
}

const REDACTED_REASON = 'stored_reason_redacted';

/**
 * Kysely-backed persistence adapter for runtime safety policies.
 *
 * This adapter only returns payload-free policy fields needed by the security
 * domain service; operator reason text is stored but redacted from repository
 * responses so it cannot flow into runtime API or audit metadata.
 */
export class KyselyRuntimeSafetyRepository implements RuntimeSafetyPolicyRepository {
  private readonly environment: RuntimeSafetyEnvironment;

  constructor(
    private readonly db: Kysely<PineDatabase>,
    environment: unknown,
  ) {
    this.environment = runtimeSafetyEnvironmentSchema.parse(environment);
  }

  async listActiveKillSwitches(
    input: RuntimeSafetyPolicyRepositoryInput,
  ): Promise<readonly KillSwitchRecord[]> {
    const target = runtimeSafetyTargetSchema.parse(input.target);

    const rows = await this.db
      .selectFrom('runtime_kill_switches')
      .select([
        'id',
        'scope',
        'provider_slug',
        'mcp_server_slug',
        'endpoint_id',
        'tool_wire_name',
        'active',
      ])
      .where('environment', '=', this.environment)
      .where('active', '=', true)
      .where('provider_slug', '=', target.providerSlug)
      .where((eb) =>
        eb.or([
          eb('scope', '=', 'provider'),
          eb.and([
            eb('scope', '=', 'mcp_server'),
            eb('mcp_server_slug', '=', target.mcpServerSlug),
          ]),
          eb.and([
            eb('scope', '=', 'endpoint'),
            eb('mcp_server_slug', '=', target.mcpServerSlug),
            eb('endpoint_id', '=', target.endpointId),
          ]),
          eb.and([
            eb('scope', '=', 'tool'),
            eb('mcp_server_slug', '=', target.mcpServerSlug),
            eb('tool_wire_name', '=', target.toolWireName),
          ]),
        ]),
      )
      .orderBy(
        sql<number>`case scope
          when 'provider' then 1
          when 'mcp_server' then 2
          when 'endpoint' then 3
          when 'tool' then 4
          else 5
        end`,
      )
      .orderBy('id')
      .execute();

    return rows.map(mapKillSwitchRecord);
  }

  async listRateLimitRules(
    input: RuntimeSafetyPolicyRepositoryInput,
  ): Promise<readonly ConfiguredRateLimitRule[]> {
    const target = runtimeSafetyTargetSchema.parse(input.target);

    const rows = await this.db
      .selectFrom('runtime_rate_limit_policies')
      .select(['id', 'scope_kind', 'limit_count', 'window_seconds'])
      .where('environment', '=', this.environment)
      .where('active', '=', true)
      .where('risk_class', '=', target.riskClass)
      .where((eb) =>
        eb.or([eb('provider_slug', 'is', null), eb('provider_slug', '=', target.providerSlug)]),
      )
      .where((eb) =>
        eb.or([
          eb('mcp_server_slug', 'is', null),
          eb('mcp_server_slug', '=', target.mcpServerSlug),
        ]),
      )
      .where((eb) =>
        eb.or([eb('endpoint_id', 'is', null), eb('endpoint_id', '=', target.endpointId)]),
      )
      .where((eb) =>
        eb.or([
          eb('tool_wire_name', 'is', null),
          eb('tool_wire_name', '=', target.toolWireName),
        ]),
      )
      .orderBy(
        sql<number>`case scope_kind
          when 'user' then 1
          when 'user_provider' then 2
          when 'user_provider_mcp' then 3
          when 'user_provider_mcp_endpoint' then 4
          when 'user_provider_mcp_tool' then 5
          else 6
        end`,
      )
      .orderBy('id')
      .execute();

    return rows.map(mapRateLimitRule);
  }
}

function mapKillSwitchRecord(row: RuntimeKillSwitchLookupRow): KillSwitchRecord {
  const parsed = killSwitchRecordSchema.parse({
    id: row.id,
    scope: row.scope,
    providerSlug: row.provider_slug,
    ...(row.mcp_server_slug === null ? {} : { mcpServerSlug: row.mcp_server_slug }),
    ...(row.endpoint_id === null ? {} : { endpointId: row.endpoint_id }),
    ...(row.tool_wire_name === null ? {} : { toolWireName: row.tool_wire_name }),
    active: row.active,
    reason: REDACTED_REASON,
  });

  return {
    id: parsed.id,
    scope: parsed.scope,
    providerSlug: parsed.providerSlug,
    active: parsed.active,
    reason: parsed.reason,
    ...(parsed.mcpServerSlug === undefined ? {} : { mcpServerSlug: parsed.mcpServerSlug }),
    ...(parsed.endpointId === undefined ? {} : { endpointId: parsed.endpointId }),
    ...(parsed.toolWireName === undefined ? {} : { toolWireName: parsed.toolWireName }),
  };
}

function mapRateLimitRule(row: RuntimeRateLimitRuleLookupRow): ConfiguredRateLimitRule {
  return configuredRateLimitRuleSchema.parse({
    policyId: row.id,
    scopeKind: row.scope_kind,
    limit: row.limit_count,
    windowSeconds: row.window_seconds,
  });
}
