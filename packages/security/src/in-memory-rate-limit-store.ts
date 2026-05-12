import type {
  RateLimitConsumeInput,
  RateLimitConsumeResult,
  RateLimitCounterStore,
} from './security-ports.js';

/**
 * Dependencies for the deterministic in-memory rate-limit counter adapter.
 */
export interface InMemoryRateLimitCounterStoreDependencies {
  /** Injectable clock for deterministic local fixtures and tests. */
  readonly clock: () => Date;
}

interface CounterEntry {
  count: number;
  expiresAtMs: number;
}

/**
 * Fixed-window in-memory counter store for deterministic tests and local
 * fixtures only. This adapter is process-local and is not suitable for
 * production runtime rate limiting.
 */
export class InMemoryRateLimitCounterStore implements RateLimitCounterStore {
  private readonly clock: () => Date;
  private readonly counters = new Map<string, CounterEntry>();

  /**
   * Creates a process-local fixed-window counter store.
   */
  constructor(dependencies: InMemoryRateLimitCounterStoreDependencies) {
    this.clock = dependencies.clock;
  }

  /**
   * Consumes one request from a fixed-window counter and expires stale keys by
   * the configured window length.
   */
  consume(input: RateLimitConsumeInput): Promise<RateLimitConsumeResult> {
    const nowMs = input.now.getTime();
    const windowMs = input.windowSeconds * 1000;
    const counterKey = `${input.policyId}:${input.scopeKind}:${input.scopeKey}`;

    this.pruneExpiredCounters();

    const existing = this.counters.get(counterKey);
    const entry =
      existing === undefined || existing.expiresAtMs <= nowMs
        ? { count: 0, expiresAtMs: nowMs + windowMs }
        : existing;

    const nextCount = entry.count + 1;
    const updatedEntry = { ...entry, count: nextCount };
    this.counters.set(counterKey, updatedEntry);

    const remaining = Math.max(input.limit - nextCount, 0);
    const resetAt = new Date(updatedEntry.expiresAtMs);

    if (nextCount > input.limit) {
      return Promise.resolve({
        allowed: false,
        remaining,
        retryAfterSeconds: Math.max(Math.ceil((updatedEntry.expiresAtMs - nowMs) / 1000), 0),
        resetAt,
      });
    }

    return Promise.resolve({
      allowed: true,
      remaining,
      resetAt,
    });
  }

  private pruneExpiredCounters(): void {
    const nowMs = this.clock().getTime();

    for (const [key, entry] of this.counters.entries()) {
      if (entry.expiresAtMs <= nowMs) {
        this.counters.delete(key);
      }
    }
  }
}
