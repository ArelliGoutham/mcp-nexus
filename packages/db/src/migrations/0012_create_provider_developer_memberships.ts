import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates provider developer membership records that bind MCP Nexus users to provider
 * companies they are allowed to manage through developer onboarding flows.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists provider_developer_memberships (
      id uuid primary key default gen_random_uuid(),
      provider_id uuid not null references providers(id) on delete restrict,
      user_id uuid not null references pine_users(id) on delete restrict,
      user_subject text not null,
      user_email text not null,
      display_name text not null,
      role text not null check (role in ('developer', 'owner')),
      status text not null check (status in ('active', 'inactive')),
      created_by_user_id uuid references pine_users(id) on delete set null,
      updated_by_user_id uuid references pine_users(id) on delete set null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      constraint provider_developer_memberships_user_subject_check
        check (btrim(user_subject) <> ''),
      constraint provider_developer_memberships_user_email_check
        check (btrim(user_email) <> '' and position('@' in user_email) > 1),
      constraint provider_developer_memberships_display_name_check
        check (btrim(display_name) <> '')
    )
  `.execute(db);

  await sql`
    create unique index if not exists provider_developer_memberships_provider_subject_idx
      on provider_developer_memberships(provider_id, user_subject)
  `.execute(db);

  await sql`
    create index if not exists provider_developer_memberships_user_active_idx
      on provider_developer_memberships(user_id, status)
  `.execute(db);
}

/**
 * Removes provider developer membership records.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists provider_developer_memberships`.execute(db);
}
