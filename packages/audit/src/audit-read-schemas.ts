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
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/iu;
const authConfigRefValuePattern = /provider-auth-config:|auth[_-]?config/iu;
const maskedActorIdPattern = /^user_[a-f0-9]{12}$/u;
const maskedEventIdPattern = /^event_[a-f0-9]{12}$/u;
const maskedTargetIdPattern = /^target_[a-f0-9]{12}$/u;
const maskedProviderIdPattern = /^provider_[a-f0-9]{12}$/u;
const utcIsoDateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/u;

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
