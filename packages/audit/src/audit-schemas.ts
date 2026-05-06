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

const sensitiveKeyPattern = /token|secret|password|cookie|authorization|authCode|code|apiKey/iu;

const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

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
    for (const key of Object.keys(value.metadata)) {
      if (sensitiveKeyPattern.test(key)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['metadata', key],
          message: `Audit metadata key is sensitive: ${key}`,
        });
      }
    }
  });

/**
 * Outcome classification for a Pine Connect audit event.
 */
export type AuditDecision = z.infer<typeof auditDecisionSchema>;

/**
 * Masked audit event accepted by the audit writer port.
 */
export type AuditEvent = z.infer<typeof auditEventSchema>;
