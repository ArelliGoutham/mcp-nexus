import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Backfills registry auth config reference constraints for databases that
 * already applied the original registry migration before the constraints existed.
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

  await sql`
    do $$
    begin
      if not exists (
        select 1
        from pg_constraint
        where conname = 'mcp_endpoints_auth_config_ref_auth_type_check'
          and conrelid = 'mcp_endpoints'::regclass
      ) then
        alter table mcp_endpoints
          add constraint mcp_endpoints_auth_config_ref_auth_type_check
          check (
            (auth_type = 'oauth2' and auth_config_ref is not null)
            or (auth_type = 'none' and auth_config_ref is null)
          );
      end if;
    end $$;
  `.execute(db);
}

/**
 * Preserves retrofit constraints because current 0002 owns these invariants.
 * Dropping them here would leave a migrated database weaker than a fresh one
 * after rolling back only 0003.
 */
export async function down(_db: Kysely<unknown>): Promise<void> {
  // No-op.
}
