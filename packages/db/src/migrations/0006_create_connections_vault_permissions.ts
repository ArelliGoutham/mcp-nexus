import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates user connection, encrypted vault token, and explicit tool permission persistence tables.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`create extension if not exists pgcrypto`.execute(db);

  await sql`
    create table if not exists user_connections (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references pine_users(id) on delete cascade,
      provider_id uuid not null references providers(id) on delete restrict,
      mcp_server_id uuid references mcp_servers(id) on delete restrict,
      auth_boundary text not null check (auth_boundary in ('provider', 'mcp_server')),
      environment text not null check (environment in ('local', 'dev', 'uat', 'prod')),
      external_account_ref text check (external_account_ref is null or external_account_ref <> ''),
      status text not null check (
        status in (
          'active',
          'token_expired',
          'refresh_failed',
          'reconnect_required',
          'revoked_by_user',
          'revoked_by_provider',
          'disabled_by_admin'
        )
      ),
      scopes jsonb not null default '[]'::jsonb check (jsonb_typeof(scopes) = 'array'),
      connected_at timestamptz not null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      revoked_at timestamptz,
      constraint user_connections_provider_boundary_check check (
        (auth_boundary = 'provider' and mcp_server_id is null)
        or (auth_boundary = 'mcp_server' and mcp_server_id is not null)
      )
    )
  `.execute(db);

  await sql`
    create table if not exists vault_tokens (
      id uuid primary key default gen_random_uuid(),
      user_connection_id uuid not null references user_connections(id) on delete cascade,
      token_type text not null check (token_type in ('access_token', 'refresh_token')),
      ciphertext text not null check (ciphertext <> ''),
      key_version text not null check (key_version <> ''),
      expires_at timestamptz,
      scopes jsonb not null default '[]'::jsonb check (jsonb_typeof(scopes) = 'array'),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      rotated_at timestamptz,
      revoked_at timestamptz
    )
  `.execute(db);

  await sql`
    create table if not exists user_tool_permissions (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references pine_users(id) on delete cascade,
      mcp_tool_id uuid not null references mcp_tools(id) on delete cascade,
      permission text not null check (permission in ('allow', 'deny')),
      source text not null check (
        source in ('user', 'default_allow_after_connection', 'admin_override')
      ),
      granted_at timestamptz not null default now(),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      revoked_at timestamptz
    )
  `.execute(db);

  await sql`
    create index if not exists user_connections_user_id_idx
      on user_connections(user_id)
  `.execute(db);
  await sql`
    create index if not exists user_connections_provider_id_idx
      on user_connections(provider_id)
  `.execute(db);
  await sql`
    create index if not exists user_connections_mcp_server_id_idx
      on user_connections(mcp_server_id)
      where mcp_server_id is not null
  `.execute(db);
  await sql`
    create unique index if not exists user_connections_current_provider_idx
      on user_connections(user_id, provider_id, environment)
      where auth_boundary = 'provider' and revoked_at is null
  `.execute(db);
  await sql`
    create unique index if not exists user_connections_current_mcp_server_idx
      on user_connections(user_id, provider_id, mcp_server_id, environment)
      where auth_boundary = 'mcp_server' and revoked_at is null
  `.execute(db);
  await sql`
    create index if not exists vault_tokens_user_connection_id_idx
      on vault_tokens(user_connection_id)
  `.execute(db);
  await sql`
    create unique index if not exists vault_tokens_current_token_idx
      on vault_tokens(user_connection_id, token_type)
      where revoked_at is null
  `.execute(db);
  await sql`
    create index if not exists user_tool_permissions_user_id_idx
      on user_tool_permissions(user_id)
  `.execute(db);
  await sql`
    create index if not exists user_tool_permissions_mcp_tool_id_idx
      on user_tool_permissions(mcp_tool_id)
  `.execute(db);
  await sql`
    create unique index if not exists user_tool_permissions_current_idx
      on user_tool_permissions(user_id, mcp_tool_id)
      where revoked_at is null
  `.execute(db);
}

/**
 * Removes user connection, encrypted vault token, and explicit tool permission persistence tables.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop index if exists user_tool_permissions_current_idx`.execute(db);
  await sql`drop index if exists user_tool_permissions_mcp_tool_id_idx`.execute(db);
  await sql`drop index if exists user_tool_permissions_user_id_idx`.execute(db);
  await sql`drop index if exists vault_tokens_current_token_idx`.execute(db);
  await sql`drop index if exists vault_tokens_user_connection_id_idx`.execute(db);
  await sql`drop index if exists user_connections_current_mcp_server_idx`.execute(db);
  await sql`drop index if exists user_connections_current_provider_idx`.execute(db);
  await sql`drop index if exists user_connections_mcp_server_id_idx`.execute(db);
  await sql`drop index if exists user_connections_provider_id_idx`.execute(db);
  await sql`drop index if exists user_connections_user_id_idx`.execute(db);
  await sql`drop table if exists vault_tokens`.execute(db);
  await sql`drop table if exists user_tool_permissions`.execute(db);
  await sql`drop table if exists user_connections`.execute(db);
}
