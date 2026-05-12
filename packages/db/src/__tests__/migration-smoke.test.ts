import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import type { PineDatabase } from '../database.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('database migrations', () => {
  let db: Kysely<PineDatabase>;

  beforeEach(() => {
    db = createDatabase(databaseUrl);
  });

  afterEach(async () => {
    await db.destroy();
  });

  it('runs the runtime metadata migration against PostgreSQL', async () => {
    const migrator = createMigrator(db);

    const result = await migrator.migrateToLatest();
    expect(result.error).toBeUndefined();

    const rows = await sql<{ key: string; value: string }>`
      select key, value from pine_runtime_metadata where key = 'schema_foundation'
    `.execute(db);

    expect(rows.rows).toEqual([{ key: 'schema_foundation', value: 'slice_1' }]);

    const constraints = await sql<{
      conname: string;
      convalidated: boolean;
    }>`
      select conname, convalidated
      from pg_constraint
      where conname = 'mcp_endpoints_no_prod_no_auth_check'
        and conrelid = 'mcp_endpoints'::regclass
    `.execute(db);

    expect(constraints.rows).toEqual([
      {
        conname: 'mcp_endpoints_no_prod_no_auth_check',
        convalidated: false,
      },
    ]);

    const runtimeSafetyTables = await sql<{ table_name: string }>`
      select table_name
      from information_schema.tables
      where table_schema = 'public'
        and table_name in (
          'runtime_kill_switches',
          'runtime_rate_limit_policies'
        )
      order by table_name
    `.execute(db);

    expect(runtimeSafetyTables.rows).toEqual([
      { table_name: 'runtime_kill_switches' },
      { table_name: 'runtime_rate_limit_policies' },
    ]);

    const runtimeSafetyConstraints = await sql<{ conname: string }>`
      select conname
      from pg_constraint
      where conrelid in (
        'runtime_kill_switches'::regclass,
        'runtime_rate_limit_policies'::regclass
      )
        and conname in (
          'runtime_kill_switches_scope_check',
          'runtime_kill_switches_environment_check',
          'runtime_kill_switches_scope_target_check',
          'runtime_rate_limit_policies_environment_check',
          'runtime_rate_limit_policies_risk_class_check',
          'runtime_rate_limit_policies_scope_kind_check'
        )
      order by conname
    `.execute(db);

    expect(runtimeSafetyConstraints.rows.map((row) => row.conname)).toEqual([
      'runtime_kill_switches_environment_check',
      'runtime_kill_switches_scope_check',
      'runtime_kill_switches_scope_target_check',
      'runtime_rate_limit_policies_environment_check',
      'runtime_rate_limit_policies_risk_class_check',
      'runtime_rate_limit_policies_scope_kind_check',
    ]);

    const activeKillSwitchIndexes = await sql<{ indexname: string }>`
      select indexname
      from pg_indexes
      where schemaname = 'public'
        and tablename = 'runtime_kill_switches'
        and indexname in (
          'runtime_kill_switches_active_target_idx',
          'runtime_kill_switches_active_scope_idx'
        )
      order by indexname
    `.execute(db);

    expect(activeKillSwitchIndexes.rows.map((row) => row.indexname)).toEqual([
      'runtime_kill_switches_active_scope_idx',
      'runtime_kill_switches_active_target_idx',
    ]);
  });
});
