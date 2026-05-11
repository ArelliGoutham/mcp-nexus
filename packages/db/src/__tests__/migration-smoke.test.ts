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
  });
});
