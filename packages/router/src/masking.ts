const REDACTED_VALUE = '[REDACTED]';
const sensitiveKeyFragments = [
  'token',
  'secret',
  'password',
  'cookie',
  'authorization',
  'authcode',
  'apikey',
  'jwt',
  'bearer',
  'ciphertext',
  'credential',
] as const;

/**
 * Masked payload summary kind used for audit metadata and structured diagnostics.
 */
export type MaskedPayloadKind = 'null' | 'array' | 'object' | 'primitive';

/**
 * Top-level masked payload summary for logs and audit metadata.
 */
export interface MaskedPayloadSummary {
  readonly kind: MaskedPayloadKind;
  readonly masked: unknown;
}

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isSensitiveKey(key: string): boolean {
  const normalizedKey = normalizeKey(key);
  return sensitiveKeyFragments.some((fragment) => normalizedKey.includes(fragment));
}

function getPayloadKind(value: unknown): MaskedPayloadKind {
  if (value === null) {
    return 'null';
  }

  if (Array.isArray(value)) {
    return 'array';
  }

  if (typeof value === 'object') {
    return 'object';
  }

  return 'primitive';
}

/**
 * Recursively redacts values whose object keys indicate secret or credential material.
 */
export function maskSensitiveValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => maskSensitiveValue(entry));
  }

  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entryValue]) => [
        key,
        isSensitiveKey(key) ? REDACTED_VALUE : maskSensitiveValue(entryValue),
      ]),
    );
  }

  return value;
}

/**
 * Returns the top-level payload kind together with a recursively masked payload copy.
 */
export function summarizeMaskedPayload(value: unknown): MaskedPayloadSummary {
  return {
    kind: getPayloadKind(value),
    masked: maskSensitiveValue(value),
  };
}
