import { describe, expect, it } from 'vitest';
import { createMigrationProvider } from '../migrator.js';

describe('createMigrationProvider', () => {
  it('exposes the runtime metadata migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const runtimeMetadataMigration = migrations['0001_create_runtime_metadata'];

    expect(Object.keys(migrations)).toContain('0001_create_runtime_metadata');
    expect(runtimeMetadataMigration).toBeDefined();
    expect(typeof runtimeMetadataMigration?.up).toBe('function');
    expect(typeof runtimeMetadataMigration?.down).toBe('function');
  });
});
