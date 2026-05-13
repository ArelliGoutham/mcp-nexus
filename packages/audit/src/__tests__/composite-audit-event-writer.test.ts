import { describe, expect, it, vi } from 'vitest';
import { LocalAlertSink, SecurityAlertEvaluator } from '../alert-sink.js';
import type { AuditEvent, AuditEventWriter, ImmutableAuditSink } from '../index.js';
import {
  CompositeAuditEventWriter,
  isSecurityCriticalAuditEventType,
} from '../composite-audit-event-writer.js';
import { LocalImmutableAuditSink } from '../immutable-audit-sink.js';

const criticalEvent = {
  eventType: 'admin.kill_switch_activated',
  actorUserId: '00000000-0000-4000-8000-000000000001',
  targetType: 'provider',
  targetId: 'provider_1',
  requestId: 'req_1',
  environment: 'local',
  decision: 'allow',
  reason: 'emergency_control_activated',
  metadata: {
    providerSlug: 'pinecommerce',
    toolWireName: 'swiggy__create_order',
  },
} as const satisfies AuditEvent;

const nonCriticalEvent = {
  eventType: 'connectorcatalog.access',
  actorUserId: '00000000-0000-4000-8000-000000000001',
  targetType: 'connector',
  targetId: 'connector_1',
  requestId: 'req_1',
  environment: 'local',
  decision: 'allow',
  reason: 'catalog_viewed',
  metadata: { connectorSlug: 'pinecommerce' },
} as const satisfies AuditEvent;

const createPrimaryWriter = (): AuditEventWriter & {
  readonly write: ReturnType<typeof vi.fn<AuditEventWriter['write']>>;
} => ({
  write: vi.fn<AuditEventWriter['write']>(() => Promise.resolve()),
});

const createFailingImmutableSink = (errorMessage = 'append failed'): ImmutableAuditSink & {
  readonly append: ReturnType<typeof vi.fn<ImmutableAuditSink['append']>>;
} => ({
  append: vi.fn<ImmutableAuditSink['append']>(() => Promise.reject(new Error(errorMessage))),
});

describe('CompositeAuditEventWriter', () => {
  it('writes primary audit event and immutable receipt on success', async () => {
    const primaryWriter = createPrimaryWriter();
    const immutableSink = new LocalImmutableAuditSink({ sinkId: 'local-test' });
    const alertSink = new LocalAlertSink();
    const writer = new CompositeAuditEventWriter({
      primaryWriter,
      immutableSink,
      alertSink,
      alertEvaluator: new SecurityAlertEvaluator(),
      failClosed: true,
    });

    await writer.write(criticalEvent);

    expect(primaryWriter.write).toHaveBeenCalledOnce();
    expect(primaryWriter.write).toHaveBeenCalledWith(criticalEvent);
    expect(immutableSink.entries).toHaveLength(1);
    expect(immutableSink.entries[0]?.receipt).toMatchObject({
      sinkId: 'local-test',
      sequence: 1,
      algorithm: 'sha256',
    });
  });

  it('rejects security-critical immutable failures when fail closed', async () => {
    const primaryWriter = createPrimaryWriter();
    const immutableSink = createFailingImmutableSink('immutable backend unavailable');
    const writer = new CompositeAuditEventWriter({
      primaryWriter,
      immutableSink,
      alertSink: new LocalAlertSink(),
      alertEvaluator: new SecurityAlertEvaluator(),
      failClosed: true,
    });

    await expect(writer.write(criticalEvent)).rejects.toThrow(/immutable audit write failed/u);
    expect(primaryWriter.write).toHaveBeenCalledOnce();
    expect(immutableSink.append).toHaveBeenCalledOnce();
    expect(isSecurityCriticalAuditEventType('admin.kill_switch_activated')).toBe(true);
    expect(isSecurityCriticalAuditEventType('connectorcatalog.access')).toBe(false);
  });

  it('does not reject non-critical immutable failures and emits a safe alert', async () => {
    const primaryWriter = createPrimaryWriter();
    const alertSink = new LocalAlertSink();
    const writer = new CompositeAuditEventWriter({
      primaryWriter,
      immutableSink: createFailingImmutableSink('immutable backend unavailable'),
      alertSink,
      alertEvaluator: new SecurityAlertEvaluator(),
      failClosed: true,
    });

    await expect(writer.write(nonCriticalEvent)).resolves.toBeUndefined();

    expect(primaryWriter.write).toHaveBeenCalledOnce();
    expect(alertSink.alerts).toEqual([
      expect.objectContaining({
        alertType: 'audit.immutable_write_failed',
        severity: 'high',
        eventType: 'connectorcatalog.access',
        requestId: 'req_1',
        metadata: {
          immutableAuditFailure: true,
          securityCritical: false,
        },
      }),
    ]);
  });

  it('throws sanitized fail-closed errors without event metadata values', async () => {
    expect.assertions(2);

    const writer = new CompositeAuditEventWriter({
      primaryWriter: createPrimaryWriter(),
      immutableSink: createFailingImmutableSink(
        'append failed for pinecommerce swiggy__create_order',
      ),
      alertSink: new LocalAlertSink(),
      alertEvaluator: new SecurityAlertEvaluator(),
      failClosed: true,
    });

    await writer.write(criticalEvent).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);

      expect(message).toMatch(/immutable audit write failed/u);
      expect(message).not.toMatch(/pinecommerce|swiggy__create_order|provider_1|req_1/u);
    });
  });
});
