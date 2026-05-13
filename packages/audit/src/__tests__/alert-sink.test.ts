import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FileAlertSink,
  LocalAlertSink,
  SecurityAlertEvaluator,
  securityAlertSchema,
} from '../alert-sink.js';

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

const providerAuthDeniedEvent = {
  eventType: 'mcp.auth_denied',
  actorUserId: '00000000-0000-4000-8000-000000000001',
  targetType: 'provider',
  targetId: 'provider_1',
  requestId: 'req_1',
  environment: 'local',
  decision: 'deny',
  reason: 'provider_auth_failed',
  metadata: {
    providerSlug: 'pinecommerce',
    providerErrorCode: 'invalid_grant',
  },
} as const;

const providerRoutingFailedEvent = {
  eventType: 'mcp.tool_call_failed',
  actorUserId: '00000000-0000-4000-8000-000000000001',
  targetType: 'mcp_tool',
  targetId: 'tool_1',
  requestId: 'req_1',
  environment: 'local',
  decision: 'error',
  reason: 'provider_routing_failed',
  metadata: {
    providerSlug: 'pinecommerce',
    mcpServerSlug: 'swiggy',
    toolWireName: 'swiggy__create_order',
    failureClass: 'provider_routing',
  },
} as const;

const highRiskToolCallEvent = {
  eventType: 'mcp.tool_call_completed',
  actorUserId: '00000000-0000-4000-8000-000000000001',
  targetType: 'mcp_tool',
  targetId: 'tool_1',
  requestId: 'req_1',
  environment: 'local',
  decision: 'allow',
  reason: 'tool_call_completed',
  metadata: {
    providerSlug: 'pinecommerce',
    mcpServerSlug: 'swiggy',
    toolWireName: 'swiggy__create_order',
    riskClass: 'high',
  },
} as const;

describe('LocalAlertSink', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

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

  it('publishes a repeated provider auth failure alert after matching auth failures', async () => {
    const sink = new LocalAlertSink();
    const evaluator = new SecurityAlertEvaluator();

    expect(evaluator.evaluate(providerAuthDeniedEvent)).toEqual([]);
    expect(evaluator.evaluate({ ...providerAuthDeniedEvent, requestId: 'req_2' })).toEqual([]);
    const alerts = evaluator.evaluate({ ...providerAuthDeniedEvent, requestId: 'req_3' });

    expect(alerts).toHaveLength(1);
    await sink.publish(alerts[0]!);

    expect(sink.alerts[0]).toMatchObject({
      alertType: 'provider.repeated_auth_failure',
      severity: 'high',
      eventType: 'mcp.auth_denied',
      requestId: 'req_3',
      occurrences: 3,
      metadata: {
        providerSlug: 'pinecommerce',
        providerErrorCode: 'invalid_grant',
      },
    });
    expect(JSON.stringify(sink.alerts[0])).not.toMatch(/token|secret|authorization/iu);
  });

  it('publishes a repeated provider routing failure alert after matching routing failures', async () => {
    const sink = new LocalAlertSink();
    const evaluator = new SecurityAlertEvaluator();

    expect(evaluator.evaluate(providerRoutingFailedEvent)).toEqual([]);
    expect(evaluator.evaluate({ ...providerRoutingFailedEvent, requestId: 'req_2' })).toEqual([]);
    const alerts = evaluator.evaluate({ ...providerRoutingFailedEvent, requestId: 'req_3' });

    expect(alerts).toHaveLength(1);
    await sink.publish(alerts[0]!);

    expect(sink.alerts[0]).toMatchObject({
      alertType: 'provider.repeated_routing_failure',
      severity: 'high',
      eventType: 'mcp.tool_call_failed',
      requestId: 'req_3',
      occurrences: 3,
      metadata: {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: 'swiggy__create_order',
        failureClass: 'provider_routing',
      },
    });
  });

  it('publishes a high-risk tool-call spike alert after matching high-risk calls', async () => {
    const sink = new LocalAlertSink();
    const evaluator = new SecurityAlertEvaluator();

    expect(evaluator.evaluate(highRiskToolCallEvent)).toEqual([]);
    expect(evaluator.evaluate({ ...highRiskToolCallEvent, requestId: 'req_2' })).toEqual([]);
    const alerts = evaluator.evaluate({ ...highRiskToolCallEvent, requestId: 'req_3' });

    expect(alerts).toHaveLength(1);
    await sink.publish(alerts[0]!);

    expect(sink.alerts[0]).toMatchObject({
      alertType: 'mcp.high_risk_tool_call_spike',
      severity: 'high',
      eventType: 'mcp.tool_call_completed',
      requestId: 'req_3',
      occurrences: 3,
      metadata: {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: 'swiggy__create_order',
        riskClass: 'high',
      },
    });
  });

  it('tracks repeated events only within the configured time window', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-13T00:00:00.000Z'));
    const evaluator = new SecurityAlertEvaluator({
      repeatedEventThreshold: 3,
      windowMs: 1_000,
    });

    expect(evaluator.evaluate(deniedToolCallEvent)).toEqual([]);
    vi.setSystemTime(new Date('2026-05-13T00:00:02.000Z'));
    expect(evaluator.evaluate({ ...deniedToolCallEvent, requestId: 'req_2' })).toEqual([]);
    expect(evaluator.evaluate({ ...deniedToolCallEvent, requestId: 'req_3' })).toEqual([]);
    const alerts = evaluator.evaluate({ ...deniedToolCallEvent, requestId: 'req_4' });

    expect(alerts).toEqual([
      expect.objectContaining({
        alertType: 'runtime.repeated_denial',
        occurrences: 3,
        requestId: 'req_4',
      }),
    ]);
  });

  it('bounds repeated-event tracking by evicting old unique keys', () => {
    const evaluator = new SecurityAlertEvaluator({
      repeatedEventThreshold: 2,
      windowMs: 60_000,
      maxTrackedKeys: 1,
    });

    expect(evaluator.evaluate(deniedToolCallEvent)).toEqual([]);
    expect(
      evaluator.evaluate({
        ...deniedToolCallEvent,
        targetId: 'tool_2',
        requestId: 'req_other',
      }),
    ).toEqual([]);

    expect(evaluator.evaluate({ ...deniedToolCallEvent, requestId: 'req_2' })).toEqual([]);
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

  it.each([
    ['rawPrompt', 'masked'],
    ['summary', 'Authorization: Bearer provider-token-secret'],
    ['summary', 'postgres://pine:secret@db.internal:5432/pine_connect'],
    [
      'summary',
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyIn0.signature',
    ],
  ])('rejects sensitive alert metadata %s before publish', async (key, value) => {
    const sink = new LocalAlertSink();
    const safeAlert = securityAlertSchema.parse({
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
        ...safeAlert,
        metadata: { [key]: value },
      }),
    ).rejects.toThrow(/sensitive/u);
  });
});

describe('FileAlertSink', () => {
  it('appends validated alerts as JSON lines', async () => {
    const filePath = await createTempAlertFilePath('alerts.jsonl');
    const sink = new FileAlertSink({ filePath });
    const alert = securityAlertSchema.parse({
      alertType: 'admin.kill_switch_activated',
      severity: 'critical',
      eventType: 'admin.kill_switch_activated',
      actorUserId: '00000000-0000-4000-8000-000000000001',
      targetType: 'provider',
      targetId: 'provider_1',
      requestId: 'req_1',
      environment: 'local',
      reason: 'emergency_control_activated',
      occurrences: 1,
      metadata: { providerSlug: 'pinecommerce' },
    });

    await sink.publish(alert);

    expect(await readJsonLines(filePath)).toEqual([alert]);
  });

  it('creates alert files without group or world permissions where supported', async () => {
    const filePath = await createTempAlertFilePath('restricted-alerts.jsonl');
    const sink = new FileAlertSink({ filePath });
    const alert = securityAlertSchema.parse({
      alertType: 'admin.kill_switch_activated',
      severity: 'critical',
      eventType: 'admin.kill_switch_activated',
      requestId: 'req_1',
      environment: 'local',
      reason: 'emergency_control_activated',
      occurrences: 1,
      metadata: { providerSlug: 'pinecommerce' },
    });

    await sink.publish(alert);

    expect((await stat(filePath)).mode & 0o077).toBe(0);
  });

  it('rejects sensitive alert metadata before writing to a file', async () => {
    const filePath = await createTempAlertFilePath('unsafe-alerts.jsonl');
    const sink = new FileAlertSink({ filePath });
    const safeAlert = securityAlertSchema.parse({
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
        ...safeAlert,
        metadata: { authorizationCode: 'secret' },
      }),
    ).rejects.toThrow(/sensitive/u);
    await expect(readFile(filePath, 'utf8')).rejects.toThrow(/ENOENT/u);
  });

  it('throws sanitized filesystem errors without raw alert metadata', async () => {
    const directoryPath = await mkdtemp(join(tmpdir(), 'pine-alert-directory-'));
    const sink = new FileAlertSink({ filePath: directoryPath });
    const alert = securityAlertSchema.parse({
      alertType: 'admin.kill_switch_activated',
      severity: 'critical',
      eventType: 'admin.kill_switch_activated',
      requestId: 'req_1',
      environment: 'local',
      reason: 'emergency_control_activated',
      occurrences: 1,
      metadata: { providerSlug: 'pinecommerce' },
    });

    let thrownError: unknown;
    try {
      await sink.publish(alert);
    } catch (error: unknown) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(Error);
    if (!(thrownError instanceof Error)) {
      throw new Error('Expected file alert sink to reject with an Error.');
    }
    expect(thrownError.message).toMatch(/alert file sink write failed/u);
    expect(thrownError.message).not.toContain('pinecommerce');
    expect(thrownError.message).not.toContain('provider_1');
    expect(thrownError.message).not.toContain('req_1');
  });
});

async function createTempAlertFilePath(filename: string): Promise<string> {
  const directoryPath = await mkdtemp(join(tmpdir(), 'pine-alert-'));

  return join(directoryPath, 'nested', filename);
}

async function readJsonLines(filePath: string): Promise<unknown[]> {
  const content = await readFile(filePath, 'utf8');

  return content
    .trimEnd()
    .split('\n')
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as unknown);
}
