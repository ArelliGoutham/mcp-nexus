import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import { sql, type Kysely } from 'kysely';
import type { PineDatabase } from '../database.js';

/**
 * Kysely-backed durable writer for masked Pine Connect audit events.
 *
 * The writer validates events before persistence and stores only schema-parsed
 * metadata. It intentionally performs no raw event logging.
 */
export class KyselyAuditEventWriter implements AuditEventWriter {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  async write(event: unknown): Promise<void> {
    const parsed = auditEventSchema.parse(event);

    await this.db
      .insertInto('audit_events')
      .values({
        event_type: parsed.eventType,
        actor_user_id: parsed.actorUserId,
        target_type: parsed.targetType,
        target_id: parsed.targetId,
        request_id: parsed.requestId,
        environment: parsed.environment,
        decision: parsed.decision,
        reason: parsed.reason,
        metadata: sql`${JSON.stringify(parsed.metadata)}::jsonb`,
      })
      .executeTakeFirstOrThrow();
  }
}
