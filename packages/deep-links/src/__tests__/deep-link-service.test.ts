import { describe, expect, it } from 'vitest';
import {
  DeepLinkService,
  type ConsumeStoredDeepLinkInput,
  type DeepLinkRecord,
  type DeepLinkStore,
  type DeepLinkTargetResolver,
} from '../deep-link-service.js';

const userId = '11111111-1111-4111-8111-111111111111';
const otherUserId = '22222222-2222-4222-8222-222222222222';

class FakeDeepLinkStore implements DeepLinkStore {
  readonly records = new Map<string, DeepLinkRecord>();

  save(record: DeepLinkRecord): Promise<void> {
    this.records.set(record.tokenHash, record);
    return Promise.resolve();
  }

  consume(input: ConsumeStoredDeepLinkInput): Promise<DeepLinkRecord | null> {
    const record = this.records.get(input.tokenHash);

    if (
      record === undefined ||
      record.expiresAt.getTime() <= input.now.getTime() ||
      record.consumedAt !== null ||
      record.userId !== input.userId ||
      record.action !== input.action ||
      record.environment !== input.environment ||
      record.providerSlug !== input.providerSlug ||
      record.mcpServerSlug !== input.mcpServerSlug
    ) {
      return Promise.resolve(null);
    }

    const consumedRecord = {
      ...record,
      consumedAt: input.now,
    };
    this.records.set(input.tokenHash, consumedRecord);
    return Promise.resolve(consumedRecord);
  }
}

const availableResolver: DeepLinkTargetResolver = {
  resolveTarget() {
    return Promise.resolve({ status: 'available' });
  },
};

describe('DeepLinkService', () => {
  it('create returns opaque base64url token and stores only token hash', async () => {
    const store = new FakeDeepLinkStore();
    const service = new DeepLinkService({
      store,
      targetResolver: availableResolver,
      ttlSeconds: 600,
      now: () => new Date('2026-05-07T00:00:00.000Z'),
    });

    const result = await service.create({
      userId,
      action: 'connect_connector',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
    });

    expect(result.status).toBe('created');
    if (result.status !== 'created') {
      return;
    }

    expect(result.token).toMatch(/^[A-Za-z0-9_-]{32,512}$/u);
    expect(store.records.size).toBe(1);

    const record = [...store.records.values()][0];
    expect(record).toBeDefined();
    if (record === undefined) {
      throw new Error('Expected a stored deep-link record.');
    }

    expect(record).toMatchObject({
      userId,
      action: 'connect_connector',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
      consumedAt: null,
    });
    expect(record.tokenHash).toMatch(/^[a-f0-9]{64}$/u);
    expect(record.tokenHash).not.toBe(result.token);
    expect(JSON.stringify(record)).not.toContain(result.token);
  });

  it('create returns target_unavailable if resolver says target unavailable', async () => {
    const service = new DeepLinkService({
      store: new FakeDeepLinkStore(),
      targetResolver: {
        resolveTarget() {
          return Promise.resolve({ status: 'target_unavailable' });
        },
      },
      ttlSeconds: 600,
      now: () => new Date('2026-05-07T00:00:00.000Z'),
    });

    const result = await service.create({
      userId,
      action: 'connect_connector',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
    });

    expect(result).toEqual({ status: 'target_unavailable' });
  });

  it('consume succeeds once for matching user action environment provider and server', async () => {
    const store = new FakeDeepLinkStore();
    const service = new DeepLinkService({
      store,
      targetResolver: availableResolver,
      ttlSeconds: 600,
      now: () => new Date('2026-05-07T00:00:00.000Z'),
    });

    const created = await service.create({
      userId,
      action: 'manage_permissions',
      environment: 'dev',
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
    });
    expect(created.status).toBe('created');
    if (created.status !== 'created') {
      return;
    }

    const consumed = await service.consume({
      token: created.token,
      userId,
      action: 'manage_permissions',
      environment: 'dev',
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
    });
    const consumedAgain = await service.consume({
      token: created.token,
      userId,
      action: 'manage_permissions',
      environment: 'dev',
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
    });

    expect(consumed).toEqual({
      status: 'consumed',
      target: {
        action: 'manage_permissions',
        environment: 'dev',
        providerSlug: 'swiggy',
        mcpServerSlug: 'food',
      },
    });
    expect(consumedAgain).toEqual({ status: 'invalid_or_expired' });
  });

  it('expired link returns safe invalid_or_expired without token exposure', async () => {
    const store = new FakeDeepLinkStore();
    let currentTime = new Date('2026-05-07T00:00:00.000Z');
    const service = new DeepLinkService({
      store,
      targetResolver: availableResolver,
      ttlSeconds: 600,
      now: () => currentTime,
    });

    const created = await service.create({
      userId,
      action: 'connect_connector',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
    });
    expect(created.status).toBe('created');
    if (created.status !== 'created') {
      return;
    }

    currentTime = new Date('2026-05-07T00:10:01.000Z');

    const consumed = await service.consume({
      token: created.token,
      userId,
      action: 'connect_connector',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
    });

    expect(consumed).toEqual({ status: 'invalid_or_expired' });
    expect(JSON.stringify(consumed)).not.toContain(created.token);
  });

  it('wrong user returns safe invalid_or_expired without token exposure', async () => {
    const store = new FakeDeepLinkStore();
    const service = new DeepLinkService({
      store,
      targetResolver: availableResolver,
      ttlSeconds: 600,
      now: () => new Date('2026-05-07T00:00:00.000Z'),
    });

    const created = await service.create({
      userId,
      action: 'connect_connector',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
    });
    expect(created.status).toBe('created');
    if (created.status !== 'created') {
      return;
    }

    const consumed = await service.consume({
      token: created.token,
      userId: otherUserId,
      action: 'connect_connector',
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
    });

    expect(consumed).toEqual({ status: 'invalid_or_expired' });
    expect(JSON.stringify(consumed)).not.toContain(created.token);
  });
});
