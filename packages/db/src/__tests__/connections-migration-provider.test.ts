import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { createMigrationProvider } from '../migrator.js';

describe('connections vault permissions migration provider', () => {
  it('exposes the connections vault permissions migration', async () => {
    const migrations = await createMigrationProvider().getMigrations();
    const migration = migrations['0006_create_connections_vault_permissions'];
    expect(migration).toBeDefined();
    expect(typeof migration?.up).toBe('function');
    expect(typeof migration?.down).toBe('function');
  });

  it('uses the planned current user tool permission index name', async () => {
    const source = await readFile(
      new URL('../migrations/0006_create_connections_vault_permissions.ts', import.meta.url),
      'utf8',
    );

    expect(source).toContain('user_tool_permissions_current_idx');
    expect(source).not.toContain('user_tool_permissions_current_tool_idx');
  });

  it('includes the planned vault token scope and rotation fields', async () => {
    const source = await readFile(
      new URL('../migrations/0006_create_connections_vault_permissions.ts', import.meta.url),
      'utf8',
    );
    const vaultTokensTable = source.match(
      /create table if not exists vault_tokens \((?<definition>[\s\S]*?)\n {4}\)/,
    )?.groups?.definition;

    expect(vaultTokensTable).toContain(
      "scopes jsonb not null default '[]'::jsonb check (jsonb_typeof(scopes) = 'array')",
    );
    expect(vaultTokensTable).toContain('rotated_at timestamptz');
  });
});
