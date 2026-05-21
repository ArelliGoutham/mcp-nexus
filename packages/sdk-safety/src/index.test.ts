import { describe, expect, it } from 'vitest';
import {
  SdkSafeError,
  assertNoSdkSensitiveEvidence,
  normalizeSdkRequestId,
  redactSdkJsonValue,
  redactSdkSensitiveString,
  serializeSdkSafeError,
} from './index.js';

describe('SDK safety helpers', () => {
  it('redacts tokens, credentials, callback query strings, and private URLs from strings', () => {
    const input =
      'Authorization: Bearer abcdefghijklmnopqrstuvwxyz client_secret=secret redis://:pass@cache/0 https://app.example.invalid/callback?code=abc&state=xyz';

    const redacted = redactSdkSensitiveString(input);

    expect(redacted).not.toContain('abcdefghijklmnopqrstuvwxyz');
    expect(redacted).not.toContain('secret');
    expect(redacted).not.toContain('redis://');
    expect(redacted).not.toContain('code=abc');
    expect(redacted).toContain('[REDACTED_BEARER]');
    expect(redacted).toContain('[REDACTED_SECRET]');
    expect(redacted).toContain('[REDACTED_URL_WITH_QUERY]');
  });

  it('redacts sensitive JSON keys and raw tool/provider payload labels recursively', () => {
    const redacted = redactSdkJsonValue({
      accessToken: 'unsafe-access-token',
      safe: 'visible',
      nested: {
        providerPayload: { raw: true },
        request: 'raw tool arguments: {"card":"4111111111111111"}',
      },
    });

    expect(redacted).toEqual({
      accessToken: '[REDACTED]',
      safe: 'visible',
      nested: {
        providerPayload: '[REDACTED]',
        request: '[REDACTED_RAW_PAYLOAD]',
      },
    });
  });

  it('serializes SDK errors without leaking unsafe details', () => {
    const error = new SdkSafeError({
      code: 'provider_reconnect_required',
      message: 'Reconnect failed with Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
      status: 409,
      requestId: 'req-safe',
      details: {
        rawToolArguments: { query: 'secret' },
      },
    });

    const serialized = serializeSdkSafeError(error);

    expect(serialized).toEqual({
      name: 'SdkSafeError',
      code: 'provider_reconnect_required',
      message: 'Reconnect failed with [REDACTED_BEARER]',
      status: 409,
      requestId: 'req-safe',
      details: {
        rawToolArguments: '[REDACTED]',
      },
    });
    expect(JSON.stringify(serialized)).not.toContain('abcdefghijklmnopqrstuvwxyz');
  });

  it('normalizes safe request IDs and rejects unsafe IDs', () => {
    expect(normalizeSdkRequestId('req_123-safe')).toBe('req_123-safe');
    expect(normalizeSdkRequestId('  req-123  ')).toBe('req-123');
    expect(normalizeSdkRequestId('bad id with spaces')).toBeNull();
    expect(normalizeSdkRequestId('x'.repeat(129))).toBeNull();
  });

  it('rejects sensitive evidence strings', () => {
    expect(() => assertNoSdkSensitiveEvidence('safe evidence')).not.toThrow();
    expect(() =>
      assertNoSdkSensitiveEvidence('Authorization: Bearer abcdefghijklmnopqrstuvwxyz'),
    ).toThrow(/sensitive SDK evidence/u);
  });
});
