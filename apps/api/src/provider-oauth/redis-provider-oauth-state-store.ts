import type {
  ConsumeProviderOAuthStateInput,
  ProviderOAuthStateRecord,
  ProviderOAuthStateStore,
} from './provider-oauth-state-store.js';

const keyPrefix = 'pine-connect:provider-oauth-state:';

/**
 * Minimal Redis command surface needed by the provider OAuth state store.
 */
export interface RedisProviderOAuthStateCommandClient {
  readonly set: (
    key: string,
    value: string,
    mode: 'EX',
    seconds: number,
    condition: 'NX',
  ) => Promise<'OK' | null>;
  readonly eval: (script: string, keys: number, key: string, expected: string) => Promise<unknown>;
}

/**
 * Redis-backed provider OAuth state store that persists state hashes and safe routing metadata.
 */
export class RedisProviderOAuthStateStore implements ProviderOAuthStateStore {
  constructor(private readonly redis: RedisProviderOAuthStateCommandClient) {}

  async save(record: ProviderOAuthStateRecord, ttlSeconds: number): Promise<void> {
    const result = await this.redis.set(
      `${keyPrefix}${record.stateHash}`,
      JSON.stringify(serialize(record)),
      'EX',
      ttlSeconds,
      'NX',
    );
    if (result !== 'OK') {
      throw new Error('provider_oauth_state_not_persisted');
    }
  }

  async consume(input: ConsumeProviderOAuthStateInput): Promise<ProviderOAuthStateRecord | null> {
    const expected = JSON.stringify({
      environment: input.environment,
      now: input.now.toISOString(),
    });
    const result = await this.redis.eval(
      consumeScript,
      1,
      `${keyPrefix}${input.stateHash}`,
      expected,
    );

    if (typeof result !== 'string') {
      return null;
    }

    return deserialize(JSON.parse(result) as SerializedProviderOAuthStateRecord);
  }
}

interface SerializedProviderOAuthStateRecord {
  readonly stateHash: string;
  readonly userId: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly authConfigRef: string;
  readonly codeVerifier: string;
  readonly scopes: readonly string[];
  readonly environment: ProviderOAuthStateRecord['environment'];
  readonly createdAt: string;
  readonly expiresAt: string;
}

function serialize(record: ProviderOAuthStateRecord): SerializedProviderOAuthStateRecord {
  return {
    ...record,
    createdAt: record.createdAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
  };
}

function deserialize(record: SerializedProviderOAuthStateRecord): ProviderOAuthStateRecord {
  return {
    ...record,
    createdAt: new Date(record.createdAt),
    expiresAt: new Date(record.expiresAt),
  };
}

const consumeScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then
  return nil
end

local expected = cjson.decode(ARGV[1])
local record = cjson.decode(raw)

if record.environment ~= expected.environment then
  return nil
end

if record.expiresAt <= expected.now then
  redis.call('DEL', KEYS[1])
  return nil
end

redis.call('DEL', KEYS[1])
return raw
`;
