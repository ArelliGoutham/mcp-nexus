import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Backfills the named no-auth production endpoint constraint for databases that
 * applied older registry migrations before the invariant was added to 0002.
 *
 * NOT VALID is deliberate: new writes are blocked immediately, while existing
 * unsafe rows remain visible to release-gate evidence instead of being hidden
 * by a failed migration.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    do $$
    begin
      if not exists (
        select 1
        from pg_constraint
        where conname = 'mcp_endpoints_no_prod_no_auth_check'
          and conrelid = 'mcp_endpoints'::regclass
      ) then
        alter table mcp_endpoints
          add constraint mcp_endpoints_no_prod_no_auth_check
          check (environment <> 'prod' or auth_type <> 'none')
          not valid;
      end if;
    end $$;
  `.execute(db);
}

/**
 * Preserves the security invariant on rollback because current 0002 owns this
 * policy for fresh databases.
 */
export async function down(_db: Kysely<unknown>): Promise<void> {
  // No-op.
}
