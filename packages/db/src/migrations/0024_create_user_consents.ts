import { sql } from 'kysely';
import type { Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists user_consents (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references pine_users(id) on delete cascade,
      consent_type text not null,
      granted boolean not null,
      granted_at timestamptz,
      revoked_at timestamptz,
      ip_address text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create index if not exists idx_user_consents_user_id
      on user_consents (user_id)
  `.execute(db);

  await sql`
    create unique index if not exists idx_user_consents_user_id_type
      on user_consents (user_id, consent_type)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists user_consents`.execute(db);
}
