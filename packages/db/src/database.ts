import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';

/**
 * Row shape for Pine Connect runtime metadata values created by foundational migrations.
 */
export interface RuntimeMetadataTable {
  readonly key: string;
  readonly value: string;
  readonly created_at: Date;
}

/**
 * Database schema known to the Pine Connect database package.
 */
export interface PineDatabase {
  readonly pine_runtime_metadata: RuntimeMetadataTable;
}

/**
 * Creates a PostgreSQL-backed Kysely database instance.
 */
export function createDatabase(databaseUrl: string): Kysely<PineDatabase> {
  return new Kysely<PineDatabase>({
    dialect: new PostgresDialect({
      pool: new Pool({
        connectionString: databaseUrl,
        max: 10,
      }),
    }),
  });
}
