import { describe, expect, it } from 'vitest';
import { createMigrationProvider } from '../migrator.js';

describe('registry migrations', () => {
  it('exposes the registry schema migration after the runtime metadata migration', async () => {
    const migrations = await createMigrationProvider().getMigrations();

    expect(Object.keys(migrations)).toEqual([
      '0001_create_runtime_metadata',
      '0002_create_registry',
    ]);
    expect(typeof migrations['0002_create_registry']?.up).toBe('function');
    expect(typeof migrations['0002_create_registry']?.down).toBe('function');
  });
});
