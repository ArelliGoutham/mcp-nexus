import { z } from 'zod';

/**
 * JSON-compatible value accepted in audit event metadata.
 */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

const sensitiveKeyPattern =
  /token|secret|password|cookie|authorization|auth[_-]?code|code|api[_-]?key|jwt|bearer|client[_-]?assertion|credentials?/iu;

/**
 * Validates JSON-compatible values accepted in audit event metadata.
 */
export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

const isJsonObject = (value: JsonValue): value is { readonly [key: string]: JsonValue } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isJsonArray = (value: JsonValue): value is readonly JsonValue[] => Array.isArray(value);

const nulCharacter = '\u0000';

const formatMetadataPath = (path: readonly string[], key: string): string =>
  [...path, key.includes(nulCharacter) ? '<invalid-key>' : key].join('.');

const addSensitiveMetadataKeyIssues = (
  value: JsonValue,
  context: z.RefinementCtx,
  path: readonly string[] = [],
): void => {
  if (isJsonArray(value)) {
    value.forEach((item, index) => {
      addSensitiveMetadataKeyIssues(item, context, [...path, `[${index}]`]);
    });
    return;
  }

  if (typeof value === 'string') {
    if (value.includes(nulCharacter)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['metadata', ...path],
        message: `Audit metadata value at ${path.join('.')} contains a NUL character.`,
      });
    }

    return;
  }

  if (!isJsonObject(value)) {
    return;
  }

  for (const [key, nestedValue] of Object.entries(value)) {
    const metadataPath = formatMetadataPath(path, key);

    if (key.includes(nulCharacter)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['metadata', ...path, key],
        message: `Audit metadata key ${metadataPath} contains a NUL character.`,
      });
    }

    if (sensitiveKeyPattern.test(key)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['metadata', ...path, key],
        message: `Audit metadata key ${metadataPath} is sensitive.`,
      });
    }

    addSensitiveMetadataKeyIssues(nestedValue, context, [...path, key]);
  }
};

/**
 * Allowed outcome classifications for Pine Connect audit events.
 */
export const auditDecisionSchema = z.enum(['allow', 'deny', 'error']);

/**
 * Validates masked Pine Connect audit events before they are written.
 */
export const auditEventSchema = z
  .object({
    eventType: z.string().regex(/^[a-z]+(?:\.[a-z_]+)+$/u),
    actorUserId: z.uuid().nullable(),
    targetType: z.string().min(1),
    targetId: z.string().min(1).nullable(),
    requestId: z.string().min(1).max(128),
    environment: z.enum(['local', 'dev', 'uat', 'prod']),
    decision: auditDecisionSchema,
    reason: z.string().min(1).max(256),
    metadata: z.record(z.string(), jsonValueSchema).default({}),
  })
  .superRefine((value, context) => {
    addSensitiveMetadataKeyIssues(value.metadata, context);
  });

/**
 * Outcome classification for a Pine Connect audit event.
 */
export type AuditDecision = z.infer<typeof auditDecisionSchema>;

/**
 * Masked audit event accepted by the audit writer port.
 */
export type AuditEvent = z.infer<typeof auditEventSchema>;
