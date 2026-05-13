import { securityAlertSchema, type AlertSink, type SecurityAlertEvaluator } from './alert-sink.js';
import type { AuditEventWriter } from './audit-ports.js';
import { auditEventSchema, type AuditEvent, type AuditEventType } from './audit-schemas.js';
import type { ImmutableAuditSink } from './immutable-audit-sink.js';

const securityCriticalAuditEventTypes = new Set<AuditEventType>([
  'admin.kill_switch_activated',
  'admin.kill_switch_deactivated',
  'admin.rate_limit_policy_updated',
  'mcp.tool_call_failed',
  'provider.token_refresh_failed',
  'provider.token_revoke_failed',
  'runtime.kill_switch_denied',
  'runtime.rate_limit_denied',
  'runtime.tool_call_denied',
]);

export const isSecurityCriticalAuditEventType = (eventType: AuditEventType): boolean =>
  securityCriticalAuditEventTypes.has(eventType);

export interface CompositeAuditEventWriterOptions {
  primaryWriter: AuditEventWriter;
  immutableSink: ImmutableAuditSink;
  alertSink: AlertSink;
  alertEvaluator: SecurityAlertEvaluator;
  failClosed: boolean;
}

export class CompositeAuditEventWriter implements AuditEventWriter {
  readonly #primaryWriter: AuditEventWriter;
  readonly #immutableSink: ImmutableAuditSink;
  readonly #alertSink: AlertSink;
  readonly #alertEvaluator: SecurityAlertEvaluator;
  readonly #failClosed: boolean;

  constructor(options: CompositeAuditEventWriterOptions) {
    this.#primaryWriter = options.primaryWriter;
    this.#immutableSink = options.immutableSink;
    this.#alertSink = options.alertSink;
    this.#alertEvaluator = options.alertEvaluator;
    this.#failClosed = options.failClosed;
  }

  async write(event: AuditEvent): Promise<void> {
    const parsedEvent = auditEventSchema.parse(event);

    await this.#primaryWriter.write(parsedEvent);

    try {
      await this.#immutableSink.append(parsedEvent);
    } catch {
      const securityCritical = isSecurityCriticalAuditEventType(parsedEvent.eventType);

      await this.#publishImmutableFailureAlert(parsedEvent, securityCritical);

      if (this.#failClosed && securityCritical) {
        throw new Error('immutable audit write failed');
      }

      return;
    }

    for (const alert of this.#alertEvaluator.evaluate(parsedEvent)) {
      await this.#publishAlert(alert);
    }
  }

  async #publishImmutableFailureAlert(
    event: AuditEvent,
    securityCritical: boolean,
  ): Promise<void> {
    await this.#publishAlert(
      securityAlertSchema.parse({
        alertType: 'audit.immutable_write_failed',
        severity: 'high',
        eventType: event.eventType,
        actorUserId: event.actorUserId,
        targetType: event.targetType,
        targetId: event.targetId,
        requestId: event.requestId,
        environment: event.environment,
        reason: 'immutable_audit_write_failed',
        occurrences: 1,
        metadata: {
          immutableAuditFailure: true,
          securityCritical,
        },
      }),
    );
  }

  async #publishAlert(alert: Parameters<AlertSink['publish']>[0]): Promise<void> {
    try {
      await this.#alertSink.publish(alert);
    } catch {
      // Alert delivery is best-effort and must not leak details or mask fail-closed audit errors.
    }
  }
}
