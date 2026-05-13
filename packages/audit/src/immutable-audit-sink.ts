import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';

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

export interface FileImmutableAuditSinkOptions {
  sinkId: string;
  filePath: string;
}

export interface FileImmutableAuditRecord {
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

const canonicalizeImmutableReceipt = (receipt: ImmutableAuditReceipt): JsonValue =>
  canonicalizeJsonValue({
    algorithm: receipt.algorithm,
    eventHash: receipt.eventHash,
    previousHash: receipt.previousHash,
    sequence: receipt.sequence,
    sinkId: receipt.sinkId,
  });

export const canonicalJsonStringify = (value: JsonValue): string =>
  JSON.stringify(canonicalizeJsonValue(value));

const sha256Hex = (value: string): string => createHash('sha256').update(value).digest('hex');

const createImmutableAuditReceipt = (input: {
  sinkId: string;
  sequence: number;
  previousHash: string | null;
  event: AuditEvent;
}): ImmutableAuditReceipt => ({
  sinkId: input.sinkId,
  sequence: input.sequence,
  previousHash: input.previousHash,
  eventHash: sha256Hex(
    canonicalJsonStringify({
      event: canonicalizeAuditEvent(input.event),
      previousHash: input.previousHash,
      sequence: input.sequence,
      sinkId: input.sinkId,
    }),
  ),
  algorithm: 'sha256',
});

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
      const receipt = createImmutableAuditReceipt({
        sinkId: this.#sinkId,
        previousHash,
        sequence,
        event: parsedEvent,
      });

      this.#entries.push({ event: parsedEvent, receipt });

      return receipt;
    });
  }
}

export class FileImmutableAuditSink implements ImmutableAuditSink {
  readonly #filePath: string;
  readonly #sinkId: string;
  #lastReceipt: ImmutableAuditReceipt | null = null;
  #resumeAttempted = false;
  #writeQueue: Promise<void> = Promise.resolve();

  constructor(options: FileImmutableAuditSinkOptions) {
    this.#filePath = options.filePath;
    this.#sinkId = options.sinkId;
  }

  append(event: AuditEvent): Promise<ImmutableAuditReceipt> {
    return Promise.resolve().then(() => {
      const parsedEvent = auditEventSchema.parse(event);
      const appendOperation = this.#writeQueue.then(() => this.#appendParsedEvent(parsedEvent));
      this.#writeQueue = appendOperation.then(
        () => undefined,
        () => undefined,
      );

      return appendOperation;
    });
  }

  async #appendParsedEvent(parsedEvent: AuditEvent): Promise<ImmutableAuditReceipt> {
    await this.#resumeFromExistingFile();

    const previousHash = this.#lastReceipt?.eventHash ?? null;
    const sequence = (this.#lastReceipt?.sequence ?? 0) + 1;
    const receipt = createImmutableAuditReceipt({
      sinkId: this.#sinkId,
      previousHash,
      sequence,
      event: parsedEvent,
    });
    const record = canonicalJsonStringify({
      event: canonicalizeAuditEvent(parsedEvent),
      receipt: canonicalizeImmutableReceipt(receipt),
    });

    try {
      await mkdir(dirname(this.#filePath), { recursive: true });
      await appendFile(this.#filePath, `${record}\n`, {
        encoding: 'utf8',
        flag: 'a',
        mode: 0o600,
      });
    } catch (error: unknown) {
      throw new Error('immutable audit file sink write failed', { cause: error });
    }

    this.#lastReceipt = receipt;

    return receipt;
  }

  async #resumeFromExistingFile(): Promise<void> {
    if (this.#resumeAttempted) {
      return;
    }
    this.#resumeAttempted = true;

    let content: string;
    try {
      content = await readFile(this.#filePath, 'utf8');
    } catch (error: unknown) {
      if (isNodeError(error) && error.code === 'ENOENT') {
        return;
      }

      throw new Error('immutable audit file sink write failed', { cause: error });
    }

    const lines = content
      .trimEnd()
      .split('\n')
      .filter((line) => line.length > 0);

    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const receipt = parseImmutableAuditReceipt(lines[index]!);
      if (receipt !== null && receipt.sinkId === this.#sinkId) {
        this.#lastReceipt = receipt;
        return;
      }
    }
  }
}

function parseImmutableAuditReceipt(line: string): ImmutableAuditReceipt | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null || !('receipt' in parsed)) {
    return null;
  }

  const receipt = (parsed as { readonly receipt?: unknown }).receipt;
  if (typeof receipt !== 'object' || receipt === null) {
    return null;
  }

  const candidate = receipt as Partial<ImmutableAuditReceipt>;
  if (
    typeof candidate.sinkId !== 'string' ||
    typeof candidate.sequence !== 'number' ||
    !Number.isInteger(candidate.sequence) ||
    candidate.sequence < 1 ||
    (candidate.previousHash !== null && typeof candidate.previousHash !== 'string') ||
    typeof candidate.eventHash !== 'string' ||
    !/^[a-f0-9]{64}$/u.test(candidate.eventHash) ||
    candidate.algorithm !== 'sha256'
  ) {
    return null;
  }

  return {
    sinkId: candidate.sinkId,
    sequence: candidate.sequence,
    previousHash: candidate.previousHash,
    eventHash: candidate.eventHash,
    algorithm: candidate.algorithm,
  };
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error;
}
