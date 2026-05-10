import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Adds discovery timestamps for MCP tool metadata imported from provider endpoints.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table mcp_tools
      add column if not exists discovered_at timestamptz
  `.execute(db);
}

/**
 * Removes MCP tool discovery metadata.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table mcp_tools
      drop column if exists discovered_at
  `.execute(db);
}
