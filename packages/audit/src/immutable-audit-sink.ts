import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';

import { auditEventSchema, type AuditEvent, type JsonValue } from './audit-schemas.js';

export interface ImmutableAuditReceipt {
  sinkId: string;
  sequence: number;
  previousHash: string | null;
  eventHash: string;
  algorithm: 'sha256';
}

export interface ImmutableAuditSink {
  append(event: AuditEvent): Promise<ImmutableAuditReceipt>;
}

export interface LocalImmutableAuditSinkOptions {
  sinkId: string;
}

export interface LocalImmutableAuditEntry {
  event: AuditEvent;
  receipt: ImmutableAuditReceipt;
}

const compareJsonObjectKeys = (left: string, right: string): number =>
  Buffer.compare(Buffer.from(left, 'utf8'), Buffer.from(right, 'utf8'));

const canonicalizeJsonValue = (value: JsonValue): JsonValue => {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJsonValue);
  }

  if (typeof value !== 'object' || value === null) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => compareJsonObjectKeys(left, right))
      .map(([key, nestedValue]) => [key, canonicalizeJsonValue(nestedValue)]),
  );
};

const canonicalizeAuditEvent = (event: AuditEvent): JsonValue =>
  canonicalizeJsonValue({
    actorUserId: event.actorUserId,
    decision: event.decision,
    environment: event.environment,
    eventType: event.eventType,
    metadata: event.metadata,
    reason: event.reason,
    requestId: event.requestId,
    targetId: event.targetId,
    targetType: event.targetType,
  });

export const canonicalJsonStringify = (value: JsonValue): string =>
  JSON.stringify(canonicalizeJsonValue(value));

const sha256Hex = (value: string): string => createHash('sha256').update(value).digest('hex');

export class LocalImmutableAuditSink implements ImmutableAuditSink {
  readonly #entries: LocalImmutableAuditEntry[] = [];
  readonly #sinkId: string;

  constructor(options: LocalImmutableAuditSinkOptions) {
    this.#sinkId = options.sinkId;
  }

  get entries(): readonly LocalImmutableAuditEntry[] {
    return this.#entries;
  }

  append(event: AuditEvent): Promise<ImmutableAuditReceipt> {
    return Promise.resolve().then(() => {
      const parsedEvent = auditEventSchema.parse(event);
      const previousHash = this.#entries.at(-1)?.receipt.eventHash ?? null;
      const sequence = this.#entries.length + 1;
      const eventHash = sha256Hex(
        canonicalJsonStringify({
          event: canonicalizeAuditEvent(parsedEvent),
          previousHash,
          sequence,
          sinkId: this.#sinkId,
        }),
      );
      const receipt: ImmutableAuditReceipt = {
        sinkId: this.#sinkId,
        sequence,
        previousHash,
        eventHash,
        algorithm: 'sha256',
      };

      this.#entries.push({ event: parsedEvent, receipt });

      return receipt;
    });
  }
}
