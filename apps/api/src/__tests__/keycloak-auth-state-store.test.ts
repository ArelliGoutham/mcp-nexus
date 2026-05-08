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
