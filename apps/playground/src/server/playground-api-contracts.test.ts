import { describe, expect, it } from 'vitest';

import {
  parsePlaygroundCreateRunRequest,
  parsePlaygroundCreateStepRequest,
} from './playground-api-contracts.js';
import { PlaygroundApiError } from './playground-api-errors.js';

const expectInvalidInput = (callback: () => unknown) => {
  expect(callback).toThrow(PlaygroundApiError);

  try {
    callback();
  } catch (error) {
    expect(error).toMatchObject({ code: 'playground_invalid_input' });
  }
};

describe('parsePlaygroundCreateRunRequest', () => {
  it('accepts a valid scenario ID with the default client profile', () => {
    expect(parsePlaygroundCreateRunRequest('{"scenarioId":"allowed-tools-call"}')).toEqual({
      scenarioId: 'allowed-tools-call',
      clientProfileId: 'generic_mcp_client',
    });
  });

  it('accepts a valid optional client profile', () => {
    expect(
      parsePlaygroundCreateRunRequest(
        '{"scenarioId":"allowed-tools-call","clientProfileId":"chatgpt_connector_like"}',
      ),
    ).toEqual({
      scenarioId: 'allowed-tools-call',
      clientProfileId: 'chatgpt_connector_like',
    });
  });

  it('rejects malformed JSON as invalid input', () => {
    expectInvalidInput(() => parsePlaygroundCreateRunRequest('{'));
  });

  it('rejects unknown client profiles as invalid input', () => {
    expectInvalidInput(() =>
      parsePlaygroundCreateRunRequest(
        '{"scenarioId":"allowed-tools-call","clientProfileId":"unknown_profile"}',
      ),
    );
  });

  it('rejects oversized fields as invalid input', () => {
    expectInvalidInput(() =>
      parsePlaygroundCreateRunRequest(JSON.stringify({ scenarioId: 'x'.repeat(121) })),
    );
  });
});

describe('parsePlaygroundCreateStepRequest', () => {
  it('accepts only simulate_next_step actions', () => {
    expect(parsePlaygroundCreateStepRequest('{"action":"simulate_next_step"}')).toEqual({
      action: 'simulate_next_step',
    });
  });

  it('accepts sandbox step actions with optional safe inputs', () => {
    expect(
      parsePlaygroundCreateStepRequest(
        '{"action":"run_sandbox_step","targetId":"local_mock_catalog","simulateConfirmation":true}',
      ),
    ).toEqual({
      action: 'run_sandbox_step',
      targetId: 'local_mock_catalog',
      simulateConfirmation: true,
    });

    expect(parsePlaygroundCreateStepRequest('{"action":"run_sandbox_step"}')).toEqual({
      action: 'run_sandbox_step',
    });
  });

  it('rejects unsupported actions as invalid input', () => {
    expectInvalidInput(() => parsePlaygroundCreateStepRequest('{"action":"execute_live_step"}'));
    expectInvalidInput(() => parsePlaygroundCreateStepRequest('{"action":"run_real_tool"}'));
  });

  it('rejects extra fields as invalid input', () => {
    expectInvalidInput(() =>
      parsePlaygroundCreateStepRequest('{"action":"simulate_next_step","rawPrompt":"hello"}'),
    );
    expectInvalidInput(() =>
      parsePlaygroundCreateStepRequest(
        '{"action":"run_sandbox_step","targetId":"local_mock_catalog","rawPrompt":"hello"}',
      ),
    );
  });

  it('rejects unsafe sandbox fields as invalid input', () => {
    expectInvalidInput(() =>
      parsePlaygroundCreateStepRequest(
        JSON.stringify({ action: 'run_sandbox_step', targetId: 'x'.repeat(121) }),
      ),
    );
    expectInvalidInput(() =>
      parsePlaygroundCreateStepRequest(
        '{"action":"run_sandbox_step","targetId":"local mock catalog"}',
      ),
    );
    expectInvalidInput(() =>
      parsePlaygroundCreateStepRequest(
        '{"action":"run_sandbox_step","simulateConfirmation":"true"}',
      ),
    );
    expectInvalidInput(() =>
      parsePlaygroundCreateStepRequest(
        '{"action":"run_sandbox_step","targetId":"Bearer secret"}',
      ),
    );
  });
});
