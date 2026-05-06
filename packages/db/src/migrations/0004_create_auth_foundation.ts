import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates auth, AI-client connection, and masked audit event persistence tables.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`create extension if not exists pgcrypto`.execute(db);

  await sql`
    create table if not exists pine_users (
      id uuid primary key default gen_random_uuid(),
      auth_provider text not null check (auth_provider in ('dev', 'keycloak')),
      auth_subject text not null,
      email text not null,
      display_name text not null,
      roles jsonb not null check (jsonb_typeof(roles) = 'array'),
      status text not null check (status in ('active', 'disabled')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      last_login_at timestamptz,
      unique (auth_provider, auth_subject)
    )
  `.execute(db);

  await sql`
    create table if not exists pine_sessions (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references pine_users(id) on delete cascade,
      session_hash text not null unique,
      roles jsonb not null check (jsonb_typeof(roles) = 'array'),
      expires_at timestamptz not null,
      revoked_at timestamptz,
      created_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create table if not exists ai_client_connections (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references pine_users(id) on delete cascade,
      client_name text not null,
      client_type text not null check (client_type in ('chatgpt', 'claude', 'local_test', 'unknown')),
      external_client_id text,
      redirect_uri text,
      requested_scopes jsonb not null default '[]'::jsonb check (jsonb_typeof(requested_scopes) = 'array'),
      granted_scopes jsonb not null default '[]'::jsonb check (jsonb_typeof(granted_scopes) = 'array'),
      status text not null check (status in ('active', 'revoked')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      last_used_at timestamptz
    )
  `.execute(db);

  await sql`
    create table if not exists audit_events (
      id uuid primary key default gen_random_uuid(),
      event_type text not null,
      actor_user_id uuid references pine_users(id) on delete set null,
      target_type text not null,
      target_id text,
      request_id text not null,
      environment text not null check (environment in ('local', 'dev', 'uat', 'prod')),
      decision text not null check (decision in ('allow', 'deny', 'error')),
      reason text not null,
      metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
      created_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`create index if not exists pine_sessions_user_id_idx on pine_sessions(user_id)`.execute(
    db,
  );
  await sql`create index if not exists pine_sessions_expires_at_idx on pine_sessions(expires_at)`.execute(
    db,
  );
  await sql`create index if not exists ai_client_connections_user_id_idx on ai_client_connections(user_id)`.execute(
    db,
  );
  await sql`
    create unique index if not exists ai_client_connections_user_client_identity_idx
      on ai_client_connections(user_id, client_type, coalesce(external_client_id, client_name))
  `.execute(db);
  await sql`create index if not exists audit_events_actor_user_id_idx on audit_events(actor_user_id)`.execute(
    db,
  );
  await sql`create index if not exists audit_events_created_at_idx on audit_events(created_at)`.execute(
    db,
  );
}

/**
 * Removes auth foundation tables in dependency order.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists audit_events`.execute(db);
  await sql`drop table if exists ai_client_connections`.execute(db);
  await sql`drop table if exists pine_sessions`.execute(db);
  await sql`drop table if exists pine_users`.execute(db);
}
