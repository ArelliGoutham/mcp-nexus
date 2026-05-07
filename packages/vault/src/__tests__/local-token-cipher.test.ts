import { describe, expect, it } from 'vitest';
import { LocalTokenCipher } from '../local-token-cipher.js';

describe('LocalTokenCipher', () => {
  it('encrypts and decrypts tokens with AES-GCM bound to context without leaking plaintext', async () => {
    const cipher = new LocalTokenCipher({
      secret: 'local-development-vault-secret-change-me-0001',
      keyVersion: 'local-v1',
    });
    const plaintext = 'provider_access_token_secret';
    const context = {
      userConnectionId: '11111111-1111-4111-8111-111111111111',
      tokenType: 'access_token',
    } as const;

    const encrypted = await cipher.encrypt(plaintext, context);

    expect(encrypted.ciphertext).toMatch(/^local:v1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/u);
    expect(encrypted.ciphertext).not.toContain(plaintext);
    expect(encrypted.keyVersion).toBe('local-v1');
    await expect(cipher.decrypt(encrypted.ciphertext, context)).resolves.toBe(plaintext);
  });
});
