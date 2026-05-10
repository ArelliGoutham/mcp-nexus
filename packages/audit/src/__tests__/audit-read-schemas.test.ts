import { describe, expect, it } from 'vitest';
import {
  auditEventReadFilterSchema,
  maskAuditActorId,
  maskAuditMetadata,
  maskedAuditEventSchema,
} from '../audit-read-schemas.js';

const rawActorUserId = '018f3a1a-0000-7000-9000-000000000001';

describe('audit read schemas', () => {
  it('masks nested unsafe metadata keys and token-like string values', () => {
    const masked = maskAuditMetadata({
      providerSlug: 'github',
      accessToken: 'ghp_1234567890abcdef1234567890abcdef1234',
      nested: {
        authCode: 'short-lived-code',
        safeValue: 'visible',
        callbackState: 'opaque-state',
        bearerValue: 'Bearer abcdef1234567890abcdef1234567890',
        values: ['visible', 'FAKE_STRIPE_TEST_KEY_1234567890abcdef1234567890abcdef', { apiKey: 'abc123' }],
      },
    });

    expect(masked).toEqual({
      providerSlug: 'github',
      redacted_1: '[redacted]',
      nested: {
        redacted_0: '[redacted]',
        safeValue: 'visible',
        redacted_2: '[redacted]',
        redacted_3: '[redacted]',
        values: ['visible', '[redacted]', { redacted_0: '[redacted]' }],
      },
    });
    expect(JSON.stringify(masked)).not.toMatch(
      /ghp_|sk_live|short-lived-code|opaque-state|Bearer|token|authCode|state|apiKey/iu,
    );
  });

  it('renders unknown metadata as an empty object', () => {
    expect(maskAuditMetadata('ghp_1234567890abcdef1234567890abcdef1234')).toEqual({});
    expect(maskAuditMetadata(null)).toEqual({});
    expect(maskAuditMetadata([{ token: 'secret' }])).toEqual({});
  });

  it('allows only known filter environments and decisions with bounded limits', () => {
    expect(auditEventReadFilterSchema.parse({})).toMatchObject({ limit: 50 });
    expect(auditEventReadFilterSchema.parse({ limit: 500 }).limit).toBe(100);
    expect(auditEventReadFilterSchema.parse({ environment: 'prod', decision: 'deny', limit: 25 })).toEqual({
      environment: 'prod',
      decision: 'deny',
      limit: 25,
    });

    expect(auditEventReadFilterSchema.safeParse({ environment: 'production' }).success).toBe(false);
    expect(auditEventReadFilterSchema.safeParse({ decision: 'blocked' }).success).toBe(false);
  });

  it('masks returned actor identifiers without exposing raw UUIDs', () => {
    const maskedActorId = maskAuditActorId(rawActorUserId);

    expect(maskedActorId).toMatch(/^user_[a-f0-9]{12}$/u);
    expect(maskedActorId).toBe(maskAuditActorId(rawActorUserId));
    expect(maskedActorId).not.toContain(rawActorUserId);
    expect(maskAuditActorId(null)).toBeNull();
  });

  it('parses masked audit event reads with safe metadata and masked actors', () => {
    const parsed = maskedAuditEventSchema.parse({
      id: 'audit_01',
      eventType: 'mcp.tool_call_decision',
      actorUserId: rawActorUserId,
      targetType: 'registry_tool',
      targetId: 'tool_01',
      requestId: 'req-123',
      environment: 'prod',
      decision: 'allow',
      reason: 'runtime_policy_allowed',
      metadata: { authorization: 'Bearer abcdef1234567890abcdef1234567890', toolWireName: 'github__issues' },
      createdAt: '2026-05-10T00:00:00.000Z',
    });

    expect(parsed.actorUserId).toMatch(/^user_[a-f0-9]{12}$/u);
    expect(parsed.actorUserId).not.toBe(rawActorUserId);
    expect(parsed.metadata).toEqual({ redacted_0: '[redacted]', toolWireName: 'github__issues' });
  });
});
