import { describe, expect, it } from 'vitest';
import {
  assertProductionEndpointGuardrail,
  evaluateProductionEndpointGuardrail,
} from '../production-endpoint-policy.js';

describe('production endpoint policy', () => {
  it('flags prod no-auth endpoints as production guardrail violations', () => {
    const violation = evaluateProductionEndpointGuardrail({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      environment: 'prod',
      authType: 'none',
      status: 'active',
    });

    expect(violation).toEqual({
      code: 'prod_no_auth_endpoint',
      message: 'No-auth MCP endpoints are not allowed in prod.',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      environment: 'prod',
      authType: 'none',
      status: 'active',
    });
  });

  it('does not flag local or dev no-auth endpoints', () => {
    expect(
      evaluateProductionEndpointGuardrail({
        environment: 'local',
        authType: 'none',
        status: 'active',
      }),
    ).toBeNull();
    expect(
      evaluateProductionEndpointGuardrail({
        environment: 'dev',
        authType: 'none',
        status: 'active',
      }),
    ).toBeNull();
  });

  it('does not flag prod oauth endpoints', () => {
    expect(
      evaluateProductionEndpointGuardrail({
        environment: 'prod',
        authType: 'oauth2',
        status: 'active',
      }),
    ).toBeNull();
  });

  it('throws a safe error for prod no-auth endpoints', () => {
    expect(() =>
      assertProductionEndpointGuardrail({
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        environment: 'prod',
        authType: 'none',
        status: 'active',
      }),
    ).toThrow('No-auth MCP endpoints are not allowed in prod.');
  });
});
