import { describe, expect, it } from 'vitest';

import {
  PlaygroundApiError,
  type PlaygroundApiErrorBody,
  createPlaygroundApiErrorResponse,
  playgroundApiErrorDefinitions,
} from './playground-api-errors.js';

const readPlaygroundApiErrorBody = async (response: Response): Promise<PlaygroundApiErrorBody> => {
  const body: unknown = await response.json();

  return body as PlaygroundApiErrorBody;
};

describe('playground API error mapping', () => {
  it.each([
    [
      'playground_disabled',
      403,
      'Set PLAYGROUND_ENABLED=true for this standalone service.',
    ],
    [
      'playground_unauthorized',
      401,
      'A playground request authorization header is required.',
    ],
    [
      'playground_unsafe_mode',
      403,
      'Production execution and external provider calls are blocked in Slice 100.',
    ],
    ['playground_not_found', 404, 'The requested playground resource was not found.'],
    [
      'playground_invalid_input',
      400,
      'The request body does not match the playground route contract.',
    ],
    ['playground_max_steps', 409, 'The run reached its configured step limit.'],
    [
      'playground_evidence_too_large',
      413,
      'The sanitized evidence preview exceeds the configured byte limit.',
    ],
    [
      'playground_sandbox_blocked',
      409,
      'Sandbox execution was blocked by playground safety gates.',
    ],
    [
      'playground_sandbox_timeout',
      504,
      'Sandbox execution did not finish within the configured timeout.',
    ],
  ] as const)(
    'maps %s to the exact safe response contract',
    async (code, status, safeReason) => {
      const response = createPlaygroundApiErrorResponse(
        new PlaygroundApiError(code, 'raw provider token Bearer should not echo'),
        { requestId: 'pgreq_test_request' },
      );
      const body = await readPlaygroundApiErrorBody(response);

      expect(response.status).toBe(status);
      expect(response.headers.get('content-type')).toContain('application/json');
      expect(response.headers.get('x-playground-request-id')).toBe('pgreq_test_request');
      expect(body).toEqual({
        ok: false,
        requestId: 'pgreq_test_request',
        error: {
          code,
          message: playgroundApiErrorDefinitions[code].message,
          safeReason,
        },
      });
      expect(JSON.stringify(body)).not.toMatch(/Bearer|raw provider token/i);
    },
  );
});
