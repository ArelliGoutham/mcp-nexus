import { describe, expect, it } from 'vitest';
import {
  auditEventSchema,
  commercialAuditEventTypes,
  organizationMarketplacePolicyAuditEventTypes,
  providerAnalyticsAuditEventTypes,
} from '../audit-schemas.js';

const baseAuditEvent = {
  actorUserId: null,
  targetType: 'runtime_safety_control',
  targetId: 'rlp_123',
  requestId: 'req-123',
  environment: 'prod',
  decision: 'deny',
  reason: 'rate_limit_exceeded',
} as const;

const marketplaceListingAuditMetadata = {
  listingId: '018f3a1a-0000-7000-9000-000000000010',
  providerId: '018f3a1a-0000-7000-9000-000000000011',
  providerSlug: 'pinecommerce',
  mcpServerId: '018f3a1a-0000-7000-9000-000000000012',
  mcpServerSlug: 'swiggy-mock',
  fromStatus: 'submitted',
  toStatus: 'approved',
  decision: 'approve',
  environmentSlugs: ['local', 'prod'],
  reasonCode: 'admin_review_passed',
} as const;

const marketplaceBadgeAuditMetadata = {
  listingId: '018f3a1a-0000-7000-9000-000000000010',
  providerId: '018f3a1a-0000-7000-9000-000000000011',
  providerSlug: 'pinecommerce',
  mcpServerId: '018f3a1a-0000-7000-9000-000000000012',
  mcpServerSlug: 'swiggy-mock',
  badgeKey: 'identity_verified',
  environment: 'prod',
  action: 'grant',
  fromStatus: 'missing',
  toStatus: 'active',
  reasonCode: 'admin_review_passed',
} as const;

const providerAnalyticsTargetId = '018f3a1a-0000-7000-9000-000000000003';

const providerAnalyticsAuditMetadata = {
  providerId: 'provider_123456789abc',
  providerSlug: 'pinecommerce',
  environment: 'prod',
  bucket: 'day',
  windowDays: 15,
  reportKind: 'provider_analytics_summary',
  reasonCode: 'provider_analytics_access_granted',
} as const;

const organizationMarketplacePolicyAuditMetadata = {
  organizationResolved: true,
  organizationId: '018f3a1a-0000-7000-9000-000000000101',
  organizationSlug: 'acme-retail',
  environment: 'prod',
  templateKey: 'approved_quick_commerce',
  decision: 'deny',
  reasonCode: 'organization_policy_provider_blocked',
  providerSlug: 'pinecommerce',
  mcpServerSlug: 'swiggy-mock',
  riskClass: 'high',
} as const;

const commercialAuditMetadata = {
  providerId: '018f3a1a-0000-7000-9000-000000000201',
  providerSlug: 'pinecommerce',
  environment: 'prod',
  reportId: '018f3a1a-0000-7000-9000-000000000202',
  reportKind: 'provider_usage_summary',
  periodStart: '2026-05-01T00:00:00.000Z',
  periodEnd: '2026-05-16T00:00:00.000Z',
  decision: 'allow',
  reasonCode: 'commercial_usage_report_generated',
} as const;

describe('auditEventSchema', () => {
  it('registers commercial audit event types', () => {
    expect(commercialAuditEventTypes).toEqual([
      'commercial.provider_profile_access_denied',
      'commercial.provider_profile_updated',
      'commercial.usage_report_generated',
      'commercial.usage_report_exported',
    ]);
  });

  it.each([
    [
      'commercial.provider_profile_access_denied',
      'deny',
      'commercial_access_denied',
      {
        providerId: commercialAuditMetadata.providerId,
        providerSlug: commercialAuditMetadata.providerSlug,
        environment: commercialAuditMetadata.environment,
        decision: 'deny',
        reasonCode: 'commercial_access_denied',
      },
    ],
    [
      'commercial.provider_profile_updated',
      'allow',
      'commercial_provider_profile_updated',
      {
        providerId: commercialAuditMetadata.providerId,
        providerSlug: commercialAuditMetadata.providerSlug,
        environment: commercialAuditMetadata.environment,
        decision: 'allow',
        reasonCode: 'commercial_provider_profile_updated',
      },
    ],
    [
      'commercial.usage_report_generated',
      'allow',
      'commercial_usage_report_generated',
      commercialAuditMetadata,
    ],
    [
      'commercial.usage_report_exported',
      'allow',
      'commercial_usage_report_exported',
      {
        ...commercialAuditMetadata,
        reasonCode: 'commercial_usage_report_exported',
      },
    ],
  ] as const)(
    'accepts strict safe commercial audit metadata for %s',
    (eventType, decision, reason, metadata) => {
      const parsed = auditEventSchema.parse({
        eventType,
        actorUserId: '018f3a1a-0000-7000-9000-000000000001',
        targetType: 'commercial_readiness',
        targetId: commercialAuditMetadata.providerId,
        requestId: 'req-123',
        environment: 'prod',
        decision,
        reason,
        metadata,
      });

      expect(parsed.eventType).toBe(eventType);
      expect(parsed.metadata).toEqual(metadata);
      expect(JSON.stringify(parsed.metadata)).not.toMatch(
        /token|apiKey|card|paymentCredential|endpointUrl|billingPayload|rawReport|rawUserId|userId|email/iu,
      );
    },
  );

  it.each([
    ['payment credential', 'paymentCredential', 'card=4242424242424242'],
    ['access token', 'accessToken', 'Bearer abcdef1234567890abcdef1234567890'],
    ['API key', 'apiKey', 'FAKE_STRIPE_TEST_KEY_1234567890abcdef1234567890abcdef'],
    ['endpoint URL', 'endpointUrl', 'https://provider.example/mcp'],
    ['raw billing payload', 'rawBillingPayload', { account: 'acct_123' }],
    ['raw report artifact', 'rawReportArtifact', { rawUserId: '018f3a1a-0000-7000-9000-000000000999' }],
    ['raw user ID', 'rawUserId', '018f3a1a-0000-7000-9000-000000000999'],
    ['unexpected safe field', 'safeButUnexpected', 'safe_value'],
  ] as const)('rejects unsafe commercial audit metadata field %s', (_name, key, value) => {
    const result = auditEventSchema.safeParse({
      eventType: 'commercial.usage_report_generated',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'commercial_usage_report',
      targetId: commercialAuditMetadata.reportId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'allow',
      reason: 'commercial_usage_report_generated',
      metadata: {
        ...commercialAuditMetadata,
        [key]: value,
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const unsafeValueText = typeof value === 'string' ? value : JSON.stringify(value);
      expect(JSON.stringify(result.error.issues)).not.toContain(unsafeValueText);
    }
  });

  it.each([
    ['token-looking provider slug', { providerSlug: 'FAKE_STRIPE_TEST_KEY_1234567890abcdef1234567890abcdef' }],
    ['endpoint-like provider slug', { providerSlug: 'https://provider.example/mcp' }],
    ['raw UUID provider slug', { providerSlug: '018f3a1a-0000-7000-9000-000000000203' }],
    ['missing provider ID', { providerId: undefined }],
    ['unknown report kind', { reportKind: 'raw_usage_export' }],
    ['non-ISO period start', { periodStart: '2026-05-01' }],
    ['unknown reason code', { reasonCode: 'arbitrary_reason' }],
  ] as const)('rejects unsafe commercial audit metadata values: %s', (_name, overrides) => {
    const metadata = Object.fromEntries(
      Object.entries({
        ...commercialAuditMetadata,
        ...overrides,
      }).filter(([, value]) => value !== undefined),
    );

    const result = auditEventSchema.safeParse({
      eventType: 'commercial.usage_report_generated',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'commercial_usage_report',
      targetId: commercialAuditMetadata.reportId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'allow',
      reason: 'commercial_usage_report_generated',
      metadata,
    });

    expect(result.success).toBe(false);
  });

  it('rejects commercial audit events with inconsistent top-level decision and reason', () => {
    const result = auditEventSchema.safeParse({
      eventType: 'commercial.provider_profile_access_denied',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'commercial_readiness',
      targetId: commercialAuditMetadata.providerId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'allow',
      reason: 'commercial_provider_profile_updated',
      metadata: {
        providerId: commercialAuditMetadata.providerId,
        providerSlug: commercialAuditMetadata.providerSlug,
        environment: commercialAuditMetadata.environment,
        decision: 'deny',
        reasonCode: 'commercial_access_denied',
      },
    });

    expect(result.success).toBe(false);
  });

  it('registers organization marketplace policy audit event types', () => {
    expect(organizationMarketplacePolicyAuditEventTypes).toEqual([
      'organization.marketplace_policy_updated',
      'organization.marketplace_policy_template_applied',
      'organization.marketplace_policy_access_denied',
      'organization.marketplace_policy_runtime_denied',
    ]);
  });

  it.each([
    [
      'organization.marketplace_policy_updated',
      'allow',
      'organization_policy_updated',
      {
        ...organizationMarketplacePolicyAuditMetadata,
        decision: 'allow',
        reasonCode: 'organization_policy_updated',
      },
    ],
    [
      'organization.marketplace_policy_template_applied',
      'allow',
      'organization_policy_template_applied',
      {
        ...organizationMarketplacePolicyAuditMetadata,
        decision: 'allow',
        reasonCode: 'organization_policy_template_applied',
      },
    ],
    [
      'organization.marketplace_policy_access_denied',
      'deny',
      'organization_policy_access_denied',
      {
        ...organizationMarketplacePolicyAuditMetadata,
        templateKey: undefined,
        decision: 'deny',
        reasonCode: 'organization_policy_access_denied',
      },
    ],
    [
      'organization.marketplace_policy_runtime_denied',
      'deny',
      'organization_policy_provider_blocked',
      {
        ...organizationMarketplacePolicyAuditMetadata,
        toolWireName: 'pinecommerce_swiggy_mock__create_order',
      },
    ],
  ] as const)(
    'accepts strict safe organization marketplace policy audit metadata for %s',
    (eventType, decision, reason, metadataInput) => {
      const metadata = Object.fromEntries(
        Object.entries(metadataInput).filter(([, value]) => value !== undefined),
      );

      const parsed = auditEventSchema.parse({
        eventType,
        actorUserId: '018f3a1a-0000-7000-9000-000000000001',
        targetType: 'organization_marketplace_policy',
        targetId: organizationMarketplacePolicyAuditMetadata.organizationId,
        requestId: 'req-123',
        environment: 'prod',
        decision,
        reason,
        metadata,
      });

      expect(parsed.eventType).toBe(eventType);
      expect(parsed.metadata).toEqual(metadata);
      expect(JSON.stringify(parsed.metadata)).not.toMatch(
        /token|endpointUrl|userEmail|toolArguments|providerResponse|authConfigRef|authCode|cookie/iu,
      );
    },
  );

  it('accepts explicit unresolved organization marketplace deny attribution', () => {
    const parsed = auditEventSchema.parse({
      eventType: 'organization.marketplace_policy_access_denied',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'organization_marketplace_policy',
      targetId: null,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'deny',
      reason: 'organization_policy_access_denied',
      metadata: {
        organizationResolved: false,
        organizationId: null,
        environment: 'prod',
        decision: 'deny',
        reasonCode: 'organization_policy_access_denied',
      },
    });

    expect(parsed.metadata).toEqual({
      organizationResolved: false,
      organizationId: null,
      environment: 'prod',
      decision: 'deny',
      reasonCode: 'organization_policy_access_denied',
    });
  });

  it('rejects unresolved organization marketplace metadata with fabricated attribution', () => {
    const result = auditEventSchema.safeParse({
      eventType: 'organization.marketplace_policy_access_denied',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'organization_marketplace_policy',
      targetId: '018f3a1a-0000-7000-9000-000000000101',
      requestId: 'req-123',
      environment: 'prod',
      decision: 'deny',
      reason: 'organization_policy_access_denied',
      metadata: {
        ...organizationMarketplacePolicyAuditMetadata,
        organizationResolved: false,
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(
        'metadata.organizationId',
      );
    }
  });

  it.each([
    ['accessToken', 'Bearer abcdef1234567890abcdef1234567890'],
    ['endpointUrl', 'https://provider.example/mcp'],
    ['userEmail', 'admin@example.com'],
    ['rawToolArguments', { q: 'private order status' }],
    ['rawProviderResponse', { body: 'raw provider response' }],
    ['authConfigRef', 'provider-auth-config:swiggy'],
    ['authCode', 'authorization-code-value'],
    ['cookie', 'session=secret'],
    ['unexpectedSafeField', 'safe-but-not-allowlisted'],
  ] as const)(
    'rejects unsafe organization marketplace policy audit metadata field %s',
    (key, value) => {
      const result = auditEventSchema.safeParse({
        eventType: 'organization.marketplace_policy_runtime_denied',
        actorUserId: '018f3a1a-0000-7000-9000-000000000001',
        targetType: 'organization_marketplace_policy',
        targetId: organizationMarketplacePolicyAuditMetadata.organizationId,
        requestId: 'req-123',
        environment: 'prod',
        decision: 'deny',
        reason: 'organization_policy_provider_blocked',
        metadata: {
          ...organizationMarketplacePolicyAuditMetadata,
          [key]: value,
        },
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const unsafeValueText = typeof value === 'string' ? value : JSON.stringify(value);
        expect(JSON.stringify(result.error.issues)).not.toContain(unsafeValueText);
      }
    },
  );

  it.each([
    ['token-looking organization slug', { organizationSlug: 'FAKE_STRIPE_TEST_KEY_1234567890abcdef1234567890abcdef' }],
    ['endpoint-like provider slug', { providerSlug: 'https://provider.example/mcp' }],
    ['auth-ref-like MCP server slug', { mcpServerSlug: 'mcp-auth-config:swiggy' }],
    ['email-like reason code', { reasonCode: 'admin@example.com' }],
    ['unknown template key', { templateKey: 'custom_uploaded_policy' }],
    ['unknown risk class', { riskClass: 'critical' }],
  ] as const)('rejects unsafe organization marketplace policy metadata values: %s', (_name, overrides) => {
    const result = auditEventSchema.safeParse({
      eventType: 'organization.marketplace_policy_access_denied',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'organization_marketplace_policy',
      targetId: organizationMarketplacePolicyAuditMetadata.organizationId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'deny',
      reason: 'organization_policy_access_denied',
      metadata: {
        ...organizationMarketplacePolicyAuditMetadata,
        ...overrides,
      },
    });

    expect(result.success).toBe(false);
  });

  it.each([
    'organization.marketplace_policy_access_denied',
    'organization.marketplace_policy_runtime_denied',
  ] as const)('rejects allow reason code for deny organization marketplace policy event %s', (eventType) => {
    const result = auditEventSchema.safeParse({
      eventType,
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'organization_marketplace_policy',
      targetId: organizationMarketplacePolicyAuditMetadata.organizationId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'deny',
      reason: 'organization_policy_allowed',
      metadata: {
        ...organizationMarketplacePolicyAuditMetadata,
        decision: 'deny',
        reasonCode: 'organization_policy_allowed',
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(
        'metadata.reasonCode',
      );
    }
  });

  it('rejects organization marketplace policy audit events with inconsistent top-level reason', () => {
    const result = auditEventSchema.safeParse({
      eventType: 'organization.marketplace_policy_runtime_denied',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'organization_marketplace_policy',
      targetId: organizationMarketplacePolicyAuditMetadata.organizationId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'deny',
      reason: 'arbitrary_top_level_reason',
      metadata: organizationMarketplacePolicyAuditMetadata,
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(
        'reason',
      );
    }
  });

  it.each([
    ['provider slug', { providerSlug: undefined }],
    ['MCP server slug', { mcpServerSlug: undefined }],
    ['tool wire name', { toolWireName: undefined }],
    ['risk class', { riskClass: undefined }],
  ] as const)(
    'rejects organization marketplace runtime denied audit metadata missing %s',
    (_name, overrides) => {
      const metadata = Object.fromEntries(
        Object.entries({
          ...organizationMarketplacePolicyAuditMetadata,
          ...overrides,
        }).filter(([, value]) => value !== undefined),
      );

      const result = auditEventSchema.safeParse({
        eventType: 'organization.marketplace_policy_runtime_denied',
        actorUserId: '018f3a1a-0000-7000-9000-000000000001',
        targetType: 'organization_marketplace_policy',
        targetId: organizationMarketplacePolicyAuditMetadata.organizationId,
        requestId: 'req-123',
        environment: 'prod',
        decision: 'deny',
        reason: organizationMarketplacePolicyAuditMetadata.reasonCode,
        metadata,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(
          `metadata.${Object.keys(overrides)[0]}`,
        );
      }
    },
  );

  it.each([
    [
      'organization.marketplace_policy_updated',
      'organization_policy_provider_blocked',
    ],
    [
      'organization.marketplace_policy_template_applied',
      'organization_policy_allowed',
    ],
  ] as const)(
    'rejects unsafe runtime reason code for mutation organization marketplace policy event %s',
    (eventType, reasonCode) => {
      const result = auditEventSchema.safeParse({
        eventType,
        actorUserId: '018f3a1a-0000-7000-9000-000000000001',
        targetType: 'organization_marketplace_policy',
        targetId: organizationMarketplacePolicyAuditMetadata.organizationId,
        requestId: 'req-123',
        environment: 'prod',
        decision: 'allow',
        reason: reasonCode,
        metadata: {
          ...organizationMarketplacePolicyAuditMetadata,
          decision: 'allow',
          reasonCode,
        },
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(
          'metadata.reasonCode',
        );
      }
    },
  );

  it('registers provider analytics audit event types', () => {
    expect(providerAnalyticsAuditEventTypes).toEqual([
      'developer.provider_analytics_accessed',
      'developer.provider_analytics_exported',
    ]);
  });

  it.each([
    'developer.provider_analytics_accessed',
    'developer.provider_analytics_exported',
  ] as const)('accepts strict safe provider analytics audit metadata for %s', (eventType) => {
    const parsed = auditEventSchema.parse({
      eventType,
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'provider_analytics',
      targetId: providerAnalyticsTargetId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'allow',
      reason:
        eventType === 'developer.provider_analytics_exported'
          ? 'provider_analytics_exported'
          : 'provider_analytics_accessed',
      metadata:
        eventType === 'developer.provider_analytics_exported'
          ? providerAnalyticsAuditMetadata
          : {
              providerId: providerAnalyticsAuditMetadata.providerId,
              providerSlug: providerAnalyticsAuditMetadata.providerSlug,
              environment: providerAnalyticsAuditMetadata.environment,
              bucket: providerAnalyticsAuditMetadata.bucket,
              windowDays: providerAnalyticsAuditMetadata.windowDays,
              reasonCode: providerAnalyticsAuditMetadata.reasonCode,
            },
    });

    expect(parsed.eventType).toBe(eventType);
    expect(JSON.stringify(parsed.metadata)).not.toMatch(
      /userId|endpointUrl|token|requestId|queryText|rawPayload|prompt|toolArgs|providerResponse/iu,
    );
  });

  it.each([
    ['providerId', providerAnalyticsTargetId],
    ['userId', '018f3a1a-0000-7000-9000-000000000099'],
    ['endpointUrl', 'https://provider.example/mcp'],
    ['accessToken', 'Bearer abcdef1234567890abcdef1234567890'],
    ['queryText', 'select * from audit_events where actor_user_id is not null'],
    ['requestId', 'req-unsafe'],
    ['rawPayload', { userId: '018f3a1a-0000-7000-9000-000000000099' }],
    ['rawPrompt', 'summarize private user content'],
    ['toolArgs', { q: 'private user request' }],
    ['providerResponse', { body: 'raw provider response' }],
  ] as const)('rejects unsafe provider analytics audit metadata field %s', (key, value) => {
    const result = auditEventSchema.safeParse({
      eventType: 'developer.provider_analytics_accessed',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'provider_analytics',
      targetId: providerAnalyticsTargetId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'allow',
      reason: 'provider_analytics_accessed',
      metadata: {
        ...providerAnalyticsAuditMetadata,
        [key]: value,
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(JSON.stringify(result.error.issues)).not.toContain(JSON.stringify(value));
    }
  });

  it.each([
    ['windowFrom', '2026-05-01T00:00:00.000Z'],
    ['windowTo', '2026-05-16T00:00:00.000Z'],
    ['exportFormat', 'json'],
    ['smallCountThreshold', 3],
    ['suppressed', true],
    ['safeReasonCode', 'provider_analytics_access_granted'],
  ] as const)('rejects removed provider analytics audit metadata field %s', (key, value) => {
    const result = auditEventSchema.safeParse({
      eventType: 'developer.provider_analytics_accessed',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'provider_analytics',
      targetId: providerAnalyticsTargetId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'allow',
      reason: 'provider_analytics_accessed',
      metadata: {
        ...providerAnalyticsAuditMetadata,
        [key]: value,
      },
    });

    expect(result.success).toBe(false);
  });

  it.each([
    ['raw UUID provider ID', { providerId: providerAnalyticsTargetId }],
    ['missing provider ID', { providerId: undefined }],
    ['missing provider slug', { providerSlug: undefined }],
    ['missing reason code', { reasonCode: undefined }],
    ['window below range', { windowDays: 0 }],
    ['window above range', { windowDays: 367 }],
    ['UUID-like provider slug', { providerSlug: providerAnalyticsTargetId }],
    ['token-like provider slug', { providerSlug: 'ghp_1234567890abcdef1234567890abcdef1234' }],
    ['URL-like provider slug', { providerSlug: 'https://provider.example/mcp' }],
    ['request-like provider slug', { providerSlug: 'req-unsafe' }],
  ] as const)('rejects unsafe provider analytics audit metadata: %s', (_name, overrides) => {
    const metadata = Object.fromEntries(
      Object.entries({
        ...providerAnalyticsAuditMetadata,
        ...overrides,
      }).filter(([, value]) => value !== undefined),
    );

    const result = auditEventSchema.safeParse({
      eventType: 'developer.provider_analytics_accessed',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'provider_analytics',
      targetId: providerAnalyticsTargetId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'allow',
      reason: 'provider_analytics_accessed',
      metadata,
    });

    expect(result.success).toBe(false);
  });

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

  it.each(['confirmation.access', 'confirmation.approve', 'confirmation.deny'] as const)(
    'accepts safe high-risk confirmation audit metadata for %s',
    (eventType) => {
      const parsed = auditEventSchema.parse({
        eventType,
        actorUserId: '018f3a1a-0000-7000-9000-000000000001',
        targetType: 'high_risk_confirmation',
        targetId: 'hiconf_session123',
        requestId: 'req-123',
        environment: 'prod',
        decision: eventType === 'confirmation.access' ? 'allow' : 'deny',
        reason: eventType === 'confirmation.access' ? 'confirmation_viewed' : 'denied',
        metadata: {
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy',
          toolWireName: 'swiggy__create_order',
          riskLevel: 'high',
          intentDigest: 'sha256:'.concat('a'.repeat(64)),
          status: eventType === 'confirmation.deny' ? 'denied' : 'pending',
        },
      });

      expect(parsed.eventType).toBe(eventType);
      expect(JSON.stringify(parsed.metadata)).not.toMatch(
        /requestArguments|rawArgs|tokenHash|confirmationToken|providerToken|cookie|secret/iu,
      );
    },
  );

  it.each([
    'developer.session_accessed',
    'developer.access_denied',
    'developer.membership_created',
    'developer.membership_updated',
    'developer.membership_deactivated',
    'developer.mcp_tool_preview_requested',
    'developer.mcp_tool_preview_access_denied',
    'developer.mcp_tool_preview_suggestion_updated',
  ] as const)('accepts safe developer audit metadata for %s', (eventType) => {
    const parsed = auditEventSchema.parse({
      eventType,
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: eventType.startsWith('developer.mcp_tool_preview')
        ? eventType === 'developer.mcp_tool_preview_suggestion_updated'
          ? 'mcp_tool_preview_item'
          : 'mcp_tool_preview_run'
        : 'provider_developer_membership',
      targetId: '018f3a1a-0000-7000-9000-000000000002',
      requestId: 'req-123',
      environment: 'local',
      decision:
        eventType === 'developer.access_denied' ||
        eventType === 'developer.mcp_tool_preview_access_denied'
          ? 'deny'
          : 'allow',
      reason:
        eventType === 'developer.access_denied' ||
        eventType === 'developer.mcp_tool_preview_access_denied'
          ? 'provider_developer_role_required'
          : 'developer_membership_checked',
      metadata: {
        providerId: '018f3a1a-0000-7000-9000-000000000003',
        membershipId: '018f3a1a-0000-7000-9000-000000000002',
        membershipRole: 'developer',
        membershipStatus: 'active',
        decision:
          eventType === 'developer.access_denied' ||
          eventType === 'developer.mcp_tool_preview_access_denied'
            ? 'deny'
            : 'allow',
        reason: 'active_provider_membership',
        serverSubmissionId: '018f3a1a-0000-7000-9000-000000000004',
        endpointSubmissionId: '018f3a1a-0000-7000-9000-000000000005',
        previewRunId: '018f3a1a-0000-7000-9000-000000000006',
        previewItemId: '018f3a1a-0000-7000-9000-000000000007',
        changedFields: ['suggestedRiskLevel', 'developerNotes'],
        toolCount: 2,
      },
    });

    expect(parsed.eventType).toBe(eventType);
    expect(JSON.stringify(parsed.metadata)).not.toMatch(
      /accessToken|refreshToken|authorizationCode|cookie|secret|password/iu,
    );
  });

  it.each([
    ['admin.review_comment_added', 'allow', 'review_comment_added'],
    ['admin.review_checklist_updated', 'allow', 'review_checklist_updated'],
    ['admin.review_decision_denied', 'deny', 'review_decision_denied'],
    ['developer.review_feedback_accessed', 'allow', 'review_feedback_accessed'],
    ['developer.review_feedback_access_denied', 'deny', 'review_feedback_access_denied'],
  ] as const)(
    'accepts safe unified review workflow audit metadata for %s',
    (eventType, decision, reason) => {
      const parsed = auditEventSchema.parse({
        eventType,
        actorUserId: '018f3a1a-0000-7000-9000-000000000001',
        targetType: 'submission_review',
        targetId: '018f3a1a-0000-7000-9000-000000000002',
        requestId: 'req-123',
        environment: 'local',
        decision,
        reason,
        metadata: {
          resourceType: 'mcp_server_submission',
          resourceId: '018f3a1a-0000-7000-9000-000000000002',
          providerId: '018f3a1a-0000-7000-9000-000000000003',
          providerSlug: 'pinecommerce',
          submissionStatus: 'submitted',
          reviewStatus: 'changes_requested',
          safeReasonCode: reason,
          changedFields: ['validationReviewStatus'],
          checklistStatuses: {
            securityReviewStatus: 'required',
            validationReviewStatus: 'blocked',
          },
        },
      });

      expect(parsed.eventType).toBe(eventType);
      expect(JSON.stringify(parsed.metadata)).not.toMatch(
        /reviewComment|safeMessage|endpointUrl|authConfigRef|authMetadata|accessToken|refreshToken|authorizationCode|cookie|secret|password/iu,
      );
    },
  );

  it.each([
    ['admin.mcp_tool_preview_imported', 'allow', 'mcp_tool_preview_imported'],
    [
      'admin.mcp_tool_preview_import_denied',
      'deny',
      'preview_contains_rejected_items',
    ],
  ] as const)('accepts safe admin preview import metadata for %s', (eventType, decision, reason) => {
    const parsed = auditEventSchema.parse({
      eventType,
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'mcp_tool_preview_run',
      targetId: '018f3a1a-0000-7000-9000-000000000002',
      requestId: 'req-123',
      environment: 'local',
      decision,
      reason,
      metadata: {
        decision,
        reason,
        previewRunId: '018f3a1a-0000-7000-9000-000000000002',
        serverSubmissionId: '018f3a1a-0000-7000-9000-000000000003',
        endpointSubmissionId: '018f3a1a-0000-7000-9000-000000000004',
        validationRunId: '018f3a1a-0000-7000-9000-000000000005',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        previewItemCount: 2,
        importedToolCount: eventType.endsWith('_imported') ? 2 : 0,
        rejectedItemCount: eventType.endsWith('_denied') ? 1 : 0,
        highRiskSuggestionCount: 0,
      },
    });

    expect(parsed.eventType).toBe(eventType);
    expect(JSON.stringify(parsed.metadata)).not.toMatch(
      /developerNotes|endpointUrl|authConfigRef|accessToken|refreshToken|authorizationCode|cookie|secret|password/iu,
    );
  });

  it.each([
    'MARKETPLACE_LISTING_CREATED',
    'MARKETPLACE_LISTING_UPDATED',
    'MARKETPLACE_LISTING_SUBMITTED',
    'MARKETPLACE_LISTING_REVIEWED',
    'MARKETPLACE_LISTING_PUBLISHED',
    'MARKETPLACE_LISTING_UNPUBLISHED',
    'MARKETPLACE_LISTING_ACCESS_DENIED',
    'MARKETPLACE_LISTING_PUBLISH_DENIED',
  ] as const)('accepts safe marketplace listing audit metadata for %s', (eventType) => {
    const parsed = auditEventSchema.parse({
      eventType,
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'marketplace_listing',
      targetId: marketplaceListingAuditMetadata.listingId,
      requestId: 'req-123',
      environment: 'prod',
      decision: eventType.endsWith('_DENIED') ? 'deny' : 'allow',
      reason: marketplaceListingAuditMetadata.reasonCode,
      metadata: marketplaceListingAuditMetadata,
    });

    expect(parsed.eventType).toBe(eventType);
    expect(parsed.metadata).toEqual(marketplaceListingAuditMetadata);
  });

  it.each([
    ['listingText', 'Raw listing copy that belongs in the marketplace record only.'],
    ['title', 'Provider-entered marketplace title'],
    ['shortDescription', 'Provider-entered short description'],
    ['longDescription', 'Provider-entered long description'],
    ['reviewBody', 'Raw admin review note'],
    ['validationPayload', { check: 'raw provider validation output' }],
    ['endpointUrl', 'https://provider.example/mcp'],
    ['authConfigRef', 'provider-auth-config:swiggy'],
    ['accessToken', 'raw-provider-token'],
  ] as const)('rejects unsafe marketplace listing audit metadata field %s', (key, value) => {
    const result = auditEventSchema.safeParse({
      eventType: 'MARKETPLACE_LISTING_REVIEWED',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'marketplace_listing',
      targetId: marketplaceListingAuditMetadata.listingId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'allow',
      reason: marketplaceListingAuditMetadata.reasonCode,
      metadata: {
        ...marketplaceListingAuditMetadata,
        [key]: value,
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const unsafeValueText = typeof value === 'string' ? value : JSON.stringify(value);
      expect(result.error.issues[0]?.message).toMatch(/marketplace listing audit metadata|sensitive/i);
      expect(JSON.stringify(result.error.issues)).not.toContain(unsafeValueText);
    }
  });

  it('rejects invalid marketplace listing audit statuses, decisions, environment slugs, and reason codes', () => {
    const result = auditEventSchema.safeParse({
      eventType: 'MARKETPLACE_LISTING_PUBLISH_DENIED',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'marketplace_listing',
      targetId: marketplaceListingAuditMetadata.listingId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'deny',
      reason: 'publish_denied',
      metadata: {
        ...marketplaceListingAuditMetadata,
        fromStatus: 'published',
        toStatus: 'live',
        decision: 'publish anyway',
        environmentSlugs: ['prod', 'https://provider.example/mcp'],
        reasonCode: 'manual override requested',
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path.join('.'))).toEqual(
        expect.arrayContaining([
          'metadata.toStatus',
          'metadata.decision',
          'metadata.environmentSlugs.1',
          'metadata.reasonCode',
        ]),
      );
    }
  });

  it.each([
    [
      'MARKETPLACE_BADGE_GRANTED',
      'allow',
      'badge_granted',
      {
        ...marketplaceBadgeAuditMetadata,
        action: 'grant',
        fromStatus: 'missing',
        toStatus: 'active',
      },
    ],
    [
      'MARKETPLACE_BADGE_REVOKED',
      'allow',
      'badge_revoked',
      {
        ...marketplaceBadgeAuditMetadata,
        action: 'revoke',
        fromStatus: 'active',
        toStatus: 'revoked',
      },
    ],
    [
      'MARKETPLACE_BADGE_ACCESS_DENIED',
      'deny',
      'security_admin_required',
      {
        listingId: marketplaceBadgeAuditMetadata.listingId,
        providerId: marketplaceBadgeAuditMetadata.providerId,
        providerSlug: marketplaceBadgeAuditMetadata.providerSlug,
        mcpServerId: marketplaceBadgeAuditMetadata.mcpServerId,
        mcpServerSlug: marketplaceBadgeAuditMetadata.mcpServerSlug,
        badgeKey: marketplaceBadgeAuditMetadata.badgeKey,
        environment: marketplaceBadgeAuditMetadata.environment,
        action: 'access_denied',
        reasonCode: 'security_admin_required',
      },
    ],
  ] as const)(
    'accepts strict safe marketplace badge audit metadata for %s',
    (eventType, decision, reason, metadata) => {
      const parsed = auditEventSchema.parse({
        eventType,
        actorUserId: '018f3a1a-0000-7000-9000-000000000001',
        targetType: 'marketplace_verification_badge',
        targetId: marketplaceBadgeAuditMetadata.listingId,
        requestId: 'req-123',
        environment: 'prod',
        decision,
        reason,
        metadata,
      });

      expect(parsed.eventType).toBe(eventType);
      expect(parsed.metadata).toEqual(metadata);
      expect(JSON.stringify(parsed.metadata)).not.toMatch(
        /evidenceSummary|endpointUrl|authConfigRef|accessToken|rawPayload|actorEmail|providerResponse/iu,
      );
    },
  );

  it.each([
    ['evidenceSummary', 'Provider identity verified against private review evidence.'],
    ['endpointUrl', 'https://provider.example/mcp'],
    ['authConfigRef', 'provider-auth-config:swiggy'],
    ['accessToken', 'Bearer abcdef1234567890abcdef1234567890'],
    ['rawPayload', { response: 'raw provider validation output' }],
    ['providerResponse', { body: 'raw provider response' }],
    ['actorEmail', 'admin@example.com'],
    ['unexpectedSafeField', 'safe-but-not-allowlisted'],
  ] as const)('rejects unsafe marketplace badge audit metadata field %s', (key, value) => {
    const result = auditEventSchema.safeParse({
      eventType: 'MARKETPLACE_BADGE_GRANTED',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'marketplace_verification_badge',
      targetId: marketplaceBadgeAuditMetadata.listingId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'allow',
      reason: marketplaceBadgeAuditMetadata.reasonCode,
      metadata: {
        ...marketplaceBadgeAuditMetadata,
        [key]: value,
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const unsafeValueText = typeof value === 'string' ? value : JSON.stringify(value);
      expect(JSON.stringify(result.error.issues)).not.toContain(unsafeValueText);
    }
  });

  it.each([
    [
      'token-looking provider slug',
      { providerSlug: 'ghp_1234567890abcdef1234567890abcdef1234' },
    ],
    [
      'token-looking MCP server slug',
      { mcpServerSlug: 'FAKE_STRIPE_TEST_KEY_1234567890abcdef1234567890abcdef' },
    ],
    ['endpoint-like provider slug', { providerSlug: 'https://provider.example/mcp' }],
    ['auth-ref-like MCP server slug', { mcpServerSlug: 'provider-auth-config:swiggy' }],
    ['email-like reason code', { reasonCode: 'admin@example.com' }],
    ['unknown badge key', { badgeKey: 'soc2_attested' }],
    ['unknown environment', { environment: 'stage' }],
    ['unknown action', { action: 'override' }],
  ] as const)('rejects unsafe marketplace badge audit metadata values: %s', (_name, overrides) => {
    const result = auditEventSchema.safeParse({
      eventType: 'MARKETPLACE_BADGE_GRANTED',
      actorUserId: '018f3a1a-0000-7000-9000-000000000001',
      targetType: 'marketplace_verification_badge',
      targetId: marketplaceBadgeAuditMetadata.listingId,
      requestId: 'req-123',
      environment: 'prod',
      decision: 'allow',
      reason: marketplaceBadgeAuditMetadata.reasonCode,
      metadata: {
        ...marketplaceBadgeAuditMetadata,
        ...overrides,
      },
    });

    expect(result.success).toBe(false);
  });

  it.each([
    [
      'grant event with deny decision',
      'MARKETPLACE_BADGE_GRANTED',
      'deny',
      {
        ...marketplaceBadgeAuditMetadata,
        action: 'grant',
      },
    ],
    [
      'grant event with revoke transition',
      'MARKETPLACE_BADGE_GRANTED',
      'allow',
      {
        ...marketplaceBadgeAuditMetadata,
        action: 'grant',
        fromStatus: 'active',
        toStatus: 'revoked',
      },
    ],
    [
      'grant event with revoke-shaped metadata',
      'MARKETPLACE_BADGE_GRANTED',
      'allow',
      {
        ...marketplaceBadgeAuditMetadata,
        action: 'revoke',
        fromStatus: 'active',
        toStatus: 'revoked',
      },
    ],
    [
      'revoke event with deny decision',
      'MARKETPLACE_BADGE_REVOKED',
      'deny',
      {
        ...marketplaceBadgeAuditMetadata,
        action: 'revoke',
        fromStatus: 'active',
        toStatus: 'revoked',
      },
    ],
    [
      'revoke event with wrong transition',
      'MARKETPLACE_BADGE_REVOKED',
      'allow',
      {
        ...marketplaceBadgeAuditMetadata,
        action: 'revoke',
        fromStatus: 'missing',
        toStatus: 'active',
      },
    ],
    [
      'revoke event with grant-shaped metadata',
      'MARKETPLACE_BADGE_REVOKED',
      'allow',
      {
        ...marketplaceBadgeAuditMetadata,
        action: 'grant',
        fromStatus: 'missing',
        toStatus: 'active',
      },
    ],
    [
      'access denied event with allow decision',
      'MARKETPLACE_BADGE_ACCESS_DENIED',
      'allow',
      {
        listingId: marketplaceBadgeAuditMetadata.listingId,
        providerId: marketplaceBadgeAuditMetadata.providerId,
        providerSlug: marketplaceBadgeAuditMetadata.providerSlug,
        mcpServerId: marketplaceBadgeAuditMetadata.mcpServerId,
        mcpServerSlug: marketplaceBadgeAuditMetadata.mcpServerSlug,
        badgeKey: marketplaceBadgeAuditMetadata.badgeKey,
        environment: marketplaceBadgeAuditMetadata.environment,
        action: 'access_denied',
        reasonCode: 'security_admin_required',
      },
    ],
    [
      'access denied event with status transition',
      'MARKETPLACE_BADGE_ACCESS_DENIED',
      'deny',
      {
        ...marketplaceBadgeAuditMetadata,
        action: 'access_denied',
        fromStatus: 'missing',
        toStatus: 'active',
        reasonCode: 'security_admin_required',
      },
    ],
    [
      'access denied event with grant transition',
      'MARKETPLACE_BADGE_ACCESS_DENIED',
      'deny',
      {
        ...marketplaceBadgeAuditMetadata,
        action: 'grant',
        fromStatus: 'missing',
        toStatus: 'active',
        reasonCode: 'security_admin_required',
      },
    ],
  ] as const)(
    'rejects marketplace badge audit metadata mismatch: %s',
    (_name, eventType, decision, metadata) => {
      const result = auditEventSchema.safeParse({
        eventType,
        actorUserId: '018f3a1a-0000-7000-9000-000000000001',
        targetType: 'marketplace_verification_badge',
        targetId: marketplaceBadgeAuditMetadata.listingId,
        requestId: 'req-123',
        environment: 'prod',
        decision,
        reason: 'badge_audit_mismatch',
        metadata,
      });

      expect(result.success).toBe(false);
    },
  );

  it('rejects sensitive developer audit metadata', () => {
    expect(() =>
      auditEventSchema.parse({
        eventType: 'developer.membership_created',
        actorUserId: '018f3a1a-0000-7000-9000-000000000001',
        targetType: 'provider_developer_membership',
        targetId: '018f3a1a-0000-7000-9000-000000000002',
        requestId: 'req-123',
        environment: 'local',
        decision: 'allow',
        reason: 'membership_created',
        metadata: {
          providerId: '018f3a1a-0000-7000-9000-000000000003',
          accessToken: 'raw-token',
        },
      }),
    ).toThrow(/accessToken.*sensitive/i);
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

  it('rejects URL-like audit target identifiers', () => {
    const result = auditEventSchema.safeParse({
      ...baseAuditEvent,
      eventType: 'mcp.auth_denied',
      targetType: 'mcp_resource',
      targetId: 'https://api.pineconnect.example/mcp',
      metadata: {
        source: 'header',
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/targetId.*URL/iu);
    }
  });

  it('rejects URL-like audit metadata values', () => {
    const result = auditEventSchema.safeParse({
      ...baseAuditEvent,
      eventType: 'oauth.authorization_code_issued',
      targetType: 'mcp_oauth_authorization',
      targetId: 'pc_client_test',
      decision: 'allow',
      reason: 'authorization_code_issued',
      metadata: {
        resource: 'https://api.pineconnect.example/mcp',
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/resource.*sensitive/iu);
    }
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
    'callbackState',
    'cookie',
    'apiKey',
    'endpointUrl',
    'authConfigRef',
    'providerResponseBody',
    'toolRequestPayload',
    'rawPrompt',
    'databaseUrl',
    'redisUrl',
    'kmsKeyMaterial',
    'basicAuthorization',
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
    ['provider token', 'provider_token=provider-token-secret'],
    ['refresh token', 'refresh_token=provider-refresh-token-secret'],
    ['auth code', 'authorization_code=oauth-code-secret'],
    ['callback state', 'state=opaque-callback-state'],
    ['cookie', 'Cookie: pine_connect_session=session-secret'],
    ['API key', 'api_key=provider-api-key-secret'],
    ['endpoint URL', 'https://provider.example/oauth/token'],
    ['auth config ref', 'provider-auth-config:swiggy'],
    ['provider response body', 'provider response body: {"access_token":"secret"}'],
    ['tool request payload', 'tool request payload: {"customer":"raw"}'],
    ['raw prompt', 'raw prompt: summarize this private user input'],
    ['database URL', 'postgres://pine:secret@db.internal:5432/pine_connect'],
    ['Redis URL', 'rediss://:secret@redis.internal:6379'],
    ['KMS material', 'kms key material: plaintext-data-key-secret'],
    ['bearer auth', 'Authorization: Bearer provider-token-secret'],
    ['basic auth', 'Authorization: Basic dXNlcjpwYXNz'],
    ['credentials', 'credentials=user:password'],
    [
      'JWT',
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyIn0.signature',
    ],
    ['client secret', 'client_secret=oauth-client-secret'],
    ['client assertion', 'client_assertion=signed-client-assertion'],
  ])('rejects audit metadata string values containing %s', (_name, unsafeValue) => {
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
        providerFailureSummary: unsafeValue,
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(
        /providerFailureSummary.*sensitive/u,
      );
      expect(result.error.issues[0]?.message).not.toContain(unsafeValue);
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
