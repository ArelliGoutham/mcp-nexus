import { describe, expect, it } from 'vitest';
import { resolveEffectiveToolPermission } from '../permission-service.js';

const baseInput = {
  connectionStatus: 'active',
  explicitPermission: null,
} as const;

describe('resolveEffectiveToolPermission', () => {
  it('allows active connections when the default is allow after connection and no explicit permission exists', () => {
    expect(
      resolveEffectiveToolPermission({
        ...baseInput,
        defaultPermission: 'allow_after_connection',
      }),
    ).toEqual({ permission: 'allow', source: 'default_allow_after_connection' });
  });

  it('denies active connections when the default asks the user and no explicit permission exists', () => {
    expect(
      resolveEffectiveToolPermission({
        ...baseInput,
        defaultPermission: 'ask_user',
      }),
    ).toEqual({ permission: 'deny', source: 'default_ask_user' });
  });
});
