import type { AuditEvent } from './audit-schemas.js';

/**
 * Writes masked Pine Connect audit events to a durable sink.
 */
export interface AuditEventWriter {
  write(event: AuditEvent): Promise<void>;
}
