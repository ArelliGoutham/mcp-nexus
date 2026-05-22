import { randomUUID } from 'node:crypto';

import { PlaygroundApiError } from './playground-api-errors.js';
import { assertNoPlaygroundSecretBearingInput } from './playground-secret-redaction.js';

export type PlaygroundRunStatus = 'created' | 'running' | 'completed' | 'blocked';

export type PlaygroundStoredRunStep = {
  id: string;
  index: number;
  scenarioStepId: string;
  label: string;
  kind: string;
  decision: string;
  reasonCode: string;
  mcpMessages: unknown[];
  trace: unknown[];
  createdAt: string;
};

export type PlaygroundStoredRun = {
  id: string;
  scenarioId: string;
  clientProfileId: string;
  status: PlaygroundRunStatus;
  createdAt: string;
  updatedAt: string;
  stepCount: number;
  maxSteps: number;
  evidenceBytes: number;
  steps: PlaygroundStoredRunStep[];
};

export type PlaygroundCreateRunInput = {
  readonly scenarioId: string;
  readonly clientProfileId: string;
};

export type PlaygroundAddRunStepInput = {
  readonly scenarioStepId: string;
  readonly label: string;
  readonly kind: string;
  readonly decision: string;
  readonly reasonCode: string;
  readonly mcpMessages: readonly unknown[];
  readonly trace: readonly unknown[];
};

export type PlaygroundRunStoreOptions = {
  readonly maxRunSteps: number;
  readonly maxRuns?: number;
  readonly idFactory?: () => string;
  readonly now?: () => string | Date;
};

export type PlaygroundRunStore = {
  readonly createRun: (input: PlaygroundCreateRunInput) => PlaygroundStoredRun;
  readonly getRun: (runId: string) => PlaygroundStoredRun | undefined;
  readonly addStep: (
    runId: string,
    input: PlaygroundAddRunStepInput,
  ) => PlaygroundStoredRunStep;
};

const toIsoTimestamp = (value: string | Date): string =>
  value instanceof Date ? value.toISOString() : new Date(value).toISOString();

const serializeJson = (value: unknown): string => {
  try {
    return JSON.stringify(value);
  } catch {
    throw new PlaygroundApiError('playground_invalid_input');
  }
};

const cloneJson = <T>(value: T): T => JSON.parse(serializeJson(value)) as T;

const cloneUnknownArray = (value: readonly unknown[]): unknown[] => cloneJson([...value]);

const copyRun = (run: PlaygroundStoredRun): PlaygroundStoredRun => cloneJson(run);

const maxRunFieldLength = 120;
const maxStepFieldLength = 240;
const maxStoredPayloadBytes = 8_192;
const defaultMaxRuns = 1_000;
const maxStoredRuns = 10_000;

const byteLength = (value: unknown): number => Buffer.byteLength(serializeJson(value), 'utf8');

const assertBoundedString = (value: string, maxLength: number): void => {
  if (value.length === 0 || value.length > maxLength) {
    throw new PlaygroundApiError('playground_invalid_input');
  }
};

const assertPayloadBounds = (value: unknown): void => {
  if (byteLength(value) > maxStoredPayloadBytes) {
    throw new PlaygroundApiError('playground_invalid_input');
  }
};

const assertMaxRunSteps = (value: number): void => {
  if (!Number.isSafeInteger(value) || value < 1 || value > 500) {
    throw new PlaygroundApiError('playground_invalid_input');
  }
};

const assertMaxRuns = (value: number): void => {
  if (!Number.isSafeInteger(value) || value < 1 || value > maxStoredRuns) {
    throw new PlaygroundApiError('playground_invalid_input');
  }
};

export const createPlaygroundRunStore = (
  options: PlaygroundRunStoreOptions,
): PlaygroundRunStore => {
  const runs = new Map<string, PlaygroundStoredRun>();
  const idFactory = options.idFactory ?? randomUUID;
  const now = options.now ?? (() => new Date());
  const maxRunSteps = options.maxRunSteps;
  const maxRuns = options.maxRuns ?? defaultMaxRuns;

  assertMaxRunSteps(maxRunSteps);
  assertMaxRuns(maxRuns);

  const getTimestamp = (): string => toIsoTimestamp(now());
  const evictOldestRunIfFull = (): void => {
    if (runs.size < maxRuns) {
      return;
    }

    const oldestRunId = runs.keys().next().value;

    if (oldestRunId) {
      runs.delete(oldestRunId);
    }
  };

  return {
    createRun(input) {
      assertNoPlaygroundSecretBearingInput(input);
      assertBoundedString(input.scenarioId, maxRunFieldLength);
      assertBoundedString(input.clientProfileId, maxRunFieldLength);

      const createdAt = getTimestamp();
      const run: PlaygroundStoredRun = {
        id: idFactory(),
        scenarioId: input.scenarioId,
        clientProfileId: input.clientProfileId,
        status: 'created',
        createdAt,
        updatedAt: createdAt,
        stepCount: 0,
        maxSteps: maxRunSteps,
        evidenceBytes: 0,
        steps: [],
      };

      assertNoPlaygroundSecretBearingInput(run);
      evictOldestRunIfFull();
      runs.set(run.id, copyRun(run));

      return copyRun(run);
    },

    getRun(runId) {
      const run = runs.get(runId);

      return run ? copyRun(run) : undefined;
    },

    addStep(runId, input) {
      assertNoPlaygroundSecretBearingInput(input);
      assertBoundedString(input.scenarioStepId, maxRunFieldLength);
      assertBoundedString(input.label, maxStepFieldLength);
      assertBoundedString(input.kind, maxRunFieldLength);
      assertBoundedString(input.decision, maxRunFieldLength);
      assertBoundedString(input.reasonCode, maxRunFieldLength);
      assertPayloadBounds(input.mcpMessages);
      assertPayloadBounds(input.trace);

      const run = runs.get(runId);

      if (!run) {
        throw new PlaygroundApiError('playground_not_found');
      }

      if (run.stepCount >= run.maxSteps) {
        throw new PlaygroundApiError('playground_max_steps');
      }

      const createdAt = getTimestamp();
      const step: PlaygroundStoredRunStep = {
        id: idFactory(),
        index: run.stepCount,
        scenarioStepId: input.scenarioStepId,
        label: input.label,
        kind: input.kind,
        decision: input.decision,
        reasonCode: input.reasonCode,
        mcpMessages: cloneUnknownArray(input.mcpMessages),
        trace: cloneUnknownArray(input.trace),
        createdAt,
      };

      assertNoPlaygroundSecretBearingInput(step);

      run.steps.push(cloneJson(step));
      run.stepCount = run.steps.length;
      run.status = run.status === 'created' ? 'running' : run.status;
      run.updatedAt = createdAt;

      return cloneJson(step);
    },
  };
};
