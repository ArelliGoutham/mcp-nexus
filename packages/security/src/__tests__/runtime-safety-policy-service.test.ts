import { describe, expect, it } from 'vitest';
import { runtimeSafetyDecisionSchema } from '../security-ports.js';
import type {
  ConfiguredRateLimitRule,
  KillSwitchRecord,
  RateLimitConsumeInput,
  RateLimitConsumeResult,
  RateLimitCounterStore,
  RuntimeSafetyPolicyRepositoryInput,
  RuntimeSafetyPolicyRepository,
} from '../security-ports.js';
import { InMemoryRateLimitCounterStore } from '../in-memory-rate-limit-store.js';
import { RuntimeSafetyPolicyService } from '../runtime-safety-policy-service.js';

const runtimeTarget = {
  userId: 'user_123',
  providerSlug: 'pinecommerce',
  mcpServerSlug: 'swiggy',
  endpointId: 'endpoint_abc',
  toolWireName: 'swiggy__create_order',
  riskClass: 'high',
} as const;

class FakeRuntimeSafetyPolicyRepository implements RuntimeSafetyPolicyRepository {
  readonly killSwitchCalls: RuntimeSafetyPolicyRepositoryInput[] = [];
  readonly rateLimitRuleCalls: RuntimeSafetyPolicyRepositoryInput[] = [];

  constructor(
    private readonly killSwitches: readonly KillSwitchRecord[],
    private readonly rateLimitRules: readonly ConfiguredRateLimitRule[],
  ) {}

  listActiveKillSwitches(
    input: RuntimeSafetyPolicyRepositoryInput,
  ): Promise<readonly KillSwitchRecord[]> {
    this.killSwitchCalls.push(input);
    return Promise.resolve(this.killSwitches);
  }

  listRateLimitRules(
    input: RuntimeSafetyPolicyRepositoryInput,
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
          policyId: 'policy_tool',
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
      environment: 'prod',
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
        policyId: 'policy_tool',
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
      environment: 'prod',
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
      policyId: 'policy_tool',
      scopeKind: 'user_provider_mcp_tool',
      retryAfterSeconds: 44,
      resetAt: new Date('2026-05-12T00:01:00.000Z'),
    });
    expect(rateStore.consumeCalls).toEqual([
      {
        policyId: 'policy_tool',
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
          riskClass: 'high',
        },
      },
    ]);
  });

  it('denies in prod when the counter store returns malformed consume results', async () => {
    const repository = new FakeRuntimeSafetyPolicyRepository([], [
      {
        policyId: 'policy_tool',
        scopeKind: 'user_provider_mcp_tool',
        limit: 1,
        windowSeconds: 60,
      },
    ]);
    const rateStore = new FakeRateLimitCounterStore([
      {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: -1,
      },
    ]);
    const service = new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'prod',
    });

    const result = await service.evaluate({
      target: runtimeTarget,
      requestId: 'req_bad_counter_result',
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
    expect(runtimeSafetyDecisionSchema.safeParse(result).success).toBe(true);
  });

  it('denies when the counter store is unavailable in production', async () => {
    const repository = new FakeRuntimeSafetyPolicyRepository([], [
      {
        policyId: 'policy_tool',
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
      environment: 'prod',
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

  it('passes request id and safe target metadata to repository calls', async () => {
    const repository = new FakeRuntimeSafetyPolicyRepository([], []);
    const rateStore = new FakeRateLimitCounterStore([]);
    const service = new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'prod',
    });

    await service.evaluate({
      target: runtimeTarget,
      requestId: 'req_repository_context',
      now: new Date('2026-05-12T00:00:00.000Z'),
    });

    expect(repository.killSwitchCalls).toEqual([
      {
        requestId: 'req_repository_context',
        target: runtimeTarget,
      },
    ]);
    expect(repository.rateLimitRuleCalls).toEqual([
      {
        requestId: 'req_repository_context',
        target: runtimeTarget,
      },
    ]);
  });

  it('removes unsafe extra target fields before repository and counter calls', async () => {
    const repository = new FakeRuntimeSafetyPolicyRepository([], [
      {
        policyId: 'policy_tool',
        scopeKind: 'user_provider_mcp_tool',
        limit: 10,
        windowSeconds: 60,
      },
    ]);
    const rateStore = new FakeRateLimitCounterStore([{ allowed: true, remaining: 9 }]);
    const service = new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'prod',
    });
    const unsafeTarget = {
      ...runtimeTarget,
      endpointUrl: 'https://provider.example/mcp?token=raw-token',
      authConfigRef: 'provider-auth-config:pinecommerce',
      toolRequestPayload: { accessToken: 'raw-token' },
    };

    const result = await service.evaluate({
      target: unsafeTarget,
      requestId: 'req_unsafe_target',
      now: new Date('2026-05-12T00:00:00.000Z'),
    });

    expect(result).toEqual({ allowed: true });
    expect(repository.killSwitchCalls).toEqual([
      {
        requestId: 'req_unsafe_target',
        target: runtimeTarget,
      },
    ]);
    expect(repository.rateLimitRuleCalls).toEqual([
      {
        requestId: 'req_unsafe_target',
        target: runtimeTarget,
      },
    ]);
    expect(rateStore.consumeCalls[0]?.target).toEqual(runtimeTarget);
  });

  it('returns schema-valid redacted denial metadata when target parsing fails in prod', async () => {
    const repository = new FakeRuntimeSafetyPolicyRepository([], []);
    const rateStore = new FakeRateLimitCounterStore([]);
    const service = new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'prod',
    });
    const malformedTarget = {
      userId: 'user_123',
      providerSlug: 'https://evil.example/callback?access_token=raw-token',
      mcpServerSlug: 'swiggy?access_token=raw-token',
      endpointId: 'endpoint_abc',
      toolWireName: 'https://evil.example/tool?access_token=raw-token',
      riskClass: 'unknown',
    } as const;

    const result = await service.evaluate({
      target: malformedTarget,
      requestId: 'req_malformed_target',
      now: new Date('2026-05-12T00:00:00.000Z'),
    });
    const serializedResult = JSON.stringify(result);

    expect(result).toMatchObject({
      allowed: false,
      reason: 'runtime_safety_policy_unavailable',
    });
    expect(serializedResult).not.toContain('raw-token');
    expect(serializedResult).not.toContain('access_token');
    expect(serializedResult).not.toContain('https://evil.example');
    expect(runtimeSafetyDecisionSchema.safeParse(result).success).toBe(true);
    expect(repository.killSwitchCalls).toHaveLength(0);
    expect(repository.rateLimitRuleCalls).toHaveLength(0);
    expect(rateStore.consumeCalls).toHaveLength(0);
  });

  it('denies invalid target input in local or dev even when fallback is enabled', async () => {
    const malformedTarget = {
      userId: 'user_123',
      providerSlug: 'https://evil.example/callback?access_token=raw-token',
      mcpServerSlug: 'swiggy?access_token=raw-token',
      endpointId: 'endpoint_abc',
      toolWireName: 'https://evil.example/tool?access_token=raw-token',
      riskClass: 'unknown',
    } as const;

    for (const environment of ['local', 'dev'] as const) {
      const repository = new FakeRuntimeSafetyPolicyRepository([], []);
      const rateStore = new FakeRateLimitCounterStore([]);
      const service = new RuntimeSafetyPolicyService({
        repository,
        rateLimitCounterStore: rateStore,
        environment,
        allowLocalPolicyFallbackOnUnavailable: true,
      });

      const result = await service.evaluate({
        target: malformedTarget,
        requestId: `req_malformed_target_${environment}`,
        now: new Date('2026-05-12T00:00:00.000Z'),
      });
      const serializedResult = JSON.stringify(result);

      expect(result).toEqual({
        allowed: false,
        reason: 'runtime_safety_policy_unavailable',
        target: {
          providerSlug: 'unknown_provider',
          mcpServerSlug: 'unknown_mcp',
          endpointId: 'unknown_endpoint',
          toolWireName: 'unknown__unknown_tool',
        },
      });
      expect(serializedResult).not.toContain('raw-token');
      expect(serializedResult).not.toContain('access_token');
      expect(serializedResult).not.toContain('https://evil.example');
      expect(runtimeSafetyDecisionSchema.safeParse(result).success).toBe(true);
      expect(repository.killSwitchCalls).toHaveLength(0);
      expect(repository.rateLimitRuleCalls).toHaveLength(0);
      expect(rateStore.consumeCalls).toHaveLength(0);
    }
  });

  it('denies in prod when repository returns malformed kill-switch records', async () => {
    const repository = new FakeRuntimeSafetyPolicyRepository(
      [
        {
          id: 'ks_malformed',
          scope: 'unsupported_scope',
          providerSlug: 'pinecommerce',
          active: true,
          reason: 'bad data',
        } as unknown as KillSwitchRecord,
      ],
      [],
    );
    const rateStore = new FakeRateLimitCounterStore([]);
    const service = new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'prod',
    });

    const result = await service.evaluate({
      target: runtimeTarget,
      requestId: 'req_bad_kill_switch',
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
    expect(rateStore.consumeCalls).toHaveLength(0);
  });

  it('denies in prod when repository returns malformed rate-limit rules', async () => {
    const repository = new FakeRuntimeSafetyPolicyRepository([], [
      {
        policyId: 'policy_malformed',
        scopeKind: 'unsupported_scope',
        limit: 1,
        windowSeconds: 60,
      } as unknown as ConfiguredRateLimitRule,
    ]);
    const rateStore = new FakeRateLimitCounterStore([]);
    const service = new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'prod',
    });

    const result = await service.evaluate({
      target: runtimeTarget,
      requestId: 'req_bad_rule',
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
    expect(rateStore.consumeCalls).toHaveLength(0);
  });

  it('evaluates endpoint-scoped counters before tool-scoped counters', async () => {
    const repository = new FakeRuntimeSafetyPolicyRepository([], [
      {
        policyId: 'policy_tool',
        scopeKind: 'user_provider_mcp_tool',
        limit: 10,
        windowSeconds: 60,
      },
      {
        policyId: 'policy_endpoint',
        scopeKind: 'user_provider_mcp_endpoint',
        limit: 10,
        windowSeconds: 60,
      },
    ]);
    const rateStore = new FakeRateLimitCounterStore([
      { allowed: true, remaining: 9 },
      { allowed: true, remaining: 9 },
    ]);
    const service = new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'prod',
    });

    const result = await service.evaluate({
      target: runtimeTarget,
      requestId: 'req_order',
      now: new Date('2026-05-12T00:00:00.000Z'),
    });

    expect(result).toEqual({ allowed: true });
    expect(rateStore.consumeCalls.map((call) => call.policyId)).toEqual([
      'policy_endpoint',
      'policy_tool',
    ]);
    expect(rateStore.consumeCalls.map((call) => call.scopeKind)).toEqual([
      'user_provider_mcp_endpoint',
      'user_provider_mcp_tool',
    ]);
  });

  it('keeps same-scope counters independent by policy id', async () => {
    const repository = new FakeRuntimeSafetyPolicyRepository([], [
      {
        policyId: 'policy_a',
        scopeKind: 'user_provider_mcp_tool',
        limit: 2,
        windowSeconds: 60,
      },
      {
        policyId: 'policy_b',
        scopeKind: 'user_provider_mcp_tool',
        limit: 2,
        windowSeconds: 60,
      },
    ]);
    const rateStore = new InMemoryRateLimitCounterStore({
      clock: () => new Date('2026-05-12T00:00:00.000Z'),
    });
    const service = new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'prod',
    });

    const first = await service.evaluate({
      target: runtimeTarget,
      requestId: 'req_first',
      now: new Date('2026-05-12T00:00:00.000Z'),
    });
    const second = await service.evaluate({
      target: runtimeTarget,
      requestId: 'req_second',
      now: new Date('2026-05-12T00:00:01.000Z'),
    });
    const third = await service.evaluate({
      target: runtimeTarget,
      requestId: 'req_third',
      now: new Date('2026-05-12T00:00:02.000Z'),
    });

    expect(first).toEqual({ allowed: true });
    expect(second).toEqual({ allowed: true });
    expect(third).toMatchObject({
      allowed: false,
      reason: 'rate_limit_exceeded',
      policyId: 'policy_a',
      scopeKind: 'user_provider_mcp_tool',
    });
  });

  it('fails closed only in prod and allows explicit local or dev fallback', async () => {
    const repository = new FakeRuntimeSafetyPolicyRepository([], [
      {
        policyId: 'policy_tool',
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

    const prodResult = await new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'prod',
      allowLocalPolicyFallbackOnUnavailable: true,
    }).evaluate({
      target: runtimeTarget,
      requestId: 'req_prod',
      now: new Date('2026-05-12T00:00:00.000Z'),
    });
    const localResult = await new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'local',
      allowLocalPolicyFallbackOnUnavailable: true,
    }).evaluate({
      target: runtimeTarget,
      requestId: 'req_local',
      now: new Date('2026-05-12T00:00:00.000Z'),
    });
    const devResult = await new RuntimeSafetyPolicyService({
      repository,
      rateLimitCounterStore: rateStore,
      environment: 'dev',
      allowLocalPolicyFallbackOnUnavailable: true,
    }).evaluate({
      target: runtimeTarget,
      requestId: 'req_dev',
      now: new Date('2026-05-12T00:00:00.000Z'),
    });

    expect(prodResult).toMatchObject({
      allowed: false,
      reason: 'runtime_safety_policy_unavailable',
    });
    expect(localResult).toEqual({ allowed: true });
    expect(devResult).toEqual({ allowed: true });
  });
});
