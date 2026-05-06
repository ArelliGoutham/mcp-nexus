import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates registry tables for provider companies, MCP servers, endpoints, and tools.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`create extension if not exists pgcrypto`.execute(db);

  await sql`
    create table if not exists provider_categories (
      id uuid primary key default gen_random_uuid(),
      slug text not null unique check (slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$'),
      display_name text not null,
      description text,
      status text not null check (status in ('draft', 'active', 'disabled', 'archived')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create table if not exists providers (
      id uuid primary key default gen_random_uuid(),
      slug text not null unique check (slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$'),
      display_name text not null,
      description text,
      status text not null check (status in ('draft', 'active', 'disabled', 'archived')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create table if not exists mcp_servers (
      id uuid primary key default gen_random_uuid(),
      provider_id uuid not null references providers(id) on delete restrict,
      category_id uuid references provider_categories(id) on delete set null,
      slug text not null check (slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$'),
      display_name text not null,
      description text,
      auth_boundary text not null check (auth_boundary in ('provider', 'mcp_server')),
      status text not null check (status in ('draft', 'active', 'disabled', 'archived')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (provider_id, slug)
    )
  `.execute(db);

  await sql`
    create table if not exists mcp_endpoints (
      id uuid primary key default gen_random_uuid(),
      mcp_server_id uuid not null references mcp_servers(id) on delete cascade,
      environment text not null check (environment in ('local', 'dev', 'uat', 'prod')),
      endpoint_url text not null check (
        endpoint_url ~ '^https?://'
        and endpoint_url !~ '^https?://[^/?#]*@'
      ),
      transport text not null check (transport in ('streamable_http', 'sse')),
      auth_type text not null check (auth_type in ('none', 'oauth2')),
      auth_config_ref text constraint mcp_endpoints_auth_config_ref_check check (
        auth_config_ref is null
        or auth_config_ref ~ '^(provider-auth-config|mcp-auth-config):[a-z0-9]+([_-][a-z0-9]+)*$'
      ),
      constraint mcp_endpoints_auth_config_ref_auth_type_check check (
        (auth_type = 'oauth2' and auth_config_ref is not null)
        or (auth_type = 'none' and auth_config_ref is null)
      ),
      status text not null check (status in ('draft', 'active', 'disabled', 'archived')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (mcp_server_id, environment),
      check (environment <> 'prod' or auth_type <> 'none')
    )
  `.execute(db);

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

  await sql`
    create table if not exists mcp_tools (
      id uuid primary key default gen_random_uuid(),
      mcp_server_id uuid not null references mcp_servers(id) on delete cascade,
      name text not null check (name ~ '^[a-z0-9]+([_-][a-z0-9]+)*$'),
      wire_name text not null unique check (wire_name ~ '^[a-z0-9]+(_[a-z0-9]+)*__[a-z0-9]+(_[a-z0-9]+)*$'),
      display_name text not null,
      description text,
      input_schema jsonb not null default '{}'::jsonb check (jsonb_typeof(input_schema) = 'object'),
      output_schema jsonb not null default '{}'::jsonb check (jsonb_typeof(output_schema) = 'object'),
      required_scopes jsonb not null default '[]'::jsonb check (jsonb_typeof(required_scopes) = 'array'),
      risk_level text not null check (risk_level in ('low', 'medium', 'high', 'restricted')),
      default_permission text not null check (default_permission in ('allow_after_connection', 'ask_user', 'deny')),
      default_visibility text not null check (default_visibility in ('visible', 'hidden')),
      status text not null check (status in ('draft', 'active', 'disabled', 'archived')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (mcp_server_id, name)
    )
  `.execute(db);

  await sql`create index if not exists mcp_servers_provider_id_idx on mcp_servers(provider_id)`.execute(
    db,
  );
  await sql`create index if not exists mcp_endpoints_server_env_idx on mcp_endpoints(mcp_server_id, environment)`.execute(
    db,
  );
  await sql`create index if not exists mcp_tools_server_id_idx on mcp_tools(mcp_server_id)`.execute(
    db,
  );
}

/**
 * Removes registry tables in dependency order.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists mcp_tools`.execute(db);
  await sql`drop table if exists mcp_endpoints`.execute(db);
  await sql`drop table if exists mcp_servers`.execute(db);
  await sql`drop table if exists providers`.execute(db);
  await sql`drop table if exists provider_categories`.execute(db);
}
