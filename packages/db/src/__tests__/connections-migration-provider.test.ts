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
});
