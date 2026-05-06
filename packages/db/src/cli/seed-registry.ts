import { loadConfigFromEnv } from '@pine-connect/config';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import { KyselyRegistryRepository } from '../registry/kysely-registry-repository.js';
import { seedDefaultRegistry } from '../registry/registry-seed.js';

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

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
