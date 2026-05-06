import { describe, expect, it } from 'vitest';
import { JoseSessionCodec } from '../session-codec.js';

describe('JoseSessionCodec', () => {
  it('round trips a signed session token', async () => {
    const codec = new JoseSessionCodec('a'.repeat(64));
    const token = await codec.sign({
      sessionId: '018f3a1a-0000-7000-9000-000000000010',
      sessionTokenId: '018f3a1a-0000-7000-9000-000000000099',
      userId: '018f3a1a-0000-7000-9000-000000000001',
      roles: ['end_user'],
      expiresAt: new Date(Date.now() + 60_000),
    });

    const parsed = await codec.verify(token);

    expect(parsed.userId).toBe('018f3a1a-0000-7000-9000-000000000001');
  });

  it('rejects tampered session tokens', async () => {
    const codec = new JoseSessionCodec('a'.repeat(64));

    await expect(codec.verify('not-a-session-token')).rejects.toThrow(
      'Invalid Pine Connect session',
    );
  });

  it('rejects valid session tokens after signature tampering', async () => {
    const codec = new JoseSessionCodec('a'.repeat(64));
    const token = await codec.sign({
      sessionId: '018f3a1a-0000-7000-9000-000000000010',
      sessionTokenId: '018f3a1a-0000-7000-9000-000000000099',
      userId: '018f3a1a-0000-7000-9000-000000000001',
      roles: ['end_user'],
      expiresAt: new Date(Date.now() + 60_000),
    });
    const segments = token.split('.');
    if (segments.length !== 3 || !segments[2]) {
      throw new Error('Expected signed JWT test token.');
    }
    const replacement = segments[2].startsWith('A') ? 'B' : 'A';
    const tamperedToken = [...segments.slice(0, 2), `${replacement}${segments[2].slice(1)}`].join(
      '.',
    );

    await expect(codec.verify(tamperedToken)).rejects.toThrow(
      'Invalid Pine Connect session',
    );
  });

  it('rejects expired session tokens', async () => {
    const codec = new JoseSessionCodec('a'.repeat(64));
    const token = await codec.sign({
      sessionId: '018f3a1a-0000-7000-9000-000000000010',
      sessionTokenId: '018f3a1a-0000-7000-9000-000000000099',
      userId: '018f3a1a-0000-7000-9000-000000000001',
      roles: ['end_user'],
      expiresAt: new Date(Date.now() - 60_000),
    });

    await expect(codec.verify(token)).rejects.toThrow('Invalid Pine Connect session');
  });
});
