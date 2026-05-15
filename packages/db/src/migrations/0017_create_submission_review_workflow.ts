import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates append-only submission review activity and current checklist state.
 * Review data stores safe operational metadata only; endpoint secrets, auth
 * material, provider response bodies, and raw schemas must stay out of these
 * tables.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists submission_review_events (
      id uuid primary key default gen_random_uuid(),
      resource_type text not null check (
        resource_type in ('provider_submission', 'mcp_server_submission')
      ),
      resource_id uuid not null,
      provider_id uuid not null references providers(id) on delete restrict,
      actor_user_id uuid references pine_users(id) on delete set null,
      event_type text not null,
      decision text not null default 'none' check (decision in ('allow', 'deny', 'none')),
      visibility text not null check (visibility in ('internal', 'developer_visible')),
      safe_message text,
      safe_reason_code text,
      metadata jsonb not null default '{}'::jsonb,
      request_id text not null,
      created_at timestamptz not null default now(),
      constraint submission_review_events_event_type_check check (btrim(event_type) <> ''),
      constraint submission_review_events_metadata_object_check
        check (jsonb_typeof(metadata) = 'object')
    )
  `.execute(db);

  await sql`
    create table if not exists submission_review_checklists (
      id uuid primary key default gen_random_uuid(),
      resource_type text not null check (
        resource_type in ('provider_submission', 'mcp_server_submission')
      ),
      resource_id uuid not null,
      provider_id uuid not null references providers(id) on delete restrict,
      security_review_status text not null check (
        security_review_status in ('not_required', 'required', 'passed', 'blocked')
      ),
      validation_review_status text not null check (
        validation_review_status in (
          'not_required',
          'required',
          'passed',
          'blocked',
          'overridden'
        )
      ),
      tool_preview_review_status text not null check (
        tool_preview_review_status in ('not_required', 'required', 'passed', 'blocked')
      ),
      risk_review_status text not null check (
        risk_review_status in ('not_required', 'required', 'passed', 'blocked')
      ),
      production_gate_status text not null check (
        production_gate_status in ('not_required', 'required', 'passed', 'blocked')
      ),
      safe_summary text,
      updated_by_user_id uuid references pine_users(id) on delete set null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (resource_type, resource_id)
    )
  `.execute(db);

  await sql`
    create index if not exists submission_review_events_resource_created_idx
      on submission_review_events(resource_type, resource_id, created_at desc)
  `.execute(db);

  await sql`
    create index if not exists submission_review_events_provider_created_idx
      on submission_review_events(provider_id, created_at desc)
  `.execute(db);

  await sql`
    create index if not exists submission_review_events_visibility_created_idx
      on submission_review_events(resource_type, resource_id, visibility, created_at desc)
  `.execute(db);

  await sql`
    create index if not exists submission_review_events_latest_activity_idx
      on submission_review_events(created_at desc)
  `.execute(db);

  await sql`
    create index if not exists submission_review_checklists_resource_idx
      on submission_review_checklists(resource_type, resource_id)
  `.execute(db);

  await sql`
    create index if not exists submission_review_checklists_provider_idx
      on submission_review_checklists(provider_id, updated_at desc)
  `.execute(db);
}

/**
 * Removes submission review activity and checklist state.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists submission_review_checklists`.execute(db);
  await sql`drop table if exists submission_review_events`.execute(db);
}
