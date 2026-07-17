import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';
import {
  canonicalJsonStringify,
  FileImmutableAuditSink,
  LocalImmutableAuditSink,
} from '../immutable-audit-sink.js';

const baseEvent = {
  eventType: 'admin.kill_switch_activated',
  actorUserId: '00000000-0000-4000-8000-000000000001',
  targetType: 'provider',
  targetId: 'provider_1',
  requestId: 'req_1',
  environment: 'local',
  decision: 'allow',
  reason: 'emergency_control_activated',
  metadata: { providerSlug: 'pinecommerce' },
} as const;

describe('LocalImmutableAuditSink', () => {
  it('appends audit events with deterministic hash chain receipts', async () => {
    const sink = new LocalImmutableAuditSink({ sinkId: 'local-test' });

    const first = await sink.append(baseEvent);
    const second = await sink.append({ ...baseEvent, requestId: 'req_2' });

    expect(first).toMatchObject({
      sinkId: 'local-test',
      sequence: 1,
      previousHash: null,
      algorithm: 'sha256',
    });
    expect(first.eventHash).toMatch(/^[a-f0-9]{64}$/u);
    expect(second.sequence).toBe(2);
    expect(second.previousHash).toBe(first.eventHash);
    expect(second.eventHash).not.toBe(first.eventHash);
  });

  it('rejects sensitive immutable audit metadata before append', async () => {
    const sink = new LocalImmutableAuditSink({ sinkId: 'local-test' });

    await expect(
      sink.append({
        ...baseEvent,
        metadata: { accessToken: 'secret' },
      }),
    ).rejects.toThrow(/sensitive/u);
  });

  it('rejects sensitive immutable audit metadata string values before append', async () => {
    const sink = new LocalImmutableAuditSink({ sinkId: 'local-test' });

    await expect(
      sink.append({
        ...baseEvent,
        metadata: {
          providerFailureSummary: 'Authorization: Bearer provider-token-secret',
        },
      }),
    ).rejects.toThrow(/providerFailureSummary.*sensitive/u);
  });

  it('canonicalizes object keys by UTF-8 byte order with a fixed digest', async () => {
    expect(canonicalJsonStringify({ z: 2, 'ä': 1, a: 3 })).toBe('{"a":3,"z":2,"ä":1}');

    const sink = new LocalImmutableAuditSink({ sinkId: 'local-test' });
    const receipt = await sink.append({
      ...baseEvent,
      metadata: { z: 2, 'ä': 1, a: 3 },
    });

    expect(receipt.eventHash).toBe(
      '65e62bcc5c875aee75078f73d7cbfc87a91c58f4ed312399e64469d8475b160a',
    );
  });
});

describe('FileImmutableAuditSink', () => {
  it('appends validated immutable audit records as JSON lines', async () => {
    const filePath = await createTempFilePath('immutable-audit.jsonl');
    const sink = new FileImmutableAuditSink({ sinkId: 'file-test', filePath });

    const first = await sink.append(baseEvent);
    const second = await sink.append({ ...baseEvent, requestId: 'req_2' });
    const records = await readJsonLines(filePath);

    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      event: baseEvent,
      receipt: {
        sinkId: 'file-test',
        sequence: 1,
        previousHash: null,
        algorithm: 'sha256',
      },
    });
    expect((records[0] as { readonly receipt?: { readonly eventHash?: string } }).receipt?.eventHash).toBe(
      first.eventHash,
    );
    expect(records[1]).toMatchObject({
      event: { ...baseEvent, requestId: 'req_2' },
      receipt: {
        sinkId: 'file-test',
        sequence: 2,
        previousHash: first.eventHash,
        eventHash: second.eventHash,
      },
    });
    expect(JSON.stringify(records)).not.toMatch(/accessToken|authorizationCode|secret/iu);
  });

  it('resumes the hash chain when appending to an existing JSONL file', async () => {
    const filePath = await createTempFilePath('resumed-immutable-audit.jsonl');
    const firstSink = new FileImmutableAuditSink({ sinkId: 'file-test', filePath });
    const first = await firstSink.append(baseEvent);

    const restartedSink = new FileImmutableAuditSink({ sinkId: 'file-test', filePath });
    const second = await restartedSink.append({ ...baseEvent, requestId: 'req_2' });
    const records = await readJsonLines(filePath);

    expect(records).toHaveLength(2);
    expect(second).toMatchObject({
      sinkId: 'file-test',
      sequence: 2,
      previousHash: first.eventHash,
    });
    expect(records[1]).toMatchObject({
      receipt: {
        sequence: 2,
        previousHash: first.eventHash,
        eventHash: second.eventHash,
      },
    });
  });

  it('creates immutable audit files without group or world permissions where supported', async () => {
    const filePath = await createTempFilePath('restricted-immutable-audit.jsonl');
    const sink = new FileImmutableAuditSink({ sinkId: 'file-test', filePath });

    await sink.append(baseEvent);

    expect((await stat(filePath)).mode & 0o077).toBe(0);
  });

  it('rejects sensitive immutable audit metadata before writing to a file', async () => {
    const filePath = await createTempFilePath('unsafe-immutable-audit.jsonl');
    const sink = new FileImmutableAuditSink({ sinkId: 'file-test', filePath });

    await expect(
      sink.append({
        ...baseEvent,
        metadata: { accessToken: 'secret' },
      }),
    ).rejects.toThrow(/sensitive/u);
    await expect(readFile(filePath, 'utf8')).rejects.toThrow(/ENOENT/u);
  });

  it('throws sanitized filesystem errors without raw event metadata', async () => {
    const directoryPath = await mkdtemp(join(tmpdir(), 'nexus-immutable-audit-directory-'));
    const sink = new FileImmutableAuditSink({ sinkId: 'file-test', filePath: directoryPath });

    let thrownError: unknown;
    try {
      await sink.append(baseEvent);
    } catch (error: unknown) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(Error);
    if (!(thrownError instanceof Error)) {
      throw new Error('Expected file immutable audit sink to reject with an Error.');
    }
    expect(thrownError.message).toMatch(/immutable audit file sink write failed/u);
    expect(thrownError.message).not.toContain('pinecommerce');
    expect(thrownError.message).not.toContain('provider_1');
    expect(thrownError.message).not.toContain('req_1');
  });
});

async function createTempFilePath(filename: string): Promise<string> {
  const directoryPath = await mkdtemp(join(tmpdir(), 'nexus-immutable-audit-'));

  return join(directoryPath, 'nested', filename);
}

async function readJsonLines(filePath: string): Promise<unknown[]> {
  const content = await readFile(filePath, 'utf8');

  return content
    .trimEnd()
    .split('\n')
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as unknown);
}
