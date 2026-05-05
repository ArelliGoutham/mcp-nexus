import { loadConfigFromEnv } from '@pine-connect/config';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';

const config = loadConfigFromEnv(process.env);
const db = createDatabase(config.database.url);

try {
  const migrator = createMigrator(db);
  const { error, results } = await migrator.migrateToLatest();

  for (const result of results ?? []) {
    console.log(`${result.migrationName}: ${result.status}`);
  }

  if (error) {
    console.error(error);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
