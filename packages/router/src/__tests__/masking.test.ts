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

  it('marks cyclic object references without throwing', () => {
    const value: { name: string; self?: unknown } = { name: 'root' };
    value.self = value;

    expect(maskSensitiveValue(value)).toEqual({
      name: 'root',
      self: '[Circular]',
    });
  });

  it('bounds deeply nested objects without throwing', () => {
    let value: Record<string, unknown> = { leaf: 'safe' };

    for (let index = 0; index < 80; index += 1) {
      value = { child: value };
    }

    expect(JSON.stringify(maskSensitiveValue(value))).toContain('[MaxDepth]');
  });

  it('truncates large arrays without traversing every element', () => {
    const value = Array.from({ length: 200 }, (_, index) => ({ index }));
    Object.defineProperty(value, '150', {
      enumerable: true,
      get: () => {
        throw new Error('array element should not be traversed');
      },
    });

    const masked = maskSensitiveValue(value);

    expect(Array.isArray(masked)).toBe(true);
    expect((masked as unknown[]).length).toBeLessThan(value.length);
    expect(masked).toContain('[Truncated]');
  });

  it('truncates large objects without traversing every property', () => {
    const value: Record<string, unknown> = {
      accessToken: 'secret',
      safe: 'ok',
    };

    for (let index = 0; index < 200; index += 1) {
      value[`field${index}`] = { index };
    }

    Object.defineProperty(value, 'lateProperty', {
      enumerable: true,
      get: () => {
        throw new Error('object property should not be traversed');
      },
    });

    const masked = maskSensitiveValue(value) as Record<string, unknown>;

    expect(masked.accessToken).toBe('[REDACTED]');
    expect(Object.keys(masked).length).toBeLessThan(Object.keys(value).length);
    expect(masked.__truncated).toBe('[Truncated]');
    expect(masked.lateProperty).toBeUndefined();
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

  it('summarizes cyclic payloads with a stable cycle marker', () => {
    const value: { items: unknown[] } = { items: [] };
    value.items.push(value);

    expect(summarizeMaskedPayload(value)).toEqual({
      kind: 'object',
      masked: {
        items: ['[Circular]'],
      },
    });
  });
});
