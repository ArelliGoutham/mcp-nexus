import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates persisted provider-side MCP endpoint validation runs and safe check
 * evidence. Queue payloads should reference only run IDs; backend-only endpoint
 * URLs and auth refs stay on submission tables and are never copied here.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists mcp_endpoint_validation_runs (
      id uuid primary key default gen_random_uuid(),
      server_submission_id uuid not null
        references mcp_server_submissions(id) on delete cascade,
      endpoint_submission_id uuid not null
        references mcp_endpoint_submissions(id) on delete cascade,
      provider_id uuid not null references providers(id) on delete restrict,
      requested_by_user_id uuid references pine_users(id) on delete set null,
      request_id text not null,
      queue_job_id text,
      status text not null check (
        status in ('queued', 'running', 'passed', 'failed', 'blocked', 'cancelled')
      ),
      environment text not null check (environment in ('local', 'dev', 'uat', 'prod')),
      transport text not null check (transport in ('streamable_http', 'sse')),
      auth_type text not null check (auth_type in ('none', 'oauth2')),
      endpoint_host text not null,
      endpoint_path text not null,
      safe_summary text,
      safe_failure_code text,
      safe_failure_message text,
      attempt_count integer not null default 0,
      duration_ms integer,
      started_at timestamptz,
      completed_at timestamptz,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      constraint mcp_endpoint_validation_runs_host_check
        check (btrim(endpoint_host) <> ''),
      constraint mcp_endpoint_validation_runs_path_check
        check (btrim(endpoint_path) <> ''),
      constraint mcp_endpoint_validation_runs_attempt_count_check
        check (attempt_count >= 0),
      constraint mcp_endpoint_validation_runs_duration_check
        check (duration_ms is null or duration_ms >= 0)
    )
  `.execute(db);

  await sql`
    create table if not exists mcp_endpoint_validation_checks (
      id uuid primary key default gen_random_uuid(),
      validation_run_id uuid not null
        references mcp_endpoint_validation_runs(id) on delete cascade,
      check_type text not null check (
        check_type in ('reachability', 'mcp_initialize', 'mcp_tools_list', 'oauth_metadata')
      ),
      status text not null check (
        status in ('queued', 'running', 'passed', 'failed', 'skipped')
      ),
      safe_code text,
      safe_message text,
      http_status integer,
      retryable boolean not null default false,
      duration_ms integer,
      safe_metadata jsonb not null default '{}'::jsonb,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      constraint mcp_endpoint_validation_checks_http_status_check
        check (http_status is null or (http_status >= 100 and http_status <= 599)),
      constraint mcp_endpoint_validation_checks_duration_check
        check (duration_ms is null or duration_ms >= 0),
      constraint mcp_endpoint_validation_checks_metadata_object_check
        check (jsonb_typeof(safe_metadata) = 'object')
    )
  `.execute(db);

  await sql`
    create index if not exists mcp_endpoint_validation_runs_submission_created_idx
      on mcp_endpoint_validation_runs(server_submission_id, created_at desc)
  `.execute(db);

  await sql`
    create index if not exists mcp_endpoint_validation_runs_endpoint_completed_idx
      on mcp_endpoint_validation_runs(endpoint_submission_id, completed_at desc, created_at desc)
  `.execute(db);

  await sql`
    create index if not exists mcp_endpoint_validation_runs_queue_idx
      on mcp_endpoint_validation_runs(status, created_at asc)
      where status = 'queued'
  `.execute(db);

  await sql`
    create index if not exists mcp_endpoint_validation_runs_provider_status_idx
      on mcp_endpoint_validation_runs(provider_id, status, created_at desc)
  `.execute(db);

  await sql`
    create index if not exists mcp_endpoint_validation_checks_run_idx
      on mcp_endpoint_validation_checks(validation_run_id, check_type)
  `.execute(db);
}

/**
 * Removes provider-side MCP endpoint validation run evidence.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists mcp_endpoint_validation_checks`.execute(db);
  await sql`drop table if exists mcp_endpoint_validation_runs`.execute(db);
}
