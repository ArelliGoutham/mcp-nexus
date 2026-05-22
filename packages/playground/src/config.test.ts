import { describe, expect, it } from 'vitest';

import {
  defaultPlaygroundRuntimeConfig,
  loadPlaygroundRuntimeConfig,
  parsePlaygroundBoolean,
  parsePlaygroundInteger,
} from './config.js';

const requiredPlaygroundEnv = {
  PLAYGROUND_PUBLIC_BASE_URL: 'https://playground.example.com',
  PLAYGROUND_API_BASE_URL: 'https://api.example.com',
  PLAYGROUND_SERVICE_AUDIENCE: 'pine-connect-playground',
} satisfies NodeJS.ProcessEnv;

const requiredVariables = [
  'PLAYGROUND_PUBLIC_BASE_URL',
  'PLAYGROUND_API_BASE_URL',
  'PLAYGROUND_SERVICE_AUDIENCE',
] as const;

const validSandboxTarget = {
  id: 'local_mock_catalog',
  label: 'Local mock catalog',
  providerProfile: 'mock_provider',
  transport: 'mock',
  sandboxSafe: true,
  allowedTools: ['mock_search_records'],
  restrictedTools: ['mock_delete_record'],
  timeoutMs: 250,
};

function withoutRequiredVariable(
  variableName: (typeof requiredVariables)[number],
): NodeJS.ProcessEnv {
  const env = { ...requiredPlaygroundEnv };
  delete env[variableName];
  return env;
}

describe('playground runtime config', () => {
  it('keeps defaults only for non-deployment values', () => {
    expect(defaultPlaygroundRuntimeConfig).not.toHaveProperty('publicBaseUrl');
    expect(defaultPlaygroundRuntimeConfig).not.toHaveProperty('apiBaseUrl');
    expect(defaultPlaygroundRuntimeConfig).not.toHaveProperty('serviceAudience');
    expect(loadPlaygroundRuntimeConfig(requiredPlaygroundEnv)).toEqual({
      ...defaultPlaygroundRuntimeConfig,
      publicBaseUrl: 'https://playground.example.com',
      apiBaseUrl: 'https://api.example.com',
      serviceAudience: 'pine-connect-playground',
    });
  });

  it('fails closed when required deployment values are missing', () => {
    for (const variableName of requiredVariables) {
      expect(() => loadPlaygroundRuntimeConfig(withoutRequiredVariable(variableName))).toThrow(
        `${variableName} is required.`,
      );
    }
  });

  it('fails closed when required deployment values are empty', () => {
    for (const variableName of requiredVariables) {
      expect(() =>
        loadPlaygroundRuntimeConfig({
          ...requiredPlaygroundEnv,
          [variableName]: '   ',
        }),
      ).toThrow(`${variableName} is required.`);
    }
  });

  it('loads explicit playground values from env', () => {
    expect(
      loadPlaygroundRuntimeConfig({
        PLAYGROUND_ENABLED: 'true',
        PLAYGROUND_PUBLIC_BASE_URL: 'https://playground.dev.example.com/',
        PLAYGROUND_API_BASE_URL: 'https://api.dev.example.com/',
        PLAYGROUND_AUTH_MODE: 'oauth',
        PLAYGROUND_EXECUTION_MODE: 'sandbox',
        PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'false',
        PLAYGROUND_EVIDENCE_TTL_DAYS: '3',
        PLAYGROUND_MAX_RUN_STEPS: '25',
        PLAYGROUND_MAX_EVIDENCE_BYTES: '131072',
        PLAYGROUND_SANDBOX_DEFAULT_TIMEOUT_MS: '500',
        PLAYGROUND_SANDBOX_TARGETS_JSON: JSON.stringify([validSandboxTarget]),
        PLAYGROUND_SERVICE_AUDIENCE: 'pine-connect-playground-dev',
      }),
    ).toEqual({
      enabled: true,
      publicBaseUrl: 'https://playground.dev.example.com',
      apiBaseUrl: 'https://api.dev.example.com',
      authMode: 'oauth',
      executionMode: 'sandbox',
      allowProductionExecution: false,
      evidenceTtlDays: 3,
      maxRunSteps: 25,
      maxEvidenceBytes: 131072,
      sandboxDefaultTimeoutMs: 500,
      sandboxTargets: [validSandboxTarget],
      serviceAudience: 'pine-connect-playground-dev',
    });
  });

  it('normalizes explicit origins', () => {
    expect(
      loadPlaygroundRuntimeConfig({
        ...requiredPlaygroundEnv,
        PLAYGROUND_PUBLIC_BASE_URL: 'https://PLAYGROUND.example.com:443/',
        PLAYGROUND_API_BASE_URL: 'http://API.example.com:80/',
      }),
    ).toMatchObject({
      publicBaseUrl: 'https://playground.example.com',
      apiBaseUrl: 'http://api.example.com',
    });
  });

  it('rejects malformed base URL origins', () => {
    expect(() =>
      loadPlaygroundRuntimeConfig({
        ...requiredPlaygroundEnv,
        PLAYGROUND_PUBLIC_BASE_URL: 'not-a-url',
      }),
    ).toThrow(/PLAYGROUND_PUBLIC_BASE_URL/u);

    expect(() =>
      loadPlaygroundRuntimeConfig({
        ...requiredPlaygroundEnv,
        PLAYGROUND_API_BASE_URL: 'not-a-url',
      }),
    ).toThrow(/PLAYGROUND_API_BASE_URL/u);
  });

  it('rejects unsupported base URL schemes', () => {
    expect(() =>
      loadPlaygroundRuntimeConfig({
        ...requiredPlaygroundEnv,
        PLAYGROUND_PUBLIC_BASE_URL: 'ftp://example.com',
      }),
    ).toThrow(/PLAYGROUND_PUBLIC_BASE_URL/u);

    expect(() =>
      loadPlaygroundRuntimeConfig({
        ...requiredPlaygroundEnv,
        PLAYGROUND_API_BASE_URL: 'ftp://example.com',
      }),
    ).toThrow(/PLAYGROUND_API_BASE_URL/u);
  });

  it('keeps production execution disabled by default and when explicitly false', () => {
    expect(loadPlaygroundRuntimeConfig(requiredPlaygroundEnv).allowProductionExecution).toBe(false);
    expect(
      loadPlaygroundRuntimeConfig({
        ...requiredPlaygroundEnv,
        PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'false',
      }).allowProductionExecution,
    ).toBe(false);
    expect(
      loadPlaygroundRuntimeConfig({
        ...requiredPlaygroundEnv,
        PLAYGROUND_EXECUTION_MODE: 'sandbox',
      }).allowProductionExecution,
    ).toBe(false);
  });

  it('fails closed when production execution is requested', () => {
    expect(() =>
      loadPlaygroundRuntimeConfig({
        ...requiredPlaygroundEnv,
        PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'true',
      }),
    ).toThrow(
      'PLAYGROUND_ALLOW_PRODUCTION_EXECUTION=true is not supported in Slice 95; production execution must remain false.',
    );
  });

  it('rejects unsupported enum values', () => {
    expect(() =>
      loadPlaygroundRuntimeConfig({
        ...requiredPlaygroundEnv,
        PLAYGROUND_AUTH_MODE: 'password',
      }),
    ).toThrow(/PLAYGROUND_AUTH_MODE/u);

    expect(() =>
      loadPlaygroundRuntimeConfig({
        ...requiredPlaygroundEnv,
        PLAYGROUND_EXECUTION_MODE: 'live',
      }),
    ).toThrow(/PLAYGROUND_EXECUTION_MODE/u);
  });

  it('parses booleans strictly', () => {
    expect(parsePlaygroundBoolean(undefined, false, 'PLAYGROUND_ENABLED')).toBe(false);
    expect(parsePlaygroundBoolean('true', false, 'PLAYGROUND_ENABLED')).toBe(true);
    expect(parsePlaygroundBoolean('false', true, 'PLAYGROUND_ENABLED')).toBe(false);
    expect(() => parsePlaygroundBoolean('yes', false, 'PLAYGROUND_ENABLED')).toThrow(
      /PLAYGROUND_ENABLED/u,
    );
  });

  it('parses positive integers with lower and upper bounds', () => {
    expect(parsePlaygroundInteger(undefined, 7, 'PLAYGROUND_EVIDENCE_TTL_DAYS', 1, 30)).toBe(7);
    expect(parsePlaygroundInteger('10', 7, 'PLAYGROUND_EVIDENCE_TTL_DAYS', 1, 30)).toBe(10);
    expect(() => parsePlaygroundInteger('0', 7, 'PLAYGROUND_EVIDENCE_TTL_DAYS', 1, 30)).toThrow(
      /PLAYGROUND_EVIDENCE_TTL_DAYS/u,
    );
    expect(() => parsePlaygroundInteger('31', 7, 'PLAYGROUND_EVIDENCE_TTL_DAYS', 1, 30)).toThrow(
      /PLAYGROUND_EVIDENCE_TTL_DAYS/u,
    );
  });

  it('defaults sandbox config to a short timeout with no configured targets', () => {
    expect(loadPlaygroundRuntimeConfig(requiredPlaygroundEnv)).toMatchObject({
      sandboxDefaultTimeoutMs: 250,
      sandboxTargets: [],
    });
  });

  it('parses sandbox timeout within bounded local execution limits', () => {
    expect(
      loadPlaygroundRuntimeConfig({
        ...requiredPlaygroundEnv,
        PLAYGROUND_SANDBOX_DEFAULT_TIMEOUT_MS: '1',
      }).sandboxDefaultTimeoutMs,
    ).toBe(1);
    expect(
      loadPlaygroundRuntimeConfig({
        ...requiredPlaygroundEnv,
        PLAYGROUND_SANDBOX_DEFAULT_TIMEOUT_MS: '5000',
      }).sandboxDefaultTimeoutMs,
    ).toBe(5000);

    for (const rawValue of ['0', '5001', '250.5', 'abc']) {
      expect(() =>
        loadPlaygroundRuntimeConfig({
          ...requiredPlaygroundEnv,
          PLAYGROUND_SANDBOX_DEFAULT_TIMEOUT_MS: rawValue,
        }),
      ).toThrow(/PLAYGROUND_SANDBOX_DEFAULT_TIMEOUT_MS/u);
    }
  });

  it('parses valid mock sandbox target config', () => {
    expect(
      loadPlaygroundRuntimeConfig({
        ...requiredPlaygroundEnv,
        PLAYGROUND_SANDBOX_TARGETS_JSON: JSON.stringify([validSandboxTarget]),
      }).sandboxTargets,
    ).toEqual([validSandboxTarget]);
  });

  it('rejects malformed sandbox target JSON and unsupported target collections', () => {
    const tooManyTargets = Array.from({ length: 21 }, (_, index) => ({
      ...validSandboxTarget,
      id: `local_mock_${index}`,
    }));

    for (const rawValue of [
      '{',
      '{}',
      JSON.stringify(tooManyTargets),
    ]) {
      expect(() =>
        loadPlaygroundRuntimeConfig({
          ...requiredPlaygroundEnv,
          PLAYGROUND_SANDBOX_TARGETS_JSON: rawValue,
        }),
      ).toThrow(/PLAYGROUND_SANDBOX_TARGETS_JSON/u);
    }
  });

  it('rejects unsafe sandbox target shapes', () => {
    const invalidTargets = [
      { ...validSandboxTarget, transport: 'http' },
      { ...validSandboxTarget, sandboxSafe: 'true' },
      { ...validSandboxTarget, id: 'local mock' },
      { ...validSandboxTarget, providerProfile: 'mock provider' },
      { ...validSandboxTarget, allowedTools: ['mock search'] },
      {
        ...validSandboxTarget,
        allowedTools: Array.from({ length: 51 }, (_, index) => `tool_${index}`),
      },
      { ...validSandboxTarget, restrictedTools: ['mock_delete_record'], timeoutMs: 0 },
      { ...validSandboxTarget, timeoutMs: 5001 },
      { ...validSandboxTarget, clientSecret: 'do-not-load' },
      { ...validSandboxTarget, headers: { authorization: 'Bearer token' } },
      { ...validSandboxTarget, label: 'Bearer abcdefghijklmnop' },
      { ...validSandboxTarget, allowedTools: ['access_token'] },
    ];

    for (const target of invalidTargets) {
      expect(() =>
        loadPlaygroundRuntimeConfig({
          ...requiredPlaygroundEnv,
          PLAYGROUND_SANDBOX_TARGETS_JSON: JSON.stringify([target]),
        }),
      ).toThrow(/PLAYGROUND_SANDBOX_TARGETS_JSON/u);
    }
  });
});
