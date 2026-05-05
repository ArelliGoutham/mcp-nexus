import { loadConfigFromEnv } from '@pine-connect/config';
import type { FastifyInstance } from 'fastify';

import { buildApiApp } from './app.js';

interface StartupFailureReport {
  readonly message: 'API startup failed before logger was available';
  readonly errorName: string;
}

type StartupFailureReporter = (failure: StartupFailureReport) => void;

interface StartApiServerResult {
  readonly status: 'started' | 'failed';
}

const defaultStartupFailureReporter: StartupFailureReporter = (failure) => {
  process.stderr.write(`${JSON.stringify(failure)}\n`);
};

function toStartupFailureReport(error: unknown): StartupFailureReport {
  return {
    message: 'API startup failed before logger was available',
    errorName: error instanceof Error ? error.name : typeof error,
  };
}

function logListenFailure(app: FastifyInstance, error: unknown): void {
  app.log.error(
    {
      errorName: error instanceof Error ? error.name : typeof error,
    },
    'API startup failed',
  );
}

/**
 * Loads configuration, builds the API app, and starts the Fastify listener.
 */
export async function startApiServer(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
  reportStartupFailure: StartupFailureReporter = defaultStartupFailureReporter,
): Promise<StartApiServerResult> {
  let app: FastifyInstance | undefined;

  try {
    const config = loadConfigFromEnv(env);
    app = await buildApiApp(config);

    await app.listen({
      host: config.api.host,
      port: config.api.port,
    });

    return { status: 'started' };
  } catch (error) {
    process.exitCode = 1;

    if (app) {
      logListenFailure(app, error);
    } else {
      reportStartupFailure(toStartupFailureReport(error));
    }

    return { status: 'failed' };
  }
}

if (process.env.NODE_ENV !== 'test') {
  await startApiServer();
}
