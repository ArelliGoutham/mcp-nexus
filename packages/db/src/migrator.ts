import { Migrator } from 'kysely';
import type { Kysely, Migration, MigrationProvider } from 'kysely';
import type { PineDatabase } from './database.js';
import * as runtimeMetadataMigration from './migrations/0001_create_runtime_metadata.js';

/**
 * Creates the static migration provider used by the Kysely migrator.
 */
export function createMigrationProvider(): MigrationProvider {
  return {
    getMigrations(): Promise<Record<string, Migration>> {
      return Promise.resolve({
        '0001_create_runtime_metadata': runtimeMetadataMigration,
      });
    },
  };
}

/**
 * Creates a Kysely migrator for Pine Connect database migrations.
 */
export function createMigrator(db: Kysely<PineDatabase>): Migrator {
  return new Migrator({
    db,
    provider: createMigrationProvider(),
  });
}
