import { describe, expect, it } from 'vitest';
import { assertExpectedState } from '../auth/keycloak-auth-adapter.js';

describe('assertExpectedState', () => {
  it('rejects a callback state that does not match the expected state', () => {
    expect(() =>
      assertExpectedState({
        state: 'callback-state',
        expectedState: 'stored-state',
      }),
    ).toThrow('Invalid Keycloak callback state.');
  });

  it('accepts a callback state that matches the expected state', () => {
    expect(() =>
      assertExpectedState({
        state: 'stored-state',
        expectedState: 'stored-state',
      }),
    ).not.toThrow();
  });
});
