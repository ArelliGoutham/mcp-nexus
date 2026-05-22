import type { PlaygroundRuntimeConfig } from '@pine-connect/playground';

import type { PlaygroundEvidencePreviewResponse } from './playground-api-contracts.js';
import { PlaygroundApiError } from './playground-api-errors.js';
import type {
  PlaygroundRunStore,
  PlaygroundStoredRun,
  PlaygroundStoredRunStep,
} from './playground-run-store.js';
import { assertNoPlaygroundSecretBearingInput } from './playground-secret-redaction.js';

/** Dependencies for the playground evidence preview service. */
export type PlaygroundEvidenceServiceOptions = {
  readonly config: PlaygroundRuntimeConfig;
  readonly store: PlaygroundRunStore;
  readonly now?: () => string | Date;
};

/** Playground-local evidence preview use cases consumed by route handlers. */
export type PlaygroundEvidenceService = {
  readonly getEvidencePreview: (runId: string) => PlaygroundEvidencePreviewResponse;
};

const toIsoTimestamp = (value: string | Date): string =>
  value instanceof Date ? value.toISOString() : new Date(value).toISOString();

const byteLength = (value: unknown): number => Buffer.byteLength(JSON.stringify(value), 'utf8');

const assertRuntimeGate = (config: PlaygroundRuntimeConfig): void => {
  if (!config.enabled) {
    throw new PlaygroundApiError('playground_disabled');
  }

  if (config.allowProductionExecution || config.executionMode !== 'simulation') {
    throw new PlaygroundApiError('playground_unsafe_mode');
  }

  if (config.authMode !== 'disabled') {
    throw new PlaygroundApiError('playground_unauthorized');
  }
};

const toEvidenceStep = (step: PlaygroundStoredRunStep) => ({
  id: step.id,
  index: step.index,
  scenarioStepId: step.scenarioStepId,
  label: step.label,
  kind: step.kind,
  decision: step.decision,
  reasonCode: step.reasonCode,
  mcpMessages: step.mcpMessages,
  trace: step.trace,
  createdAt: step.createdAt,
});

const computeEvidenceByteLength = (
  evidenceWithoutByteLength: Omit<
    PlaygroundEvidencePreviewResponse['evidence'],
    'byteLength'
  >,
): number => {
  let byteCount = 0;

  for (;;) {
    const nextByteCount = byteLength({
      ...evidenceWithoutByteLength,
      byteLength: byteCount,
    });

    if (nextByteCount === byteCount) {
      return byteCount;
    }

    byteCount = nextByteCount;
  }
};

const createEvidence = (
  run: PlaygroundStoredRun,
  generatedAt: string,
): PlaygroundEvidencePreviewResponse['evidence'] => {
  const evidenceWithoutByteLength = {
    title: 'Synthetic evidence preview',
    format: 'playground-sanitized-json',
    generatedAt,
    summary: {
      scenarioId: run.scenarioId,
      clientProfileId: run.clientProfileId,
      runId: run.id,
      stepCount: run.stepCount,
      status: run.status,
    },
    steps: run.steps.map(toEvidenceStep),
  } as const;
  const evidence = {
    ...evidenceWithoutByteLength,
    byteLength: computeEvidenceByteLength(evidenceWithoutByteLength),
  };

  assertNoPlaygroundSecretBearingInput(evidence);

  return evidence;
};

/** Creates sanitized evidence previews from the bounded playground run store. */
export const createPlaygroundEvidenceService = (
  options: PlaygroundEvidenceServiceOptions,
): PlaygroundEvidenceService => {
  const now = options.now ?? (() => new Date());

  return {
    getEvidencePreview(runId) {
      assertRuntimeGate(options.config);

      const run = options.store.getRun(runId);

      if (!run) {
        throw new PlaygroundApiError('playground_not_found');
      }

      const evidence = createEvidence(run, toIsoTimestamp(now()));

      if (evidence.byteLength > options.config.maxEvidenceBytes) {
        throw new PlaygroundApiError('playground_evidence_too_large');
      }

      return {
        run: {
          id: run.id,
          scenarioId: run.scenarioId,
          clientProfileId: run.clientProfileId,
          status: run.status,
          createdAt: run.createdAt,
          updatedAt: run.updatedAt,
          stepCount: run.stepCount,
          maxSteps: run.maxSteps,
          evidenceBytes: evidence.byteLength,
        },
        evidence,
      };
    },
  };
};
