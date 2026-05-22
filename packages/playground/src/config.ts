import { z } from 'zod';

export type PlaygroundAuthMode = 'disabled' | 'oauth' | 'service-token';
export type PlaygroundExecutionMode = 'simulation' | 'sandbox';

export interface PlaygroundRuntimeConfig {
  /** Whether the standalone playground service accepts interactive runs. */
  enabled: boolean;
  /** Public browser-facing origin for the playground service. Required from env. */
  publicBaseUrl: string;
  /** MCP Nexus API origin used by the playground service over HTTP. Required from env. */
  apiBaseUrl: string;
  /** Authentication mode for the playground service. */
  authMode: PlaygroundAuthMode;
  /** Execution mode. Simulation never calls sandbox targets. */
  executionMode: PlaygroundExecutionMode;
  /** Production execution remains disabled by default and should stay false in Phase 13. */
  allowProductionExecution: boolean;
  /** Number of days sanitized playground evidence may be retained by future persistence adapters. */
  evidenceTtlDays: number;
  /** Maximum number of steps a single playground run may contain. */
  maxRunSteps: number;
  /** Maximum bytes allowed for one sanitized evidence export. */
  maxEvidenceBytes: number;
  /** Audience identifier used by future service-to-service auth checks. Required from env. */
  serviceAudience: string;
}

export type PlaygroundRuntimeConfigDefaults = Omit<
  PlaygroundRuntimeConfig,
  'publicBaseUrl' | 'apiBaseUrl' | 'serviceAudience'
>;

export const defaultPlaygroundRuntimeConfig: PlaygroundRuntimeConfigDefaults = {
  enabled: false,
  authMode: 'disabled',
  executionMode: 'simulation',
  allowProductionExecution: false,
  evidenceTtlDays: 7,
  maxRunSteps: 50,
  maxEvidenceBytes: 262_144,
};

const authModeSchema = z.enum(['disabled', 'oauth', 'service-token']);
const executionModeSchema = z.enum(['simulation', 'sandbox']);

export function parsePlaygroundBoolean(
  rawValue: string | undefined,
  defaultValue: boolean,
  variableName: string,
): boolean {
  if (rawValue === undefined || rawValue.trim() === '') {
    return defaultValue;
  }

  if (rawValue === 'true') {
    return true;
  }

  if (rawValue === 'false') {
    return false;
  }

  throw new Error(`${variableName} must be either "true" or "false".`);
}

export function parsePlaygroundInteger(
  rawValue: string | undefined,
  defaultValue: number,
  variableName: string,
  min: number,
  max: number,
): number {
  if (rawValue === undefined || rawValue.trim() === '') {
    return defaultValue;
  }

  const parsedValue = Number.parseInt(rawValue, 10);

  if (!Number.isInteger(parsedValue) || String(parsedValue) !== rawValue) {
    throw new Error(`${variableName} must be an integer.`);
  }

  if (parsedValue < min || parsedValue > max) {
    throw new Error(`${variableName} must be between ${min} and ${max}.`);
  }

  return parsedValue;
}

function parseStringValue(
  rawValue: string | undefined,
  defaultValue: string,
  variableName: string,
): string {
  const value = rawValue?.trim() ?? '';

  if (value.length === 0) {
    return defaultValue;
  }

  if (/\s/u.test(value)) {
    throw new Error(`${variableName} must not contain whitespace.`);
  }

  return value;
}

function parseRequiredStringValue(rawValue: string | undefined, variableName: string): string {
  const value = rawValue?.trim() ?? '';

  if (value.length === 0) {
    throw new Error(`${variableName} is required.`);
  }

  if (/\s/u.test(value)) {
    throw new Error(`${variableName} must not contain whitespace.`);
  }

  return value;
}

function parseOriginValue(
  rawValue: string | undefined,
  variableName: string,
): string {
  const value = parseRequiredStringValue(rawValue, variableName);
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variableName} must be a valid http or https origin.`);
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${variableName} must use http or https.`);
  }

  return url.origin;
}

export function loadPlaygroundRuntimeConfig(
  env: NodeJS.ProcessEnv = process.env,
): PlaygroundRuntimeConfig {
  const authMode = authModeSchema.safeParse(
    parseStringValue(
      env.PLAYGROUND_AUTH_MODE,
      defaultPlaygroundRuntimeConfig.authMode,
      'PLAYGROUND_AUTH_MODE',
    ),
  );

  if (!authMode.success) {
    throw new Error('PLAYGROUND_AUTH_MODE must be disabled, oauth, or service-token.');
  }

  const executionMode = executionModeSchema.safeParse(
    parseStringValue(
      env.PLAYGROUND_EXECUTION_MODE,
      defaultPlaygroundRuntimeConfig.executionMode,
      'PLAYGROUND_EXECUTION_MODE',
    ),
  );

  if (!executionMode.success) {
    throw new Error('PLAYGROUND_EXECUTION_MODE must be simulation or sandbox.');
  }

  const allowProductionExecution = parsePlaygroundBoolean(
    env.PLAYGROUND_ALLOW_PRODUCTION_EXECUTION,
    defaultPlaygroundRuntimeConfig.allowProductionExecution,
    'PLAYGROUND_ALLOW_PRODUCTION_EXECUTION',
  );

  if (allowProductionExecution) {
    throw new Error(
      'PLAYGROUND_ALLOW_PRODUCTION_EXECUTION=true is not supported in Slice 95; production execution must remain false.',
    );
  }

  return {
    enabled: parsePlaygroundBoolean(
      env.PLAYGROUND_ENABLED,
      defaultPlaygroundRuntimeConfig.enabled,
      'PLAYGROUND_ENABLED',
    ),
    publicBaseUrl: parseOriginValue(
      env.PLAYGROUND_PUBLIC_BASE_URL,
      'PLAYGROUND_PUBLIC_BASE_URL',
    ),
    apiBaseUrl: parseOriginValue(
      env.PLAYGROUND_API_BASE_URL,
      'PLAYGROUND_API_BASE_URL',
    ),
    authMode: authMode.data,
    executionMode: executionMode.data,
    allowProductionExecution,
    evidenceTtlDays: parsePlaygroundInteger(
      env.PLAYGROUND_EVIDENCE_TTL_DAYS,
      defaultPlaygroundRuntimeConfig.evidenceTtlDays,
      'PLAYGROUND_EVIDENCE_TTL_DAYS',
      1,
      30,
    ),
    maxRunSteps: parsePlaygroundInteger(
      env.PLAYGROUND_MAX_RUN_STEPS,
      defaultPlaygroundRuntimeConfig.maxRunSteps,
      'PLAYGROUND_MAX_RUN_STEPS',
      1,
      500,
    ),
    maxEvidenceBytes: parsePlaygroundInteger(
      env.PLAYGROUND_MAX_EVIDENCE_BYTES,
      defaultPlaygroundRuntimeConfig.maxEvidenceBytes,
      'PLAYGROUND_MAX_EVIDENCE_BYTES',
      1024,
      1_048_576,
    ),
    serviceAudience: parseRequiredStringValue(
      env.PLAYGROUND_SERVICE_AUDIENCE,
      'PLAYGROUND_SERVICE_AUDIENCE',
    ),
  };
}
