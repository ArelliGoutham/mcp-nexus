import type { AuditEvent } from './audit-schemas.js';
import type { AlertSink } from './alert-sink.js';
import type { ImmutableAuditSink } from './immutable-audit-sink.js';

/**
 * Writes masked Pine Connect audit events to a durable sink.
 */
export interface AuditEventWriter {
  write(event: AuditEvent): Promise<void>;
}

export type { AlertSink, ImmutableAuditSink };
