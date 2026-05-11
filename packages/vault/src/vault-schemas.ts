import { z } from 'zod';

/**
 * Token categories that can be encrypted by the vault package.
 */
export const vaultTokenTypeSchema = z.enum(['access_token', 'refresh_token']);

/**
 * Validates the local encrypted token format produced by LocalTokenCipher.
 */
export const encryptedTokenCiphertextSchema = z
  .string()
  .regex(/^(?:local:v1|kms:v1):[A-Za-z0-9_-]+:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/u);

/**
 * Validates encrypted token metadata safe for persistence.
 */
export const encryptedTokenValueSchema = z.object({
  ciphertext: encryptedTokenCiphertextSchema,
  keyId: z.string().min(1).max(240),
  keyVersion: z.string().min(1).max(120),
  algorithm: z.string().min(1).max(120),
});

/**
 * Provider token type supported by the vault package.
 */
export type VaultTokenType = z.infer<typeof vaultTokenTypeSchema>;
