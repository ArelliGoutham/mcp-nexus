import { describe, expect, it } from 'vitest';
import { canonicalJsonStringify, LocalImmutableAuditSink } from '../immutable-audit-sink.js';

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
