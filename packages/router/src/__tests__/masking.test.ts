import { describe, expect, it } from 'vitest';

import { maskSensitiveValue, summarizeMaskedPayload } from '../masking.js';

describe('maskSensitiveValue', () => {
  it('redacts sensitive object keys recursively', () => {
    expect(maskSensitiveValue({ accessToken: 'secret', nested: { password: 'hidden', safe: 'ok' } })).toEqual({
      accessToken: '[REDACTED]',
      nested: { password: '[REDACTED]', safe: 'ok' },
    });
  });

  it('returns primitive values unchanged', () => {
    expect(maskSensitiveValue('plain text')).toBe('plain text');
  });
});

describe('summarizeMaskedPayload', () => {
  it.each([
    { expectedKind: 'null', value: null },
    { expectedKind: 'array', value: [{ apiKey: 'secret' }] },
    { expectedKind: 'object', value: { authorization: 'Bearer token' } },
    { expectedKind: 'primitive', value: 'plain text' },
  ] as const)('returns $expectedKind kind with masked payload', ({ expectedKind, value }) => {
    expect(summarizeMaskedPayload(value)).toEqual({
      kind: expectedKind,
      masked: maskSensitiveValue(value),
    });
  });
});
