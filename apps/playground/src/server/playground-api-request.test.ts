import { describe, expect, it } from 'vitest';

import { createPlaygroundRequestContext } from './playground-api-request.js';

describe('createPlaygroundRequestContext', () => {
  it('reuses a short safe inbound x-request-id', () => {
    const request = new Request('https://playground.local/api/playground/runs', {
      headers: {
        'x-request-id': 'req-ABC_123.456:local',
      },
    });

    const context = createPlaygroundRequestContext(request, {
      idFactory: () => 'generated_should_not_be_used',
    });

    expect(context.requestId).toBe('req-ABC_123.456:local');
  });

  it('replaces unsafe inbound x-request-id values', () => {
    const request = new Request('https://playground.local/api/playground/runs', {
      headers: {
        'x-request-id': 'Bearer raw-token-value',
      },
    });

    const context = createPlaygroundRequestContext(request, {
      idFactory: () => 'safe_generated_id',
    });

    expect(context.requestId).toBe('pgreq_safe_generated_id');
  });

  it.each([
    'Bearer',
    'api_key',
    'req_api_key_abc',
    'access_token',
    'req_access_token_abc',
    'auth_code',
    'req_auth_code_abc',
    'authorization_code',
    'run_authorization_code_1',
  ])('replaces secret-bearing but pattern-safe inbound x-request-id value %s', (requestId) => {
      const request = new Request('https://playground.local/api/playground/runs', {
        headers: {
          'x-request-id': requestId,
        },
      });

      const context = createPlaygroundRequestContext(request, {
        idFactory: () => 'safe_generated_id',
      });

      expect(context.requestId).toBe('pgreq_safe_generated_id');
  });

  it('generates pgreq-prefixed request IDs when no inbound ID is present', () => {
    const request = new Request('https://playground.local/api/playground/runs');

    const context = createPlaygroundRequestContext(request, {
      idFactory: () => 'safe_generated_id',
    });

    expect(context.requestId).toBe('pgreq_safe_generated_id');
  });
});
