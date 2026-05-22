import { PlaygroundApiError } from './playground-api-errors.js';
import { assertNoPlaygroundSecretBearingInput } from './playground-secret-redaction.js';

export type PlaygroundApiSuccess<T> = {
  readonly ok: true;
  readonly requestId: string;
  readonly data: T;
};

export type PlaygroundClientProfileId =
  | 'generic_mcp_client'
  | 'claude_desktop_like'
  | 'chatgpt_connector_like';

export type PlaygroundScenarioListResponse = {
  readonly scenarios: readonly {
    readonly id: string;
    readonly label: string;
    readonly summary: string;
    readonly actor: unknown;
    readonly environment: unknown;
    readonly stepCount: number;
  }[];
};

export type PlaygroundCreateRunRequest = {
  readonly scenarioId: string;
  readonly clientProfileId?: PlaygroundClientProfileId;
};

export type ParsedPlaygroundCreateRunRequest = {
  readonly scenarioId: string;
  readonly clientProfileId: PlaygroundClientProfileId;
};

export type PlaygroundRunResponse = {
  readonly run: {
    readonly id: string;
    readonly scenarioId: string;
    readonly clientProfileId: string;
    readonly status: 'created' | 'running' | 'completed' | 'blocked';
    readonly createdAt: string;
    readonly updatedAt: string;
    readonly stepCount: number;
    readonly maxSteps: number;
    readonly evidenceBytes: number;
  };
};

export type PlaygroundCreateStepRequest =
  | {
      readonly action: 'simulate_next_step';
    }
  | {
      readonly action: 'run_sandbox_step';
      readonly targetId?: string;
      readonly simulateConfirmation?: boolean;
    };

export type PlaygroundStepResponse = {
  readonly run: PlaygroundRunResponse['run'];
  readonly step: {
    readonly id: string;
    readonly index: number;
    readonly scenarioStepId: string;
    readonly label: string;
    readonly kind: string;
    readonly decision: string;
    readonly reasonCode: string;
    readonly mcpMessages: readonly unknown[];
    readonly trace: readonly unknown[];
    readonly createdAt: string;
  };
};

export type PlaygroundEvidencePreviewResponse = {
  readonly run: PlaygroundRunResponse['run'];
  readonly evidence: {
    readonly title: 'Synthetic evidence preview';
    readonly format: 'playground-sanitized-json';
    readonly byteLength: number;
    readonly generatedAt: string;
    readonly summary: {
      readonly scenarioId: string;
      readonly clientProfileId: string;
      readonly runId: string;
      readonly stepCount: number;
      readonly status: string;
    };
    readonly steps: readonly unknown[];
  };
};

const allowedClientProfileIds = new Set<PlaygroundClientProfileId>([
  'generic_mcp_client',
  'claude_desktop_like',
  'chatgpt_connector_like',
]);

const maxRouteInputStringLength = 120;
const scenarioIdPattern = /^[A-Za-z0-9._:-]{1,120}$/u;

const invalidInput = (): never => {
  throw new PlaygroundApiError('playground_invalid_input');
};

const parseJsonObject = (bodyText: string): Record<string, unknown> => {
  assertNoPlaygroundSecretBearingInput(bodyText);

  let parsed: unknown;

  try {
    parsed = JSON.parse(bodyText);
  } catch {
    invalidInput();
  }

  assertNoPlaygroundSecretBearingInput(parsed);

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    invalidInput();
  }

  return parsed as Record<string, unknown>;
};

const hasOnlyKeys = (value: Record<string, unknown>, allowedKeys: readonly string[]): boolean =>
  Object.keys(value).every((key) => allowedKeys.includes(key));

const isAllowedClientProfileId = (value: unknown): value is PlaygroundClientProfileId =>
  typeof value === 'string' && allowedClientProfileIds.has(value as PlaygroundClientProfileId);

const parseScenarioId = (value: unknown): string => {
  if (typeof value !== 'string') {
    throw new PlaygroundApiError('playground_invalid_input');
  }

  const scenarioId = value;

  if (
    scenarioId.length === 0 ||
    scenarioId.length > maxRouteInputStringLength ||
    !scenarioIdPattern.test(scenarioId)
  ) {
    invalidInput();
  }

  return scenarioId;
};

const parseOptionalSandboxTargetId = (value: unknown): string | undefined => {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value === 'string') {
    const targetId = value;

    if (
      targetId.length === 0 ||
      targetId.length > maxRouteInputStringLength ||
      !scenarioIdPattern.test(targetId)
    ) {
      invalidInput();
    }

    return targetId;
  }

  invalidInput();
};

const parseOptionalSandboxConfirmation = (value: unknown): boolean | undefined => {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  invalidInput();
};

export const parsePlaygroundCreateRunRequest = (
  bodyText: string,
): ParsedPlaygroundCreateRunRequest => {
  const body = parseJsonObject(bodyText);

  if (!hasOnlyKeys(body, ['scenarioId', 'clientProfileId'])) {
    invalidInput();
  }

  const scenarioId = parseScenarioId(body.scenarioId);
  const rawClientProfileId = body.clientProfileId ?? 'generic_mcp_client';

  if (!isAllowedClientProfileId(rawClientProfileId)) {
    throw new PlaygroundApiError('playground_invalid_input');
  }

  const clientProfileId: PlaygroundClientProfileId = rawClientProfileId;

  return {
    scenarioId,
    clientProfileId,
  };
};

export const parsePlaygroundCreateStepRequest = (bodyText: string): PlaygroundCreateStepRequest => {
  const body = parseJsonObject(bodyText);

  if (body.action === 'simulate_next_step') {
    if (!hasOnlyKeys(body, ['action'])) {
      invalidInput();
    }

    return {
      action: 'simulate_next_step',
    };
  }

  if (body.action !== 'run_sandbox_step') {
    invalidInput();
  }

  if (!hasOnlyKeys(body, ['action', 'targetId', 'simulateConfirmation'])) {
    invalidInput();
  }

  const targetId = parseOptionalSandboxTargetId(body.targetId);
  const simulateConfirmation = parseOptionalSandboxConfirmation(body.simulateConfirmation);

  return {
    action: 'run_sandbox_step',
    ...(targetId === undefined ? {} : { targetId }),
    ...(simulateConfirmation === undefined ? {} : { simulateConfirmation }),
  };
};
