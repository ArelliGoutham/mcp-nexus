import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Adds bounded lookup indexes for provider analytics projections.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create index if not exists audit_events_environment_created_at_idx
      on audit_events(environment, created_at desc)
  `.execute(db);

  await sql`
    create index if not exists audit_events_target_type_target_id_created_at_idx
      on audit_events(target_type, target_id, created_at desc)
      where target_id is not null
  `.execute(db);

  await sql`
    create index if not exists audit_events_metadata_provider_id_created_at_idx
      on audit_events((metadata->>'providerId'), created_at desc)
      where metadata ? 'providerId'
  `.execute(db);

  await sql`
    create index if not exists audit_events_metadata_provider_slug_created_at_idx
      on audit_events((metadata->>'providerSlug'), created_at desc)
      where metadata ? 'providerSlug'
  `.execute(db);

  await sql`
    create index if not exists mcp_endpoint_validation_runs_provider_environment_created_idx
      on mcp_endpoint_validation_runs(provider_id, environment, created_at desc)
  `.execute(db);
}

/**
 * Removes provider analytics lookup indexes.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop index if exists mcp_endpoint_validation_runs_provider_environment_created_idx`.execute(
    db,
  );
  await sql`drop index if exists audit_events_metadata_provider_slug_created_at_idx`.execute(db);
  await sql`drop index if exists audit_events_metadata_provider_id_created_at_idx`.execute(db);
  await sql`drop index if exists audit_events_target_type_target_id_created_at_idx`.execute(db);
  await sql`drop index if exists audit_events_environment_created_at_idx`.execute(db);
}
