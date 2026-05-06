import { describe, expect, it } from 'vitest';
import { auditEventSchema } from '../audit-schemas.js';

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
});
