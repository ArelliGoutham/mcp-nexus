import { describe, expect, it } from 'vitest';
import {
  auditEventReadFilterSchema,
  maskAuditActorId,
  maskAuditEventId,
  maskAuditMetadata,
  maskAuditProviderId,
  maskAuditTargetId,
  maskedAuditEventSchema,
  providerAnalyticsReportSchema,
  providerAnalyticsSummarySchema,
} from '../audit-read-schemas.js';

const rawActorUserId = '018f3a1a-0000-7000-9000-000000000001';
const rawProviderId = '018f3a1a-0000-7000-9000-000000000003';
const maskedProviderId = 'provider_123456789abc';

const providerAnalyticsSummary = {
  provider: {
    id: maskedProviderId,
    slug: 'pinecommerce',
    displayName: 'Pinecommerce',
  },
  environment: 'prod',
  window: {
    from: '2026-05-01T00:00:00.000Z',
    to: '2026-05-16T00:00:00.000Z',
    bucket: 'day',
    retentionDays: 30,
  },
  generatedAt: '2026-05-16T00:00:00.000Z',
  freshness: {
    lastEventAt: '2026-05-15T18:00:00.000Z',
    stalenessSeconds: 21600,
  },
  privacy: {
    smallCountThreshold: 3,
    suppressed: false,
  },
  totals: {
    toolCallCount: 3,
    allowedCount: 3,
    deniedCount: 0,
    errorCount: 0,
    confirmationRequiredCount: 0,
    reconnectRequiredCount: 0,
    listingViewCount: 0,
    connectStartCount: 0,
    validationPassCount: 3,
    validationFailCount: 0,
  },
  latencyBands: {
    under250Ms: 3,
    under1000Ms: 0,
    under5000Ms: 0,
    over5000Ms: 0,
    unknown: 0,
  },
  denialReasons: [
    { category: 'permission_denied', count: 3, suppressed: false },
  ],
  buckets: [
    {
      start: '2026-05-15T00:00:00.000Z',
      end: '2026-05-16T00:00:00.000Z',
      toolCallCount: 3,
      allowedCount: 3,
      deniedCount: 0,
      errorCount: 0,
      confirmationRequiredCount: 0,
      reconnectRequiredCount: 0,
      listingViewCount: 0,
      connectStartCount: 0,
      suppressed: false,
    },
  ],
  validationHealth: {
    latestStatus: 'passed',
    passedCount: 3,
    failedCount: 0,
    suppressed: false,
    lastRunAt: '2026-05-15T12:00:00.000Z',
  },
} as const;

describe('audit read schemas', () => {
  it('validates provider analytics summaries with masked provider IDs and safe aggregate fields', () => {
    const parsed = providerAnalyticsSummarySchema.parse(providerAnalyticsSummary);

    expect(parsed.provider.id).toBe(maskedProviderId);
    expect(parsed).not.toHaveProperty('userId');
    expect(parsed).not.toHaveProperty('requestId');
    expect(JSON.stringify(parsed)).not.toMatch(
      /018f3a1a-|endpointUrl|https?:\/\/|accessToken|requestId|rawMetadata|rawPrompt|toolArgs|providerResponse/iu,
    );
  });

  it('masks raw UUID response provider IDs in provider analytics DTOs', () => {
    const parsed = providerAnalyticsSummarySchema.parse({
      ...providerAnalyticsSummary,
      provider: {
        ...providerAnalyticsSummary.provider,
        id: rawProviderId,
      },
    });

    expect(parsed.provider.id).toBe(maskAuditProviderId(rawProviderId));
    expect(parsed.provider.id).toMatch(/^provider_[a-f0-9]{12}$/u);
    expect(JSON.stringify(parsed)).not.toContain(rawProviderId);
  });

  it('rejects raw UUIDs and request-like identifiers in provider analytics provider labels', () => {
    const unsafeProviderFields = [
      ['slug', rawProviderId],
      ['slug', 'req-123'],
      ['displayName', rawProviderId],
      ['displayName', 'Request req-123'],
      ['displayName', 'provider-auth-config:pinecommerce-prod'],
    ] as const;

    for (const [key, value] of unsafeProviderFields) {
      const result = providerAnalyticsSummarySchema.safeParse({
        ...providerAnalyticsSummary,
        provider: {
          ...providerAnalyticsSummary.provider,
          [key]: value,
        },
      });

      expect(result.success).toBe(false);
    }
  });

  it('bounds provider analytics denial reason aggregates', () => {
    const result = providerAnalyticsSummarySchema.safeParse({
      ...providerAnalyticsSummary,
      denialReasons: Array.from({ length: 101 }, (_, index) => ({
        category: `reason_${index}`,
        count: 0,
        suppressed: false,
      })),
    });

    expect(result.success).toBe(false);
  });

  it.each([
    'policy_blocked',
    'ghp_1234567890abcdef1234567890abcdef1234',
    'req-unsafe',
    'provider-auth-config:pinecommerce-prod',
  ])('rejects unsafe provider analytics denial category %s', (category) => {
    const result = providerAnalyticsSummarySchema.safeParse({
      ...providerAnalyticsSummary,
      denialReasons: [{ category, count: 1, suppressed: false }],
    });

    expect(result.success).toBe(false);
  });

  it('rejects raw user IDs, endpoint URLs, tokens, request IDs, raw metadata, prompt text, tool args, and provider responses in provider analytics DTOs', () => {
    const unsafeFields = {
      userId: '018f3a1a-0000-7000-9000-000000000099',
      endpointUrl: 'https://provider.example/mcp',
      accessToken: 'Bearer abcdef1234567890abcdef1234567890',
      requestId: 'req-unsafe',
      rawMetadata: { actorUserId: '018f3a1a-0000-7000-9000-000000000099' },
      promptText: 'private prompt',
      toolArgs: { q: 'private request' },
      providerResponse: { body: 'raw provider response' },
    };

    for (const [key, value] of Object.entries(unsafeFields)) {
      const result = providerAnalyticsSummarySchema.safeParse({
        ...providerAnalyticsSummary,
        [key]: value,
      });

      expect(result.success).toBe(false);
    }
  });

  it('validates provider analytics reports with safe export metadata', () => {
    const parsed = providerAnalyticsReportSchema.parse({
      ...providerAnalyticsSummary,
      report: {
        kind: 'provider_analytics_summary',
        format: 'json',
        generatedBy: 'provider_developer',
        containsUserLevelData: false,
        containsRawPayloads: false,
        containsSecrets: false,
      },
    });

    expect(parsed.report).toEqual({
      kind: 'provider_analytics_summary',
      format: 'json',
      generatedBy: 'provider_developer',
      containsUserLevelData: false,
      containsRawPayloads: false,
      containsSecrets: false,
    });
  });

  it('suppresses small positive counts across provider analytics summary rows', () => {
    const parsed = providerAnalyticsSummarySchema.parse({
      ...providerAnalyticsSummary,
      privacy: {
        smallCountThreshold: 3,
        suppressed: false,
      },
      totals: {
        ...providerAnalyticsSummary.totals,
        toolCallCount: 2,
        allowedCount: 0,
        deniedCount: 3,
      },
      latencyBands: {
        ...providerAnalyticsSummary.latencyBands,
        under250Ms: 2,
        under1000Ms: 3,
        unknown: 0,
      },
      denialReasons: [
        { category: 'permission_denied', count: 2, suppressed: false },
        { category: 'rate_limited', count: 3, suppressed: false },
        { category: 'policy_denied', count: 0, suppressed: true },
      ],
      buckets: [
        {
          ...providerAnalyticsSummary.buckets[0],
          toolCallCount: 2,
          allowedCount: 0,
          deniedCount: 3,
          errorCount: 1,
          suppressed: false,
        },
      ],
      validationHealth: {
        ...providerAnalyticsSummary.validationHealth,
        passedCount: 2,
        failedCount: 0,
        suppressed: false,
      },
    });

    expect(parsed.privacy.suppressed).toBe(true);
    expect(parsed.totals).toMatchObject({
      toolCallCount: 0,
      allowedCount: 0,
      deniedCount: 3,
      suppressed: true,
    });
    expect(parsed.latencyBands).toMatchObject({
      under250Ms: 0,
      under1000Ms: 3,
      unknown: 0,
      suppressed: true,
    });
    expect(parsed.denialReasons).toEqual([
      { category: 'permission_denied', count: 0, suppressed: true },
      { category: 'rate_limited', count: 3, suppressed: false },
      { category: 'policy_denied', count: 0, suppressed: true },
    ]);
    expect(parsed.buckets[0]).toMatchObject({
      toolCallCount: 0,
      allowedCount: 0,
      deniedCount: 3,
      errorCount: 0,
      suppressed: true,
    });
    expect(parsed.validationHealth).toMatchObject({
      passedCount: 0,
      failedCount: 0,
      suppressed: true,
    });
  });

  it('preserves upstream provider analytics suppression flags when counts are zero', () => {
    const parsed = providerAnalyticsSummarySchema.parse({
      ...providerAnalyticsSummary,
      privacy: {
        smallCountThreshold: 3,
        suppressed: false,
      },
      totals: {
        ...providerAnalyticsSummary.totals,
        toolCallCount: 0,
        allowedCount: 0,
        validationPassCount: 0,
        suppressed: true,
      },
      latencyBands: {
        ...providerAnalyticsSummary.latencyBands,
        under250Ms: 0,
        suppressed: true,
      },
      denialReasons: [
        { category: 'policy_denied', count: 0, suppressed: true },
      ],
      buckets: [
        {
          ...providerAnalyticsSummary.buckets[0],
          toolCallCount: 0,
          allowedCount: 0,
          suppressed: true,
        },
      ],
      validationHealth: {
        ...providerAnalyticsSummary.validationHealth,
        passedCount: 0,
        failedCount: 0,
        suppressed: true,
      },
    });

    expect(parsed.privacy.suppressed).toBe(true);
    expect(parsed.totals.suppressed).toBe(true);
    expect(parsed.latencyBands.suppressed).toBe(true);
    expect(parsed.denialReasons[0]).toEqual({
      category: 'policy_denied',
      count: 0,
      suppressed: true,
    });
    expect(parsed.buckets[0]?.suppressed).toBe(true);
    expect(parsed.validationHealth.suppressed).toBe(true);
  });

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
