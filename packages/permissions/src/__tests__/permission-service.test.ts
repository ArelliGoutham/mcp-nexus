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

  it('uses explicit allow decisions before defaults', () => {
    expect(
      resolveEffectiveToolPermission({
        ...baseInput,
        defaultPermission: 'deny',
        explicitPermission: 'allow',
      }),
    ).toEqual({ permission: 'allow', source: 'explicit_allow' });
  });

  it('uses explicit deny decisions before defaults', () => {
    expect(
      resolveEffectiveToolPermission({
        ...baseInput,
        defaultPermission: 'allow_after_connection',
        explicitPermission: 'deny',
      }),
    ).toEqual({ permission: 'deny', source: 'explicit_deny' });
  });

  it('denies inactive connections before explicit or default permissions', () => {
    expect(
      resolveEffectiveToolPermission({
        connectionStatus: 'revoked_by_user',
        defaultPermission: 'allow_after_connection',
        explicitPermission: 'allow',
      }),
    ).toEqual({ permission: 'deny', source: 'inactive_connection' });
  });

  it('denies active connections when default permission is deny and no explicit permission exists', () => {
    expect(
      resolveEffectiveToolPermission({
        ...baseInput,
        defaultPermission: 'deny',
      }),
    ).toEqual({ permission: 'deny', source: 'default_deny' });
  });
});
