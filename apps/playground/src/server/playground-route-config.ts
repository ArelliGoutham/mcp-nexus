import { loadPlaygroundRuntimeConfig, type PlaygroundRuntimeConfig } from '@pine-connect/playground';

/**
 * Route handlers need to classify unsafe production-mode requests as a safe API
 * error instead of allowing the shared package parser to throw an untyped 500.
 */
export const loadPlaygroundRouteConfig = (
  env: NodeJS.ProcessEnv = process.env,
): PlaygroundRuntimeConfig => {
  if (env.PLAYGROUND_ALLOW_PRODUCTION_EXECUTION === 'true') {
    return {
      ...loadPlaygroundRuntimeConfig({
        ...env,
        PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'false',
      }),
      allowProductionExecution: true,
    };
  }

  return loadPlaygroundRuntimeConfig(env);
};
