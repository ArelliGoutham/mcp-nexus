import { createHash } from 'node:crypto';
import { z } from 'zod';
import { auditDecisionSchema } from './audit-schemas.js';

const environmentSchema = z.enum(['local', 'dev', 'uat', 'prod']);
const unsafeKeyPattern =
  /token|secret|password|cookie|authorization|auth[\s_-]?code|\bcode\b|api[\s_-]?key|jwt|bearer|client[\s_-]?assertion|credentials?|state|endpoint[\s_-]?url|provider[\s_-]?response|response[\s_-]?body/iu;
const unsafeIdentifierKeyPattern = /(^id$|ids$|id$)/iu;
const tokenLikeValuePattern =
  /(?:bearer\s+[a-z0-9._~+/=-]{16,}|gh[pousr]_[a-z0-9_]{16,}|sk_(?:live|test)_[a-z0-9_]{16,}|eyj[a-z0-9_-]{16,}\.[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}|[a-z0-9+/_=-]{32,})/iu;
const urlLikeValuePattern = /\bhttps?:\/\/[^\s"')]+/iu;
const rawUuidValuePattern =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/iu;
const requestLikeValuePattern = /\b(?:req|request)[._-]?[a-z0-9][a-z0-9._-]{2,}\b/iu;
const authConfigRefValuePattern = /provider-auth-config:|auth[_-]?config/iu;
const maskedActorIdPattern = /^user_[a-f0-9]{12}$/u;
const maskedEventIdPattern = /^event_[a-f0-9]{12}$/u;
const maskedTargetIdPattern = /^target_[a-f0-9]{12}$/u;
const maskedProviderIdPattern = /^provider_[a-f0-9]{12}$/u;
const utcIsoDateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/u;
const providerAnalyticsCountFields = [
  'toolCallCount',
  'allowedCount',
  'deniedCount',
  'errorCount',
  'confirmationRequiredCount',
  'reconnectRequiredCount',
  'listingViewCount',
  'connectStartCount',
  'validationPassCount',
  'validationFailCount',
] as const;
const providerAnalyticsLatencyBandFields = [
  'under250Ms',
  'under1000Ms',
  'under5000Ms',
  'over5000Ms',
  'unknown',
] as const;
const providerAnalyticsBucketCountFields = [
  'toolCallCount',
  'allowedCount',
  'deniedCount',
  'errorCount',
  'confirmationRequiredCount',
  'reconnectRequiredCount',
  'listingViewCount',
  'connectStartCount',
] as const;
const providerAnalyticsValidationHealthCountFields = ['passedCount', 'failedCount'] as const;

const clampLimit = (value: unknown): unknown => {
  if (value === undefined) {
    return undefined;
  }

  const limit = Number(value);
  return Number.isFinite(limit) && limit > 100 ? 100 : value;
};

const isStrictUtcIsoDateTime = (value: string): boolean => {
  if (!utcIsoDateTimePattern.test(value)) {
    return false;
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return false;
  }

  const normalizedValue = value.includes('.')
    ? parsedDate.toISOString()
    : parsedDate.toISOString().replace('.000Z', 'Z');
  return normalizedValue === value;
};

const isoDateStringSchema = z
  .union([
    z
      .string()
      .min(1)
      .refine(isStrictUtcIsoDateTime, {
        message: 'Expected a valid ISO UTC date-time string.',
      }),
    z.date(),
  ])
  .transform((value) => new Date(value).toISOString());

const safeProviderAnalyticsSlugSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/u)
  .refine(
    (value) =>
      !tokenLikeValuePattern.test(value) &&
      !urlLikeValuePattern.test(value) &&
      !rawUuidValuePattern.test(value) &&
      !requestLikeValuePattern.test(value),
    {
      message: 'Expected a safe provider slug.',
    },
  );

const safeProviderAnalyticsTextSchema = z
  .string()
  .min(1)
  .max(160)
  .refine(
    (value) =>
      !tokenLikeValuePattern.test(value) &&
      !urlLikeValuePattern.test(value) &&
      !rawUuidValuePattern.test(value) &&
      !requestLikeValuePattern.test(value) &&
      !authConfigRefValuePattern.test(value),
    {
      message: 'Expected safe display text.',
    },
  );

const safeProviderAnalyticsCategorySchema = z.enum([
  'permission_denied',
  'policy_denied',
  'confirmation_required',
  'reconnect_required',
  'rate_limited',
  'runtime_safety_blocked',
  'provider_unavailable',
  'not_found_or_disabled',
  'unknown',
]);

const providerAnalyticsCountSchema = z.number().int().nonnegative();

const suppressCount = (
  count: number,
  smallCountThreshold: number,
): { readonly count: number; readonly suppressed: boolean } => {
  if (smallCountThreshold > 0 && count > 0 && count < smallCountThreshold) {
    return { count: 0, suppressed: true };
  }

  return { count, suppressed: false };
};

const suppressCountObject = <
  T extends Record<string, unknown>,
  K extends readonly (keyof T & string)[],
>(
  value: T,
  fields: K,
  smallCountThreshold: number,
): T & { readonly suppressed: boolean } => {
  let suppressed = value.suppressed === true;
  const suppressedValue: Record<string, unknown> = { ...value };

  for (const field of fields) {
    const currentValue = value[field];
    if (typeof currentValue !== 'number') {
      continue;
    }

    const result = suppressCount(currentValue, smallCountThreshold);
    suppressedValue[field] = result.count;
    suppressed ||= result.suppressed;
  }

  suppressedValue.suppressed = suppressed;
  return suppressedValue as T & { readonly suppressed: boolean };
};

const maskStableIdentifier = (prefix: string, value: string): string =>
  `${prefix}_${createHash('sha256').update(value).digest('hex').slice(0, 12)}`;

const maskStringValue = (value: string): string =>
  tokenLikeValuePattern.test(value) ||
  urlLikeValuePattern.test(value) ||
  rawUuidValuePattern.test(value) ||
  authConfigRefValuePattern.test(value)
    ? '[redacted]'
    : value;

const maskMetadataValue = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map((item) => maskMetadataValue(item));
  }

  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue], index) => {
        if (unsafeKeyPattern.test(key) || unsafeIdentifierKeyPattern.test(key)) {
          return [`redacted_${index}`, '[redacted]'];
        }

        return [key, maskMetadataValue(nestedValue)];
      }),
    );
  }

  if (typeof value === 'string') {
    return maskStringValue(value);
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'boolean' || value === null) {
    return value;
  }

  return null;
};

/**
 * Recursively masks audit metadata for read-side DTOs.
 */
export const maskAuditMetadata = (value: unknown): Record<string, unknown> => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return maskMetadataValue(value) as Record<string, unknown>;
};

/**
 * Masks a raw actor UUID into a deterministic short read-side identifier.
 */
export const maskAuditActorId = (actorUserId: string | null): string | null => {
  if (actorUserId === null) {
    return null;
  }

  if (maskedActorIdPattern.test(actorUserId)) {
    return actorUserId;
  }

  return maskStableIdentifier('user', actorUserId);
};

/**
 * Masks a raw audit event UUID into a deterministic short read-side identifier.
 */
export const maskAuditEventId = (eventId: string): string => {
  if (maskedEventIdPattern.test(eventId)) {
    return eventId;
  }

  return maskStableIdentifier('event', eventId);
};

/**
 * Masks a raw audit target identifier into a deterministic short read-side identifier.
 */
export const maskAuditTargetId = (targetId: string | null): string | null => {
  if (targetId === null) {
    return null;
  }

  if (maskedTargetIdPattern.test(targetId)) {
    return targetId;
  }

  return maskStableIdentifier('target', targetId);
};

/**
 * Masks a raw provider identifier into a deterministic short operations identifier.
 */
export const maskAuditProviderId = (providerId: string): string => {
  if (maskedProviderIdPattern.test(providerId)) {
    return providerId;
  }

  return maskStableIdentifier('provider', providerId);
};

/**
 * Sanitizes free-text audit fields before rendering them in read-side admin views.
 */
export const sanitizeAuditText = (value: string): string => maskStringValue(value);

/**
 * Validates audit event read filters accepted by admin audit views.
 */
export const auditEventReadFilterSchema = z.object({
  eventType: z.string().regex(/^[a-z]+(?:\.[a-z_]+)+$/u).optional(),
  actorUserId: z.uuid().optional(),
  targetType: z.string().min(1).optional(),
  targetId: z.string().min(1).optional(),
  requestId: z.string().min(1).max(128).optional(),
  environment: environmentSchema.optional(),
  decision: auditDecisionSchema.optional(),
  createdAfter: isoDateStringSchema.optional(),
  createdBefore: isoDateStringSchema.optional(),
  limit: z.preprocess(clampLimit, z.coerce.number().int().min(1).max(100).default(50)),
});

/**
 * Validates and masks an audit event read DTO.
 */
export const maskedAuditEventSchema = z.object({
  id: z.string().min(1).transform(maskAuditEventId),
  eventType: z.string().regex(/^[a-z]+(?:\.[a-z_]+)+$/u),
  actorUserId: z
    .union([z.uuid(), z.string().regex(maskedActorIdPattern)])
    .nullable()
    .transform((value) => maskAuditActorId(value)),
  targetType: z.string().min(1),
  targetId: z.string().min(1).nullable().transform((value) => maskAuditTargetId(value)),
  requestId: z.string().min(1).max(128),
  environment: environmentSchema,
  decision: auditDecisionSchema,
  reason: z.string().min(1).max(256).transform(sanitizeAuditText),
  metadata: z.unknown().transform((value) => maskAuditMetadata(value)),
  createdAt: isoDateStringSchema,
});

/**
 * Validates a provider-level operational health summary for admin views.
 */
export const operationsProviderHealthSchema = z.object({
  providerId: z.string().min(1).transform(maskAuditProviderId),
  providerSlug: z.string().min(1),
  displayName: z.string().min(1),
  environment: environmentSchema,
  status: z.enum(['healthy', 'degraded', 'unavailable']),
  enabled: z.boolean(),
  mcpServerCount: z.number().int().nonnegative(),
  endpointCount: z.number().int().nonnegative(),
  toolCount: z.number().int().nonnegative(),
  recentDenyCount: z.number().int().nonnegative(),
  recentErrorCount: z.number().int().nonnegative(),
  lastSignal: z
    .object({
      eventType: z.string().regex(/^[a-z]+(?:\.[a-z_]+)+$/u),
      decision: auditDecisionSchema,
      reason: z.string().min(1).max(256).transform(sanitizeAuditText),
      createdAt: isoDateStringSchema,
    })
    .nullable(),
});

/**
 * Validates an operational summary for admin operations views.
 */
export const operationsSummarySchema = z.object({
  environment: environmentSchema,
  generatedAt: isoDateStringSchema,
  totals: z.object({
    providerCount: z.number().int().nonnegative(),
    mcpServerCount: z.number().int().nonnegative(),
    endpointCount: z.number().int().nonnegative(),
    toolCount: z.number().int().nonnegative(),
    healthyProviderCount: z.number().int().nonnegative(),
    degradedProviderCount: z.number().int().nonnegative(),
    unavailableProviderCount: z.number().int().nonnegative(),
  }),
  providers: z.array(operationsProviderHealthSchema),
});

export const providerAnalyticsWindowSchema = z.strictObject({
  from: isoDateStringSchema,
  to: isoDateStringSchema,
  bucket: z.enum(['hour', 'day']),
  retentionDays: z.number().int().min(1).max(366),
});

export const providerAnalyticsFreshnessSchema = z.strictObject({
  lastEventAt: isoDateStringSchema.nullable(),
  stalenessSeconds: z.number().int().nonnegative(),
});

export const providerAnalyticsPrivacySchema = z.strictObject({
  smallCountThreshold: z.number().int().min(0).max(20),
  suppressed: z.boolean(),
});

export const providerAnalyticsProviderSchema = z.strictObject({
  id: z
    .union([z.uuid(), z.string().regex(maskedProviderIdPattern)])
    .transform((value) => maskAuditProviderId(value)),
  slug: safeProviderAnalyticsSlugSchema,
  displayName: safeProviderAnalyticsTextSchema,
});

export const providerAnalyticsTotalsSchema = z.strictObject({
  toolCallCount: providerAnalyticsCountSchema,
  allowedCount: providerAnalyticsCountSchema,
  deniedCount: providerAnalyticsCountSchema,
  errorCount: providerAnalyticsCountSchema,
  confirmationRequiredCount: providerAnalyticsCountSchema,
  reconnectRequiredCount: providerAnalyticsCountSchema,
  listingViewCount: providerAnalyticsCountSchema,
  connectStartCount: providerAnalyticsCountSchema,
  validationPassCount: providerAnalyticsCountSchema,
  validationFailCount: providerAnalyticsCountSchema,
  suppressed: z.boolean().optional(),
});

export const providerAnalyticsLatencyBandsSchema = z.strictObject({
  under250Ms: providerAnalyticsCountSchema,
  under1000Ms: providerAnalyticsCountSchema,
  under5000Ms: providerAnalyticsCountSchema,
  over5000Ms: providerAnalyticsCountSchema,
  unknown: providerAnalyticsCountSchema,
  suppressed: z.boolean().optional(),
});

export const providerAnalyticsDenialReasonSchema = z.strictObject({
  category: safeProviderAnalyticsCategorySchema,
  count: providerAnalyticsCountSchema,
  suppressed: z.boolean(),
});

export const providerAnalyticsBucketSchema = z.strictObject({
  start: isoDateStringSchema,
  end: isoDateStringSchema,
  toolCallCount: providerAnalyticsCountSchema,
  allowedCount: providerAnalyticsCountSchema,
  deniedCount: providerAnalyticsCountSchema,
  errorCount: providerAnalyticsCountSchema,
  confirmationRequiredCount: providerAnalyticsCountSchema,
  reconnectRequiredCount: providerAnalyticsCountSchema,
  listingViewCount: providerAnalyticsCountSchema,
  connectStartCount: providerAnalyticsCountSchema,
  suppressed: z.boolean(),
});

export const providerAnalyticsValidationHealthSchema = z.strictObject({
  latestStatus: z.enum(['passed', 'failed', 'running', 'pending', 'not_run', 'unknown']),
  passedCount: providerAnalyticsCountSchema,
  failedCount: providerAnalyticsCountSchema,
  suppressed: z.boolean(),
  lastRunAt: isoDateStringSchema.nullable(),
});

const providerAnalyticsSummaryBaseSchema = z.strictObject({
  provider: providerAnalyticsProviderSchema,
  environment: environmentSchema,
  window: providerAnalyticsWindowSchema,
  generatedAt: isoDateStringSchema,
  freshness: providerAnalyticsFreshnessSchema,
  privacy: providerAnalyticsPrivacySchema,
  totals: providerAnalyticsTotalsSchema,
  latencyBands: providerAnalyticsLatencyBandsSchema,
  denialReasons: z.array(providerAnalyticsDenialReasonSchema).max(100),
  buckets: z.array(providerAnalyticsBucketSchema).max(744),
  validationHealth: providerAnalyticsValidationHealthSchema,
});

export const providerAnalyticsReportMetadataSchema = z.strictObject({
  kind: z.literal('provider_analytics_summary'),
  format: z.literal('json'),
  generatedBy: z.literal('provider_developer'),
  containsUserLevelData: z.literal(false),
  containsRawPayloads: z.literal(false),
  containsSecrets: z.literal(false),
});

const applyProviderAnalyticsSuppression = <
  T extends z.infer<typeof providerAnalyticsSummaryBaseSchema>,
>(
  value: T,
): T => {
  const smallCountThreshold = value.privacy.smallCountThreshold;
  const totals = suppressCountObject(value.totals, providerAnalyticsCountFields, smallCountThreshold);
  const latencyBands = suppressCountObject(
    value.latencyBands,
    providerAnalyticsLatencyBandFields,
    smallCountThreshold,
  );
  const denialReasons = value.denialReasons.map((reason) => {
    const result = suppressCount(reason.count, smallCountThreshold);
    return {
      ...reason,
      count: result.count,
      suppressed: reason.suppressed || result.suppressed,
    };
  });
  const buckets = value.buckets.map((bucket) =>
    suppressCountObject(bucket, providerAnalyticsBucketCountFields, smallCountThreshold),
  );
  const validationHealth = suppressCountObject(
    value.validationHealth,
    providerAnalyticsValidationHealthCountFields,
    smallCountThreshold,
  );
  const suppressed =
    value.privacy.suppressed ||
    totals.suppressed ||
    latencyBands.suppressed ||
    denialReasons.some((reason) => reason.suppressed) ||
    buckets.some((bucket) => bucket.suppressed) ||
    validationHealth.suppressed;

  return {
    ...value,
    privacy: {
      ...value.privacy,
      suppressed,
    },
    totals,
    latencyBands,
    denialReasons,
    buckets,
    validationHealth,
  };
};

export const providerAnalyticsSummarySchema = providerAnalyticsSummaryBaseSchema.transform(
  applyProviderAnalyticsSuppression,
);

export const providerAnalyticsReportSchema = providerAnalyticsSummaryBaseSchema
  .extend({
    report: providerAnalyticsReportMetadataSchema,
  })
  .transform((value) => ({
    ...applyProviderAnalyticsSuppression(value),
    report: value.report,
  }));

/**
 * Masked audit event read DTO.
 */
export type MaskedAuditEvent = z.infer<typeof maskedAuditEventSchema>;

/**
 * Parsed audit event read filters.
 */
export type AuditEventReadFilter = z.infer<typeof auditEventReadFilterSchema>;

/**
 * Masked audit event list read DTO.
 */
export type MaskedAuditEventList = {
  readonly events: readonly MaskedAuditEvent[];
  readonly limit: number;
};

/**
 * Provider health read DTO for admin operations views.
 */
export type OperationsProviderHealth = z.infer<typeof operationsProviderHealthSchema>;

/**
 * Operations summary read DTO.
 */
export type OperationsSummary = z.infer<typeof operationsSummarySchema>;

/**
 * Provider analytics provider identity DTO.
 */
export type ProviderAnalyticsProvider = z.infer<typeof providerAnalyticsProviderSchema>;

/**
 * Provider analytics aggregate window DTO.
 */
export type ProviderAnalyticsWindow = z.infer<typeof providerAnalyticsWindowSchema>;

/**
 * Provider analytics freshness DTO.
 */
export type ProviderAnalyticsFreshness = z.infer<typeof providerAnalyticsFreshnessSchema>;

/**
 * Provider analytics privacy metadata DTO.
 */
export type ProviderAnalyticsPrivacy = z.infer<typeof providerAnalyticsPrivacySchema>;

/**
 * Provider analytics top-level totals DTO.
 */
export type ProviderAnalyticsTotals = z.infer<typeof providerAnalyticsTotalsSchema>;

/**
 * Provider analytics latency-band DTO.
 */
export type ProviderAnalyticsLatencyBands = z.infer<typeof providerAnalyticsLatencyBandsSchema>;

/**
 * Provider analytics denial reason DTO.
 */
export type ProviderAnalyticsDenialReason = z.infer<typeof providerAnalyticsDenialReasonSchema>;

/**
 * Provider analytics bucket DTO.
 */
export type ProviderAnalyticsBucket = z.infer<typeof providerAnalyticsBucketSchema>;

/**
 * Provider analytics validation health DTO.
 */
export type ProviderAnalyticsValidationHealth = z.infer<
  typeof providerAnalyticsValidationHealthSchema
>;

/**
 * Provider analytics report metadata DTO.
 */
export type ProviderAnalyticsReportMetadata = z.infer<
  typeof providerAnalyticsReportMetadataSchema
>;

/**
 * Provider analytics summary response DTO.
 */
export type ProviderAnalyticsSummary = z.infer<typeof providerAnalyticsSummarySchema>;

/**
 * Provider analytics report response DTO.
 */
export type ProviderAnalyticsReport = z.infer<typeof providerAnalyticsReportSchema>;
