import { z } from 'zod';

export type PlaygroundAuthMode = 'disabled' | 'oauth' | 'service-token';
export type PlaygroundExecutionMode = 'simulation' | 'sandbox';
export type PlaygroundSandboxTransport = 'mock';

export interface PlaygroundSandboxTargetConfig {
  readonly id: string;
  readonly label: string;
  readonly providerProfile: string;
  readonly transport: PlaygroundSandboxTransport;
  readonly sandboxSafe: boolean;
  readonly allowedTools: readonly string[];
  readonly restrictedTools: readonly string[];
  readonly timeoutMs?: number;
}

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
  /** Default timeout for local sandbox target execution. */
  sandboxDefaultTimeoutMs: number;
  /** Explicitly configured local/mock sandbox targets. Empty by default. */
  sandboxTargets: readonly PlaygroundSandboxTargetConfig[];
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
  sandboxDefaultTimeoutMs: 250,
  sandboxTargets: [],
};

const authModeSchema = z.enum(['disabled', 'oauth', 'service-token']);
const executionModeSchema = z.enum(['simulation', 'sandbox']);
const sandboxTimeoutMinMs = 1;
const sandboxTimeoutMaxMs = 5_000;
const sandboxTargetMaxCount = 20;
const sandboxToolMaxCount = 50;
const hasControlCharacter = (value: string): boolean =>
  Array.from(value).some((character) => {
    const codePoint = character.codePointAt(0);
    return codePoint !== undefined && (codePoint <= 0x1f || codePoint === 0x7f);
  });
const sandboxIdentifierSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_.:-]+$/u);
const sandboxLabelSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .refine((value) => !hasControlCharacter(value));
const sandboxToolNameSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_.:-]+$/u);
const sandboxTargetSchema = z.strictObject({
  id: sandboxIdentifierSchema,
  label: sandboxLabelSchema,
  providerProfile: sandboxIdentifierSchema,
  transport: z.literal('mock'),
  sandboxSafe: z.boolean(),
  allowedTools: z.array(sandboxToolNameSchema).max(sandboxToolMaxCount),
  restrictedTools: z.array(sandboxToolNameSchema).max(sandboxToolMaxCount),
  timeoutMs: z.number().int().min(sandboxTimeoutMinMs).max(sandboxTimeoutMaxMs).optional(),
});
const sandboxTargetsSchema = z.array(sandboxTargetSchema).max(sandboxTargetMaxCount);

const secretBearingKeyPattern =
  /(?:api[-_]?key|auth|authorization|bearer|client[-_]?secret|cookie|credential|password|private[-_]?key|refresh[-_]?token|secret|session|token)/iu;
const secretBearingStringPatterns = [
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/u,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/u,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/u,
  /\b(?:postgres|postgresql|mysql|redis|rediss):\/\/[^\s"]+/iu,
  /\b(?:sk-[A-Za-z0-9-]{8,}|ghp_[A-Za-z0-9_]{8,}|xoxb-[A-Za-z0-9-]{8,}|npm_[A-Za-z0-9]{8,})\b/u,
  /\b(?:access|refresh|id)[_-]?token\b/iu,
  /\bapi[_-]?key\b/iu,
  /\bauth(?:orization)?[_-]?code\b/iu,
  /\b(?:cookie|set-cookie|password|private[_-]?key|client[_-]?secret|session)\b/iu,
] as const;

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

function parseOriginValue(rawValue: string | undefined, variableName: string): string {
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

function assertNoSecretBearingConfig(value: unknown, variableName: string): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      assertNoSecretBearingConfig(item, variableName);
    }

    return;
  }

  if (typeof value === 'string') {
    if (secretBearingStringPatterns.some((pattern) => pattern.test(value))) {
      throw new Error(`${variableName} must not include secret-bearing target config.`);
    }

    return;
  }

  if (value === null || typeof value !== 'object') {
    return;
  }

  for (const [key, nestedValue] of Object.entries(value)) {
    if (secretBearingKeyPattern.test(key)) {
      throw new Error(`${variableName} must not include secret-bearing target config.`);
    }

    assertNoSecretBearingConfig(nestedValue, variableName);
  }
}

function parseSandboxTargets(
  rawValue: string | undefined,
  variableName: string,
): readonly PlaygroundSandboxTargetConfig[] {
  if (rawValue === undefined || rawValue.trim() === '') {
    return defaultPlaygroundRuntimeConfig.sandboxTargets;
  }

  let parsedValue: unknown;

  try {
    parsedValue = JSON.parse(rawValue);
  } catch {
    throw new Error(`${variableName} must be valid JSON.`);
  }

  if (!Array.isArray(parsedValue)) {
    throw new Error(`${variableName} must be a JSON array.`);
  }

  assertNoSecretBearingConfig(parsedValue, variableName);

  const sandboxTargets = sandboxTargetsSchema.safeParse(parsedValue);

  if (!sandboxTargets.success) {
    throw new Error(`${variableName} must contain only supported mock sandbox target configs.`);
  }

  return sandboxTargets.data.map((target): PlaygroundSandboxTargetConfig => {
    const normalizedTarget = {
      id: target.id,
      label: target.label,
      providerProfile: target.providerProfile,
      transport: target.transport,
      sandboxSafe: target.sandboxSafe,
      allowedTools: target.allowedTools,
      restrictedTools: target.restrictedTools,
    };

    if (target.timeoutMs === undefined) {
      return normalizedTarget;
    }

    return {
      ...normalizedTarget,
      timeoutMs: target.timeoutMs,
    };
  });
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
    publicBaseUrl: parseOriginValue(env.PLAYGROUND_PUBLIC_BASE_URL, 'PLAYGROUND_PUBLIC_BASE_URL'),
    apiBaseUrl: parseOriginValue(env.PLAYGROUND_API_BASE_URL, 'PLAYGROUND_API_BASE_URL'),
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
    sandboxDefaultTimeoutMs: parsePlaygroundInteger(
      env.PLAYGROUND_SANDBOX_DEFAULT_TIMEOUT_MS,
      defaultPlaygroundRuntimeConfig.sandboxDefaultTimeoutMs,
      'PLAYGROUND_SANDBOX_DEFAULT_TIMEOUT_MS',
      sandboxTimeoutMinMs,
      sandboxTimeoutMaxMs,
    ),
    sandboxTargets: parseSandboxTargets(
      env.PLAYGROUND_SANDBOX_TARGETS_JSON,
      'PLAYGROUND_SANDBOX_TARGETS_JSON',
    ),
    serviceAudience: parseRequiredStringValue(
      env.PLAYGROUND_SERVICE_AUDIENCE,
      'PLAYGROUND_SERVICE_AUDIENCE',
    ),
  };
}
