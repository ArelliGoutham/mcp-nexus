import { describe, expect, it } from 'vitest';
import * as vaultPackage from '../index.js';

describe('vault package boundary', () => {
  it('exports cipher primitives and the real service without pass-through leaks', () => {
    expect(vaultPackage).toHaveProperty('LocalTokenCipher');
    expect(vaultPackage).toHaveProperty('VaultTokenService');
    expect(vaultPackage).not.toHaveProperty('getCipher');
    expect(vaultPackage).not.toHaveProperty('getRepository');
  });
});
