import { describe, expect, it } from 'vitest';
import { FakeKmsTokenCipher } from '../fake-kms-token-cipher.js';
import { encryptedTokenValueSchema } from '../vault-schemas.js';

describe('FakeKmsTokenCipher', () => {
  it('round trips token material with KMS-shaped metadata', async () => {
    const cipher = new FakeKmsTokenCipher({
      keyId: 'fake-local-key',
      keyVersion: 'fake-v1',
    });
    const context = {
      userConnectionId: '11111111-1111-4111-8111-111111111111',
      tokenType: 'access_token',
    } as const;

    const encrypted = await cipher.encrypt('provider-token', context);

    expect(encrypted).toMatchObject({
      keyId: 'fake-local-key',
      keyVersion: 'fake-v1',
      algorithm: 'FAKE-KMS-AES-256-GCM',
    });
    expect(encrypted.ciphertext).toMatch(/^kms:v1:/u);
    expect(encryptedTokenValueSchema.parse(encrypted)).toEqual(encrypted);
    expect(JSON.stringify(encrypted)).not.toContain('provider-token');
    await expect(cipher.decrypt(encrypted, context)).resolves.toBe('provider-token');
  });
});
