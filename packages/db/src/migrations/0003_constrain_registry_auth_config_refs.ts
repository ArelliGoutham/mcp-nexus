import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Backfills the registry auth config reference constraint for databases that
 * already applied the original registry migration before the constraint existed.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    do $$
    begin
      if not exists (
        select 1
        from pg_constraint
        where conname = 'mcp_endpoints_auth_config_ref_check'
          and conrelid = 'mcp_endpoints'::regclass
      ) then
        alter table mcp_endpoints
          add constraint mcp_endpoints_auth_config_ref_check
          check (
            auth_config_ref is null
            or auth_config_ref ~ '^(provider-auth-config|mcp-auth-config):[a-z0-9]+([_-][a-z0-9]+)*$'
          );
      end if;
    end $$;
  `.execute(db);
}

/**
 * Removes the retrofit auth config reference constraint.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table if exists mcp_endpoints
      drop constraint if exists mcp_endpoints_auth_config_ref_check
  `.execute(db);
}
