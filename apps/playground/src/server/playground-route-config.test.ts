import { describe, expect, it } from 'vitest';

import { loadPlaygroundRouteConfig } from './playground-route-config.js';

const requiredEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  PLAYGROUND_PUBLIC_BASE_URL: 'https://playground.example.test',
  PLAYGROUND_API_BASE_URL: 'https://api.example.test',
  PLAYGROUND_SERVICE_AUDIENCE: 'pine-connect-playground-test',
  PLAYGROUND_ENABLED: 'true',
  PLAYGROUND_AUTH_MODE: 'disabled',
  PLAYGROUND_EXECUTION_MODE: 'simulation',
  PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'false',
  PLAYGROUND_MAX_RUN_STEPS: '3',
  PLAYGROUND_MAX_EVIDENCE_BYTES: '262144',
};

describe('loadPlaygroundRouteConfig', () => {
  it('loads the safe playground runtime config for route handlers', () => {
    expect(loadPlaygroundRouteConfig(requiredEnv)).toMatchObject({
      enabled: true,
      authMode: 'disabled',
      executionMode: 'simulation',
      allowProductionExecution: false,
      maxRunSteps: 3,
    });
  });

  it('preserves unsafe mode as typed config so routes can return a safe 403', () => {
    expect(
      loadPlaygroundRouteConfig({
        ...requiredEnv,
        PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'true',
      }),
    ).toMatchObject({
      enabled: true,
      executionMode: 'simulation',
      allowProductionExecution: true,
    });
  });
});
