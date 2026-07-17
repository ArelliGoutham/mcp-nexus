import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates MCP Nexus-granted marketplace verification badge persistence. Rows retain
 * revoked history while a partial unique index enforces one active badge per
 * listing, badge key, and environment.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists marketplace_verification_badges (
      id uuid primary key default gen_random_uuid(),
      listing_id uuid not null references marketplace_listings(id) on delete restrict,
      badge_key text not null check (
        badge_key in (
          'identity_verified',
          'oauth_verified',
          'security_reviewed',
          'production_ready',
          'data_handling_reviewed'
        )
      ),
      environment text not null check (environment in ('local', 'dev', 'uat', 'prod')),
      safe_evidence_summary text not null,
      status text not null default 'active' check (status in ('active', 'revoked')),
      granted_by_user_id uuid not null references pine_users(id) on delete restrict,
      revoked_by_user_id uuid references pine_users(id) on delete restrict,
      granted_at timestamptz not null default now(),
      revoked_at timestamptz,
      updated_at timestamptz not null default now(),
      constraint marketplace_verification_badges_safe_summary_check
        check (
          btrim(safe_evidence_summary) <> ''
          and length(safe_evidence_summary) <= 500
        ),
      constraint marketplace_verification_badges_revoke_state_check
        check (
          (
            status = 'active'
            and revoked_by_user_id is null
            and revoked_at is null
          )
          or (
            status = 'revoked'
            and revoked_by_user_id is not null
            and revoked_at is not null
          )
        )
    )
  `.execute(db);

  await sql`
    create unique index if not exists marketplace_verification_badges_active_scope_idx
      on marketplace_verification_badges(listing_id, badge_key, environment)
      where status = 'active'
  `.execute(db);

  await sql`
    create index if not exists marketplace_verification_badges_listing_status_idx
      on marketplace_verification_badges(listing_id, status, granted_at desc)
  `.execute(db);

  await sql`
    create index if not exists marketplace_verification_badges_listing_environment_idx
      on marketplace_verification_badges(listing_id, environment, granted_at desc)
  `.execute(db);
}

/**
 * Removes marketplace verification badge persistence.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists marketplace_verification_badges`.execute(db);
}
