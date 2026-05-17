import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Hardens commercial readiness persistence constraints for already-migrated
 * databases. Fresh installs receive the same checks from migration 0022.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table provider_commercial_profiles
      drop constraint if exists provider_commercial_profiles_billing_account_ref_check,
      drop constraint if exists provider_commercial_profiles_billing_contact_ref_check,
      drop constraint if exists provider_commercial_profiles_safe_notes_check
  `.execute(db);

  await sql`
    alter table provider_commercial_profiles
      add constraint provider_commercial_profiles_billing_account_ref_check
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
      add constraint provider_commercial_profiles_billing_contact_ref_check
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
      add constraint provider_commercial_profiles_safe_notes_check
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
  `.execute(db);
}

/**
 * Restores the original Slice 51 commercial readiness constraints.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table provider_commercial_profiles
      drop constraint if exists provider_commercial_profiles_billing_account_ref_check,
      drop constraint if exists provider_commercial_profiles_billing_contact_ref_check,
      drop constraint if exists provider_commercial_profiles_safe_notes_check
  `.execute(db);

  await sql`
    alter table provider_commercial_profiles
      add constraint provider_commercial_profiles_billing_account_ref_check
        check (
          billing_account_ref is null
          or (
            length(billing_account_ref) <= 128
            and billing_account_ref ~ '^[a-z0-9]+([._:-][a-z0-9]+)*$'
            and billing_account_ref !~* 'https?://|www[.]'
            and billing_account_ref !~* '[a-z0-9._%+-]+@[a-z0-9.-]+[.][a-z]{2,}'
            and billing_account_ref !~* '(token|secret|password|passwd|credential|credentials|authorization|auth|oauth|cookie|session|api[._:-]?key|client[._:-]?secret|payment[._:-]?credential)'
            and billing_account_ref !~* '(card|cvv|cvc|expiry|upi|iban|routing|account[._:-]?number)'
            and billing_account_ref !~ '[0-9]{13,19}'
          )
        ),
      add constraint provider_commercial_profiles_billing_contact_ref_check
        check (
          billing_contact_ref is null
          or (
            length(billing_contact_ref) <= 128
            and billing_contact_ref ~ '^[a-z0-9]+([._:-][a-z0-9]+)*$'
            and billing_contact_ref !~* 'https?://|www[.]'
            and billing_contact_ref !~* '[a-z0-9._%+-]+@[a-z0-9.-]+[.][a-z]{2,}'
            and billing_contact_ref !~* '(token|secret|password|passwd|credential|credentials|authorization|auth|oauth|cookie|session|api[._:-]?key|client[._:-]?secret|payment[._:-]?credential)'
            and billing_contact_ref !~* '(card|cvv|cvc|expiry|upi|iban|routing|account[._:-]?number)'
            and billing_contact_ref !~ '[0-9]{13,19}'
          )
        ),
      add constraint provider_commercial_profiles_safe_notes_check
        check (
          safe_notes is null
          or (
            btrim(safe_notes) <> ''
            and length(safe_notes) <= 500
            and safe_notes !~* 'https?://'
            and safe_notes !~* '[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}'
            and safe_notes !~* '(token|secret|password|passwd|cookie|session|authorization|bearer|api[ _-]?key|client[ _-]?secret|payment[ _-]?credential|card|cvv|cvc|upi|iban)'
            and safe_notes !~* '(endpoint[ _-]?url|raw[ _-]?payload|provider[ _-]?response|tool[ _-]?arguments)'
          )
        )
  `.execute(db);
}
