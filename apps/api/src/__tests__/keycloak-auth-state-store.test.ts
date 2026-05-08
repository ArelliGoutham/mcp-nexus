import { describe, expect, it, vi } from 'vitest';
import {
  hashKeycloakAuthState,
  InMemoryKeycloakAuthStateStore,
  RedisKeycloakAuthStateStore,
  type KeycloakAuthStateRecord,
  type RedisKeycloakAuthStateCommandClient,
} from '../auth/keycloak-auth-state-store.js';

const record: KeycloakAuthStateRecord = {
  stateHash: hashKeycloakAuthState('raw-state-value'),
  mode: 'login',
  environment: 'local',
  redirectUri: 'http://localhost:4000/auth/keycloak/callback',
  returnTo: 'http://localhost:3000/connectors',
  aiClient: {
    clientName: 'ChatGPT',
    clientType: 'chatgpt',
    externalClientId: null,
    redirectUri: 'https://chat.openai.com/aip/plugin',
    requestedScopes: ['mcp:tools.read'],
  },
  createdAt: new Date('2026-05-08T00:00:00.000Z'),
  expiresAt: new Date('2026-05-08T00:10:00.000Z'),
  consumedAt: null,
};

function createRedis(result: string | null = null): RedisKeycloakAuthStateCommandClient {
  return {
    set: vi.fn(() => Promise.resolve('OK' as const)),
    eval: vi.fn(() => Promise.resolve(result)),
  };
}

class FakeRedisKeycloakAuthStateCommandClient implements RedisKeycloakAuthStateCommandClient {
  readonly setCalls: Array<
    readonly [key: string, value: string, mode: 'EX' | 'KEEPTTL', secondsOrCondition: number | 'KEEPTTL', condition?: 'NX']
  > = [];
  readonly evalCalls: Array<readonly [script: string, keys: number, key: string, expected: string]> =
    [];
  readonly values = new Map<string, string>();
  readonly ttlMarkers = new Map<string, number>();

  set(
    key: string,
    value: string,
    mode: 'EX',
    seconds: number,
    condition: 'NX',
  ): Promise<'OK' | null> {
    this.setCalls.push([key, value, mode, seconds, condition]);
    if (condition === 'NX' && this.values.has(key)) {
      return Promise.resolve(null);
    }

    this.values.set(key, value);
    this.ttlMarkers.set(key, seconds);
    return Promise.resolve('OK');
  }

  eval(script: string, keys: number, key: string, expected: string): Promise<unknown> {
    this.evalCalls.push([script, keys, key, expected]);
    const raw = this.values.get(key);
    if (raw === undefined) {
      return Promise.resolve(null);
    }

    const parsed = JSON.parse(raw) as {
      consumedAt: string | null;
      environment: string;
      expiresAt: string;
    };
    const expectedParsed = JSON.parse(expected) as {
      environment: string;
      now: string;
    };

    if (
      parsed.consumedAt !== null ||
      parsed.expiresAt <= expectedParsed.now ||
      parsed.environment !== expectedParsed.environment
    ) {
      return Promise.resolve(null);
    }

    const consumed = { ...parsed, consumedAt: expectedParsed.now };
    this.values.set(key, JSON.stringify(consumed));
    this.setCalls.push([key, JSON.stringify(consumed), 'KEEPTTL', 'KEEPTTL']);
    return Promise.resolve(JSON.stringify(consumed));
  }
}

describe('hashKeycloakAuthState', () => {
  it('hashes raw state without returning the raw value', () => {
    const hash = hashKeycloakAuthState('raw-state-value');

    expect(hash).toMatch(/^[a-f0-9]{64}$/u);
    expect(hash).not.toContain('raw-state-value');
  });
});

describe('RedisKeycloakAuthStateStore', () => {
  it('saves state with a hashed key and TTL', async () => {
    const redis = createRedis();
    const store = new RedisKeycloakAuthStateStore(redis);

    await store.save(record, 600);

    expect(redis.set).toHaveBeenCalledWith(
      `pine-connect:keycloak-auth-state:${record.stateHash}`,
      expect.stringContaining('"clientName":"ChatGPT"'),
      'EX',
      600,
      'NX',
    );
    expect(JSON.stringify((redis.set as ReturnType<typeof vi.fn>).mock.calls)).not.toContain(
      'raw-state-value',
    );
  });

  it('rejects saves that Redis did not persist', async () => {
    const redis: RedisKeycloakAuthStateCommandClient = {
      set: vi.fn(() => Promise.resolve(null)),
      eval: vi.fn(() => Promise.resolve(null)),
    };
    const store = new RedisKeycloakAuthStateStore(redis);

    await expect(store.save(record, 600)).rejects.toThrow(
      'keycloak_auth_state_not_persisted',
    );
  });

  it('consumes a stored state once through Redis eval', async () => {
    const redis = createRedis(
      JSON.stringify({
        ...record,
        createdAt: record.createdAt.toISOString(),
        expiresAt: record.expiresAt.toISOString(),
        consumedAt: '2026-05-08T00:01:00.000Z',
      }),
    );
    const store = new RedisKeycloakAuthStateStore(redis);

    const consumed = await store.consume({
      stateHash: record.stateHash,
      environment: 'local',
      now: new Date('2026-05-08T00:01:00.000Z'),
    });

    expect(consumed).toMatchObject({
      stateHash: record.stateHash,
      environment: 'local',
      consumedAt: new Date('2026-05-08T00:01:00.000Z'),
    });
    expect(redis.eval).toHaveBeenCalledOnce();
  });

  it('normalizes Redis cjson empty scope arrays returned as objects', async () => {
    const redis = createRedis(
      JSON.stringify({
        ...record,
        aiClient: {
          ...record.aiClient,
          requestedScopes: {},
        },
        createdAt: record.createdAt.toISOString(),
        expiresAt: record.expiresAt.toISOString(),
        consumedAt: '2026-05-08T00:01:00.000Z',
      }),
    );
    const store = new RedisKeycloakAuthStateStore(redis);

    const consumed = await store.consume({
      stateHash: record.stateHash,
      environment: 'local',
      now: new Date('2026-05-08T00:01:00.000Z'),
    });

    expect(consumed?.aiClient?.requestedScopes).toEqual([]);
  });

  it('atomically consumes matching state and preserves the Redis TTL', async () => {
    const redis = new FakeRedisKeycloakAuthStateCommandClient();
    const store = new RedisKeycloakAuthStateStore(redis);
    const key = `pine-connect:keycloak-auth-state:${record.stateHash}`;
    const now = new Date('2026-05-08T00:01:00.000Z');

    await store.save(record, 600);
    const consumed = await store.consume({
      stateHash: record.stateHash,
      environment: 'local',
      now,
    });

    expect(consumed).toMatchObject({
      stateHash: record.stateHash,
      environment: 'local',
      consumedAt: now,
    });
    expect(consumed?.createdAt).toBeInstanceOf(Date);
    expect(consumed?.expiresAt).toBeInstanceOf(Date);
    expect(consumed?.consumedAt).toBeInstanceOf(Date);
    expect(redis.ttlMarkers.get(key)).toBe(600);
    expect(redis.setCalls).toContainEqual([key, expect.any(String), 'KEEPTTL', 'KEEPTTL']);
    expect(redis.evalCalls).toHaveLength(1);
    const evalCall = redis.evalCalls[0];
    if (evalCall === undefined) {
      throw new Error('expected Redis eval to be called');
    }
    expect(evalCall).toEqual([expect.any(String), 1, key, expect.any(String)]);
    expect(JSON.parse(evalCall[3]) as unknown).toEqual({
      environment: 'local',
      now: now.toISOString(),
    });
  });

  it('returns null when Redis state is consumed, expired, or environment-mismatched', async () => {
    const consumedRedis = new FakeRedisKeycloakAuthStateCommandClient();
    const consumedStore = new RedisKeycloakAuthStateStore(consumedRedis);
    await consumedStore.save(record, 600);
    await consumedStore.consume({
      stateHash: record.stateHash,
      environment: 'local',
      now: new Date('2026-05-08T00:01:00.000Z'),
    });
    await expect(
      consumedStore.consume({
        stateHash: record.stateHash,
        environment: 'local',
        now: new Date('2026-05-08T00:02:00.000Z'),
      }),
    ).resolves.toBeNull();

    const expiredRedis = new FakeRedisKeycloakAuthStateCommandClient();
    const expiredStore = new RedisKeycloakAuthStateStore(expiredRedis);
    const expiredStateHash = hashKeycloakAuthState('expired-redis-state');
    await expiredStore.save({ ...record, stateHash: expiredStateHash }, 600);
    await expect(
      expiredStore.consume({
        stateHash: expiredStateHash,
        environment: 'local',
        now: new Date('2026-05-08T00:11:00.000Z'),
      }),
    ).resolves.toBeNull();

    const mismatchedRedis = new FakeRedisKeycloakAuthStateCommandClient();
    const mismatchedStore = new RedisKeycloakAuthStateStore(mismatchedRedis);
    const mismatchedStateHash = hashKeycloakAuthState('mismatched-redis-state');
    await mismatchedStore.save({ ...record, stateHash: mismatchedStateHash }, 600);
    await expect(
      mismatchedStore.consume({
        stateHash: mismatchedStateHash,
        environment: 'dev',
        now: new Date('2026-05-08T00:01:00.000Z'),
      }),
    ).resolves.toBeNull();
  });
});

describe('InMemoryKeycloakAuthStateStore', () => {
  it('returns null after a state is consumed once', async () => {
    const store = new InMemoryKeycloakAuthStateStore();
    await store.save(record, 600);

    const first = await store.consume({
      stateHash: record.stateHash,
      environment: 'local',
      now: new Date('2026-05-08T00:01:00.000Z'),
    });
    const second = await store.consume({
      stateHash: record.stateHash,
      environment: 'local',
      now: new Date('2026-05-08T00:02:00.000Z'),
    });

    expect(first).not.toBeNull();
    expect(second).toBeNull();
  });

  it('returns null for expired or environment-mismatched state', async () => {
    const store = new InMemoryKeycloakAuthStateStore();
    await store.save(record, 600);

    await expect(
      store.consume({
        stateHash: record.stateHash,
        environment: 'dev',
        now: new Date('2026-05-08T00:01:00.000Z'),
      }),
    ).resolves.toBeNull();

    await store.save({ ...record, stateHash: hashKeycloakAuthState('expired-state') }, 600);
    await expect(
      store.consume({
        stateHash: hashKeycloakAuthState('expired-state'),
        environment: 'local',
        now: new Date('2026-05-08T00:11:00.000Z'),
      }),
    ).resolves.toBeNull();
  });
});
