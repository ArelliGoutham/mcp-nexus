import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates internal marketplace listing state for provider-developer submissions
 * and MCP Nexus admin review. Listing rows intentionally store only safe marketplace
 * content and safe review summaries; endpoint URLs, auth refs, provider secrets,
 * and raw validation payloads stay in their owning tables.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create unique index if not exists mcp_servers_id_provider_id_idx
      on mcp_servers(id, provider_id)
  `.execute(db);

  await sql`
    create table if not exists marketplace_listings (
      id uuid primary key default gen_random_uuid(),
      provider_id uuid not null references providers(id) on delete restrict,
      mcp_server_id uuid not null references mcp_servers(id) on delete restrict,
      status text not null check (
        status in (
          'draft',
          'submitted',
          'changes_requested',
          'approved',
          'published',
          'unpublished',
          'rejected'
        )
      ),
      title text not null,
      slug text not null unique check (slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$'),
      short_description text not null,
      long_description text not null,
      category_slugs jsonb not null default '[]'::jsonb,
      tags jsonb not null default '[]'::jsonb,
      target_environments jsonb not null default '["local"]'::jsonb,
      documentation_url text,
      support_url text,
      terms_url text,
      privacy_url text,
      logo_asset_ref text,
      screenshot_asset_refs jsonb not null default '[]'::jsonb,
      security_review_required boolean not null default false,
      created_by_user_id uuid not null references pine_users(id) on delete restrict,
      updated_by_user_id uuid references pine_users(id) on delete set null,
      submitted_by_user_id uuid references pine_users(id) on delete set null,
      reviewed_by_user_id uuid references pine_users(id) on delete set null,
      published_by_user_id uuid references pine_users(id) on delete set null,
      unpublished_by_user_id uuid references pine_users(id) on delete set null,
      review_summary text,
      change_request_summary text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      submitted_at timestamptz,
      reviewed_at timestamptz,
      published_at timestamptz,
      unpublished_at timestamptz,
      constraint marketplace_listings_title_check check (btrim(title) <> ''),
      constraint marketplace_listings_short_description_check
        check (btrim(short_description) <> ''),
      constraint marketplace_listings_long_description_check
        check (btrim(long_description) <> ''),
      constraint marketplace_listings_category_slugs_array_check
        check (jsonb_typeof(category_slugs) = 'array'),
      constraint marketplace_listings_tags_array_check
        check (jsonb_typeof(tags) = 'array'),
      constraint marketplace_listings_target_environments_array_check
        check (
          jsonb_typeof(target_environments) = 'array'
          and jsonb_array_length(target_environments) > 0
        ),
      constraint marketplace_listings_screenshot_refs_array_check
        check (jsonb_typeof(screenshot_asset_refs) = 'array'),
      constraint marketplace_listings_mcp_server_provider_fk
        foreign key (mcp_server_id, provider_id)
        references mcp_servers(id, provider_id)
        on delete restrict,
      unique (provider_id, mcp_server_id)
    )
  `.execute(db);

  await sql`
    create index if not exists marketplace_listings_status_updated_idx
      on marketplace_listings(status, updated_at desc)
  `.execute(db);

  await sql`
    create index if not exists marketplace_listings_provider_status_idx
      on marketplace_listings(provider_id, status)
  `.execute(db);

  await sql`
    create index if not exists marketplace_listings_mcp_server_idx
      on marketplace_listings(mcp_server_id)
  `.execute(db);
}

/**
 * Removes marketplace listing state.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists marketplace_listings`.execute(db);
  await sql`drop index if exists mcp_servers_id_provider_id_idx`.execute(db);
}
