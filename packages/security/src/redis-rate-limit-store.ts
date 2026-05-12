import { createHash } from 'node:crypto';
import type {
  RateLimitConsumeInput,
  RateLimitConsumeResult,
  RateLimitCounterStore,
} from './security-ports.js';

export interface RedisRateLimitCommandClient {
  eval(script: string, numberOfKeys: number, ...args: readonly string[]): Promise<unknown>;
}

export interface RedisRateLimitCounterStoreDependencies {
  readonly redis: RedisRateLimitCommandClient;
}

const CONSUME_FIXED_WINDOW_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end

local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end

return { current, ttl }
`;

/**
 * Redis-backed fixed-window rate-limit counter store.
 */
export class RedisRateLimitCounterStore implements RateLimitCounterStore {
  private readonly redis: RedisRateLimitCommandClient;

  constructor(dependencies: RedisRateLimitCounterStoreDependencies) {
    this.redis = dependencies.redis;
  }

  async consume(input: RateLimitConsumeInput): Promise<RateLimitConsumeResult> {
    const windowMs = input.windowSeconds * 1000;
    const [count, ttlMs] = parseRedisConsumeResult(
      await this.redis.eval(
        CONSUME_FIXED_WINDOW_SCRIPT,
        1,
        buildCounterKey(input),
        String(windowMs),
      ),
    );
    const remaining = Math.max(input.limit - count, 0);
    const resetAt = new Date(input.now.getTime() + ttlMs);

    if (count > input.limit) {
      return {
        allowed: false,
        remaining,
        retryAfterSeconds: Math.max(Math.ceil(ttlMs / 1000), 0),
        resetAt,
      };
    }

    return {
      allowed: true,
      remaining,
      resetAt,
    };
  }
}

function buildCounterKey(input: RateLimitConsumeInput): string {
  const digest = createHash('sha256')
    .update(
      JSON.stringify({
        policyId: input.policyId,
        scopeKind: input.scopeKind,
        scopeKey: input.scopeKey,
      }),
    )
    .digest('hex');

  return `runtime-safety:rate-limit:v1:${digest}`;
}

function parseRedisConsumeResult(result: unknown): readonly [number, number] {
  if (!Array.isArray(result) || result.length < 2) {
    throw new Error('Redis rate-limit counter returned an invalid result.');
  }

  const count = Number(result[0]);
  const ttlMs = Number(result[1]);

  if (!Number.isSafeInteger(count) || count < 1 || !Number.isFinite(ttlMs) || ttlMs < 0) {
    throw new Error('Redis rate-limit counter returned an invalid result.');
  }

  return [count, Math.ceil(ttlMs)];
}
