import { sql } from 'kysely';
import type { Kysely } from 'kysely';

/**
 * Adds safe encryption metadata needed to decrypt and plan key rotation for vault tokens.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table vault_tokens
      add column if not exists key_id text not null default 'local',
      add column if not exists encryption_algorithm text not null default 'AES-256-GCM'
  `.execute(db);

  await sql`
    do $$
    begin
      if not exists (
        select 1
        from pg_constraint
        where conname = 'vault_tokens_key_id_not_empty'
          and conrelid = 'vault_tokens'::regclass
      ) then
        alter table vault_tokens
          add constraint vault_tokens_key_id_not_empty check (key_id <> '');
      end if;

      if not exists (
        select 1
        from pg_constraint
        where conname = 'vault_tokens_encryption_algorithm_not_empty'
          and conrelid = 'vault_tokens'::regclass
      ) then
        alter table vault_tokens
          add constraint vault_tokens_encryption_algorithm_not_empty
          check (encryption_algorithm <> '');
      end if;
    end $$;
  `.execute(db);
}

/**
 * Removes vault token encryption metadata while preserving the base vault token table.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table vault_tokens
      drop constraint if exists vault_tokens_encryption_algorithm_not_empty,
      drop constraint if exists vault_tokens_key_id_not_empty
  `.execute(db);

  await sql`
    alter table vault_tokens
      drop column if exists encryption_algorithm,
      drop column if exists key_id
  `.execute(db);
}
