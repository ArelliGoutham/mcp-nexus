import type { Kysely } from 'kysely';
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import type { PineDatabase } from '../database.js';
import { KyselyRuntimeSafetyRepository } from '../security/kysely-runtime-safety-repository.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe('KyselyRuntimeSafetyRepository', () => {
  it('rejects unsupported runtime safety environments', () => {
    expect(
      () => new KyselyRuntimeSafetyRepository({} as Kysely<PineDatabase>, 'staging'),
    ).toThrow();
  });
});

describe.skipIf(!runDatabaseTests)('KyselyRuntimeSafetyRepository database access', () => {
  let db: Kysely<PineDatabase>;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearRuntimeSafetyTables(db);
  });

  afterEach(async () => {
    await clearRuntimeSafetyTables(db);
    await db.destroy();
  });

  it('lists active provider, MCP-server, and tool kill switches matching the target', async () => {
    const repository = new KyselyRuntimeSafetyRepository(db, 'local');

    await insertKillSwitch(db, {
      id: 'ks_provider',
      scope: 'provider',
      providerSlug: 'pinecommerce',
      reason: 'Provider disabled during incident with payload {"orderId":"123"}',
    });
    await insertKillSwitch(db, {
      id: 'ks_mcp',
      scope: 'mcp_server',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy',
      reason: 'Server disabled by operator',
    });
    await insertKillSwitch(db, {
      id: 'ks_tool',
      scope: 'tool',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy',
      toolWireName: 'swiggy__create_order',
      reason: 'Tool disabled by operator',
    });
    await insertKillSwitch(db, {
      id: 'ks_unrelated_tool',
      scope: 'tool',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy',
      toolWireName: 'swiggy__cancel_order',
      reason: 'Other tool disabled',
    });

    const records = await repository.listActiveKillSwitches({
      requestId: 'req_123',
      target: {
        userId: 'user_123',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_abc',
        toolWireName: 'swiggy__create_order',
        riskClass: 'unknown',
      },
    });

    expect(records).toEqual([
      {
        id: 'ks_provider',
        scope: 'provider',
        providerSlug: 'pinecommerce',
        active: true,
        reason: 'stored_reason_redacted',
      },
      {
        id: 'ks_mcp',
        scope: 'mcp_server',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        active: true,
        reason: 'stored_reason_redacted',
      },
      {
        id: 'ks_tool',
        scope: 'tool',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: 'swiggy__create_order',
        active: true,
        reason: 'stored_reason_redacted',
      },
    ]);
    expect(JSON.stringify(records)).not.toContain('orderId');
  });

  it('does not list deactivated kill switches', async () => {
    const repository = new KyselyRuntimeSafetyRepository(db, 'local');
    await insertKillSwitch(db, {
      id: 'ks_provider',
      scope: 'provider',
      providerSlug: 'pinecommerce',
      reason: 'Provider disabled',
    });

    await db
      .updateTable('runtime_kill_switches')
      .set({
        active: false,
        deactivated_by_user_id: 'user_security_admin',
        deactivated_at: sql<Date>`now()`,
      })
      .where('id', '=', 'ks_provider')
      .execute();

    await expect(
      repository.listActiveKillSwitches({
        requestId: 'req_123',
        target: {
          userId: 'user_123',
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy',
          endpointId: 'endpoint_abc',
          toolWireName: 'swiggy__create_order',
          riskClass: 'unknown',
        },
      }),
    ).resolves.toEqual([]);
  });

  it('filters kill switches by repository environment', async () => {
    const repository = new KyselyRuntimeSafetyRepository(db, 'local');
    await insertKillSwitch(db, {
      id: 'ks_prod',
      environment: 'prod',
      scope: 'provider',
      providerSlug: 'pinecommerce',
      reason: 'Production only',
    });

    await expect(
      repository.listActiveKillSwitches({
        requestId: 'req_123',
        target: {
          userId: 'user_123',
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy',
          endpointId: 'endpoint_abc',
          toolWireName: 'swiggy__create_order',
          riskClass: 'unknown',
        },
      }),
    ).resolves.toEqual([]);
  });

  it('lists active rate-limit policies with nullable filters matching the target', async () => {
    const repository = new KyselyRuntimeSafetyRepository(db, 'local');

    await insertRateLimitPolicy(db, {
      id: 'rlp_user',
      scopeKind: 'user',
      limitCount: 100,
      windowSeconds: 60,
    });
    await insertRateLimitPolicy(db, {
      id: 'rlp_provider',
      scopeKind: 'user_provider',
      providerSlug: 'pinecommerce',
      limitCount: 50,
      windowSeconds: 60,
    });
    await insertRateLimitPolicy(db, {
      id: 'rlp_tool',
      scopeKind: 'user_provider_mcp_tool',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy',
      toolWireName: 'swiggy__create_order',
      limitCount: 5,
      windowSeconds: 30,
    });
    await insertRateLimitPolicy(db, {
      id: 'rlp_inactive',
      scopeKind: 'user_provider',
      providerSlug: 'pinecommerce',
      limitCount: 1,
      windowSeconds: 60,
      active: false,
    });
    await insertRateLimitPolicy(db, {
      id: 'rlp_other_provider',
      scopeKind: 'user_provider',
      providerSlug: 'othercommerce',
      limitCount: 1,
      windowSeconds: 60,
    });

    const rules = await repository.listRateLimitRules({
      requestId: 'req_123',
      target: {
        userId: 'user_123',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_abc',
        toolWireName: 'swiggy__create_order',
        riskClass: 'unknown',
      },
    });

    expect(rules).toEqual([
      {
        policyId: 'rlp_user',
        scopeKind: 'user',
        limit: 100,
        windowSeconds: 60,
      },
      {
        policyId: 'rlp_provider',
        scopeKind: 'user_provider',
        limit: 50,
        windowSeconds: 60,
      },
      {
        policyId: 'rlp_tool',
        scopeKind: 'user_provider_mcp_tool',
        limit: 5,
        windowSeconds: 30,
      },
    ]);
    expect(JSON.stringify(rules)).not.toContain('endpointUrl');
    expect(JSON.stringify(rules)).not.toContain('authConfigRef');
  });

  it('filters rate-limit policies by the target risk class', async () => {
    const repository = new KyselyRuntimeSafetyRepository(db, 'local');

    await insertRateLimitPolicy(db, {
      id: 'rlp_low_provider',
      riskClass: 'low',
      scopeKind: 'user_provider',
      providerSlug: 'pinecommerce',
      limitCount: 80,
      windowSeconds: 60,
    });
    await insertRateLimitPolicy(db, {
      id: 'rlp_high_provider',
      riskClass: 'high',
      scopeKind: 'user_provider',
      providerSlug: 'pinecommerce',
      limitCount: 5,
      windowSeconds: 60,
    });
    await insertRateLimitPolicy(db, {
      id: 'rlp_unknown_provider',
      riskClass: 'unknown',
      scopeKind: 'user_provider',
      providerSlug: 'pinecommerce',
      limitCount: 2,
      windowSeconds: 60,
    });

    const rules = await repository.listRateLimitRules({
      requestId: 'req_low_risk',
      target: {
        userId: 'user_123',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_abc',
        toolWireName: 'swiggy__create_order',
        riskClass: 'low',
      },
    });

    expect(rules).toEqual([
      {
        policyId: 'rlp_low_provider',
        scopeKind: 'user_provider',
        limit: 80,
        windowSeconds: 60,
      },
    ]);
  });

  it('does not move an existing rate-limit policy from another environment during admin upsert', async () => {
    const repository = new KyselyRuntimeSafetyRepository(db, 'local');
    await insertRateLimitPolicy(db, {
      id: 'rlp_shared_id',
      environment: 'prod',
      riskClass: 'high',
      scopeKind: 'user_provider',
      providerSlug: 'pinecommerce',
      limitCount: 25,
      windowSeconds: 60,
      active: true,
    });

    const result = await repository.upsertRateLimitPolicy({
      policyId: 'rlp_shared_id',
      environment: 'local',
      riskClass: 'restricted',
      scopeKind: 'user_provider',
      providerSlug: 'othercommerce',
      limit: 1,
      windowSeconds: 5,
      active: false,
    });

    expect(result).toBeNull();
    await expect(
      db
        .selectFrom('runtime_rate_limit_policies')
        .select(['environment', 'risk_class', 'provider_slug', 'limit_count', 'active'])
        .where('id', '=', 'rlp_shared_id')
        .executeTakeFirstOrThrow(),
    ).resolves.toEqual({
      environment: 'prod',
      risk_class: 'high',
      provider_slug: 'pinecommerce',
      limit_count: 25,
      active: true,
    });
    await expect(
      db
        .selectFrom('runtime_rate_limit_policies')
        .select(({ fn }) => fn.countAll<number>().as('count'))
        .where('environment', '=', 'local')
        .executeTakeFirstOrThrow(),
    ).resolves.toEqual({ count: '0' });
  });

  it('omits kill-switch reason text and actor IDs from admin repository responses', async () => {
    const repository = new KyselyRuntimeSafetyRepository(db, 'local');

    const activated = await repository.activateKillSwitch({
      scope: 'provider',
      environment: 'local',
      providerSlug: 'pinecommerce',
      reason: 'operator reason with accessToken=raw-token',
      createdByUserId: 'user_security_admin',
    });

    expect(activated).not.toHaveProperty('reason');
    expect(activated).not.toHaveProperty('createdByUserId');
    expect(activated).not.toHaveProperty('deactivatedByUserId');
    await expect(
      db
        .selectFrom('runtime_kill_switches')
        .select(['reason', 'created_by_user_id'])
        .where('id', '=', activated.id)
        .executeTakeFirstOrThrow(),
    ).resolves.toEqual({
      reason: 'operator reason with accessToken=raw-token',
      created_by_user_id: 'user_security_admin',
    });

    const listed = await repository.listRuntimeSafetyControls({
      environment: 'local',
      providerSlug: 'pinecommerce',
    });
    expect(listed.killSwitches).toHaveLength(1);
    expect(listed.killSwitches[0]).not.toHaveProperty('reason');
    expect(listed.killSwitches[0]).not.toHaveProperty('createdByUserId');
    expect(listed.killSwitches[0]).not.toHaveProperty('deactivatedByUserId');

    const deactivated = await repository.deactivateKillSwitch(activated.id, {
      environment: 'local',
      deactivatedByUserId: 'user_deactivator',
    });

    expect(deactivated).not.toBeNull();
    expect(deactivated).not.toHaveProperty('reason');
    expect(deactivated).not.toHaveProperty('createdByUserId');
    expect(deactivated).not.toHaveProperty('deactivatedByUserId');
    await expect(
      db
        .selectFrom('runtime_kill_switches')
        .select(['reason', 'created_by_user_id', 'deactivated_by_user_id'])
        .where('id', '=', activated.id)
        .executeTakeFirstOrThrow(),
    ).resolves.toEqual({
      reason: 'operator reason with accessToken=raw-token',
      created_by_user_id: 'user_security_admin',
      deactivated_by_user_id: 'user_deactivator',
    });
    expect(JSON.stringify([activated, listed, deactivated])).not.toMatch(
      /operator reason|raw-token|user_security_admin|user_deactivator/u,
    );
  });

  it('rejects URL, auth-ref, and raw object-like values in safe identifier columns', async () => {
    await expect(
      insertKillSwitch(db, {
        id: 'ks_bad_url',
        scope: 'provider',
        providerSlug: 'https://provider.example.invalid',
        reason: 'Bad URL provider slug',
      }),
    ).rejects.toThrow();

    await expect(
      insertKillSwitch(db, {
        id: 'ks_bad_auth_ref',
        scope: 'endpoint',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'provider-auth-config:swiggy',
        reason: 'Bad endpoint id',
      }),
    ).rejects.toThrow();

    await expect(
      insertRateLimitPolicy(db, {
        id: 'rlp_bad_payload',
        scopeKind: 'user_provider_mcp_tool',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: '{"toolRequestPayload":true}',
        limitCount: 1,
        windowSeconds: 60,
      }),
    ).rejects.toThrow();
  });

  it('rejects rate-limit policy target columns that do not match the scope kind', async () => {
    await expect(
      insertRateLimitPolicy(db, {
        id: 'rlp_bad_user_scope',
        scopeKind: 'user',
        providerSlug: 'pinecommerce',
        toolWireName: 'swiggy__create_order',
        limitCount: 10,
        windowSeconds: 60,
      }),
    ).rejects.toThrow();

    await expect(
      insertRateLimitPolicy(db, {
        id: 'rlp_bad_tool_scope_missing_mcp',
        scopeKind: 'user_provider_mcp_tool',
        providerSlug: 'pinecommerce',
        toolWireName: 'swiggy__create_order',
        limitCount: 10,
        windowSeconds: 60,
      }),
    ).rejects.toThrow();

    await expect(
      insertRateLimitPolicy(db, {
        id: 'rlp_bad_tool_scope_missing_tool',
        scopeKind: 'user_provider_mcp_tool',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        limitCount: 10,
        windowSeconds: 60,
      }),
    ).rejects.toThrow();
  });
});

interface KillSwitchFixture {
  readonly id: string;
  readonly environment?: 'local' | 'dev' | 'uat' | 'prod';
  readonly scope: 'provider' | 'mcp_server' | 'endpoint' | 'tool';
  readonly providerSlug: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly toolWireName?: string;
  readonly reason: string;
}

interface RateLimitPolicyFixture {
  readonly id: string;
  readonly environment?: 'local' | 'dev' | 'uat' | 'prod';
  readonly riskClass?: 'low' | 'medium' | 'high' | 'restricted' | 'unknown';
  readonly scopeKind:
    | 'user'
    | 'user_provider'
    | 'user_provider_mcp'
    | 'user_provider_mcp_endpoint'
    | 'user_provider_mcp_tool';
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly toolWireName?: string;
  readonly limitCount: number;
  readonly windowSeconds: number;
  readonly active?: boolean;
}

async function insertKillSwitch(
  db: Kysely<PineDatabase>,
  fixture: KillSwitchFixture,
): Promise<void> {
  await db
    .insertInto('runtime_kill_switches')
    .values({
      id: fixture.id,
      scope: fixture.scope,
      environment: fixture.environment ?? 'local',
      provider_slug: fixture.providerSlug,
      mcp_server_slug: fixture.mcpServerSlug ?? null,
      endpoint_id: fixture.endpointId ?? null,
      tool_wire_name: fixture.toolWireName ?? null,
      reason: fixture.reason,
      created_by_user_id: 'user_security_admin',
      created_at: sql<Date>`now()`,
    })
    .executeTakeFirstOrThrow();
}

async function insertRateLimitPolicy(
  db: Kysely<PineDatabase>,
  fixture: RateLimitPolicyFixture,
): Promise<void> {
  await db
    .insertInto('runtime_rate_limit_policies')
    .values({
      id: fixture.id,
      environment: fixture.environment ?? 'local',
      risk_class: fixture.riskClass ?? 'unknown',
      scope_kind: fixture.scopeKind,
      provider_slug: fixture.providerSlug ?? null,
      mcp_server_slug: fixture.mcpServerSlug ?? null,
      endpoint_id: fixture.endpointId ?? null,
      tool_wire_name: fixture.toolWireName ?? null,
      limit_count: fixture.limitCount,
      window_seconds: fixture.windowSeconds,
      active: fixture.active ?? true,
      source: 'fixture',
      created_at: sql<Date>`now()`,
      updated_at: sql<Date>`now()`,
    })
    .executeTakeFirstOrThrow();
}

async function clearRuntimeSafetyTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('runtime_rate_limit_policies').execute();
  await db.deleteFrom('runtime_kill_switches').execute();
}
