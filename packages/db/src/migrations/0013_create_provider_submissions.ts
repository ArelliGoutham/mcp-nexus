import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates provider profile submissions owned by provider developers and reviewed
 * by MCP Nexus admins. The table stores metadata only and must never contain tokens,
 * credentials, auth codes, session cookies, endpoint secrets, or API keys.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists provider_submissions (
      id uuid primary key default gen_random_uuid(),
      provider_id uuid not null references providers(id) on delete restrict,
      created_by_user_id uuid not null references pine_users(id) on delete restrict,
      updated_by_user_id uuid references pine_users(id) on delete set null,
      submitted_by_user_id uuid references pine_users(id) on delete set null,
      reviewed_by_user_id uuid references pine_users(id) on delete set null,
      status text not null check (
        status in ('draft', 'submitted', 'changes_requested', 'approved', 'rejected')
      ),
      provider_slug text not null,
      provider_display_name text not null,
      description text,
      support_email text not null,
      support_url text,
      business_website_url text,
      documentation_url text,
      category_slug text,
      business_metadata jsonb not null default '{}'::jsonb,
      review_comment text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      submitted_at timestamptz,
      reviewed_at timestamptz,
      constraint provider_submissions_provider_slug_check
        check (btrim(provider_slug) <> ''),
      constraint provider_submissions_provider_display_name_check
        check (btrim(provider_display_name) <> ''),
      constraint provider_submissions_support_email_check
        check (btrim(support_email) <> '' and position('@' in support_email) > 1),
      constraint provider_submissions_business_metadata_object_check
        check (jsonb_typeof(business_metadata) = 'object'),
      constraint provider_submissions_support_url_check
        check (
          support_url is null
          or support_url ~* '^https?://'
        ),
      constraint provider_submissions_business_website_url_check
        check (
          business_website_url is null
          or business_website_url ~* '^https?://'
        ),
      constraint provider_submissions_documentation_url_check
        check (
          documentation_url is null
          or documentation_url ~* '^https?://'
        )
    )
  `.execute(db);

  await sql`
    create index if not exists provider_submissions_provider_status_idx
      on provider_submissions(provider_id, status)
  `.execute(db);

  await sql`
    create index if not exists provider_submissions_creator_status_idx
      on provider_submissions(created_by_user_id, status)
  `.execute(db);

  await sql`
    create index if not exists provider_submissions_status_updated_idx
      on provider_submissions(status, updated_at desc)
  `.execute(db);
}

/**
 * Removes provider profile submissions.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists provider_submissions`.execute(db);
}
