import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates Pine Connect MCP OAuth client and authorization-code persistence tables.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists mcp_oauth_clients (
      client_id text primary key check (client_id <> ''),
      client_name text not null check (client_name <> ''),
      redirect_uris jsonb not null check (jsonb_typeof(redirect_uris) = 'array'),
      scopes jsonb not null check (jsonb_typeof(scopes) = 'array'),
      created_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create table if not exists mcp_oauth_authorization_codes (
      code_hash text primary key check (code_hash ~ '^sha256:[a-f0-9]{64}$'),
      client_id text not null references mcp_oauth_clients(client_id) on delete cascade,
      user_id uuid not null references pine_users(id) on delete cascade,
      redirect_uri text not null check (redirect_uri ~ '^https?://'),
      resource text not null check (resource ~ '^https?://'),
      scopes jsonb not null check (jsonb_typeof(scopes) = 'array'),
      roles jsonb not null check (jsonb_typeof(roles) = 'array'),
      code_challenge text not null check (code_challenge <> ''),
      expires_at timestamptz not null,
      consumed_at timestamptz,
      created_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create index if not exists mcp_oauth_authorization_codes_client_id_idx
      on mcp_oauth_authorization_codes(client_id)
  `.execute(db);
  await sql`
    create index if not exists mcp_oauth_authorization_codes_user_id_idx
      on mcp_oauth_authorization_codes(user_id)
  `.execute(db);
  await sql`
    create index if not exists mcp_oauth_authorization_codes_expires_at_idx
      on mcp_oauth_authorization_codes(expires_at)
  `.execute(db);
}

/**
 * Removes MCP OAuth persistence tables in dependency order.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists mcp_oauth_authorization_codes`.execute(db);
  await sql`drop table if exists mcp_oauth_clients`.execute(db);
}
