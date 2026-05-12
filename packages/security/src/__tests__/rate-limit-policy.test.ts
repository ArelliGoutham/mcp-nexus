import { describe, expect, it } from 'vitest';
import {
  buildRateLimitScopes,
  rateLimitRuleSchema,
  rateLimitScopeKindSchema,
  rateLimitScopeSchema,
  rateLimitScopeTargetSchema,
  resolveRiskRateLimitPolicy,
  riskClassSchema,
} from '../rate-limit-policy.js';

describe('rate limit policy', () => {
  it('builds cumulative user/provider/mcp/tool scopes without payload data', () => {
    expect(
      buildRateLimitScopes({
        userId: 'user_123',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_abc',
        toolWireName: 'swiggy__create_order',
      }),
    ).toEqual([
      { kind: 'user', key: 'user:user_123' },
      { kind: 'user_provider', key: 'user:user_123:provider:pinecommerce' },
      {
        kind: 'user_provider_mcp',
        key: 'user:user_123:provider:pinecommerce:mcp:swiggy',
      },
      {
        kind: 'user_provider_mcp_endpoint',
        key: 'user:user_123:provider:pinecommerce:mcp:swiggy:endpoint:endpoint_abc',
      },
      {
        kind: 'user_provider_mcp_tool',
        key: 'user:user_123:provider:pinecommerce:mcp:swiggy:tool:swiggy__create_order',
      },
    ]);
  });

  it('resolves registry-aligned risk classes to configured defaults', () => {
    const configuredDefaults = {
      low: { limit: 120, windowSeconds: 60 },
      medium: { limit: 60, windowSeconds: 60 },
      high: { limit: 10, windowSeconds: 60 },
      restricted: { limit: 1, windowSeconds: 60 },
      unknown: { limit: 2, windowSeconds: 60 },
    };

    expect(
      resolveRiskRateLimitPolicy({
        riskClass: 'low',
        configuredDefaults,
      }),
    ).toEqual({ limit: 120, windowSeconds: 60 });

    expect(
      resolveRiskRateLimitPolicy({
        riskClass: 'medium',
        configuredDefaults,
      }),
    ).toEqual({ limit: 60, windowSeconds: 60 });

    expect(
      resolveRiskRateLimitPolicy({
        riskClass: 'high',
        configuredDefaults,
      }),
    ).toEqual({ limit: 10, windowSeconds: 60 });

    expect(
      resolveRiskRateLimitPolicy({
        riskClass: 'restricted',
        configuredDefaults,
      }),
    ).toEqual({ limit: 1, windowSeconds: 60 });
  });

  it('resolves unknown risk to the configured restrictive default', () => {
    const policy = resolveRiskRateLimitPolicy({
      riskClass: 'unknown',
      configuredDefaults: {
        low: { limit: 120, windowSeconds: 60 },
        medium: { limit: 60, windowSeconds: 60 },
        high: { limit: 5, windowSeconds: 60 },
        restricted: { limit: 1, windowSeconds: 60 },
        unknown: { limit: 2, windowSeconds: 60 },
      },
    });

    expect(policy).toEqual({ limit: 2, windowSeconds: 60 });
  });

  it('validates registry-aligned risk and scope schemas', () => {
    expect(rateLimitScopeKindSchema.parse('user_provider_mcp_tool')).toBe(
      'user_provider_mcp_tool',
    );
    expect(riskClassSchema.parse('restricted')).toBe('restricted');
    expect(riskClassSchema.safeParse('high_risk').success).toBe(false);
    expect(rateLimitRuleSchema.parse({ limit: 1, windowSeconds: 60 })).toEqual({
      limit: 1,
      windowSeconds: 60,
    });
    expect(
      rateLimitScopeSchema.parse({
        kind: 'user_provider_mcp_tool',
        key: 'user:user_123:provider:pinecommerce:mcp:swiggy:tool:swiggy__create_order',
      }),
    ).toEqual({
      kind: 'user_provider_mcp_tool',
      key: 'user:user_123:provider:pinecommerce:mcp:swiggy:tool:swiggy__create_order',
    });
  });

  it('strictly validates rate-limit targets without unsafe runtime fields', () => {
    expect(
      rateLimitScopeTargetSchema.parse({
        userId: 'user_123',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_abc',
        toolWireName: 'swiggy__create_order',
      }),
    ).toEqual({
      userId: 'user_123',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy',
      endpointId: 'endpoint_abc',
      toolWireName: 'swiggy__create_order',
    });

    expect(
      rateLimitScopeTargetSchema.safeParse({
        userId: 'user_123',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_abc',
        toolWireName: 'swiggy__create_order',
        endpointUrl: 'https://provider.example/mcp?token=raw-token',
        authConfigRef: 'provider-auth-config:pinecommerce',
        payload: { accessToken: 'raw-token' },
      }).success,
    ).toBe(false);
  });
});
