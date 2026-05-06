import type { DeepLinkRecord } from '@pine-connect/deep-links';
import { describe, expect, it, vi } from 'vitest';
import {
  RedisDeepLinkStore,
  type RedisCommandClient,
} from '../deep-links/redis-deep-link-store.js';

const record: DeepLinkRecord = {
  tokenHash: 'abc123hash',
  userId: '11111111-1111-4111-8111-111111111111',
  action: 'connect_connector',
  environment: 'local',
  providerSlug: 'swiggy',
  mcpServerSlug: 'instamart',
  createdAt: new Date('2026-05-07T00:00:00.000Z'),
  expiresAt: new Date('2026-05-07T00:10:00.000Z'),
  consumedAt: null,
};

function createRedis(result: string | null = null): RedisCommandClient {
  return {
    set: vi.fn(() => Promise.resolve('OK' as const)),
    eval: vi.fn(() => Promise.resolve(result)),
  };
}

describe('RedisDeepLinkStore', () => {
  it('saves deep links under token hash keys with TTL and without raw tokens', async () => {
    const redis = createRedis();
    const store = new RedisDeepLinkStore(redis);

    await store.save(record, 600);

    expect(redis.set).toHaveBeenCalledWith(
      'pine-connect:deep-link:abc123hash',
      expect.stringContaining('"providerSlug":"swiggy"'),
      'EX',
      600,
      'NX',
    );
    expect(JSON.stringify((redis.set as ReturnType<typeof vi.fn>).mock.calls)).not.toContain(
      'raw-token',
    );
  });

  it('atomically consumes only a matching unexpired record', async () => {
    const redis = createRedis(
      JSON.stringify({
        ...record,
        createdAt: record.createdAt.toISOString(),
        expiresAt: record.expiresAt.toISOString(),
        consumedAt: '2026-05-07T00:01:00.000Z',
      }),
    );
    const store = new RedisDeepLinkStore(redis);

    const consumed = await store.consume({
      tokenHash: record.tokenHash,
      userId: record.userId,
      action: record.action,
      environment: record.environment,
      providerSlug: record.providerSlug,
      mcpServerSlug: record.mcpServerSlug,
      now: new Date('2026-05-07T00:01:00.000Z'),
    });

    expect(consumed).toMatchObject({
      tokenHash: record.tokenHash,
      providerSlug: 'swiggy',
      consumedAt: new Date('2026-05-07T00:01:00.000Z'),
    });
    expect(redis.eval).toHaveBeenCalledOnce();
  });

  it('returns null for missing or non-matching records', async () => {
    const store = new RedisDeepLinkStore(createRedis(null));

    await expect(
      store.consume({
        tokenHash: record.tokenHash,
        userId: record.userId,
        action: record.action,
        environment: record.environment,
        providerSlug: record.providerSlug,
        mcpServerSlug: record.mcpServerSlug,
        now: new Date('2026-05-07T00:01:00.000Z'),
      }),
    ).resolves.toBeNull();
  });
});
