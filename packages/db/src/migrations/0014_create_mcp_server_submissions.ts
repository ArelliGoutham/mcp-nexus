import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates MCP server and endpoint submission tables owned by provider developers
 * and reviewed by MCP Nexus admins. Endpoint URLs and auth config references are
 * backend-only approval inputs; raw endpoint secrets must never be stored.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists mcp_server_submissions (
      id uuid primary key default gen_random_uuid(),
      provider_id uuid not null references providers(id) on delete restrict,
      mcp_server_id uuid references mcp_servers(id) on delete set null,
      created_by_user_id uuid not null references pine_users(id) on delete restrict,
      updated_by_user_id uuid references pine_users(id) on delete set null,
      submitted_by_user_id uuid references pine_users(id) on delete set null,
      reviewed_by_user_id uuid references pine_users(id) on delete set null,
      status text not null check (
        status in ('draft', 'submitted', 'changes_requested', 'approved', 'rejected')
      ),
      provider_slug text not null,
      mcp_server_slug text not null,
      mcp_server_display_name text not null,
      description text,
      category_slug text,
      auth_boundary text not null check (auth_boundary in ('provider', 'mcp_server')),
      review_comment text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      submitted_at timestamptz,
      reviewed_at timestamptz,
      constraint mcp_server_submissions_provider_slug_check
        check (btrim(provider_slug) <> ''),
      constraint mcp_server_submissions_mcp_server_slug_check
        check (btrim(mcp_server_slug) <> ''),
      constraint mcp_server_submissions_mcp_server_display_name_check
        check (btrim(mcp_server_display_name) <> '')
    )
  `.execute(db);

  await sql`
    create table if not exists mcp_endpoint_submissions (
      id uuid primary key default gen_random_uuid(),
      server_submission_id uuid not null references mcp_server_submissions(id) on delete cascade,
      environment text not null check (environment in ('local', 'dev', 'uat', 'prod')),
      endpoint_url text not null,
      transport text not null check (transport in ('streamable_http', 'sse')),
      auth_type text not null check (auth_type in ('none', 'oauth2')),
      auth_config_ref text,
      auth_metadata jsonb not null default '{}'::jsonb,
      auth_secret_fingerprint text,
      auth_secret_last_provided_at timestamptz,
      status text not null check (status in ('draft', 'active', 'disabled', 'archived')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      constraint mcp_endpoint_submissions_unique_environment
        unique (server_submission_id, environment),
      constraint mcp_endpoint_submissions_url_check
        check (endpoint_url ~* '^https?://'),
      constraint mcp_endpoint_submissions_auth_metadata_object_check
        check (jsonb_typeof(auth_metadata) = 'object'),
      constraint mcp_endpoint_submissions_oauth_ref_check
        check (
          (auth_type = 'oauth2' and auth_config_ref is not null)
          or (auth_type = 'none' and auth_config_ref is null)
        ),
      constraint mcp_endpoint_submissions_no_prod_no_auth_check
        check (not (environment = 'prod' and auth_type = 'none'))
    )
  `.execute(db);

  await sql`
    create index if not exists mcp_server_submissions_provider_status_idx
      on mcp_server_submissions(provider_id, status)
  `.execute(db);

  await sql`
    create index if not exists mcp_server_submissions_creator_status_idx
      on mcp_server_submissions(created_by_user_id, status)
  `.execute(db);

  await sql`
    create index if not exists mcp_server_submissions_status_updated_idx
      on mcp_server_submissions(status, updated_at desc)
  `.execute(db);

  await sql`
    create index if not exists mcp_endpoint_submissions_server_environment_idx
      on mcp_endpoint_submissions(server_submission_id, environment)
  `.execute(db);
}

/**
 * Removes MCP server and endpoint submissions.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists mcp_endpoint_submissions`.execute(db);
  await sql`drop table if exists mcp_server_submissions`.execute(db);
}
