import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { EncryptedTokenValue, TokenCipher, TokenCipherContext } from './vault-ports.js';

const nodeAlgorithm = 'aes-256-gcm';
const localKeyId = 'local';
const localAlgorithm = 'AES-256-GCM';
const keyLengthBytes = 32;
const ivLengthBytes = 12;
const authTagLengthBytes = 16;

const aadForContext = (context: TokenCipherContext): Buffer =>
  Buffer.from(`${context.userConnectionId}:${context.tokenType}`, 'utf8');

const safeCipherError = (message: string): Error => new Error(message);

/**
 * Local token cipher configuration.
 */
export interface LocalTokenCipherOptions {
  /** Local-only secret used to derive the AES-256 key. */
  readonly secret: string;
  /** Version identifier attached to encrypted token values. */
  readonly keyVersion: string;
}

/**
 * Local development token cipher backed by Node AES-256-GCM.
 */
export class LocalTokenCipher implements TokenCipher {
  private readonly key: Buffer;
  private readonly keyVersion: string;

  /**
   * Creates a local cipher by deriving a 32-byte AES key from a local-only secret.
   */
  constructor(options: LocalTokenCipherOptions) {
    if (options.secret.length < keyLengthBytes) {
      throw safeCipherError('Local token cipher secret must be at least 32 characters.');
    }

    if (options.keyVersion.length === 0) {
      throw safeCipherError('Local token cipher key version is required.');
    }

    this.key = createHash('sha256').update(options.secret, 'utf8').digest();
    this.keyVersion = options.keyVersion;
  }

  /**
   * Encrypts token plaintext into local:v1 base64url ciphertext format.
   */
  encrypt(plaintext: string, context: TokenCipherContext): Promise<EncryptedTokenValue> {
    try {
      const iv = randomBytes(ivLengthBytes);
      const cipher = createCipheriv(nodeAlgorithm, this.key, iv, { authTagLength: authTagLengthBytes });
      cipher.setAAD(aadForContext(context));
      const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();

      return Promise.resolve({
        ciphertext: `local:v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${ciphertext.toString('base64url')}`,
        keyId: localKeyId,
        keyVersion: this.keyVersion,
        algorithm: localAlgorithm,
      });
    } catch {
      return Promise.reject(safeCipherError('Token encryption failed.'));
    }
  }

  /**
   * Decrypts local:v1 token ciphertext when the authenticated context matches.
   */
  decrypt(encryptedToken: EncryptedTokenValue, context: TokenCipherContext): Promise<string> {
    try {
      if (encryptedToken.keyId !== localKeyId || encryptedToken.algorithm !== localAlgorithm) {
        throw safeCipherError('Invalid encrypted token metadata.');
      }

      const { ciphertext } = encryptedToken;
      const parts = ciphertext.split(':');
      const [prefix, version, encodedIv, encodedTag, encodedCiphertext] = parts;

      if (
        parts.length !== 5 ||
        prefix !== 'local' ||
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

      const iv = Buffer.from(encodedIv, 'base64url');
      const tag = Buffer.from(encodedTag, 'base64url');
      const encrypted = Buffer.from(encodedCiphertext, 'base64url');
      const decipher = createDecipheriv(nodeAlgorithm, this.key, iv, { authTagLength: authTagLengthBytes });
      decipher.setAAD(aadForContext(context));
      decipher.setAuthTag(tag);

      return Promise.resolve(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8'));
    } catch {
      return Promise.reject(safeCipherError('Token decryption failed.'));
    }
  }
}
