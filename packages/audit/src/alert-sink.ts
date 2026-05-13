import { z } from 'zod';

import {
  auditEventSchema,
  auditEventTypeSchema,
  jsonValueSchema,
  type AuditEvent,
  type JsonValue,
} from './audit-schemas.js';

const sensitiveAlertMetadataKeyPattern =
  /token|secret|password|cookie|authorization|auth[_-]?code|api[_-]?key|jwt|bearer|client[_-]?assertion|credentials?/iu;

const exactSensitiveAlertMetadataKeys = new Set([
  'accesstoken',
  'authconfigref',
  'authorizationcode',
  'cookie',
  'endpointurl',
  'rawproviderresponse',
  'refreshtoken',
  'toolrequestpayload',
]);

const normalizeMetadataKey = (key: string): string => key.replace(/[_-]/gu, '').toLowerCase();

const isSensitiveAlertMetadataKey = (key: string): boolean =>
  exactSensitiveAlertMetadataKeys.has(normalizeMetadataKey(key)) ||
  sensitiveAlertMetadataKeyPattern.test(key);

const isJsonObject = (value: JsonValue): value is { readonly [key: string]: JsonValue } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isJsonArray = (value: JsonValue): value is readonly JsonValue[] => Array.isArray(value);

const addSensitiveAlertMetadataKeyIssues = (
  value: JsonValue,
  context: z.RefinementCtx,
  path: readonly string[] = [],
): void => {
  if (isJsonArray(value)) {
    value.forEach((item, index) => {
      addSensitiveAlertMetadataKeyIssues(item, context, [...path, `[${index}]`]);
    });
    return;
  }

  if (!isJsonObject(value)) {
    return;
  }

  for (const [key, nestedValue] of Object.entries(value)) {
    if (isSensitiveAlertMetadataKey(key)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['metadata', ...path, key],
        message: `Security alert metadata key ${[...path, key].join('.')} is sensitive.`,
      });
    }

    addSensitiveAlertMetadataKeyIssues(nestedValue, context, [...path, key]);
  }
};

export const securityAlertTypes = [
  'admin.kill_switch_activated',
  'provider.token_refresh_failed',
  'provider.token_revoke_failed',
  'runtime.repeated_denial',
  'mcp.repeated_tool_call_failed',
  'audit.immutable_write_failed',
] as const;

export const securityAlertTypeSchema = z.enum(securityAlertTypes);

export const securityAlertSeveritySchema = z.enum(['info', 'warning', 'high', 'critical']);

export const securityAlertSchema = z
  .object({
    alertType: securityAlertTypeSchema,
    severity: securityAlertSeveritySchema,
    eventType: auditEventTypeSchema,
    actorUserId: z.uuid().nullable().optional(),
    targetType: z.string().min(1).optional(),
    targetId: z.string().min(1).nullable().optional(),
    requestId: z.string().min(1).max(128),
    environment: z.enum(['local', 'dev', 'uat', 'prod']),
    reason: z.string().min(1).max(256),
    occurrences: z.number().int().min(1).default(1),
    metadata: z.record(z.string(), jsonValueSchema).default({}),
  })
  .superRefine((value, context) => {
    addSensitiveAlertMetadataKeyIssues(value.metadata, context);
  });

export type SecurityAlert = z.infer<typeof securityAlertSchema>;

export interface AlertSink {
  publish(alert: SecurityAlert): Promise<void>;
}

export class LocalAlertSink implements AlertSink {
  readonly #alerts: SecurityAlert[] = [];

  get alerts(): readonly SecurityAlert[] {
    return this.#alerts;
  }

  publish(alert: SecurityAlert): Promise<void> {
    return Promise.resolve().then(() => {
      this.#alerts.push(securityAlertSchema.parse(alert));
    });
  }
}

export interface SecurityAlertEvaluatorOptions {
  repeatedEventThreshold?: number;
}

const directAlertTypes = {
  'admin.kill_switch_activated': 'critical',
  'provider.token_refresh_failed': 'high',
  'provider.token_revoke_failed': 'high',
} as const;

type DirectAlertEventType = keyof typeof directAlertTypes;

const isDirectAlertEventType = (eventType: AuditEvent['eventType']): eventType is DirectAlertEventType =>
  Object.hasOwn(directAlertTypes, eventType);

const repeatedEventTypes = new Set<AuditEvent['eventType']>([
  'runtime.tool_call_denied',
  'runtime.rate_limit_denied',
  'mcp.tool_call_failed',
]);

export class SecurityAlertEvaluator {
  readonly #repeatedEventThreshold: number;
  readonly #eventCounts = new Map<string, number>();

  constructor(options: SecurityAlertEvaluatorOptions = {}) {
    this.#repeatedEventThreshold = options.repeatedEventThreshold ?? 3;
  }

  evaluate(event: AuditEvent): SecurityAlert[] {
    const parsedEvent = auditEventSchema.parse(event);
    const alerts: SecurityAlert[] = [];

    if (isDirectAlertEventType(parsedEvent.eventType)) {
      alerts.push(
        this.#createAlert(parsedEvent, {
          alertType: parsedEvent.eventType,
          severity: directAlertTypes[parsedEvent.eventType],
          occurrences: 1,
        }),
      );
    }

    if (!repeatedEventTypes.has(parsedEvent.eventType)) {
      return alerts;
    }

    const eventCountKey = [
      parsedEvent.eventType,
      parsedEvent.actorUserId ?? 'system',
      parsedEvent.targetType,
      parsedEvent.targetId ?? 'none',
      parsedEvent.environment,
      parsedEvent.reason,
    ].join('|');
    const occurrences = (this.#eventCounts.get(eventCountKey) ?? 0) + 1;
    this.#eventCounts.set(eventCountKey, occurrences);

    if (occurrences === this.#repeatedEventThreshold) {
      alerts.push(
        this.#createAlert(parsedEvent, {
          alertType:
            parsedEvent.eventType === 'mcp.tool_call_failed'
              ? 'mcp.repeated_tool_call_failed'
              : 'runtime.repeated_denial',
          severity: 'high',
          occurrences,
        }),
      );
    }

    return alerts;
  }

  #createAlert(
    event: AuditEvent,
    details: Pick<SecurityAlert, 'alertType' | 'severity' | 'occurrences'>,
  ): SecurityAlert {
    return securityAlertSchema.parse({
      ...details,
      eventType: event.eventType,
      actorUserId: event.actorUserId,
      targetType: event.targetType,
      targetId: event.targetId,
      requestId: event.requestId,
      environment: event.environment,
      reason: event.reason,
      metadata: event.metadata,
    });
  }
}
