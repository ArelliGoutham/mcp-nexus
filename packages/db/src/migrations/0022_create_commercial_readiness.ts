import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Creates provider commercial profile and safe usage report persistence.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`create extension if not exists pgcrypto`.execute(db);

  await sql`
    create table if not exists provider_commercial_profiles (
      id uuid primary key default gen_random_uuid(),
      provider_id uuid not null references providers(id) on delete cascade,
      environment text not null check (environment in ('local', 'dev', 'uat', 'prod')),
      plan_key text not null
        check (plan_key in ('sandbox', 'pilot', 'growth', 'enterprise')),
      commercial_status text not null
        check (
          commercial_status in (
            'not_configured',
            'evaluation',
            'active',
            'suspended',
            'retired'
          )
        ),
      billing_account_ref text,
      billing_contact_ref text,
      effective_from timestamptz not null,
      effective_until timestamptz,
      safe_notes text,
      created_by_user_id uuid not null references pine_users(id) on delete restrict,
      updated_by_user_id uuid references pine_users(id) on delete restrict,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (provider_id, environment),
      constraint provider_commercial_profiles_effective_bounds_check
        check (effective_until is null or effective_until > effective_from),
      constraint provider_commercial_profiles_billing_account_ref_check
        check (
          billing_account_ref is null
          or (
            length(billing_account_ref) <= 128
            and billing_account_ref ~ '^[a-z0-9]+([._:-][a-z0-9]+)*$'
            and billing_account_ref !~* 'https?://|www[.]'
            and billing_account_ref !~* '[a-z0-9._%+-]+@[a-z0-9.-]+[.][a-z]{2,}'
            and billing_account_ref !~* '(token|secret|password|passwd|credential|credentials|authorization|auth|oauth|cookie|session|api[._:-]?key|client[._:-]?secret|payment[._:-]?credential)'
            and billing_account_ref !~* '(card|cvv|cvc|expiry|upi|iban|routing|account[._:-]?number)'
            and billing_account_ref !~ '[0-9]([._:-]*[0-9]){12,18}'
          )
        ),
      constraint provider_commercial_profiles_billing_contact_ref_check
        check (
          billing_contact_ref is null
          or (
            length(billing_contact_ref) <= 128
            and billing_contact_ref ~ '^[a-z0-9]+([._:-][a-z0-9]+)*$'
            and billing_contact_ref !~* 'https?://|www[.]'
            and billing_contact_ref !~* '[a-z0-9._%+-]+@[a-z0-9.-]+[.][a-z]{2,}'
            and billing_contact_ref !~* '(token|secret|password|passwd|credential|credentials|authorization|auth|oauth|cookie|session|api[._:-]?key|client[._:-]?secret|payment[._:-]?credential)'
            and billing_contact_ref !~* '(card|cvv|cvc|expiry|upi|iban|routing|account[._:-]?number)'
            and billing_contact_ref !~ '[0-9]([._:-]*[0-9]){12,18}'
          )
        ),
      constraint provider_commercial_profiles_safe_notes_check
        check (
          safe_notes is null
          or (
            btrim(safe_notes) <> ''
            and length(safe_notes) <= 500
            and safe_notes !~* 'https?://'
            and safe_notes !~* '[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}'
            and safe_notes !~* '(token|secret|password|passwd|cookie|session|authorization|bearer|api[ _-]?key|client[ _-]?secret|payment[ _-]?credential|card|cvv|cvc|upi|iban)'
            and safe_notes !~* '(endpoint[ _-]?url|raw[ _-]?payload|provider[ _-]?response|tool[ _-]?arguments)'
            and safe_notes !~* '[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'
            and safe_notes !~* '(^|[^[:alnum:]_])(actor[ _-]?user[ _-]?id|user[ _-]?id|customer[ _-]?id|user_[[:alnum:]_-]+)([^[:alnum:]_]|$)'
            and safe_notes !~ '[0-9]([[:space:]._:-]*[0-9]){12,18}'
          )
        )
    )
  `.execute(db);

  await sql`
    create table if not exists commercial_usage_reports (
      id uuid primary key default gen_random_uuid(),
      provider_id uuid not null references providers(id) on delete cascade,
      environment text not null check (environment in ('local', 'dev', 'uat', 'prod')),
      period_start timestamptz not null,
      period_end timestamptz not null,
      report_kind text not null check (report_kind in ('provider_usage_summary')),
      format text not null check (format in ('json')),
      artifact jsonb not null,
      generated_by_user_id uuid not null references pine_users(id) on delete restrict,
      generated_at timestamptz not null default now(),
      created_at timestamptz not null default now(),
      unique (provider_id, environment, period_start, period_end, report_kind),
      constraint commercial_usage_reports_period_bounds_check
        check (period_end > period_start),
      constraint commercial_usage_reports_artifact_safety_check
        check (
          jsonb_typeof(artifact) = 'object'
          and artifact @> '{
            "containsUserLevelData": false,
            "containsRawPayloads": false,
            "containsSecrets": false,
            "containsPaymentCredentials": false
          }'::jsonb
        )
    )
  `.execute(db);

  await sql`
    create index if not exists provider_commercial_profiles_provider_env_idx
      on provider_commercial_profiles(provider_id, environment)
  `.execute(db);

  await sql`
    create index if not exists provider_commercial_profiles_env_status_idx
      on provider_commercial_profiles(environment, commercial_status, updated_at desc)
  `.execute(db);

  await sql`
    create index if not exists commercial_usage_reports_provider_env_period_idx
      on commercial_usage_reports(provider_id, environment, period_start desc, period_end desc)
  `.execute(db);
}

/**
 * Removes commercial readiness persistence in dependency order.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists commercial_usage_reports`.execute(db);
  await sql`drop table if exists provider_commercial_profiles`.execute(db);
}
