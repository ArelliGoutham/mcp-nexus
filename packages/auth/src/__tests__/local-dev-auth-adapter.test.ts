import { describe, expect, it } from 'vitest';
import { LocalDevAuthAdapter } from '../local-dev-auth-adapter.js';

describe('LocalDevAuthAdapter', () => {
  it('creates the deterministic local test identity', async () => {
    const adapter = new LocalDevAuthAdapter();
    const identity = await adapter.authenticateLocalUser();

    expect(identity.authProvider).toBe('dev');
    expect(identity.authSubject).toBe('local-test-user');
    expect(identity.roles).toEqual(['end_user']);
  });
});
