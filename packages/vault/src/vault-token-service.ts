import type { TokenCipher } from './vault-ports.js';

/**
 * Domain service placeholder for future encrypted provider token workflows.
 */
export class VaultTokenService {
  /**
   * Creates a vault service around a replaceable token cipher.
   */
  constructor(private readonly cipher: TokenCipher) {}

  /**
   * Returns the cipher used by higher-level vault workflows.
   */
  getCipher(): TokenCipher {
    return this.cipher;
  }
}
