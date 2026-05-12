import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates runtime safety control tables for emergency kill switches and
 * configured rate-limit policy records.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists runtime_kill_switches (
      id text primary key
        constraint runtime_kill_switches_id_safe_check
        check (id ~ '^[A-Za-z0-9_-]{1,240}$'),
      scope text not null
        constraint runtime_kill_switches_scope_check
        check (scope in ('provider', 'mcp_server', 'endpoint', 'tool')),
      environment text not null
        constraint runtime_kill_switches_environment_check
        check (environment in ('local', 'dev', 'uat', 'prod')),
      provider_slug text not null,
      mcp_server_slug text,
      endpoint_id text,
      tool_wire_name text,
      active boolean not null default true,
      reason text not null
        constraint runtime_kill_switches_reason_check
        check (btrim(reason) <> ''),
      created_by_user_id text not null
        constraint runtime_kill_switches_created_by_user_id_safe_check
        check (created_by_user_id ~ '^[A-Za-z0-9_-]{1,240}$'),
      deactivated_by_user_id text
        constraint runtime_kill_switches_deactivated_by_user_id_safe_check
        check (
          deactivated_by_user_id is null
          or deactivated_by_user_id ~ '^[A-Za-z0-9_-]{1,240}$'
        ),
      created_at timestamptz not null default now(),
      deactivated_at timestamptz,
      constraint runtime_kill_switches_provider_slug_safe_check
        check (provider_slug ~ '^[A-Za-z0-9_-]{1,240}$'),
      constraint runtime_kill_switches_mcp_server_slug_safe_check
        check (
          mcp_server_slug is null
          or mcp_server_slug ~ '^[A-Za-z0-9_-]{1,240}$'
        ),
      constraint runtime_kill_switches_endpoint_id_safe_check
        check (
          endpoint_id is null
          or endpoint_id ~ '^[A-Za-z0-9_-]{1,240}$'
        ),
      constraint runtime_kill_switches_tool_wire_name_safe_check
        check (
          tool_wire_name is null
          or tool_wire_name ~ '^[a-z0-9]+(_[a-z0-9]+)*__[a-z0-9]+(_[a-z0-9]+)*$'
        ),
      constraint runtime_kill_switches_scope_target_check
        check (
          (
            scope = 'provider'
            and mcp_server_slug is null
            and endpoint_id is null
            and tool_wire_name is null
          )
          or (
            scope = 'mcp_server'
            and mcp_server_slug is not null
            and endpoint_id is null
            and tool_wire_name is null
          )
          or (
            scope = 'endpoint'
            and mcp_server_slug is not null
            and endpoint_id is not null
            and tool_wire_name is null
          )
          or (
            scope = 'tool'
            and mcp_server_slug is not null
            and endpoint_id is null
            and tool_wire_name is not null
          )
        ),
      constraint runtime_kill_switches_deactivation_check
        check (
          (active = true and deactivated_at is null and deactivated_by_user_id is null)
          or (active = false and deactivated_at is not null)
        )
    )
  `.execute(db);

  await sql`
    create index if not exists runtime_kill_switches_active_target_idx
      on runtime_kill_switches (
        environment,
        provider_slug,
        mcp_server_slug,
        endpoint_id,
        tool_wire_name
      )
      where active = true
  `.execute(db);

  await sql`
    create index if not exists runtime_kill_switches_active_scope_idx
      on runtime_kill_switches (environment, scope)
      where active = true
  `.execute(db);

  await sql`
    create table if not exists runtime_rate_limit_policies (
      id text primary key
        constraint runtime_rate_limit_policies_id_safe_check
        check (id ~ '^[A-Za-z0-9_-]{1,240}$'),
      environment text not null
        constraint runtime_rate_limit_policies_environment_check
        check (environment in ('local', 'dev', 'uat', 'prod')),
      risk_class text not null
        constraint runtime_rate_limit_policies_risk_class_check
        check (risk_class in ('low', 'medium', 'high', 'restricted', 'unknown')),
      scope_kind text not null
        constraint runtime_rate_limit_policies_scope_kind_check
        check (
          scope_kind in (
            'user',
            'user_provider',
            'user_provider_mcp',
            'user_provider_mcp_endpoint',
            'user_provider_mcp_tool'
          )
        ),
      provider_slug text,
      mcp_server_slug text,
      endpoint_id text,
      tool_wire_name text,
      limit_count integer not null
        constraint runtime_rate_limit_policies_limit_count_check
        check (limit_count > 0),
      window_seconds integer not null
        constraint runtime_rate_limit_policies_window_seconds_check
        check (window_seconds > 0),
      active boolean not null default true,
      source text not null
        constraint runtime_rate_limit_policies_source_check
        check (source in ('database', 'config', 'fixture')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      constraint runtime_rate_limit_policies_provider_slug_safe_check
        check (
          provider_slug is null
          or provider_slug ~ '^[A-Za-z0-9_-]{1,240}$'
        ),
      constraint runtime_rate_limit_policies_mcp_server_slug_safe_check
        check (
          mcp_server_slug is null
          or mcp_server_slug ~ '^[A-Za-z0-9_-]{1,240}$'
        ),
      constraint runtime_rate_limit_policies_endpoint_id_safe_check
        check (
          endpoint_id is null
          or endpoint_id ~ '^[A-Za-z0-9_-]{1,240}$'
        ),
      constraint runtime_rate_limit_policies_tool_wire_name_safe_check
        check (
          tool_wire_name is null
          or tool_wire_name ~ '^[a-z0-9]+(_[a-z0-9]+)*__[a-z0-9]+(_[a-z0-9]+)*$'
        ),
      constraint runtime_rate_limit_policies_scope_target_check
        check (
          (
            scope_kind = 'user'
            and provider_slug is null
            and mcp_server_slug is null
            and endpoint_id is null
            and tool_wire_name is null
          )
          or (
            scope_kind = 'user_provider'
            and provider_slug is not null
            and mcp_server_slug is null
            and endpoint_id is null
            and tool_wire_name is null
          )
          or (
            scope_kind = 'user_provider_mcp'
            and provider_slug is not null
            and mcp_server_slug is not null
            and endpoint_id is null
            and tool_wire_name is null
          )
          or (
            scope_kind = 'user_provider_mcp_endpoint'
            and provider_slug is not null
            and mcp_server_slug is not null
            and endpoint_id is not null
            and tool_wire_name is null
          )
          or (
            scope_kind = 'user_provider_mcp_tool'
            and provider_slug is not null
            and mcp_server_slug is not null
            and endpoint_id is null
            and tool_wire_name is not null
          )
        )
    )
  `.execute(db);

  await sql`
    create index if not exists runtime_rate_limit_policies_active_target_idx
      on runtime_rate_limit_policies (
        environment,
        risk_class,
        scope_kind,
        provider_slug,
        mcp_server_slug,
        endpoint_id,
        tool_wire_name
      )
      where active = true
  `.execute(db);
}

/**
 * Drops runtime safety control tables created by this migration.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists runtime_rate_limit_policies`.execute(db);
  await sql`drop table if exists runtime_kill_switches`.execute(db);
}
