import type {
  ConsumeStoredDeepLinkInput,
  DeepLinkRecord,
  DeepLinkStore,
} from '@pine-connect/deep-links';

const keyPrefix = 'pine-connect:deep-link:';

/**
 * Minimal Redis command surface needed by the deep-link store.
 */
export interface RedisCommandClient {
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
 * Redis-backed deep-link store that persists only token hashes and safe metadata.
 */
export class RedisDeepLinkStore implements DeepLinkStore {
  constructor(private readonly redis: RedisCommandClient) {}

  async save(record: DeepLinkRecord, ttlSeconds: number): Promise<void> {
    await this.redis.set(
      `${keyPrefix}${record.tokenHash}`,
      JSON.stringify(serialize(record)),
      'EX',
      ttlSeconds,
      'NX',
    );
  }

  async consume(input: ConsumeStoredDeepLinkInput): Promise<DeepLinkRecord | null> {
    const expected = JSON.stringify({
      userId: input.userId,
      action: input.action,
      environment: input.environment,
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      now: input.now.toISOString(),
    });
    const result = await this.redis.eval(
      consumeScript,
      1,
      `${keyPrefix}${input.tokenHash}`,
      expected,
    );

    if (typeof result !== 'string') {
      return null;
    }

    return deserialize(JSON.parse(result) as SerializedDeepLinkRecord);
  }
}

interface SerializedDeepLinkRecord {
  readonly tokenHash: string;
  readonly userId: string;
  readonly action: DeepLinkRecord['action'];
  readonly environment: DeepLinkRecord['environment'];
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly consumedAt: string | null;
}

function serialize(record: DeepLinkRecord): SerializedDeepLinkRecord {
  return {
    ...record,
    createdAt: record.createdAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
    consumedAt: record.consumedAt?.toISOString() ?? null,
  };
}

function deserialize(record: SerializedDeepLinkRecord): DeepLinkRecord {
  return {
    ...record,
    createdAt: new Date(record.createdAt),
    expiresAt: new Date(record.expiresAt),
    consumedAt: record.consumedAt === null ? null : new Date(record.consumedAt),
  };
}

const consumeScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then
  return nil
end

local record = cjson.decode(raw)
local expected = cjson.decode(ARGV[1])

if record.consumedAt ~= cjson.null then
  return nil
end
if record.expiresAt <= expected.now then
  return nil
end
if record.userId ~= expected.userId then
  return nil
end
if record.action ~= expected.action then
  return nil
end
if record.environment ~= expected.environment then
  return nil
end
if record.providerSlug ~= expected.providerSlug then
  return nil
end
if record.mcpServerSlug ~= expected.mcpServerSlug then
  return nil
end

record.consumedAt = expected.now
redis.call('SET', KEYS[1], cjson.encode(record), 'KEEPTTL')
return cjson.encode(record)
`;
