import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runLocalE2eSmoke } from './local-e2e-demo-smoke.mjs';

export const demoReadinessSuccessMessage = 'Pine Connect demo readiness passed';

/**
 * Formats sanitized demo-readiness step events into operator-facing evidence.
 */
export function formatDemoReadinessReport(steps) {
  const normalizedSteps = normalizeDemoSteps(steps);
  const lines = [
    'Pine Connect Demo Readiness',
    '',
    ...normalizedSteps.map(
      (step, index) => `${index + 1}. ${step.status.toUpperCase()} ${step.label}`,
    ),
    '',
    demoReadinessSuccessMessage,
  ];
  const report = lines.join('\n');
  assertNoSensitiveDemoOutput(report);
  return report;
}

/**
 * Runs the local fixture-backed smoke path and logs a sanitized readiness report.
 */
export async function runDemoReadinessReport(options = {}) {
  const env = options.env ?? process.env;
  const logger = options.logger ?? console;
  const steps = [];

  await runLocalE2eSmoke({
    ...options,
    env: {
      ...env,
      PINE_LOCAL_MCP_FIXTURE_AUTO_START: 'true',
    },
    logger: { log: () => {} },
    onStep: (step) => steps.push(step),
  });

  logger.log(formatDemoReadinessReport(steps));
}

function normalizeDemoSteps(steps) {
  if (!Array.isArray(steps)) {
    assertNoSensitiveDemoOutput(JSON.stringify(steps ?? null));
    throw new Error('demo report steps must be an array');
  }

  return steps.map((step) => {
    assertNoSensitiveDemoOutput(JSON.stringify(step ?? null));

    if (typeof step?.status !== 'string') {
      throw new Error('demo report step status must be a string');
    }

    if (typeof step.label !== 'string') {
      throw new Error('demo report step label must be a string');
    }

    return {
      label: step.label,
      status: step.status,
    };
  });
}

function assertNoSensitiveDemoOutput(value) {
  const serialized = String(value).toLowerCase();

  for (const forbidden of [
    'access_token',
    'refresh_token',
    'authorization',
    'bearer ',
    'cookie',
    'pine_connect_session=',
    'client_secret',
    'token',
    'secret',
    'ciphertext',
    'deep-link session',
  ]) {
    if (serialized.includes(forbidden)) {
      throw new Error(`demo report contains sensitive text: ${forbidden}`);
    }
  }
}

function isCliEntrypoint() {
  return (
    process.argv[1] !== undefined &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
  );
}

if (isCliEntrypoint()) {
  runDemoReadinessReport().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
