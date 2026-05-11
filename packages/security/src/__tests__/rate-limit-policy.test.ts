import { describe, expect, it } from 'vitest';
import {
  buildRateLimitScopes,
  resolveRiskRateLimitPolicy,
} from '../rate-limit-policy.js';

describe('rate limit policy', () => {
  it('builds cumulative user/provider/mcp/tool scopes without payload data', () => {
    expect(
      buildRateLimitScopes({
        userId: 'user_123',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_abc',
        toolSlug: 'create_order',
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
        key: 'user:user_123:provider:pinecommerce:mcp:swiggy:tool:create_order',
      },
    ]);
  });

  it('resolves unknown prod risk to the configured restrictive default', () => {
    const policy = resolveRiskRateLimitPolicy({
      environment: 'prod',
      riskClass: 'unknown',
      configuredDefaults: {
        readonly: { limit: 120, windowSeconds: 60 },
        write: { limit: 30, windowSeconds: 60 },
        high_risk: { limit: 5, windowSeconds: 60 },
        unknown: { limit: 2, windowSeconds: 60 },
      },
    });

    expect(policy).toEqual({ limit: 2, windowSeconds: 60 });
  });
});
