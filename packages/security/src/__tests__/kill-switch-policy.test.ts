import { describe, expect, it } from 'vitest';
import { evaluateKillSwitchDecision } from '../kill-switch-policy.js';

describe('kill switch policy', () => {
  it('denies with the most specific active kill switch', () => {
    const decision = evaluateKillSwitchDecision({
      target: {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_abc',
        toolWireName: 'swiggy__create_order',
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
          toolWireName: 'swiggy__create_order',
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

  it('allows when a tool-scoped kill switch has a different wire name', () => {
    const decision = evaluateKillSwitchDecision({
      target: {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: 'swiggy__create_order',
      },
      records: [
        {
          id: 'ks_other_tool',
          scope: 'tool',
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy',
          toolWireName: 'swiggy__cancel_order',
          active: true,
          reason: 'other tool disabled',
        },
      ],
    });

    expect(decision).toEqual({ allowed: true });
  });
});
