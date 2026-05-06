import { loadConfigFromEnv } from '@pine-connect/config';
import { pathToFileURL } from 'node:url';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';

/**
 * Formats database migration failures without exposing raw config, URLs, tokens, or secrets.
 */
export function formatDatabaseMigrationError(error: unknown): string {
  void error;
  return 'Database migration failed. Retry after fixing configuration or database availability.';
}

async function main(): Promise<void> {
  const config = loadConfigFromEnv(process.env);
  const db = createDatabase(config.database.url);

  try {
    const migrator = createMigrator(db);
    const { error, results } = await migrator.migrateToLatest();

    for (const result of results ?? []) {
      console.log(`${result.migrationName}: ${result.status}`);
    }

    if (error) {
      console.error(formatDatabaseMigrationError(error));
      process.exitCode = 1;
    }
  } finally {
    await db.destroy();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(formatDatabaseMigrationError(error));
    process.exitCode = 1;
  });
}
