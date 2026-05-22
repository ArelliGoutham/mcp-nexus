import { describe, expect, it } from 'vitest';

import { createPlaygroundUnsupportedMethodResponse } from './playground-route-methods.js';

type ErrorBodyForTest = {
  readonly ok: false;
  readonly requestId: string;
  readonly error: {
    readonly code: string;
  };
};

const readJson = async <T>(response: Response): Promise<T> => {
  const body: unknown = await response.json();

  return body as T;
};

describe('createPlaygroundUnsupportedMethodResponse', () => {
  it('returns the safe invalid-input envelope with a request ID', async () => {
    const response = createPlaygroundUnsupportedMethodResponse(
      new Request('https://playground.example.test/api/playground/runs', {
        method: 'DELETE',
        headers: {
          'x-request-id': 'unsupported_req_1',
        },
      }),
    );
    const body = await readJson<ErrorBodyForTest>(response);

    expect(response.status).toBe(400);
    expect(response.headers.get('x-playground-request-id')).toBe('unsupported_req_1');
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe('unsupported_req_1');
    expect(body.error.code).toBe('playground_invalid_input');
  });
});
