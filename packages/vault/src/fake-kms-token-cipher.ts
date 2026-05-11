import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { EncryptedTokenValue, TokenCipher, TokenCipherContext } from './vault-ports.js';

const nodeAlgorithm = 'aes-256-gcm';
const fakeKmsAlgorithm = 'FAKE-KMS-AES-256-GCM';
const ivLengthBytes = 12;
const authTagLengthBytes = 16;

const aadForContext = (context: TokenCipherContext): Buffer =>
  Buffer.from(`${context.userConnectionId}:${context.tokenType}`, 'utf8');

const deriveKey = (keyId: string, keyVersion: string): Buffer =>
  createHash('sha256').update(`${keyId}:${keyVersion}`, 'utf8').digest();

const safeCipherError = (message: string): Error => new Error(message);

/**
 * Fake KMS token cipher configuration for local and deterministic tests.
 */
export interface FakeKmsTokenCipherOptions {
  /** Fake KMS key identifier attached to encrypted token values. */
  readonly keyId: string;
  /** Version identifier attached to encrypted token values. */
  readonly keyVersion: string;
}

/**
 * Local fake-KMS adapter shaped like an envelope cipher without external SDK calls.
 */
export class FakeKmsTokenCipher implements TokenCipher {
  private readonly keyId: string;
  private readonly keyVersion: string;

  /**
   * Creates a fake-KMS cipher with deterministic key derivation from key metadata.
   */
  constructor(options: FakeKmsTokenCipherOptions) {
    if (options.keyId.length === 0) {
      throw safeCipherError('Fake KMS token cipher key ID is required.');
    }

    if (options.keyVersion.length === 0) {
      throw safeCipherError('Fake KMS token cipher key version is required.');
    }

    this.keyId = options.keyId;
    this.keyVersion = options.keyVersion;
  }

  /**
   * Encrypts token plaintext into kms:v1 base64url ciphertext format.
   */
  encrypt(plaintext: string, context: TokenCipherContext): Promise<EncryptedTokenValue> {
    try {
      const key = deriveKey(this.keyId, this.keyVersion);
      const iv = randomBytes(ivLengthBytes);
      const cipher = createCipheriv(nodeAlgorithm, key, iv, { authTagLength: authTagLengthBytes });
      cipher.setAAD(aadForContext(context));
      const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();

      return Promise.resolve({
        ciphertext: `kms:v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${ciphertext.toString('base64url')}`,
        keyId: this.keyId,
        keyVersion: this.keyVersion,
        algorithm: fakeKmsAlgorithm,
      });
    } catch {
      return Promise.reject(safeCipherError('Token encryption failed.'));
    }
  }

  /**
   * Decrypts kms:v1 token ciphertext with key metadata carried by the encrypted value.
   */
  decrypt(encryptedToken: EncryptedTokenValue, context: TokenCipherContext): Promise<string> {
    try {
      if (
        encryptedToken.keyId.length === 0 ||
        encryptedToken.keyVersion.length === 0 ||
        encryptedToken.algorithm !== fakeKmsAlgorithm
      ) {
        throw safeCipherError('Invalid encrypted token metadata.');
      }

      const parts = encryptedToken.ciphertext.split(':');
      const [prefix, version, encodedIv, encodedTag, encodedCiphertext] = parts;

      if (
        parts.length !== 5 ||
        prefix !== 'kms' ||
        version !== 'v1' ||
        encodedIv === undefined ||
        encodedTag === undefined ||
        encodedCiphertext === undefined ||
        encodedIv.length === 0 ||
        encodedTag.length === 0 ||
        encodedCiphertext.length === 0
      ) {
        throw safeCipherError('Invalid encrypted token format.');
      }

      const key = deriveKey(encryptedToken.keyId, encryptedToken.keyVersion);
      const iv = Buffer.from(encodedIv, 'base64url');
      const tag = Buffer.from(encodedTag, 'base64url');
      const encrypted = Buffer.from(encodedCiphertext, 'base64url');
      const decipher = createDecipheriv(nodeAlgorithm, key, iv, { authTagLength: authTagLengthBytes });
      decipher.setAAD(aadForContext(context));
      decipher.setAuthTag(tag);

      return Promise.resolve(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8'));
    } catch {
      return Promise.reject(safeCipherError('Token decryption failed.'));
    }
  }
}
