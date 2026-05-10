import { describe, expect, it } from 'vitest';
import {
  auditEventReadFilterSchema,
  maskAuditActorId,
  maskAuditEventId,
  maskAuditMetadata,
  maskAuditProviderId,
  maskAuditTargetId,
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
        endpointUrlValue: 'https://mcp.swiggy.example/instamart',
        values: [
          'visible',
          'FAKE_STRIPE_TEST_KEY_1234567890abcdef1234567890abcdef',
          { apiKey: 'abc123' },
          { providerId: '11111111-1111-4111-8111-111111111111' },
        ],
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
        redacted_4: '[redacted]',
        values: ['visible', '[redacted]', { redacted_0: '[redacted]' }, { redacted_0: '[redacted]' }],
      },
    });
    expect(JSON.stringify(masked)).not.toMatch(
      /ghp_|sk_live|short-lived-code|opaque-state|Bearer|token|authCode|state|apiKey|mcp\.swiggy|11111111/iu,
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
    expect(auditEventReadFilterSchema.safeParse({ createdAfter: 'not-a-date' }).success).toBe(false);
    expect(auditEventReadFilterSchema.safeParse({ createdAfter: '0' }).success).toBe(false);
    expect(
      auditEventReadFilterSchema.safeParse({ createdAfter: '2026-02-30T00:00:00.000Z' }).success,
    ).toBe(false);
  });

  it('masks returned event, actor, target, and provider identifiers without exposing raw IDs', () => {
    const rawEventId = '99999999-9999-4999-8999-999999999999';
    const maskedEventId = maskAuditEventId(rawEventId);
    const maskedActorId = maskAuditActorId(rawActorUserId);
    const rawTargetId = '11111111-1111-4111-8111-111111111111';
    const maskedTargetId = maskAuditTargetId(rawTargetId);
    const maskedProviderId = maskAuditProviderId(rawTargetId);

    expect(maskedEventId).toMatch(/^event_[a-f0-9]{12}$/u);
    expect(maskedEventId).toBe(maskAuditEventId(rawEventId));
    expect(maskedEventId).not.toBe(rawEventId);
    expect(maskedActorId).toMatch(/^user_[a-f0-9]{12}$/u);
    expect(maskedActorId).toBe(maskAuditActorId(rawActorUserId));
    expect(maskedActorId).not.toContain(rawActorUserId);
    expect(maskAuditActorId(null)).toBeNull();
    expect(maskedTargetId).toMatch(/^target_[a-f0-9]{12}$/u);
    expect(maskedTargetId).toBe(maskAuditTargetId(rawTargetId));
    expect(maskedTargetId).not.toBe(rawTargetId);
    expect(maskAuditTargetId(null)).toBeNull();
    expect(maskedProviderId).toMatch(/^provider_[a-f0-9]{12}$/u);
    expect(maskedProviderId).not.toBe(rawTargetId);
  });

  it('parses masked audit event reads with safe metadata and masked identifiers', () => {
    const rawEventId = '99999999-9999-4999-8999-999999999999';
    const parsed = maskedAuditEventSchema.parse({
      id: rawEventId,
      eventType: 'mcp.tool_call_decision',
      actorUserId: rawActorUserId,
      targetType: 'registry_tool',
      targetId: '11111111-1111-4111-8111-111111111111',
      requestId: 'req-123',
      environment: 'prod',
      decision: 'allow',
      reason: 'provider error at https://mcp.swiggy.example/instamart',
      metadata: {
        authorization: 'Bearer abcdef1234567890abcdef1234567890',
        providerId: '11111111-1111-4111-8111-111111111111',
        toolWireName: 'github__issues',
      },
      createdAt: '2026-05-10T00:00:00.000Z',
    });

    expect(parsed.id).toMatch(/^event_[a-f0-9]{12}$/u);
    expect(parsed.id).not.toBe(rawEventId);
    expect(parsed.actorUserId).toMatch(/^user_[a-f0-9]{12}$/u);
    expect(parsed.actorUserId).not.toBe(rawActorUserId);
    expect(parsed.targetId).toMatch(/^target_[a-f0-9]{12}$/u);
    expect(parsed.targetId).not.toContain('11111111');
    expect(parsed.reason).toBe('[redacted]');
    expect(parsed.metadata).toEqual({
      redacted_0: '[redacted]',
      redacted_1: '[redacted]',
      toolWireName: 'github__issues',
    });
  });
});
