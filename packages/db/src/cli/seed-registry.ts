import { loadConfigFromEnv } from '@pine-connect/config';
import { pathToFileURL } from 'node:url';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import { KyselyRegistryRepository } from '../registry/kysely-registry-repository.js';
import { seedDefaultRegistry } from '../registry/registry-seed.js';

/**
 * Formats registry seed failures without exposing raw config, URLs, tokens, or secrets.
 */
export function formatSeedRegistryError(error: unknown): string {
  const errorName = getSafeErrorName(error);
  return `Registry seed failed (${errorName}). Check environment configuration and database availability.`;
}

async function main(): Promise<void> {
  const config = loadConfigFromEnv(process.env);
  const db = createDatabase(config.database.url);

  try {
    const migrationResult = await createMigrator(db).migrateToLatest();

    if (migrationResult.error) {
      throw new Error('Registry seed migration failed', {
        cause: migrationResult.error,
      });
    }

    await seedDefaultRegistry(new KyselyRegistryRepository(db));
    console.info('Registry seed completed');
  } finally {
    await db.destroy();
  }
}

function getSafeErrorName(error: unknown): string {
  const name =
    error instanceof Error
      ? error.name
      : typeof error === 'object' &&
          error !== null &&
          'name' in error &&
          typeof error.name === 'string'
        ? error.name
        : 'UnknownError';

  return /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/.test(name) ? name : 'UnknownError';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(formatSeedRegistryError(error));
    process.exitCode = 1;
  });
}
