import type { VaultTokenType } from './vault-schemas.js';

/**
 * Context bound to token encryption as authenticated additional data.
 */
export interface TokenCipherContext {
  /** User connection ID that owns the encrypted provider token. */
  readonly userConnectionId: string;
  /** Token category being encrypted. */
  readonly tokenType: VaultTokenType;
}

/**
 * Formatted encrypted token value safe to persist outside application memory.
 */
export interface EncryptedTokenValue {
  /** Local or KMS ciphertext value; never plaintext token material. */
  readonly ciphertext: string;
  /** Version identifier for the key that encrypted this token. */
  readonly keyVersion: string;
}

/**
 * Port for encrypting and decrypting provider token material.
 */
export interface TokenCipher {
  /** Encrypts plaintext token material for a specific connection and token type. */
  encrypt(plaintext: string, context: TokenCipherContext): Promise<EncryptedTokenValue>;
  /** Decrypts token material only when the same encryption context is supplied. */
  decrypt(ciphertext: string, context: TokenCipherContext): Promise<string>;
}
