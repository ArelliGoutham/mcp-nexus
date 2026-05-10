import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Allows MCP tool name storage to preserve the provider-native tool name.
 *
 * Pine Connect still exposes safe normalized wire names to AI clients. The native
 * name column is used only for downstream provider calls and admin review.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    do $$
    begin
      if exists (
        select 1
        from pg_constraint
        where conname = 'mcp_tools_name_check'
      ) then
        alter table mcp_tools
          drop constraint mcp_tools_name_check;
      end if;

      if not exists (
        select 1
        from pg_constraint
        where conname = 'mcp_tools_name_native_check'
      ) then
        alter table mcp_tools
          add constraint mcp_tools_name_native_check
          check (
            length(name) between 1 and 240
            and name = btrim(name)
            and name !~ '[[:cntrl:]]'
          );
      end if;
    end $$;
  `.execute(db);
}

/**
 * Restores the original slug-only MCP tool name constraint.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    do $$
    begin
      if exists (
        select 1
        from pg_constraint
        where conname = 'mcp_tools_name_native_check'
      ) then
        alter table mcp_tools
          drop constraint mcp_tools_name_native_check;
      end if;

      if not exists (
        select 1
        from pg_constraint
        where conname = 'mcp_tools_name_check'
      ) then
        alter table mcp_tools
          add constraint mcp_tools_name_check
          check (name ~ '^[a-z0-9]+([_-][a-z0-9]+)*$');
      end if;
    end $$;
  `.execute(db);
}
