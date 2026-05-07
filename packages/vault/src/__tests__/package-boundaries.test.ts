import { describe, expect, it } from 'vitest';
import * as vaultPackage from '../index.js';

describe('vault package boundary', () => {
  it('exports cipher primitives without pass-through service placeholders', () => {
    expect(vaultPackage).toHaveProperty('LocalTokenCipher');
    expect(vaultPackage).not.toHaveProperty('VaultTokenService');
  });
});
