import type { AuditEvent } from '@pine-connect/audit';
import type { Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyAuditEventWriter } from '../audit/kysely-audit-event-writer.js';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import type { PineDatabase } from '../database.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe('KyselyAuditEventWriter validation', () => {
  it('rejects sensitive metadata before persistence', async () => {
    const fakeDb = {
      insertInto() {
        throw new Error('DB insert should not be called for invalid audit metadata');
      },
    } as unknown as Kysely<PineDatabase>;
    const writer = new KyselyAuditEventWriter(fakeDb);

    await expect(
      writer.write({
        eventType: 'auth.session_created',
        actorUserId: null,
        targetType: 'pine_session',
        targetId: 'session-1',
        requestId: 'request-1',
        environment: 'local',
        decision: 'allow',
        reason: 'local test',
        metadata: {
          sessionToken: 'raw-token',
        },
      }),
    ).rejects.toThrow(/sensitive/u);
  });
});

describe.skipIf(!runDatabaseTests)('KyselyAuditEventWriter persistence', () => {
  let db: Kysely<PineDatabase>;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearAuditTables(db);
  });

  afterEach(async () => {
    await clearAuditTables(db);
    await db.destroy();
  });

  it('persists a valid audit event with parsed metadata', async () => {
    const writer = new KyselyAuditEventWriter(db);
    const event: AuditEvent = {
      eventType: 'auth.session_created',
      actorUserId: null,
      targetType: 'pine_session',
      targetId: 'session-1',
      requestId: 'request-1',
      environment: 'local',
      decision: 'allow',
      reason: 'local test',
      metadata: {
        sessionBindingPrefix: 'sha256',
        roles: ['end_user'],
      },
    };

    await writer.write(event);

    const rows = await db
      .selectFrom('audit_events')
      .select([
        'event_type',
        'actor_user_id',
        'target_type',
        'target_id',
        'request_id',
        'environment',
        'decision',
        'reason',
        'metadata',
      ])
      .execute();

    expect(rows).toEqual([
      {
        event_type: 'auth.session_created',
        actor_user_id: null,
        target_type: 'pine_session',
        target_id: 'session-1',
        request_id: 'request-1',
        environment: 'local',
        decision: 'allow',
        reason: 'local test',
        metadata: {
          sessionBindingPrefix: 'sha256',
          roles: ['end_user'],
        },
      },
    ]);
  });
});

async function clearAuditTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('audit_events').execute();
}
