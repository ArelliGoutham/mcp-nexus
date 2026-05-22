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

  it('rejects unsupported actions as invalid input', () => {
    expectInvalidInput(() => parsePlaygroundCreateStepRequest('{"action":"execute_live_step"}'));
  });

  it('rejects extra fields as invalid input', () => {
    expectInvalidInput(() =>
      parsePlaygroundCreateStepRequest('{"action":"simulate_next_step","rawPrompt":"hello"}'),
    );
  });
});
