/** Kind of simulated event represented by a playground scenario step. */
export type PlaygroundScenarioStepKind =
  | 'client_request'
  | 'gateway_decision'
  | 'safety_event'
  | 'server_response'
  | 'user_action';

/** Expected policy or runtime decision for a deterministic playground step. */
export type PlaygroundScenarioExpectedDecision =
  | 'allow'
  | 'blocked'
  | 'confirmation_required'
  | 'deny'
  | 'reconnect_required';

/**
 * Sanitized deterministic display data for scenario summaries.
 *
 * Values of this type are safe labels and summaries for playground rendering and
 * tests. They must not contain raw provider payloads, raw prompts, raw MCP tool
 * arguments, credentials, secrets, customer data, real URLs, or live endpoints.
 */
export type PlaygroundScenarioDataValue =
  | boolean
  | number
  | string
  | readonly PlaygroundScenarioDataValue[]
  | { readonly [key: string]: PlaygroundScenarioDataValue };

/** Synthetic actor metadata used to make scenario identity and permissions explicit. */
export interface PlaygroundActorProfile {
  readonly id: string;
  readonly role: string;
  readonly clientProfile: string;
  readonly organizationLabel: string;
  readonly permissionPosture: string;
}

/** Synthetic environment metadata describing mock or sandbox scenario constraints. */
export interface PlaygroundEnvironmentProfile {
  readonly id: string;
  readonly mode: 'mock' | 'sandbox';
  readonly providerProfile: string;
  readonly featureFlags: readonly string[];
  readonly safetyGates: readonly string[];
}

/** A deterministic, sanitized step in a playground scenario. */
export interface PlaygroundScenarioStep {
  readonly id: string;
  readonly label: string;
  readonly kind: PlaygroundScenarioStepKind;
  /**
   * Sanitized deterministic display summary of the simulated step input.
   *
   * This must not include raw provider payloads, raw prompts, raw MCP args,
   * credentials, secrets, customer data, real URLs, or live endpoints.
   */
  readonly input: { readonly [key: string]: PlaygroundScenarioDataValue };
  /**
   * Sanitized deterministic display summary of the simulated step output.
   *
   * This must not include raw provider payloads, raw prompts, raw MCP args,
   * credentials, secrets, customer data, real URLs, or live endpoints.
   */
  readonly output: { readonly [key: string]: PlaygroundScenarioDataValue };
  readonly expectedDecision: PlaygroundScenarioExpectedDecision;
}

/** Complete deterministic playground scenario safe for UI display and tests. */
export interface PlaygroundScenario {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly actor: PlaygroundActorProfile;
  readonly environment: PlaygroundEnvironmentProfile;
  readonly steps: readonly PlaygroundScenarioStep[];
}
