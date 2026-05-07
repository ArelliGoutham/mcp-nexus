import { describe, expect, it } from 'vitest';
import { JoseMcpAccessTokenCodec } from '../mcp-oauth-token-codec.js';

const secret = 'local-development-session-secret-change-me-0001';
const issuer = 'https://api.pineconnect.example';
const audience = 'https://api.pineconnect.example/mcp';
const userId = '95f268b3-b017-4ede-a266-254b2cc55ef1';
const clientId = 'pc_client_test';
const expiresAt = new Date('2026-05-07T12:00:00.000Z');

describe('JoseMcpAccessTokenCodec', () => {
  it('signs and verifies MCP access tokens with audience binding', async () => {
    const codec = new JoseMcpAccessTokenCodec(secret);

    const token = await codec.sign({
      issuer,
      audience,
      userId,
      clientId,
      roles: ['end_user'],
      scope: ['mcp:tools'],
      expiresAt,
    });

    const verified = await codec.verify(token, {
      issuer,
      audience,
      currentDate: new Date('2026-05-07T11:59:00.000Z'),
    });

    expect(verified).toEqual({
      userId,
      clientId,
      roles: ['end_user'],
      scope: ['mcp:tools'],
      expiresAt,
    });
  });

  it('rejects tokens for a different MCP resource audience', async () => {
    const codec = new JoseMcpAccessTokenCodec(secret);
    const token = await codec.sign({
      issuer,
      audience,
      userId,
      clientId,
      roles: ['end_user'],
      scope: ['mcp:tools'],
      expiresAt,
    });

    await expect(
      codec.verify(token, {
        issuer,
        audience: 'https://other.example/mcp',
        currentDate: new Date('2026-05-07T11:59:00.000Z'),
      }),
    ).rejects.toThrow(/Invalid MCP access token/);
  });

  it('rejects expired tokens', async () => {
    const codec = new JoseMcpAccessTokenCodec(secret);
    const token = await codec.sign({
      issuer,
      audience,
      userId,
      clientId,
      roles: ['end_user'],
      scope: ['mcp:tools'],
      expiresAt,
    });

    await expect(
      codec.verify(token, {
        issuer,
        audience,
        currentDate: new Date('2026-05-07T12:01:00.000Z'),
      }),
    ).rejects.toThrow(/Invalid MCP access token/);
  });
});
