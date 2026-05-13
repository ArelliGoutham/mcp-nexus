import { describe, expect, it } from 'vitest';
import { LocalAlertSink, SecurityAlertEvaluator, securityAlertSchema } from '../alert-sink.js';

const killSwitchEvent = {
  eventType: 'admin.kill_switch_activated',
  actorUserId: '00000000-0000-4000-8000-000000000001',
  targetType: 'provider',
  targetId: 'provider_1',
  requestId: 'req_1',
  environment: 'local',
  decision: 'allow',
  reason: 'emergency_control_activated',
  metadata: { providerSlug: 'pinecommerce' },
} as const;

const deniedToolCallEvent = {
  eventType: 'runtime.tool_call_denied',
  actorUserId: '00000000-0000-4000-8000-000000000001',
  targetType: 'mcp_tool',
  targetId: 'tool_1',
  requestId: 'req_1',
  environment: 'local',
  decision: 'deny',
  reason: 'rate_limit_exceeded',
  metadata: {
    providerSlug: 'pinecommerce',
    mcpServerSlug: 'swiggy',
    toolWireName: 'swiggy__create_order',
  },
} as const;

describe('LocalAlertSink', () => {
  it('publishes a safe alert for kill switch activation events', async () => {
    const sink = new LocalAlertSink();
    const evaluator = new SecurityAlertEvaluator();

    const alerts = evaluator.evaluate(killSwitchEvent);
    expect(alerts).toHaveLength(1);

    await sink.publish(alerts[0]!);

    expect(sink.alerts).toEqual([
      expect.objectContaining({
        alertType: 'admin.kill_switch_activated',
        severity: 'critical',
        eventType: 'admin.kill_switch_activated',
        requestId: 'req_1',
        environment: 'local',
        metadata: { providerSlug: 'pinecommerce' },
      }),
    ]);
    expect(JSON.stringify(sink.alerts[0])).not.toMatch(/accessToken|authorizationCode|secret/iu);
  });

  it('publishes a repeated-denial alert after three matching denial events', async () => {
    const sink = new LocalAlertSink();
    const evaluator = new SecurityAlertEvaluator();

    expect(evaluator.evaluate(deniedToolCallEvent)).toEqual([]);
    expect(evaluator.evaluate({ ...deniedToolCallEvent, requestId: 'req_2' })).toEqual([]);
    const alerts = evaluator.evaluate({ ...deniedToolCallEvent, requestId: 'req_3' });

    expect(alerts).toHaveLength(1);
    await sink.publish(alerts[0]!);

    expect(sink.alerts[0]).toMatchObject({
      alertType: 'runtime.repeated_denial',
      severity: 'high',
      eventType: 'runtime.tool_call_denied',
      requestId: 'req_3',
      occurrences: 3,
      metadata: {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: 'swiggy__create_order',
      },
    });
  });

  it('rejects sensitive alert metadata before publish', async () => {
    const sink = new LocalAlertSink();
    const unsafeAlert = securityAlertSchema.parse({
      alertType: 'admin.kill_switch_activated',
      severity: 'critical',
      eventType: 'admin.kill_switch_activated',
      requestId: 'req_1',
      environment: 'local',
      reason: 'emergency_control_activated',
      occurrences: 1,
      metadata: { providerSlug: 'pinecommerce' },
    });

    await expect(
      sink.publish({
        ...unsafeAlert,
        metadata: { authorizationCode: 'secret' },
      }),
    ).rejects.toThrow(/sensitive/u);
  });
});
