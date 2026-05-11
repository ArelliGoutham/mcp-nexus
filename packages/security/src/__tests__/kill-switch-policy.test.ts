import { describe, expect, it } from 'vitest';
import { evaluateKillSwitchDecision } from '../kill-switch-policy.js';

describe('kill switch policy', () => {
  it('denies with the most specific active kill switch', () => {
    const decision = evaluateKillSwitchDecision({
      target: {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_abc',
        toolSlug: 'create_order',
      },
      records: [
        {
          id: 'ks_provider',
          scope: 'provider',
          providerSlug: 'pinecommerce',
          active: true,
          reason: 'provider outage',
        },
        {
          id: 'ks_tool',
          scope: 'tool',
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy',
          toolSlug: 'create_order',
          active: true,
          reason: 'unsafe writes',
        },
      ],
    });

    expect(decision).toEqual({
      allowed: false,
      reason: 'emergency_kill_switch_active',
      killSwitchId: 'ks_tool',
      scope: 'tool',
    });
  });
});
