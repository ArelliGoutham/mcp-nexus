import { describe, expect, it, vi } from 'vitest';
import { LocalAlertSink, SecurityAlertEvaluator } from '../alert-sink.js';
import type { AlertSink, AuditEvent, AuditEventType, AuditEventWriter, ImmutableAuditSink } from '../index.js';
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

const createFailingAlertSink = (errorMessage = 'alert failed'): AlertSink & {
  readonly publish: ReturnType<typeof vi.fn<AlertSink['publish']>>;
} => ({
  publish: vi.fn<AlertSink['publish']>(() => Promise.reject(new Error(errorMessage))),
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

  it('does not reject non-critical immutable failures when best-effort alerting fails', async () => {
    const alertSink = createFailingAlertSink('alert failed with provider_1 and req_1');
    const writer = new CompositeAuditEventWriter({
      primaryWriter: createPrimaryWriter(),
      immutableSink: createFailingImmutableSink(
        'append failed for pinecommerce swiggy__create_order',
      ),
      alertSink,
      alertEvaluator: new SecurityAlertEvaluator(),
      failClosed: true,
    });

    await expect(writer.write(nonCriticalEvent)).resolves.toBeUndefined();

    expect(alertSink.publish).toHaveBeenCalledOnce();
  });

  it('preserves fail-open behavior for non-critical immutable and alert failures when failClosed is false', async () => {
    const primaryWriter = createPrimaryWriter();
    const alertSink = createFailingAlertSink('alert failed with provider_1 and req_1');
    const writer = new CompositeAuditEventWriter({
      primaryWriter,
      immutableSink: createFailingImmutableSink(
        'append failed for pinecommerce swiggy__create_order',
      ),
      alertSink,
      alertEvaluator: new SecurityAlertEvaluator(),
      failClosed: false,
    });

    await expect(writer.write(nonCriticalEvent)).resolves.toBeUndefined();

    expect(primaryWriter.write).toHaveBeenCalledOnce();
    expect(alertSink.publish).toHaveBeenCalledOnce();
  });

  it.each([
    'admin.kill_switch_activated',
    'admin.kill_switch_deactivated',
    'admin.rate_limit_policy_updated',
    'auth.ai_client_connection_recorded',
    'auth.keycloak_callback_denied',
    'auth.keycloak_start_created',
    'auth.keycloak_start_denied',
    'auth.login_succeeded',
    'auth.logout_succeeded',
    'auth.pine_connect_authorize_denied',
    'auth.session_created',
    'auth.session_rejected',
    'developer.access_denied',
    'developer.membership_created',
    'developer.membership_updated',
    'developer.membership_deactivated',
    'oauth.authorization_code_issued',
    'oauth.authorization_denied',
    'oauth.token_denied',
    'oauth.token_issued',
    'permission.granted',
    'permission.revoked',
    'provider.token_refresh_failed',
    'provider.token_revoke_failed',
    'runtime.kill_switch_denied',
    'runtime.rate_limit_denied',
    'runtime.tool_call_denied',
    'vault.token_stored',
    'vault.tokens_revoked',
    'vault.tokens_rotated_after_refresh',
  ] satisfies AuditEventType[])('treats %s as security critical for fail-closed immutable writes', (eventType) => {
    expect(isSecurityCriticalAuditEventType(eventType)).toBe(true);
  });
});
