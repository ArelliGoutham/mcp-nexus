import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates the minimal runtime metadata table used to prove migration plumbing.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('pine_runtime_metadata')
    .ifNotExists()
    .addColumn('key', 'text', (column) => column.primaryKey())
    .addColumn('value', 'text', (column) => column.notNull())
    .addColumn('created_at', 'timestamptz', (column) =>
      column.notNull().defaultTo(sql`now()`),
    )
    .execute();

  await sql`
    insert into pine_runtime_metadata (key, value)
    values ('schema_foundation', 'slice_1')
    on conflict (key) do nothing
  `.execute(db);
}

/**
 * Removes the runtime metadata table.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('pine_runtime_metadata').ifExists().execute();
}
