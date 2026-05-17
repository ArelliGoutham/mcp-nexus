import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates organization, membership, and marketplace policy persistence.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists pine_organizations (
      id uuid primary key default gen_random_uuid(),
      slug text not null unique,
      display_name text not null,
      status text not null default 'active' check (status in ('active', 'disabled')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      constraint pine_organizations_slug_check
        check (
          length(slug) <= 128
          and slug ~ '^[a-z0-9]+([._-][a-z0-9]+)*$'
        ),
      constraint pine_organizations_display_name_check
        check (btrim(display_name) <> '' and length(display_name) <= 160)
    )
  `.execute(db);

  await sql`
    create table if not exists pine_organization_memberships (
      id uuid primary key default gen_random_uuid(),
      organization_id uuid not null references pine_organizations(id) on delete cascade,
      user_id uuid not null references pine_users(id) on delete cascade,
      role text not null check (role in ('member', 'admin')),
      status text not null default 'active' check (status in ('active', 'inactive')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (organization_id, user_id)
    )
  `.execute(db);

  await sql`
    create table if not exists organization_marketplace_policies (
      id uuid primary key default gen_random_uuid(),
      organization_id uuid not null references pine_organizations(id) on delete cascade,
      environment text not null check (environment in ('local', 'dev', 'uat', 'prod')),
      status text not null default 'active' check (status in ('active', 'inactive')),
      template_key text check (
        template_key is null
        or template_key in (
          'balanced_marketplace',
          'low_risk_only',
          'approved_quick_commerce',
          'provider_allowlist',
          'category_allowlist'
        )
      ),
      default_listing_availability text not null
        check (default_listing_availability in ('allow', 'block')),
      allowed_category_slugs jsonb not null default '[]'::jsonb,
      blocked_category_slugs jsonb not null default '[]'::jsonb,
      allowed_provider_slugs jsonb not null default '[]'::jsonb,
      blocked_provider_slugs jsonb not null default '[]'::jsonb,
      allowed_mcp_server_refs jsonb not null default '[]'::jsonb,
      blocked_mcp_server_refs jsonb not null default '[]'::jsonb,
      allowed_risk_classes jsonb not null default '[]'::jsonb,
      blocked_risk_classes jsonb not null default '[]'::jsonb,
      safe_summary text,
      created_by_user_id uuid not null references pine_users(id) on delete restrict,
      updated_by_user_id uuid references pine_users(id) on delete restrict,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      constraint organization_marketplace_policies_allowed_category_check
        check (
          jsonb_typeof(allowed_category_slugs) = 'array'
          and jsonb_array_length(allowed_category_slugs) <= 100
        ),
      constraint organization_marketplace_policies_blocked_category_check
        check (
          jsonb_typeof(blocked_category_slugs) = 'array'
          and jsonb_array_length(blocked_category_slugs) <= 100
        ),
      constraint organization_marketplace_policies_allowed_provider_check
        check (
          jsonb_typeof(allowed_provider_slugs) = 'array'
          and jsonb_array_length(allowed_provider_slugs) <= 100
        ),
      constraint organization_marketplace_policies_blocked_provider_check
        check (
          jsonb_typeof(blocked_provider_slugs) = 'array'
          and jsonb_array_length(blocked_provider_slugs) <= 100
        ),
      constraint organization_marketplace_policies_allowed_mcp_check
        check (
          jsonb_typeof(allowed_mcp_server_refs) = 'array'
          and jsonb_array_length(allowed_mcp_server_refs) <= 100
        ),
      constraint organization_marketplace_policies_blocked_mcp_check
        check (
          jsonb_typeof(blocked_mcp_server_refs) = 'array'
          and jsonb_array_length(blocked_mcp_server_refs) <= 100
        ),
      constraint organization_marketplace_policies_allowed_risk_check
        check (
          jsonb_typeof(allowed_risk_classes) = 'array'
          and jsonb_array_length(allowed_risk_classes) <= 4
        ),
      constraint organization_marketplace_policies_blocked_risk_check
        check (
          jsonb_typeof(blocked_risk_classes) = 'array'
          and jsonb_array_length(blocked_risk_classes) <= 4
        ),
      constraint organization_marketplace_policies_safe_summary_check
        check (
          safe_summary is null
          or (
            btrim(safe_summary) <> ''
            and length(safe_summary) <= 500
            and safe_summary !~* 'https?://'
            and safe_summary !~* '[[:alnum:]]([[:alnum:]-]{0,61}[[:alnum:]])?([.][[:alnum:]]([[:alnum:]-]{0,61}[[:alnum:]])?)+[.][[:alpha:]]{2,}(:[[:digit:]]{2,5})?(/[^\s]*)?'
            and safe_summary !~* '[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}'
            and safe_summary !~* '(token|secret|password|passwd|pwd|cookie|session|authorization|bearer|api[ _-]?key|client[ _-]?secret|refresh[ _-]?token|access[ _-]?token|id[ _-]?token)'
            and safe_summary !~* '(auth[ _-]?(code|ref|reference|config|config[ _-]?ref)|oauth[ _-]?(code|token)|authorization[ _-]?code)'
            and safe_summary !~* '(raw[ _-]?(provider[ _-]?)?response|provider[ _-]?response|raw[ _-]?((provider|tool|request|response)[ _-]?)?payload|provider[ _-]?payload|tool[ _-]?payload|request[ _-]?payload|response[ _-]?body|tool[ _-]?(args?|arguments)|function[ _-]?(args?|arguments))'
            and safe_summary !~* '\m(url|uri|endpoint[ _-]?url|callback[ _-]?url|redirect[ _-]?uri|webhook[ _-]?url)\M'
          )
        )
    )
  `.execute(db);

  await sql`
    create index if not exists pine_organizations_slug_idx
      on pine_organizations(slug)
  `.execute(db);

  await sql`
    create index if not exists pine_organization_memberships_user_status_idx
      on pine_organization_memberships(user_id, status, role)
  `.execute(db);

  await sql`
    create index if not exists pine_organization_memberships_org_status_idx
      on pine_organization_memberships(organization_id, status, role)
  `.execute(db);

  await sql`
    create unique index if not exists organization_marketplace_policies_active_scope_idx
      on organization_marketplace_policies(organization_id, environment)
      where status = 'active'
  `.execute(db);

  await sql`
    create index if not exists organization_marketplace_policies_org_environment_idx
      on organization_marketplace_policies(organization_id, environment, updated_at desc)
  `.execute(db);

  await sql`
    create index if not exists organization_marketplace_policies_allowed_provider_idx
      on organization_marketplace_policies using gin (allowed_provider_slugs jsonb_path_ops)
  `.execute(db);

  await sql`
    create index if not exists organization_marketplace_policies_blocked_provider_idx
      on organization_marketplace_policies using gin (blocked_provider_slugs jsonb_path_ops)
  `.execute(db);

  await sql`
    create index if not exists organization_marketplace_policies_allowed_category_idx
      on organization_marketplace_policies using gin (allowed_category_slugs jsonb_path_ops)
  `.execute(db);

  await sql`
    create index if not exists organization_marketplace_policies_blocked_category_idx
      on organization_marketplace_policies using gin (blocked_category_slugs jsonb_path_ops)
  `.execute(db);
}

/**
 * Removes organization marketplace policy persistence in dependency order.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists organization_marketplace_policies`.execute(db);
  await sql`drop table if exists pine_organization_memberships`.execute(db);
  await sql`drop table if exists pine_organizations`.execute(db);
}
