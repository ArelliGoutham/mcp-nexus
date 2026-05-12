import { describe, expect, it, vi } from 'vitest';
import { RedisRateLimitCounterStore, type RedisRateLimitCommandClient } from '../redis-rate-limit-store.js';
import type { RateLimitConsumeInput } from '../security-ports.js';

function createInput(overrides: Partial<RateLimitConsumeInput> = {}): RateLimitConsumeInput {
  return {
    policyId: 'policy_123',
    scopeKind: 'user_provider_mcp_tool',
    scopeKey:
      'user:11111111-1111-4111-8111-111111111111:provider:swiggy:mcp:orders:tool:create_order',
    limit: 2,
    windowSeconds: 60,
    now: new Date('2026-05-12T10:00:00.000Z'),
    requestId: 'req_123',
    target: {
      userId: '11111111-1111-4111-8111-111111111111',
      providerSlug: 'swiggy',
      mcpServerSlug: 'orders',
      endpointId: 'endpoint_primary',
      toolWireName: 'create_order',
      riskClass: 'medium',
    },
    ...overrides,
  };
}

describe('RedisRateLimitCounterStore', () => {
  it('uses an atomic fixed-window Redis counter with a safe payload-free key', async () => {
    const evalMock: RedisRateLimitCommandClient['eval'] = vi.fn(() => Promise.resolve([1, 60_000]));
    const redis: RedisRateLimitCommandClient = {
      eval: evalMock,
    };
    const store = new RedisRateLimitCounterStore({ redis });

    const result = await store.consume(createInput());

    expect(result).toEqual({
      allowed: true,
      remaining: 1,
      resetAt: new Date('2026-05-12T10:01:00.000Z'),
    });
    expect(evalMock).toHaveBeenCalledOnce();
    const call = vi.mocked(evalMock).mock.calls[0];
    expect(call?.[1]).toBe(1);
    expect(call?.[2]).toMatch(/^runtime-safety:rate-limit:v1:[a-f0-9]{64}$/u);
    expect(call?.[3]).toBe('60000');
    expect(JSON.stringify(call)).not.toContain('create_order');
    expect(JSON.stringify(call)).not.toContain('swiggy');
    expect(JSON.stringify(call)).not.toContain('11111111-1111-4111-8111-111111111111');
  });

  it('denies attempts above the configured limit with retry metadata', async () => {
    const redis: RedisRateLimitCommandClient = {
      eval: vi.fn(() => Promise.resolve([3, 12_300])),
    };
    const store = new RedisRateLimitCounterStore({ redis });

    const result = await store.consume(createInput());

    expect(result).toEqual({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 13,
      resetAt: new Date('2026-05-12T10:00:12.300Z'),
    });
  });
});
