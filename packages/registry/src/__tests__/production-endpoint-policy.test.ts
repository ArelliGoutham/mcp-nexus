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
      endpointId: 'endpoint-prod-no-auth',
      environment: 'prod',
      authType: 'none',
      status: 'active',
    });

    expect(violation).toEqual({
      code: 'prod_no_auth_endpoint',
      message: 'No-auth MCP endpoints are not allowed in prod.',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      endpointId: 'endpoint-prod-no-auth',
      environment: 'prod',
      authType: 'none',
      status: 'active',
    });
  });

  it('only includes allowlisted fields in production guardrail violations', () => {
    const violation = evaluateProductionEndpointGuardrail({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      endpointId: 'endpoint-prod-no-auth',
      environment: 'prod',
      authType: 'none',
      status: 'active',
      endpointUrl: 'https://example.invalid/mcp',
      authConfigRef: 'test-auth-config-ref',
      accessToken: 'test-access-token',
    } as Parameters<typeof evaluateProductionEndpointGuardrail>[0]);

    expect(violation).toEqual({
      code: 'prod_no_auth_endpoint',
      message: 'No-auth MCP endpoints are not allowed in prod.',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      endpointId: 'endpoint-prod-no-auth',
      environment: 'prod',
      authType: 'none',
      status: 'active',
    });
    expect(violation).not.toHaveProperty('endpointUrl');
    expect(violation).not.toHaveProperty('authConfigRef');
    expect(violation).not.toHaveProperty('accessToken');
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
