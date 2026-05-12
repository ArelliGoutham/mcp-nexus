import { describe, expect, it } from 'vitest';
import { auditEventSchema } from '../audit-schemas.js';

const baseAuditEvent = {
  actorUserId: null,
  targetType: 'runtime_safety_control',
  targetId: 'rlp_123',
  requestId: 'req-123',
  environment: 'prod',
  decision: 'deny',
  reason: 'rate_limit_exceeded',
} as const;

describe('auditEventSchema', () => {
  it('accepts masked auth audit metadata', () => {
    const parsed = auditEventSchema.parse({
      eventType: 'auth.login_succeeded',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'pine_user',
      targetId: '018f3a1a-0000-7000-9000-000000000001',
      requestId: 'req-123',
      environment: 'local',
      decision: 'allow',
      reason: 'local_dev_auth',
      metadata: {
        authProvider: 'dev',
        roles: ['end_user'],
      },
    });

    expect(parsed.eventType).toBe('auth.login_succeeded');
  });

  it.each([
    [
      'runtime.rate_limit_denied',
      {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: 'swiggy__create_order',
        environment: 'prod',
        reason: 'rate_limit_exceeded',
        scopeKind: 'user_provider_mcp_tool',
        policyId: 'rlp_123',
        riskClass: 'high',
        retryAfterSeconds: 30,
      },
    ],
    [
      'runtime.kill_switch_denied',
      {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: 'swiggy__create_order',
        environment: 'prod',
        reason: 'emergency_kill_switch_active',
        scopeKind: 'tool',
        killSwitchId: 'ks_123',
        riskClass: 'high',
      },
    ],
    [
      'admin.kill_switch_activated',
      {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: 'swiggy__create_order',
        environment: 'prod',
        reason: 'incident_response',
        scopeKind: 'tool',
        killSwitchId: 'ks_123',
        riskClass: 'high',
      },
    ],
    [
      'admin.kill_switch_deactivated',
      {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: 'swiggy__create_order',
        environment: 'prod',
        reason: 'incident_resolved',
        scopeKind: 'tool',
        killSwitchId: 'ks_123',
        riskClass: 'high',
      },
    ],
    [
      'admin.rate_limit_policy_updated',
      {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: 'swiggy__create_order',
        environment: 'prod',
        reason: 'policy_tuning',
        scopeKind: 'user_provider_mcp_tool',
        policyId: 'rlp_123',
        riskClass: 'high',
        retryAfterSeconds: 30,
      },
    ],
  ] as const)('accepts safe runtime safety audit metadata for %s', (eventType, metadata) => {
    const parsed = auditEventSchema.parse({
      ...baseAuditEvent,
      eventType,
      decision: eventType.startsWith('admin.') ? 'allow' : 'deny',
      reason: metadata.reason,
      metadata,
    });

    expect(parsed.eventType).toBe(eventType);
    expect(parsed.metadata).toEqual(metadata);
  });

  it('rejects unregistered audit event types', () => {
    const result = auditEventSchema.safeParse({
      ...baseAuditEvent,
      eventType: 'runtime.unregistered_safety_event',
      metadata: {
        providerSlug: 'pinecommerce',
      },
    });

    expect(result.success).toBe(false);
  });

  it('rejects sensitive audit metadata keys', () => {
    expect(() =>
      auditEventSchema.parse({
        eventType: 'auth.login_succeeded',
        actorUserId: null,
        targetType: 'pine_user',
        targetId: null,
        requestId: 'req-123',
        environment: 'local',
        decision: 'allow',
        reason: 'unsafe',
        metadata: {
          accessToken: 'secret',
        },
      }),
    ).toThrow(/sensitive/i);
  });

  it('rejects nested sensitive audit metadata keys with path-like errors', () => {
    expect(() =>
      auditEventSchema.parse({
        eventType: 'auth.login_succeeded',
        actorUserId: null,
        targetType: 'pine_user',
        targetId: null,
        requestId: 'req-123',
        environment: 'local',
        decision: 'allow',
        reason: 'unsafe',
        metadata: {
          provider: {
            accessToken: 'secret',
          },
        },
      }),
    ).toThrow(/provider\.accessToken.*sensitive/i);
  });

  it.each(['api_key', 'api-key'])('rejects sensitive audit metadata key variant %s', (key) => {
    const result = auditEventSchema.safeParse({
      eventType: 'auth.login_succeeded',
      actorUserId: null,
      targetType: 'pine_user',
      targetId: null,
      requestId: 'req-123',
      environment: 'local',
      decision: 'allow',
      reason: 'unsafe',
      metadata: {
        [key]: 'secret',
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(new RegExp(`${key}.*sensitive`, 'iu'));
    }
  });

  it.each([
    'accessToken',
    'refreshToken',
    'authorizationCode',
    'cookie',
    'endpointUrl',
    'authConfigRef',
    'rawProviderResponse',
    'toolRequestPayload',
  ])('rejects runtime safety sensitive audit metadata key %s', (key) => {
    const result = auditEventSchema.safeParse({
      eventType: 'runtime.rate_limit_denied',
      actorUserId: null,
      targetType: 'runtime_safety_control',
      targetId: null,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'deny',
      reason: 'unsafe',
      metadata: {
        [key]: 'secret',
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(new RegExp(`${key}.*sensitive`, 'iu'));
    }
  });

  it.each([
    'providerErrorCode',
    'reasonCode',
    'statusCode',
    'toolRequestPayloadHash',
    'toolRequestPayloadSize',
    'rawProviderResponseStatus',
  ])('accepts safe audit metadata classification key %s', (key) => {
    const result = auditEventSchema.safeParse({
      eventType: 'runtime.rate_limit_denied',
      actorUserId: null,
      targetType: 'runtime_safety_control',
      targetId: null,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'deny',
      reason: 'safe_metadata',
      metadata: {
        [key]: 'masked',
      },
    });

    expect(result.success).toBe(true);
  });

  it.each(['jwt', 'bearer', 'client_assertion', 'clientSecret', 'credentials'])(
    'rejects auth material audit metadata key %s',
    (key) => {
      const result = auditEventSchema.safeParse({
        eventType: 'auth.login_succeeded',
        actorUserId: null,
        targetType: 'pine_user',
        targetId: null,
        requestId: 'req-123',
        environment: 'local',
        decision: 'allow',
        reason: 'unsafe',
        metadata: {
          [key]: 'secret',
        },
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toMatch(new RegExp(`${key}.*sensitive`, 'iu'));
      }
    },
  );

  it('rejects nested NUL string metadata values with path context', () => {
    expect(() =>
      auditEventSchema.parse({
        eventType: 'auth.login_succeeded',
        actorUserId: null,
        targetType: 'pine_user',
        targetId: null,
        requestId: 'req-123',
        environment: 'local',
        decision: 'allow',
        reason: 'unsafe',
        metadata: {
          provider: {
            displayName: 'bad\u0000value',
          },
        },
      }),
    ).toThrow(/provider\.displayName.*NUL/i);
  });

  it('rejects nested NUL metadata object keys with path context', () => {
    expect(() =>
      auditEventSchema.parse({
        eventType: 'auth.login_succeeded',
        actorUserId: null,
        targetType: 'pine_user',
        targetId: null,
        requestId: 'req-123',
        environment: 'local',
        decision: 'allow',
        reason: 'unsafe',
        metadata: {
          provider: {
            ['display\u0000Name']: 'masked',
          },
        },
      }),
    ).toThrow(/provider\.<invalid-key>.*NUL/i);
  });
});
