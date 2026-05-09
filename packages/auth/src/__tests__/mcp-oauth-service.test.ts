import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import type {
  CreateMcpAuthorizationCodeInput,
  McpOAuthRepository,
  RegisteredMcpOAuthClient,
  StoredMcpAuthorizationCode,
} from '../auth-ports.js';
import { McpOAuthService } from '../mcp-oauth-service.js';
import { JoseMcpAccessTokenCodec } from '../mcp-oauth-token-codec.js';

const fixedNow = new Date('2026-05-07T12:00:00.000Z');
const issuer = 'https://api.pineconnect.example';
const audience = 'https://api.pineconnect.example/mcp';
const redirectUri = 'https://chat.openai.com/aip/plugin';
const userId = '95f268b3-b017-4ede-a266-254b2cc55ef1';

describe('McpOAuthService', () => {
  it('registers a dynamic public MCP client', async () => {
    const service = createService();

    const client = await service.registerClient({
      client_name: 'ChatGPT Developer Mode',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: 'mcp:tools.read mcp:tools.call',
    });

    expect(client.clientId).toMatch(/^pc_client_/u);
    expect(client.redirectUris).toEqual([redirectUri]);
    expect(client.scope).toEqual(['mcp:tools.read', 'mcp:tools.call']);
  });

  it('rejects authorization for an unregistered redirect URI', async () => {
    const service = createService();
    const client = await service.registerClient({
      client_name: 'ChatGPT Developer Mode',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: 'mcp:tools.read mcp:tools.call',
    });

    await expect(
      service.createAuthorizationCode({
        request: {
          response_type: 'code',
          client_id: client.clientId,
          redirect_uri: 'https://malicious.example/callback',
          code_challenge: createPkceChallenge('verifier-value-for-test'.repeat(3)),
          code_challenge_method: 'S256',
          resource: audience,
          scope: 'mcp:tools.read',
        },
        userId,
        roles: ['end_user'],
      }),
    ).rejects.toThrow(/Invalid MCP OAuth authorization request/);
  });

  it('exchanges an authorization code once with PKCE and resource binding', async () => {
    const service = createService();
    const verifier = 'verifier-value-for-test'.repeat(3);
    const client = await service.registerClient({
      client_name: 'ChatGPT Developer Mode',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: 'mcp:tools.read mcp:tools.call',
    });
    const authorization = await service.createAuthorizationCode({
      request: {
        response_type: 'code',
        client_id: client.clientId,
        redirect_uri: redirectUri,
        code_challenge: createPkceChallenge(verifier),
        code_challenge_method: 'S256',
        resource: audience,
        scope: 'mcp:tools.read mcp:tools.call',
        state: 'state-value',
      },
      userId,
      roles: ['end_user'],
    });
    const redirect = new URL(authorization.redirectTo);
    const code = redirect.searchParams.get('code');

    expect(code).toBeTruthy();
    expect(redirect.searchParams.get('state')).toBe('state-value');

    const token = await service.exchangeAuthorizationCode({
      grant_type: 'authorization_code',
      code: code ?? '',
      client_id: client.clientId,
      redirect_uri: redirectUri,
      code_verifier: verifier,
      resource: audience,
    });

    expect(token.tokenType).toBe('Bearer');
    expect(token.expiresIn).toBe(3600);
    expect(token.scope).toBe('mcp:tools.read mcp:tools.call');
    await expect(
      service.exchangeAuthorizationCode({
        grant_type: 'authorization_code',
        code: code ?? '',
        client_id: client.clientId,
        redirect_uri: redirectUri,
        code_verifier: verifier,
        resource: audience,
      }),
    ).rejects.toThrow(/Invalid MCP OAuth token request/);
  });

  it('rejects token exchange when resource differs from the code-bound resource', async () => {
    const service = createService();
    const verifier = 'verifier-value-for-test'.repeat(3);
    const client = await service.registerClient({
      client_name: 'ChatGPT Developer Mode',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: 'mcp:tools.read mcp:tools.call',
    });
    const authorization = await service.createAuthorizationCode({
      request: {
        response_type: 'code',
        client_id: client.clientId,
        redirect_uri: redirectUri,
        code_challenge: createPkceChallenge(verifier),
        code_challenge_method: 'S256',
        resource: audience,
        scope: 'mcp:tools.read',
      },
      userId,
      roles: ['end_user'],
    });
    const code = new URL(authorization.redirectTo).searchParams.get('code') ?? '';

    await expect(
      service.exchangeAuthorizationCode({
        grant_type: 'authorization_code',
        code,
        client_id: client.clientId,
        redirect_uri: redirectUri,
        code_verifier: verifier,
        resource: 'https://other.example/mcp',
      }),
    ).rejects.toThrow(/Invalid MCP OAuth token request/);
  });
});

function createService() {
  return new McpOAuthService({
    accessTokenCodec: new JoseMcpAccessTokenCodec('local-development-session-secret-change-me-0001'),
    accessTokenTtlSeconds: 3600,
    authCodeTtlSeconds: 300,
    audience,
    issuer,
    now: () => fixedNow,
    repository: new InMemoryMcpOAuthRepository(),
  });
}

function createPkceChallenge(verifier: string): string {
  return Buffer.from(
    crypto.createHash('sha256').update(verifier).digest(),
  ).toString('base64url');
}

class InMemoryMcpOAuthRepository implements McpOAuthRepository {
  private readonly clients = new Map<string, RegisteredMcpOAuthClient>();
  private readonly codes = new Map<string, StoredMcpAuthorizationCode>();

  createClient(
    input: Omit<RegisteredMcpOAuthClient, 'createdAt'> & { readonly createdAt: Date },
  ): Promise<RegisteredMcpOAuthClient> {
    const client = { ...input };
    this.clients.set(client.clientId, client);
    return Promise.resolve(client);
  }

  findClient(clientId: string): Promise<RegisteredMcpOAuthClient | null> {
    return Promise.resolve(this.clients.get(clientId) ?? null);
  }

  createAuthorizationCode(input: CreateMcpAuthorizationCodeInput): Promise<void> {
    this.codes.set(input.codeHash, {
      ...input,
      consumedAt: null,
    });
    return Promise.resolve();
  }

  consumeAuthorizationCode(input: {
    readonly codeHash: string;
    readonly now: Date;
  }): Promise<StoredMcpAuthorizationCode | null> {
    const code = this.codes.get(input.codeHash);
    if (!code || code.consumedAt !== null || code.expiresAt <= input.now) {
      return Promise.resolve(null);
    }

    const consumed = {
      ...code,
      consumedAt: input.now,
    };
    this.codes.set(input.codeHash, consumed);
    return Promise.resolve(consumed);
  }
}
