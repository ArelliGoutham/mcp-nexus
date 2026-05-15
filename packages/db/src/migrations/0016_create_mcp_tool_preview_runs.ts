import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates safe MCP tool preview evidence for external provider submissions.
 * Preview records are advisory review inputs only and never enable runtime
 * tools directly. Raw endpoint details and provider response bodies are not
 * copied into these tables.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists mcp_tool_preview_runs (
      id uuid primary key default gen_random_uuid(),
      server_submission_id uuid not null
        references mcp_server_submissions(id) on delete cascade,
      endpoint_submission_id uuid not null
        references mcp_endpoint_submissions(id) on delete cascade,
      validation_run_id uuid
        references mcp_endpoint_validation_runs(id) on delete set null,
      provider_id uuid not null references providers(id) on delete restrict,
      requested_by_user_id uuid references pine_users(id) on delete set null,
      request_id text not null,
      status text not null check (
        status in ('queued', 'running', 'completed', 'failed', 'blocked', 'imported')
      ),
      environment text not null check (environment in ('local', 'dev', 'uat', 'prod')),
      safe_failure_code text,
      safe_failure_message text,
      tool_count integer not null default 0,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      completed_at timestamptz,
      imported_at timestamptz,
      imported_by_user_id uuid references pine_users(id) on delete set null,
      constraint mcp_tool_preview_runs_tool_count_check check (tool_count >= 0)
    )
  `.execute(db);

  await sql`
    create table if not exists mcp_tool_preview_items (
      id uuid primary key default gen_random_uuid(),
      preview_run_id uuid not null
        references mcp_tool_preview_runs(id) on delete cascade,
      native_name text not null,
      wire_name text not null,
      display_name text not null,
      description text,
      input_schema jsonb not null default '{}'::jsonb,
      output_schema jsonb not null default '{}'::jsonb,
      schema_fingerprint text not null,
      masking_status text not null check (masking_status in ('clean', 'masked', 'rejected')),
      safe_warnings jsonb not null default '[]'::jsonb,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      constraint mcp_tool_preview_items_native_name_check check (btrim(native_name) <> ''),
      constraint mcp_tool_preview_items_wire_name_check check (btrim(wire_name) <> ''),
      constraint mcp_tool_preview_items_display_name_check check (btrim(display_name) <> ''),
      constraint mcp_tool_preview_items_schema_fingerprint_check
        check (btrim(schema_fingerprint) <> ''),
      constraint mcp_tool_preview_items_input_schema_object_check
        check (jsonb_typeof(input_schema) = 'object'),
      constraint mcp_tool_preview_items_output_schema_object_check
        check (jsonb_typeof(output_schema) = 'object'),
      constraint mcp_tool_preview_items_safe_warnings_array_check
        check (jsonb_typeof(safe_warnings) = 'array'),
      unique (preview_run_id, native_name),
      unique (preview_run_id, wire_name)
    )
  `.execute(db);

  await sql`
    create table if not exists mcp_tool_preview_suggestions (
      id uuid primary key default gen_random_uuid(),
      preview_item_id uuid not null
        references mcp_tool_preview_items(id) on delete cascade,
      suggested_display_name text,
      suggested_description text,
      suggested_category_slug text,
      suggested_risk_level text check (
        suggested_risk_level is null
        or suggested_risk_level in ('low', 'medium', 'high', 'restricted', 'unknown')
      ),
      suggested_default_permission text check (
        suggested_default_permission is null
        or suggested_default_permission in ('deny', 'allow_after_connection')
      ),
      developer_notes text,
      updated_by_user_id uuid not null references pine_users(id) on delete restrict,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (preview_item_id)
    )
  `.execute(db);

  await sql`
    create index if not exists mcp_tool_preview_runs_submission_created_idx
      on mcp_tool_preview_runs(server_submission_id, created_at desc)
  `.execute(db);

  await sql`
    create index if not exists mcp_tool_preview_runs_endpoint_created_idx
      on mcp_tool_preview_runs(endpoint_submission_id, created_at desc)
  `.execute(db);

  await sql`
    create index if not exists mcp_tool_preview_runs_provider_status_idx
      on mcp_tool_preview_runs(provider_id, status, created_at desc)
  `.execute(db);

  await sql`
    create index if not exists mcp_tool_preview_items_run_idx
      on mcp_tool_preview_items(preview_run_id, wire_name)
  `.execute(db);
}

/**
 * Removes MCP tool preview evidence.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists mcp_tool_preview_suggestions`.execute(db);
  await sql`drop table if exists mcp_tool_preview_items`.execute(db);
  await sql`drop table if exists mcp_tool_preview_runs`.execute(db);
}
