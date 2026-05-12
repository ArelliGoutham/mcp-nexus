import { describe, expect, it } from 'vitest';
import type {
  ConfiguredRateLimitRule,
  KillSwitchRecord,
  RateLimitConsumeInput,
  RateLimitConsumeResult,
  RateLimitCounterStore,
  RuntimeSafetyPolicyRepository,
} from '../security-ports.js';
import { RuntimeSafetyPolicyService } from '../runtime-safety-policy-service.js';

const runtimeTarget = {
  userId: 'user_123',
  providerSlug: 'pinecommerce',
  mcpServerSlug: 'swiggy',
  endpointId: 'endpoint_abc',
  toolWireName: 'swiggy__create_order',
} as const;

class FakeRuntimeSafetyPolicyRepository implements RuntimeSafetyPolicyRepository {
  readonly killSwitchCalls: unknown[] = [];
  readonly rateLimitRuleCalls: unknown[] = [];

  constructor(
    private readonly killSwitches: readonly KillSwitchRecord[],
    private readonly rateLimitRules: readonly ConfiguredRateLimitRule[],
  ) {}

  listActiveKillSwitches(
    input: Parameters<RuntimeSafetyPolicyRepository['listActiveKillSwitches']>[0],
  ): Promise<readonly KillSwitchRecord[]> {
    this.killSwitchCalls.push(input);
    return Promise.resolve(this.killSwitches);
  }

  listRateLimitRules(
    input: Parameters<RuntimeSafetyPolicyRepository['listRateLimitRules']>[0],
  ): Promise<readonly ConfiguredRateLimitRule[]> {
    this.rateLimitRuleCalls.push(input);
    return Promise.resolve(this.rateLimitRules);
  }
}

class FakeRateLimitCounterStore implements RateLimitCounterStore {
  readonly consumeCalls: RateLimitConsumeInput[] = [];

  constructor(private readonly results: readonly RateLimitConsumeResult[]) {}

  consume(input: RateLimitConsumeInput): Promise<RateLimitConsumeResult> {
    this.consumeCalls.push(input);
    return Promise.resolve(
      this.results[this.consumeCalls.length - 1] ?? { allowed: true, remaining: 1 },
    );
  }
}

describe('runtime safety policy service', () => {
  it('denies active kill switches before consuming counters', async () => {
    const repository = new FakeRuntimeSafetyPolicyRepository(
      [
        {
          id: 'ks_tool',
          scope: 'tool',
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy',
          toolWireName: 'swiggy__create_order',
          active: true,
          reason: 'unsafe writes',
        },
      ],
      [
        {
          scopeKind: 'user_provider_mcp_tool',
          limit: 1,
          windowSeconds: 60,
        },
      ],
    );
    const rateStore = new FakeRateLimitCounterStore([]);
    const service = new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'production',
    });

    const result = await service.evaluate({
      target: runtimeTarget,
      requestId: 'req_123',
      now: new Date('2026-05-12T00:00:00.000Z'),
    });

    expect(result).toMatchObject({
      allowed: false,
      reason: 'emergency_kill_switch_active',
      target: {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: 'swiggy__create_order',
      },
    });
    expect(rateStore.consumeCalls).toHaveLength(0);
  });

  it('denies exceeded rate limits with safe metadata', async () => {
    const repository = new FakeRuntimeSafetyPolicyRepository([], [
      {
        scopeKind: 'user_provider_mcp_tool',
        limit: 1,
        windowSeconds: 60,
      },
    ]);
    const rateStore = new FakeRateLimitCounterStore([
      {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: 44,
        resetAt: new Date('2026-05-12T00:01:00.000Z'),
      },
    ]);
    const service = new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'production',
    });

    const result = await service.evaluate({
      target: runtimeTarget,
      requestId: 'req_123',
      now: new Date('2026-05-12T00:00:16.000Z'),
    });

    expect(result).toEqual({
      allowed: false,
      reason: 'rate_limit_exceeded',
      target: {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_abc',
        toolWireName: 'swiggy__create_order',
      },
      scopeKind: 'user_provider_mcp_tool',
      retryAfterSeconds: 44,
      resetAt: new Date('2026-05-12T00:01:00.000Z'),
    });
    expect(rateStore.consumeCalls).toEqual([
      {
        scopeKind: 'user_provider_mcp_tool',
        scopeKey:
          'user:user_123:provider:pinecommerce:mcp:swiggy:tool:swiggy__create_order',
        limit: 1,
        windowSeconds: 60,
        now: new Date('2026-05-12T00:00:16.000Z'),
        requestId: 'req_123',
        target: {
          userId: 'user_123',
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy',
          endpointId: 'endpoint_abc',
          toolWireName: 'swiggy__create_order',
        },
      },
    ]);
  });

  it('denies when the counter store is unavailable in production', async () => {
    const repository = new FakeRuntimeSafetyPolicyRepository([], [
      {
        scopeKind: 'user_provider_mcp_tool',
        limit: 1,
        windowSeconds: 60,
      },
    ]);
    const rateStore: RateLimitCounterStore = {
      consume(): Promise<RateLimitConsumeResult> {
        return Promise.reject(new Error('redis unavailable'));
      },
    };
    const service = new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'production',
    });

    const result = await service.evaluate({
      target: runtimeTarget,
      requestId: 'req_123',
      now: new Date('2026-05-12T00:00:00.000Z'),
    });

    expect(result).toEqual({
      allowed: false,
      reason: 'runtime_safety_policy_unavailable',
      target: {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_abc',
        toolWireName: 'swiggy__create_order',
      },
    });
  });
});
