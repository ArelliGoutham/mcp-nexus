import { describe, expect, it } from 'vitest';

import {
  assertNoPlaygroundSecretBearingInput,
  hasPlaygroundSecretBearingInput,
} from './playground-secret-redaction.js';
import { PlaygroundApiError } from './playground-api-errors.js';

const secretBearingValues = [
  'Authorization: Bearer token-value',
  'refresh_token=token-value',
  'access_token=token-value',
  'req_access_token_abc',
  'auth_code=code-value',
  'req_auth_code_abc',
  'authorization_code=code-value',
  'run_authorization_code_1',
  'api_key=token-value',
  'req_api_key_abc',
  'set-cookie: session=value',
  'cookie: session=value',
  'password=hunter2',
  'req_password_abc',
  'private key starts here',
  'postgres://user:pass@localhost/db',
  'postgresql://user:pass@localhost/db',
  'redis://localhost:6379',
  'rediss://localhost:6379',
] as const;

describe('playground secret-bearing input detection', () => {
  it.each(secretBearingValues)('detects %s', (value) => {
    expect(hasPlaygroundSecretBearingInput({ nested: value })).toBe(true);
  });

  it('allows synthetic safe playground input', () => {
    expect(
      hasPlaygroundSecretBearingInput({
        scenarioId: 'allowed-tools-call',
        clientProfileId: 'generic_mcp_client',
      }),
    ).toBe(false);
  });

  it('rejects secret-bearing values with a safe invalid-input error', () => {
    expect(() =>
      assertNoPlaygroundSecretBearingInput({ authorization: 'Bearer token-value' }),
    ).toThrow(PlaygroundApiError);

    try {
      assertNoPlaygroundSecretBearingInput({ authorization: 'Bearer token-value' });
    } catch (error) {
      expect(error).toMatchObject({ code: 'playground_invalid_input' });
      expect(String(error)).not.toMatch(/Bearer token-value/i);
    }
  });

  it('rejects the bearer keyword even without an inline token', () => {
    expect(hasPlaygroundSecretBearingInput({ scenarioId: 'Bearer' })).toBe(true);
  });
});
