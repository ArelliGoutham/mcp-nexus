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
  type RateLimitScopeKind,
  type RiskClass,
} from '@pine-connect/security';
import { sql, type Kysely } from 'kysely';
import { randomUUID } from 'node:crypto';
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

interface AdminRuntimeSafetyListInput {
  readonly environment: RuntimeSafetyEnvironment;
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly toolWireName?: string;
  readonly active?: boolean;
  readonly riskClass?: RiskClass;
}

interface AdminRuntimeSafetyActivateInput {
  readonly scope: KillSwitchRecord['scope'];
  readonly environment: RuntimeSafetyEnvironment;
  readonly providerSlug: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly toolWireName?: string;
  readonly reason: string;
  readonly riskClass?: RiskClass;
  readonly createdByUserId: string;
}

interface AdminRuntimeSafetyDeactivateInput {
  readonly environment: RuntimeSafetyEnvironment;
  readonly deactivatedByUserId: string;
}

interface AdminRuntimeSafetyUpsertPolicyInput {
  readonly policyId?: string;
  readonly environment: RuntimeSafetyEnvironment;
  readonly riskClass: RiskClass;
  readonly scopeKind: RateLimitScopeKind;
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly toolWireName?: string;
  readonly limit: number;
  readonly windowSeconds: number;
  readonly active: boolean;
}

interface AdminRuntimeKillSwitchRow {
  readonly id: string;
  readonly scope: KillSwitchRecord['scope'];
  readonly environment: RuntimeSafetyEnvironment;
  readonly provider_slug: string;
  readonly mcp_server_slug: string | null;
  readonly endpoint_id: string | null;
  readonly tool_wire_name: string | null;
  readonly active: boolean;
  readonly created_at: Date;
  readonly deactivated_at: Date | null;
}

interface AdminRuntimeRateLimitPolicyRow {
  readonly id: string;
  readonly environment: RuntimeSafetyEnvironment;
  readonly risk_class: RiskClass;
  readonly scope_kind: RateLimitScopeKind;
  readonly provider_slug: string | null;
  readonly mcp_server_slug: string | null;
  readonly endpoint_id: string | null;
  readonly tool_wire_name: string | null;
  readonly limit_count: number;
  readonly window_seconds: number;
  readonly active: boolean;
  readonly created_at: Date;
  readonly updated_at: Date;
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

  async listRuntimeSafetyControls(input: AdminRuntimeSafetyListInput): Promise<{
    readonly killSwitches: readonly ReturnType<typeof mapAdminKillSwitchRecord>[];
    readonly rateLimitPolicies: readonly ReturnType<typeof mapAdminRateLimitPolicyRecord>[];
  }> {
    const environment = runtimeSafetyEnvironmentSchema.parse(input.environment);
    let killSwitchQuery = this.db
      .selectFrom('runtime_kill_switches')
      .select([
        'id',
        'scope',
        'environment',
        'provider_slug',
        'mcp_server_slug',
        'endpoint_id',
        'tool_wire_name',
        'active',
        'created_at',
        'deactivated_at',
      ])
      .where('environment', '=', environment);
    if (input.providerSlug !== undefined) {
      killSwitchQuery = killSwitchQuery.where('provider_slug', '=', input.providerSlug);
    }
    if (input.mcpServerSlug !== undefined) {
      killSwitchQuery = killSwitchQuery.where('mcp_server_slug', '=', input.mcpServerSlug);
    }
    if (input.endpointId !== undefined) {
      killSwitchQuery = killSwitchQuery.where('endpoint_id', '=', input.endpointId);
    }
    if (input.toolWireName !== undefined) {
      killSwitchQuery = killSwitchQuery.where('tool_wire_name', '=', input.toolWireName);
    }
    if (input.active !== undefined) {
      killSwitchQuery = killSwitchQuery.where('active', '=', input.active);
    }

    let policyQuery = this.db
      .selectFrom('runtime_rate_limit_policies')
      .select([
        'id',
        'environment',
        'risk_class',
        'scope_kind',
        'provider_slug',
        'mcp_server_slug',
        'endpoint_id',
        'tool_wire_name',
        'limit_count',
        'window_seconds',
        'active',
        'created_at',
        'updated_at',
      ])
      .where('environment', '=', environment);
    if (input.providerSlug !== undefined) {
      policyQuery = policyQuery.where('provider_slug', '=', input.providerSlug);
    }
    if (input.mcpServerSlug !== undefined) {
      policyQuery = policyQuery.where('mcp_server_slug', '=', input.mcpServerSlug);
    }
    if (input.endpointId !== undefined) {
      policyQuery = policyQuery.where('endpoint_id', '=', input.endpointId);
    }
    if (input.toolWireName !== undefined) {
      policyQuery = policyQuery.where('tool_wire_name', '=', input.toolWireName);
    }
    if (input.active !== undefined) {
      policyQuery = policyQuery.where('active', '=', input.active);
    }
    if (input.riskClass !== undefined) {
      policyQuery = policyQuery.where('risk_class', '=', input.riskClass);
    }

    const [killSwitches, rateLimitPolicies] = await Promise.all([
      killSwitchQuery.orderBy('created_at desc').orderBy('id').execute(),
      policyQuery.orderBy('updated_at desc').orderBy('id').execute(),
    ]);

    return {
      killSwitches: killSwitches.map(mapAdminKillSwitchRecord),
      rateLimitPolicies: rateLimitPolicies.map(mapAdminRateLimitPolicyRecord),
    };
  }

  async activateKillSwitch(
    input: AdminRuntimeSafetyActivateInput,
  ): Promise<ReturnType<typeof mapAdminKillSwitchRecord>> {
    const row = await this.db
      .insertInto('runtime_kill_switches')
      .values({
        id: `ks_${randomUUID()}`,
        scope: input.scope,
        environment: runtimeSafetyEnvironmentSchema.parse(input.environment),
        provider_slug: input.providerSlug,
        mcp_server_slug: input.mcpServerSlug ?? null,
        endpoint_id: input.endpointId ?? null,
        tool_wire_name: input.toolWireName ?? null,
        active: true,
        reason: input.reason,
        created_by_user_id: input.createdByUserId,
        deactivated_by_user_id: null,
        deactivated_at: null,
      })
      .returning(adminKillSwitchReturningColumns)
      .executeTakeFirstOrThrow();

    return mapAdminKillSwitchRecord(row);
  }

  async deactivateKillSwitch(
    id: string,
    input: AdminRuntimeSafetyDeactivateInput,
  ): Promise<ReturnType<typeof mapAdminKillSwitchRecord> | null> {
    const row = await this.db
      .updateTable('runtime_kill_switches')
      .set({
        active: false,
        deactivated_by_user_id: input.deactivatedByUserId,
        deactivated_at: sql<Date>`now()`,
      })
      .where('id', '=', id)
      .where('environment', '=', runtimeSafetyEnvironmentSchema.parse(input.environment))
      .where('active', '=', true)
      .returning(adminKillSwitchReturningColumns)
      .executeTakeFirst();

    return row === undefined ? null : mapAdminKillSwitchRecord(row);
  }

  async upsertRateLimitPolicy(
    input: AdminRuntimeSafetyUpsertPolicyInput,
  ): Promise<ReturnType<typeof mapAdminRateLimitPolicyRecord> | null> {
    const environment = runtimeSafetyEnvironmentSchema.parse(input.environment);
    const policyValues = {
      risk_class: input.riskClass,
      scope_kind: input.scopeKind,
      provider_slug: input.providerSlug ?? null,
      mcp_server_slug: input.mcpServerSlug ?? null,
      endpoint_id: input.endpointId ?? null,
      tool_wire_name: input.toolWireName ?? null,
      limit_count: input.limit,
      window_seconds: input.windowSeconds,
      active: input.active,
      source: 'database' as const,
    };

    if (input.policyId !== undefined) {
      const updated = await this.db
        .updateTable('runtime_rate_limit_policies')
        .set({
          ...policyValues,
          updated_at: sql<Date>`now()`,
        })
        .where('id', '=', input.policyId)
        .where('environment', '=', environment)
        .returning(adminRateLimitPolicyReturningColumns)
        .executeTakeFirst();

      if (updated !== undefined) {
        return mapAdminRateLimitPolicyRecord(updated);
      }

      const inserted = await this.db
        .insertInto('runtime_rate_limit_policies')
        .values({
          id: input.policyId,
          environment,
          ...policyValues,
        })
        .onConflict((oc) => oc.column('id').doNothing())
        .returning(adminRateLimitPolicyReturningColumns)
        .executeTakeFirst();

      return inserted === undefined ? null : mapAdminRateLimitPolicyRecord(inserted);
    }

    const row = await this.db
      .insertInto('runtime_rate_limit_policies')
      .values({
        id: `rlp_${randomUUID()}`,
        environment,
        ...policyValues,
      })
      .returning(adminRateLimitPolicyReturningColumns)
      .executeTakeFirstOrThrow();

    return mapAdminRateLimitPolicyRecord(row);
  }
}

const adminKillSwitchReturningColumns = [
  'id',
  'scope',
  'environment',
  'provider_slug',
  'mcp_server_slug',
  'endpoint_id',
  'tool_wire_name',
  'active',
  'created_at',
  'deactivated_at',
] as const;

const adminRateLimitPolicyReturningColumns = [
  'id',
  'environment',
  'risk_class',
  'scope_kind',
  'provider_slug',
  'mcp_server_slug',
  'endpoint_id',
  'tool_wire_name',
  'limit_count',
  'window_seconds',
  'active',
  'created_at',
  'updated_at',
] as const;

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

function mapAdminKillSwitchRecord(row: AdminRuntimeKillSwitchRow) {
  return {
    id: row.id,
    scope: row.scope,
    environment: row.environment,
    providerSlug: row.provider_slug,
    mcpServerSlug: row.mcp_server_slug,
    endpointId: row.endpoint_id,
    toolWireName: row.tool_wire_name,
    active: row.active,
    createdAt: row.created_at,
    deactivatedAt: row.deactivated_at,
  };
}

function mapAdminRateLimitPolicyRecord(row: AdminRuntimeRateLimitPolicyRow) {
  return {
    id: row.id,
    environment: row.environment,
    riskClass: row.risk_class,
    scopeKind: row.scope_kind,
    providerSlug: row.provider_slug,
    mcpServerSlug: row.mcp_server_slug,
    endpointId: row.endpoint_id,
    toolWireName: row.tool_wire_name,
    limit: row.limit_count,
    windowSeconds: row.window_seconds,
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
