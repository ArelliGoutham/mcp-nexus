import { z } from 'zod';
import { endpointEnvironments } from './registry-schemas.js';

/**
 * Stable commercial plan keys owned by Pine Connect code.
 */
export const commercialPlanKeys = ['sandbox', 'pilot', 'growth', 'enterprise'] as const;
Object.freeze(commercialPlanKeys);

/**
 * Stable provider commercial status values owned by Pine Connect code.
 */
export const commercialStatuses = [
  'not_configured',
  'evaluation',
  'active',
  'suspended',
  'retired',
] as const;
Object.freeze(commercialStatuses);

/**
 * Stable usage report kinds supported by commercial reporting.
 */
export const commercialReportKinds = ['provider_usage_summary'] as const;
Object.freeze(commercialReportKinds);

/**
 * Stable usage report artifact formats supported by commercial reporting.
 */
export const commercialReportFormats = ['json'] as const;
Object.freeze(commercialReportFormats);

const commercialTokenLikeValuePattern =
  /(?:bearer\s+[a-z0-9._~+/=-]{16,}|gh[pousr]_[a-z0-9_]{16,}|sk_(?:live|test)_[a-z0-9_]{16,}|eyj[a-z0-9_-]{16,}\.[a-z0-9_-]{8,}\.[a-z0-9_-]{8,})/iu;
const commercialUrlLikeValuePattern = /\b(?:https?:\/\/|www\.)[^\s]+/iu;
const commercialEmailLikeValuePattern =
  /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/iu;
const commercialUpiLikeValuePattern = /\b[a-z0-9._-]{2,}@[a-z][a-z0-9._-]{1,}\b/iu;
const commercialSecretLikeValuePattern =
  /(?:^|[._:-])(?:token|secret|password|passwd|credential|credentials|authorization|authorization_code|auth|auth_code|oauth|oauth_state|cookie|session|api_key|client_secret|payment_credential)(?:$|[._:-])/iu;
const commercialPaymentPayloadLikeValuePattern =
  /[{}[\]"']|(?:\b(?:card|cvv|cvc|expiry|upi|iban|routing|account_number)\b\s*[:=])/iu;
const commercialPhoneLikeValuePattern =
  /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})/u;
const commercialRawUuidLikeValuePattern =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/iu;
const commercialRawUserIdentifierLikeValuePattern =
  /(?:^|[^a-z0-9_])(?:actor[ _-]?user[ _-]?id|user[ _-]?id|customer[ _-]?id|user_[a-z0-9_-]+)(?:$|[^a-z0-9_])/iu;
const commercialUnsafeReportTextPattern =
  /(?:token|secret|password|passwd|cookie|session|authorization|bearer|api[_ -]?key|client[_ -]?secret|payment[_ -]?credential|card|cvv|cvc|upi|iban|endpointUrl|endpoint_url|rawPayload|raw_payload|actorUserId|actor_user_id|userId|user_id|providerResponse|provider_response|toolArguments|tool_arguments)/iu;

const containsCardLikeDigits = (value: string): boolean => {
  const digitRuns = value.match(/\d(?:[\s._:-]*\d){12,18}/gu) ?? [];
  return digitRuns.some((run) => {
    const digits = run.replace(/\D/gu, '');
    return digits.length >= 13 && digits.length <= 19;
  });
};

const isSafeCommercialBillingReference = (value: string): boolean =>
  !commercialTokenLikeValuePattern.test(value) &&
  !commercialUrlLikeValuePattern.test(value) &&
  !commercialEmailLikeValuePattern.test(value) &&
  !commercialUpiLikeValuePattern.test(value) &&
  !commercialSecretLikeValuePattern.test(value) &&
  !commercialPaymentPayloadLikeValuePattern.test(value) &&
  !commercialPhoneLikeValuePattern.test(value) &&
  !containsCardLikeDigits(value);

const isSafeCommercialReportDisplayText = (value: string): boolean =>
  !commercialTokenLikeValuePattern.test(value) &&
  !commercialUrlLikeValuePattern.test(value) &&
  !commercialEmailLikeValuePattern.test(value) &&
  !commercialUpiLikeValuePattern.test(value) &&
  !commercialSecretLikeValuePattern.test(value) &&
  !commercialPaymentPayloadLikeValuePattern.test(value) &&
  !commercialPhoneLikeValuePattern.test(value) &&
  !commercialUnsafeReportTextPattern.test(value) &&
  !containsCardLikeDigits(value);

const isSafeCommercialSafeNotes = (value: string): boolean =>
  !commercialTokenLikeValuePattern.test(value) &&
  !commercialUrlLikeValuePattern.test(value) &&
  !commercialEmailLikeValuePattern.test(value) &&
  !commercialUpiLikeValuePattern.test(value) &&
  !commercialSecretLikeValuePattern.test(value) &&
  !commercialPaymentPayloadLikeValuePattern.test(value) &&
  !commercialPhoneLikeValuePattern.test(value) &&
  !commercialRawUuidLikeValuePattern.test(value) &&
  !commercialRawUserIdentifierLikeValuePattern.test(value) &&
  !commercialUnsafeReportTextPattern.test(value) &&
  !containsCardLikeDigits(value);

/**
 * Commercial plan key validator.
 */
export const commercialPlanKeySchema = z.enum(commercialPlanKeys);

/**
 * Provider commercial status validator.
 */
export const commercialStatusSchema = z.enum(commercialStatuses);

/**
 * Commercial usage report kind validator.
 */
export const commercialReportKindSchema = z.enum(commercialReportKinds);

/**
 * Commercial usage report format validator.
 */
export const commercialReportFormatSchema = z.enum(commercialReportFormats);

/**
 * Opaque non-secret billing reference validator.
 */
export const commercialBillingReferenceSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-z0-9]+(?:[._:-][a-z0-9]+)*$/u)
  .refine(isSafeCommercialBillingReference, {
    message: 'Commercial billing references must be opaque non-secret references.',
  })
  .nullable();

/**
 * Commercial profile safe notes validator.
 *
 * Notes may contain non-sensitive business context only. Raw user identifiers,
 * secrets, URLs, payment values, provider payload references, and card-like
 * digit runs are rejected before they can reach persistence or API responses.
 */
export const commercialSafeNotesSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine(isSafeCommercialSafeNotes, {
    message: 'Commercial safe notes must not contain user IDs, secrets, URLs, or payment data.',
  })
  .nullable();

const isoDateTimeStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u);
const nonNegativeIntegerSchema = z.number().int().nonnegative();
const safeProviderSlugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/u);
const safeDisplayNameSchema = z
  .string()
  .min(1)
  .max(160)
  .refine(isSafeCommercialReportDisplayText, {
    message: 'Unsafe commercial report display text.',
  });
const usageReportCountSchema = z.strictObject({
  toolCallCount: nonNegativeIntegerSchema,
  allowedCount: nonNegativeIntegerSchema.optional(),
  deniedCount: nonNegativeIntegerSchema.optional(),
  errorCount: nonNegativeIntegerSchema.optional(),
  confirmationRequiredCount: nonNegativeIntegerSchema.optional(),
  reconnectRequiredCount: nonNegativeIntegerSchema.optional(),
  listingViewCount: nonNegativeIntegerSchema.optional(),
  connectStartCount: nonNegativeIntegerSchema.optional(),
  validationPassCount: nonNegativeIntegerSchema.optional(),
  validationFailCount: nonNegativeIntegerSchema.optional(),
});

/**
 * Strict allowlist for persisted commercial report artifacts.
 *
 * Artifacts are aggregate-only and must not contain payment credentials, raw
 * payloads, raw user identifiers, endpoint URLs, or provider responses.
 */
export const commercialUsageReportArtifactSchema = z.strictObject({
    containsUserLevelData: z.literal(false),
    containsRawPayloads: z.literal(false),
    containsSecrets: z.literal(false),
    containsPaymentCredentials: z.literal(false),
    provider: z
      .strictObject({
        id: z.string().regex(/^provider_[a-f0-9]{12}$/u),
        slug: safeProviderSlugSchema,
        displayName: safeDisplayNameSchema,
      })
      .optional(),
    environment: z.enum(endpointEnvironments).optional(),
    generatedAt: isoDateTimeStringSchema.optional(),
    window: z
      .strictObject({
        from: isoDateTimeStringSchema,
        to: isoDateTimeStringSchema,
        bucket: z.enum(['hour', 'day']),
        retentionDays: nonNegativeIntegerSchema,
      })
      .optional(),
    privacy: z
      .strictObject({
        smallCountThreshold: nonNegativeIntegerSchema,
        suppressed: z.boolean(),
      })
      .optional(),
    freshness: z
      .strictObject({
        lastEventAt: isoDateTimeStringSchema.nullable(),
        stalenessSeconds: nonNegativeIntegerSchema,
      })
      .optional(),
    totals: usageReportCountSchema,
    latencyBands: z
      .strictObject({
        under250Ms: nonNegativeIntegerSchema,
        under1000Ms: nonNegativeIntegerSchema,
        under5000Ms: nonNegativeIntegerSchema,
        over5000Ms: nonNegativeIntegerSchema,
        unknown: nonNegativeIntegerSchema,
      })
      .optional(),
    denialReasons: z
      .array(
        z.strictObject({
          category: z.enum([
            'confirmation_required',
            'permission_denied',
            'policy_denied',
            'provider_unavailable',
            'rate_limited',
            'reconnect_required',
            'runtime_safety_blocked',
            'not_found_or_disabled',
            'unknown',
          ]),
          count: nonNegativeIntegerSchema,
          suppressed: z.boolean(),
        }),
      )
      .max(20)
      .optional(),
    buckets: z
      .array(
        z.strictObject({
          start: isoDateTimeStringSchema,
          end: isoDateTimeStringSchema,
          suppressed: z.boolean().optional(),
          toolCallCount: nonNegativeIntegerSchema,
          allowedCount: nonNegativeIntegerSchema.optional(),
          deniedCount: nonNegativeIntegerSchema.optional(),
          errorCount: nonNegativeIntegerSchema.optional(),
          confirmationRequiredCount: nonNegativeIntegerSchema.optional(),
          reconnectRequiredCount: nonNegativeIntegerSchema.optional(),
          listingViewCount: nonNegativeIntegerSchema.optional(),
          connectStartCount: nonNegativeIntegerSchema.optional(),
        }),
      )
      .max(100)
      .optional(),
    validationHealth: z
      .strictObject({
        latestStatus: z.enum(['passed', 'failed', 'blocked', 'queued', 'running']).nullable(),
        passedCount: nonNegativeIntegerSchema,
        failedCount: nonNegativeIntegerSchema,
        suppressed: z.boolean(),
        lastRunAt: isoDateTimeStringSchema.nullable(),
      })
      .optional(),
});

/**
 * Stable commercial plan key.
 */
export type CommercialPlanKey = (typeof commercialPlanKeys)[number];

/**
 * Stable provider commercial status.
 */
export type CommercialStatus = (typeof commercialStatuses)[number];

/**
 * Stable commercial usage report kind.
 */
export type CommercialReportKind = (typeof commercialReportKinds)[number];

/**
 * Stable commercial usage report format.
 */
export type CommercialReportFormat = (typeof commercialReportFormats)[number];

/**
 * Safe aggregate commercial usage report artifact.
 */
export type CommercialUsageReportArtifact = z.infer<
  typeof commercialUsageReportArtifactSchema
>;
