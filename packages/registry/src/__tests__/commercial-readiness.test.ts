import { describe, expect, it } from 'vitest';

import {
  commercialBillingReferenceSchema,
  commercialPlanKeys,
  commercialPlanKeySchema,
  commercialReportFormatSchema,
  commercialReportKindSchema,
  commercialSafeNotesSchema,
  commercialStatuses,
  commercialStatusSchema,
  commercialUsageReportArtifactSchema,
} from '../commercial-readiness.js';

describe('commercial readiness domain schemas', () => {
  it('contains exactly the code-owned commercial plan and status values', () => {
    expect(commercialPlanKeys).toEqual(['sandbox', 'pilot', 'growth', 'enterprise']);
    expect(commercialStatuses).toEqual([
      'not_configured',
      'evaluation',
      'active',
      'suspended',
      'retired',
    ]);
  });

  it('accepts only code-owned commercial plans, statuses, and report descriptors', () => {
    expect(commercialPlanKeySchema.parse('enterprise')).toBe('enterprise');
    expect(commercialStatusSchema.parse('active')).toBe('active');
    expect(commercialReportKindSchema.parse('provider_usage_summary')).toBe(
      'provider_usage_summary',
    );
    expect(commercialReportFormatSchema.parse('json')).toBe('json');

    expect(() => commercialPlanKeySchema.parse('custom_invoice_plan')).toThrow();
    expect(() => commercialStatusSchema.parse('trialing')).toThrow();
    expect(() => commercialReportKindSchema.parse('raw_usage_export')).toThrow();
    expect(() => commercialReportFormatSchema.parse('csv')).toThrow();
  });

  it('accepts opaque non-secret billing references', () => {
    expect(commercialBillingReferenceSchema.parse('billing_acct_pinecommerce_prod_001')).toBe(
      'billing_acct_pinecommerce_prod_001',
    );
    expect(commercialBillingReferenceSchema.parse('contact.ops-team.001')).toBe(
      'contact.ops-team.001',
    );
    expect(commercialBillingReferenceSchema.parse(null)).toBeNull();
  });

  it.each([
    ['URL', 'https://billing.example/accounts/acct_123'],
    ['email', 'finance@example.com'],
    ['phone number', '+1-415-555-0101'],
    ['card-like value', '4242424242424242'],
    ['card-like value with surrounding account digits', 'acct.4242-4242-4242-4242.2026'],
    ['bearer token', 'Bearer abcdef1234567890abcdef1234567890'],
    ['API key', 'FAKE_STRIPE_TEST_KEY_1234567890abcdef1234567890abcdef'],
    ['underscore secret ref', 'billing_secret_ref'],
    ['underscore API key ref', 'billing_api_key_ref'],
    ['underscore authorization code ref', 'billing_auth_code_ref'],
    ['underscore OAuth state ref', 'billing_oauth_state_ref'],
    ['underscore cookie ref', 'billing_cookie_ref'],
    ['UPI ID', 'finance@upi'],
    ['raw payment metadata', '{"card":"4242424242424242"}'],
  ] as const)('rejects unsafe billing reference %s', (_name, value) => {
    expect(() => commercialBillingReferenceSchema.parse(value)).toThrow();
  });

  it('accepts non-sensitive commercial safe notes', () => {
    expect(commercialSafeNotesSchema.parse('Aggregate reporting enabled for pilot billing.')).toBe(
      'Aggregate reporting enabled for pilot billing.',
    );
    expect(commercialSafeNotesSchema.parse(null)).toBeNull();
  });

  it.each([
    ['raw user UUID', 'Requested by 11111111-1111-4111-8111-111111111111'],
    ['raw userId label', 'userId=user_5574733a85d0'],
    ['raw user token', 'Bearer abcdef1234567890abcdef1234567890'],
    ['endpoint URL', 'Use https://provider.example/mcp'],
    ['payment credential', 'card 4242-4242-4242-4242'],
  ] as const)('rejects unsafe safe notes %s', (_name, value) => {
    expect(() => commercialSafeNotesSchema.parse(value)).toThrow();
  });

  it('accepts aggregate-only commercial usage report artifacts', () => {
    expect(
      commercialUsageReportArtifactSchema.parse({
        containsUserLevelData: false,
        containsRawPayloads: false,
        containsSecrets: false,
        containsPaymentCredentials: false,
        provider: {
          id: 'provider_123456abcdef',
          slug: 'pinecommerce',
          displayName: 'Pinecommerce',
        },
        environment: 'prod',
        generatedAt: '2026-05-17T00:00:00.000Z',
        window: {
          from: '2026-05-01T00:00:00.000Z',
          to: '2026-05-02T00:00:00.000Z',
          bucket: 'day',
          retentionDays: 90,
        },
        totals: {
          toolCallCount: 42,
          allowedCount: 40,
          deniedCount: 2,
        },
      }),
    ).toMatchObject({
      containsUserLevelData: false,
      containsRawPayloads: false,
      containsSecrets: false,
      containsPaymentCredentials: false,
      totals: {
        toolCallCount: 42,
      },
    });
  });

  it.each([
    ['user-level flag', { containsUserLevelData: true }],
    ['raw payload flag', { containsRawPayloads: true }],
    ['secret flag', { containsSecrets: true }],
    ['payment credential flag', { containsPaymentCredentials: true }],
    ['snake-case raw user key', { actor_user_id: 'user_123' }],
    ['camel-case raw user key', { actorUserId: 'user_123' }],
    ['endpoint URL key', { endpoint_url: 'https://provider.example/mcp' }],
    ['card-like arbitrary billing value', { billing: { reference: '4242424242424242' } }],
    [
      'unsafe provider display text',
      {
        provider: {
          id: 'provider_123456abcdef',
          slug: 'pinecommerce',
          displayName: 'provider token value',
        },
      },
    ],
    [
      'URL provider display text',
      {
        provider: {
          id: 'provider_123456abcdef',
          slug: 'pinecommerce',
          displayName: 'https://internal.example/mcp',
        },
      },
    ],
    [
      'email provider display text',
      {
        provider: {
          id: 'provider_123456abcdef',
          slug: 'pinecommerce',
          displayName: 'finance@example.com',
        },
      },
    ],
    [
      'card-like provider display text',
      {
        provider: {
          id: 'provider_123456abcdef',
          slug: 'pinecommerce',
          displayName: '4242424242424242',
        },
      },
    ],
    [
      'card-like provider display text with surrounding account digits',
      {
        provider: {
          id: 'provider_123456abcdef',
          slug: 'pinecommerce',
          displayName: 'acct.4242-4242-4242-4242.2026',
        },
      },
    ],
  ] as const)('rejects unsafe commercial usage report artifact %s', (_name, unsafePatch) => {
    const artifact = {
      containsUserLevelData: false,
      containsRawPayloads: false,
      containsSecrets: false,
      containsPaymentCredentials: false,
      totals: {
        toolCallCount: 1,
      },
      ...unsafePatch,
    };

    expect(() => commercialUsageReportArtifactSchema.parse(artifact)).toThrow();
  });
});
