const REDACTED_VALUE = '[REDACTED]';
const CIRCULAR_VALUE = '[Circular]';
const MAX_DEPTH_VALUE = '[MaxDepth]';
const TRUNCATED_VALUE = '[Truncated]';
const MAX_MASK_DEPTH = 32;
const MAX_MASK_BREADTH = 100;
const MAX_MASK_NODES = 1_000;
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
  return maskSensitiveValueAtDepth(value, {
    depth: 0,
    ancestors: new WeakSet<object>(),
    remainingNodes: { count: MAX_MASK_NODES },
  });
}

function maskSensitiveValueAtDepth(
  value: unknown,
  context: { readonly depth: number; readonly ancestors: WeakSet<object>; readonly remainingNodes: { count: number } },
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

  if (context.remainingNodes.count <= 0) {
    return TRUNCATED_VALUE;
  }

  context.remainingNodes.count -= 1;
  context.ancestors.add(value);

  try {
    if (Array.isArray(value)) {
      const retainedLength = Math.min(value.length, MAX_MASK_BREADTH);
      const maskedArray: unknown[] = [];

      for (let index = 0; index < retainedLength; index += 1) {
        if (index in value) {
          maskedArray[index] = maskSensitiveValueAtDepth(value[index], {
            depth: context.depth + 1,
            ancestors: context.ancestors,
            remainingNodes: context.remainingNodes,
          });
        }
      }

      if (value.length > retainedLength) {
        maskedArray.push(TRUNCATED_VALUE);
      }

      return maskedArray;
    }

    const maskedObject: Record<string, unknown> = {};
    let retainedCount = 0;
    let truncated = false;

    for (const key in value) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) {
        continue;
      }

      if (retainedCount >= MAX_MASK_BREADTH) {
        truncated = true;
        break;
      }

      maskedObject[key] = isSensitiveKey(key)
        ? REDACTED_VALUE
        : maskSensitiveValueAtDepth((value as Record<string, unknown>)[key], {
            depth: context.depth + 1,
            ancestors: context.ancestors,
            remainingNodes: context.remainingNodes,
          });
      retainedCount += 1;
    }

    if (truncated) {
      maskedObject.__truncated = TRUNCATED_VALUE;
    }

    return maskedObject;
  } finally {
    context.ancestors.delete(value);
  }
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
