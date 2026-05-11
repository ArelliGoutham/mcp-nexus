import type {
  EndpointAuthType,
  EndpointEnvironment,
  ProviderStatus,
} from './registry-schemas.js';

const prodNoAuthMessage = 'No-auth MCP endpoints are not allowed in prod.' as const;

/**
 * Minimal endpoint fields required to enforce production endpoint guardrails.
 */
export interface ProductionEndpointGuardrailInput {
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly environment: EndpointEnvironment;
  readonly authType: EndpointAuthType;
  readonly status?: ProviderStatus;
}

/**
 * Safe production endpoint guardrail violation metadata.
 */
export interface ProductionEndpointGuardrailViolation {
  readonly code: 'prod_no_auth_endpoint';
  readonly message: typeof prodNoAuthMessage;
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly environment: 'prod';
  readonly authType: 'none';
  readonly status?: ProviderStatus;
}

/**
 * Returns safe guardrail metadata when an MCP endpoint violates production no-auth policy.
 */
export function evaluateProductionEndpointGuardrail(
  input: ProductionEndpointGuardrailInput,
): ProductionEndpointGuardrailViolation | null {
  if (input.environment !== 'prod' || input.authType !== 'none') {
    return null;
  }

  return {
    code: 'prod_no_auth_endpoint',
    message: prodNoAuthMessage,
    ...(input.providerSlug === undefined ? {} : { providerSlug: input.providerSlug }),
    ...(input.mcpServerSlug === undefined ? {} : { mcpServerSlug: input.mcpServerSlug }),
    ...(input.endpointId === undefined ? {} : { endpointId: input.endpointId }),
    environment: 'prod',
    authType: 'none',
    ...(input.status === undefined ? {} : { status: input.status }),
  };
}

/**
 * Throws a safe error when an MCP endpoint violates production no-auth policy.
 */
export function assertProductionEndpointGuardrail(
  input: ProductionEndpointGuardrailInput,
): void {
  const violation = evaluateProductionEndpointGuardrail(input);

  if (violation !== null) {
    throw new Error(violation.message);
  }
}
