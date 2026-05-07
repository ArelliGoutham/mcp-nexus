const REDACTED_VALUE = '[REDACTED]';
const CIRCULAR_VALUE = '[Circular]';
const MAX_DEPTH_VALUE = '[MaxDepth]';
const MAX_MASK_DEPTH = 32;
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
  return maskSensitiveValueAtDepth(value, { depth: 0, ancestors: new WeakSet<object>() });
}

function maskSensitiveValueAtDepth(
  value: unknown,
  context: { readonly depth: number; readonly ancestors: WeakSet<object> },
): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (context.ancestors.has(value)) {
    return CIRCULAR_VALUE;
  }

  if (context.depth >= MAX_MASK_DEPTH) {
    return MAX_DEPTH_VALUE;
  }

  context.ancestors.add(value);

  if (Array.isArray(value)) {
    const maskedArray = value.map((entry) =>
      maskSensitiveValueAtDepth(entry, {
        depth: context.depth + 1,
        ancestors: context.ancestors,
      }),
    );
    context.ancestors.delete(value);

    return maskedArray;
  }

  const maskedObject = Object.fromEntries(
    Object.entries(value).map(([key, entryValue]) => [
      key,
      isSensitiveKey(key)
        ? REDACTED_VALUE
        : maskSensitiveValueAtDepth(entryValue, {
            depth: context.depth + 1,
            ancestors: context.ancestors,
          }),
    ]),
  );
  context.ancestors.delete(value);

  return maskedObject;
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
