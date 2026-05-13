import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

import { z } from 'zod';

import {
  auditEventSchema,
  auditEventTypeSchema,
  jsonValueSchema,
  type AuditEvent,
} from './audit-schemas.js';
import { addSensitiveMetadataIssues } from './sensitive-metadata.js';

export const securityAlertTypes = [
  'admin.kill_switch_activated',
  'provider.repeated_auth_failure',
  'provider.repeated_routing_failure',
  'provider.token_refresh_failed',
  'provider.token_revoke_failed',
  'runtime.repeated_denial',
  'mcp.high_risk_tool_call_spike',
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
    if (
      value.targetId !== undefined &&
      value.targetId !== null &&
      isUrlLikeIdentifier(value.targetId)
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetId'],
        message: 'Security alert targetId must not contain a URL.',
      });
    }

    addSensitiveMetadataIssues(value.metadata, context, {
      rootPath: 'metadata',
      label: 'Security alert metadata',
    });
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

export interface FileAlertSinkOptions {
  filePath: string;
}

export class FileAlertSink implements AlertSink {
  readonly #filePath: string;
  #writeQueue: Promise<void> = Promise.resolve();

  constructor(options: FileAlertSinkOptions) {
    this.#filePath = options.filePath;
  }

  publish(alert: SecurityAlert): Promise<void> {
    return Promise.resolve().then(() => {
      const parsedAlert = securityAlertSchema.parse(alert);
      const publishOperation = this.#writeQueue.then(() => this.#publishParsedAlert(parsedAlert));
      this.#writeQueue = publishOperation.then(
        () => undefined,
        () => undefined,
      );

      return publishOperation;
    });
  }

  async #publishParsedAlert(parsedAlert: SecurityAlert): Promise<void> {
    try {
      await mkdir(dirname(this.#filePath), { recursive: true });
      await appendFile(this.#filePath, `${JSON.stringify(parsedAlert)}\n`, {
        encoding: 'utf8',
        flag: 'a',
        mode: 0o600,
      });
    } catch {
      throw new Error('alert file sink write failed');
    }
  }
}

export interface SecurityAlertEvaluatorOptions {
  repeatedEventThreshold?: number;
  windowMs?: number;
  maxTrackedKeys?: number;
}

const directAlertTypes = {
  'admin.kill_switch_activated': 'critical',
  'provider.token_refresh_failed': 'high',
  'provider.token_revoke_failed': 'high',
} as const;

type DirectAlertEventType = keyof typeof directAlertTypes;

const isDirectAlertEventType = (eventType: AuditEvent['eventType']): eventType is DirectAlertEventType =>
  Object.hasOwn(directAlertTypes, eventType);

const providerAuthFailureEventTypes = new Set<AuditEvent['eventType']>([
  'mcp.auth_denied',
  'oauth.authorization_denied',
  'oauth.token_denied',
  'provider.token_refresh_failed',
  'provider.token_revoke_failed',
]);

const repeatedPermissionOrToolDenialEventTypes = new Set<AuditEvent['eventType']>([
  'runtime.tool_call_denied',
  'runtime.rate_limit_denied',
  'runtime.kill_switch_denied',
]);

const highRiskToolCallEventTypes = new Set<AuditEvent['eventType']>([
  'mcp.tool_call_completed',
  'mcp.tool_call_decision',
  'runtime.tool_decision',
]);

interface RepeatedAlertRule {
  readonly alertType: SecurityAlert['alertType'];
  readonly severity: SecurityAlert['severity'];
  readonly matches: (event: AuditEvent) => boolean;
}

const isProviderAuthFailureEvent = (event: AuditEvent): boolean =>
  providerAuthFailureEventTypes.has(event.eventType);

const isProviderRoutingFailureEvent = (event: AuditEvent): boolean =>
  event.eventType === 'mcp.tool_call_failed' &&
  (event.reason === 'provider_routing_failed' ||
    event.reason === 'provider_route_unavailable' ||
    event.metadata.failureClass === 'provider_routing' ||
    event.metadata.routingFailure === true);

const isRepeatedPermissionOrToolDenialEvent = (event: AuditEvent): boolean =>
  repeatedPermissionOrToolDenialEventTypes.has(event.eventType) ||
  (event.eventType === 'mcp.tool_call_decision' && event.decision === 'deny');

const isHighRiskToolCallEvent = (event: AuditEvent): boolean =>
  highRiskToolCallEventTypes.has(event.eventType) &&
  (event.metadata.riskClass === 'high' || event.metadata.riskClass === 'critical');

const isGenericToolCallFailureEvent = (event: AuditEvent): boolean =>
  event.eventType === 'mcp.tool_call_failed' && !isProviderRoutingFailureEvent(event);

const repeatedAlertRules: readonly RepeatedAlertRule[] = [
  {
    alertType: 'provider.repeated_auth_failure',
    severity: 'high',
    matches: isProviderAuthFailureEvent,
  },
  {
    alertType: 'provider.repeated_routing_failure',
    severity: 'high',
    matches: isProviderRoutingFailureEvent,
  },
  {
    alertType: 'runtime.repeated_denial',
    severity: 'high',
    matches: isRepeatedPermissionOrToolDenialEvent,
  },
  {
    alertType: 'mcp.high_risk_tool_call_spike',
    severity: 'high',
    matches: isHighRiskToolCallEvent,
  },
  {
    alertType: 'mcp.repeated_tool_call_failed',
    severity: 'high',
    matches: isGenericToolCallFailureEvent,
  },
];

export class SecurityAlertEvaluator {
  readonly #repeatedEventThreshold: number;
  readonly #repeatedEventWindowMs: number;
  readonly #maxTrackedRepeatedEventKeys: number;
  readonly #eventCounts = new Map<string, { occurrences: number; lastSeenAt: number }>();

  constructor(options: SecurityAlertEvaluatorOptions = {}) {
    this.#repeatedEventThreshold = options.repeatedEventThreshold ?? 3;
    this.#repeatedEventWindowMs = options.windowMs ?? 5 * 60 * 1000;
    this.#maxTrackedRepeatedEventKeys = options.maxTrackedKeys ?? 10_000;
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

    for (const rule of repeatedAlertRules) {
      if (!rule.matches(parsedEvent)) {
        continue;
      }

      const occurrences = this.#incrementRepeatedEventCount(parsedEvent, rule.alertType);

      if (occurrences === this.#repeatedEventThreshold) {
        alerts.push(
          this.#createAlert(parsedEvent, {
            alertType: rule.alertType,
            severity: rule.severity,
            occurrences,
          }),
        );
      }
    }

    return alerts;
  }

  #incrementRepeatedEventCount(event: AuditEvent, alertType: SecurityAlert['alertType']): number {
    const now = Date.now();
    this.#pruneExpiredRepeatedEventCounts(now);

    const eventCountKey = [
      alertType,
      event.eventType,
      event.actorUserId ?? 'system',
      event.targetType,
      event.targetId ?? 'none',
      event.environment,
      event.reason,
    ].join('|');
    const previous = this.#eventCounts.get(eventCountKey);
    const occurrences = (previous?.occurrences ?? 0) + 1;
    this.#eventCounts.delete(eventCountKey);
    this.#eventCounts.set(eventCountKey, { occurrences, lastSeenAt: now });
    this.#pruneExcessRepeatedEventCounts();

    return occurrences;
  }

  #pruneExpiredRepeatedEventCounts(now: number): void {
    const cutoff = now - this.#repeatedEventWindowMs;

    for (const [key, value] of this.#eventCounts.entries()) {
      if (value.lastSeenAt >= cutoff) {
        continue;
      }

      this.#eventCounts.delete(key);
    }
  }

  #pruneExcessRepeatedEventCounts(): void {
    while (this.#eventCounts.size > this.#maxTrackedRepeatedEventKeys) {
      const oldestKey = this.#eventCounts.keys().next().value;
      if (oldestKey === undefined) {
        return;
      }

      this.#eventCounts.delete(oldestKey);
    }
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

const isUrlLikeIdentifier = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};
