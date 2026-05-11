import { describe, expect, it } from 'vitest';
import { LocalTokenCipher } from '../local-token-cipher.js';
import { encryptedTokenValueSchema } from '../vault-schemas.js';

describe('LocalTokenCipher', () => {
  const secret = 'local-development-vault-secret-change-me-0001';
  const keyVersion = 'local-v1';
  const context = {
    userConnectionId: '11111111-1111-4111-8111-111111111111',
    tokenType: 'access_token',
  } as const;

  it('encrypts and decrypts tokens with AES-GCM bound to context without leaking plaintext', async () => {
    const cipher = new LocalTokenCipher({
      secret,
      keyVersion,
    });
    const plaintext = 'provider_access_token_secret';

    const encrypted = await cipher.encrypt(plaintext, context);

    expect(encrypted.ciphertext).toMatch(/^local:v1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/u);
    expect(encrypted.ciphertext).not.toContain(plaintext);
    expect(encrypted).toMatchObject({
      keyId: 'local',
      keyVersion: 'local-v1',
      algorithm: 'AES-256-GCM',
    });
    expect(encryptedTokenValueSchema.parse(encrypted)).toEqual(encrypted);
    await expect(cipher.decrypt(encrypted, context)).resolves.toBe(plaintext);
  });

  it('rejects decryption when the user connection context differs without leaking token material', async () => {
    const cipher = new LocalTokenCipher({ secret, keyVersion });
    const plaintext = 'provider_access_token_secret';
    const encrypted = await cipher.encrypt(plaintext, context);

    await expect(
      cipher.decrypt(encrypted, {
        ...context,
        userConnectionId: '22222222-2222-4222-8222-222222222222',
      }),
    ).rejects.toThrow('Token decryption failed.');

    await expect(
      cipher.decrypt(encrypted, {
        ...context,
        userConnectionId: '22222222-2222-4222-8222-222222222222',
      }),
    ).rejects.not.toThrow(plaintext);
  });

  it('rejects decryption when the token type context differs without leaking token material', async () => {
    const cipher = new LocalTokenCipher({ secret, keyVersion });
    const plaintext = 'provider_refresh_token_secret';
    const encrypted = await cipher.encrypt(plaintext, context);

    await expect(
      cipher.decrypt(encrypted, {
        ...context,
        tokenType: 'refresh_token',
      }),
    ).rejects.toThrow('Token decryption failed.');

    await expect(
      cipher.decrypt(encrypted, {
        ...context,
        tokenType: 'refresh_token',
      }),
    ).rejects.not.toThrow(plaintext);
  });

  it('rejects non-local encrypted token metadata with a safe generic error', async () => {
    const cipher = new LocalTokenCipher({ secret, keyVersion });
    const plaintext = 'provider_access_token_secret';
    const encrypted = await cipher.encrypt(plaintext, context);
    const nonLocalTokens = [
      {
        ...encrypted,
        keyId: 'fake-local-key',
      },
      {
        ...encrypted,
        algorithm: 'FAKE-KMS-AES-256-GCM',
      },
    ];

    for (const nonLocalToken of nonLocalTokens) {
      await expect(cipher.decrypt(nonLocalToken, context)).rejects.toThrow('Token decryption failed.');
      await expect(cipher.decrypt(nonLocalToken, context)).rejects.not.toThrow(plaintext);
      await expect(cipher.decrypt(nonLocalToken, context)).rejects.not.toThrow(encrypted.ciphertext);
      await expect(cipher.decrypt(nonLocalToken, context)).rejects.not.toThrow(secret);
      await expect(cipher.decrypt(nonLocalToken, context)).rejects.not.toThrow(nonLocalToken.keyId);
      await expect(cipher.decrypt(nonLocalToken, context)).rejects.not.toThrow(nonLocalToken.algorithm);
    }
  });

  it('rejects malformed ciphertext with a safe generic error', async () => {
    const cipher = new LocalTokenCipher({ secret, keyVersion });
    const malformedCiphertext = 'local:v1:not-enough-parts';
    const malformedToken = {
      ciphertext: malformedCiphertext,
      keyId: 'local',
      keyVersion,
      algorithm: 'AES-256-GCM',
    };

    await expect(cipher.decrypt(malformedToken, context)).rejects.toThrow('Token decryption failed.');
    await expect(cipher.decrypt(malformedToken, context)).rejects.not.toThrow(malformedCiphertext);
    await expect(cipher.decrypt(malformedToken, context)).rejects.not.toThrow(secret);
    await expect(cipher.decrypt(malformedToken, context)).rejects.not.toThrow(keyVersion);
  });

  it('rejects tampered ciphertext with a safe generic error', async () => {
    const cipher = new LocalTokenCipher({ secret, keyVersion });
    const plaintext = 'provider_access_token_secret';
    const encrypted = await cipher.encrypt(plaintext, context);
    const ciphertextParts = encrypted.ciphertext.split(':');
    const encodedCiphertext = ciphertextParts[4] ?? '';
    const replacementCharacter = encodedCiphertext.startsWith('A') ? 'B' : 'A';
    ciphertextParts[4] = `${replacementCharacter}${encodedCiphertext.slice(1)}`;
    const tamperedCiphertext = ciphertextParts.join(':');
    const tamperedToken = {
      ...encrypted,
      ciphertext: tamperedCiphertext,
    };

    await expect(cipher.decrypt(tamperedToken, context)).rejects.toThrow('Token decryption failed.');
    await expect(cipher.decrypt(tamperedToken, context)).rejects.not.toThrow(plaintext);
    await expect(cipher.decrypt(tamperedToken, context)).rejects.not.toThrow(tamperedCiphertext);
    await expect(cipher.decrypt(tamperedToken, context)).rejects.not.toThrow(secret);
    await expect(cipher.decrypt(tamperedToken, context)).rejects.not.toThrow(keyVersion);
  });

  it('validates local cipher constructor inputs without exposing secret material', () => {
    expect(() => new LocalTokenCipher({ secret: 'short-secret', keyVersion })).toThrow(
      'Local token cipher secret must be at least 32 characters.',
    );
    expect(() => new LocalTokenCipher({ secret, keyVersion: '' })).toThrow(
      'Local token cipher key version is required.',
    );
    expect(() => new LocalTokenCipher({ secret: 'short-secret', keyVersion })).not.toThrow('short-secret');
  });
});
