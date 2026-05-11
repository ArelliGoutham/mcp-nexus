import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import {
  FetchProviderOAuthClient,
  type ProviderOAuthClient,
  type ProviderTokenRevokeInput,
  type ProviderTokenRevokeResult,
} from '../provider-oauth/provider-oauth-client.js';

describe('FetchProviderOAuthClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('requires provider token revocation to return a success result', () => {
    expectTypeOf<ProviderOAuthClient['revokeToken']>().toEqualTypeOf<
      (input: ProviderTokenRevokeInput) => Promise<ProviderTokenRevokeResult>
    >();
  });

  it('refreshes provider tokens with form encoding', async () => {
    const fetchMock = vi.fn((_input: string | URL | Request, _init?: RequestInit) =>
      Promise.resolve(
        Response.json({
          access_token: 'new-access-token',
          refresh_token: 'rotated-refresh-token',
          expires_in: 3600,
          scope: 'products.read inventory.read',
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = new FetchProviderOAuthClient({
      now: () => new Date('2026-05-09T09:00:00.000Z'),
    });

    const result = await client.refreshToken({
      tokenUrl: 'https://auth.swiggy.example/oauth/token',
      clientId: 'swiggy-client-id',
      clientSecret: 'swiggy-client-secret',
      refreshToken: 'existing-refresh-token',
      timeoutMs: 1000,
    });

    expect(result).toEqual({
      accessToken: 'new-access-token',
      refreshToken: 'rotated-refresh-token',
      expiresAt: new Date('2026-05-09T10:00:00.000Z'),
      scopes: ['products.read', 'inventory.read'],
      externalAccountRef: null,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://auth.swiggy.example/oauth/token',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'application/json',
        },
      }),
    );
    const requestBody = fetchMock.mock.calls[0]?.[1]?.body;
    expect(requestBody).toBeInstanceOf(URLSearchParams);
    expect((requestBody as URLSearchParams).get('grant_type')).toBe('refresh_token');
    expect((requestBody as URLSearchParams).get('client_id')).toBe('swiggy-client-id');
    expect((requestBody as URLSearchParams).get('client_secret')).toBe('swiggy-client-secret');
    expect((requestBody as URLSearchParams).get('refresh_token')).toBe('existing-refresh-token');
  });

  it('throws a generic refresh failure without secret values', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('bad secret raw response', { status: 401 }))),
    );
    const client = new FetchProviderOAuthClient();

    let thrown: unknown;
    try {
      await client.refreshToken({
        tokenUrl: 'https://auth.swiggy.example/oauth/token',
        clientId: 'swiggy-client-id',
        clientSecret: 'swiggy-client-secret',
        refreshToken: 'existing-refresh-token',
        timeoutMs: 1000,
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toBe('provider_oauth_token_refresh_failed');
    expect(JSON.stringify(thrown)).not.toMatch(
      /swiggy-client-id|swiggy-client-secret|existing-refresh-token|bad secret raw response/iu,
    );
  });

  it('revokes provider tokens with RFC7009 form encoding', async () => {
    const fetchMock = vi.fn((_input: string | URL | Request, _init?: RequestInit) =>
      Promise.resolve(new Response(null, { status: 200 })),
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = new FetchProviderOAuthClient();

    const result = await client.revokeToken({
      revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
      clientId: 'swiggy-client-id',
      clientSecret: 'swiggy-client-secret',
      token: 'existing-refresh-token',
      tokenTypeHint: 'refresh_token',
      timeoutMs: 1000,
    });

    expect(result).toEqual({ revoked: true });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://auth.swiggy.example/oauth/revoke',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'application/json',
        },
      }),
    );
    const requestBody = fetchMock.mock.calls[0]?.[1]?.body;
    expect(requestBody).toBeInstanceOf(URLSearchParams);
    expect((requestBody as URLSearchParams).get('token')).toBe('existing-refresh-token');
    expect((requestBody as URLSearchParams).get('token_type_hint')).toBe('refresh_token');
    expect((requestBody as URLSearchParams).get('client_id')).toBe('swiggy-client-id');
    expect((requestBody as URLSearchParams).get('client_secret')).toBe('swiggy-client-secret');
  });

  it('throws a generic revoke failure without secret or provider response values', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(new Response('provider body with existing-refresh-token', { status: 400 })),
      ),
    );
    const client = new FetchProviderOAuthClient();

    const thrown = await captureError(() =>
      client.revokeToken({
        revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
        clientId: 'swiggy-client-id',
        clientSecret: 'swiggy-client-secret',
        token: 'existing-refresh-token',
        tokenTypeHint: 'refresh_token',
        timeoutMs: 1000,
      }),
    );

    expect(thrown.message).toBe('provider_oauth_token_revoke_failed');
    expect(thrown.cause).toBeUndefined();
    expect(JSON.stringify(thrown)).not.toMatch(
      /swiggy-client-id|swiggy-client-secret|existing-refresh-token|provider body/iu,
    );
  });

  it('does not expose revoke request secrets through fetch rejection cause', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.reject(
          new Error('failed request with client_secret=swiggy-client-secret', {
            cause: new Error('token=existing-refresh-token'),
          }),
        ),
      ),
    );
    const client = new FetchProviderOAuthClient();

    const thrown = await captureError(() =>
      client.revokeToken({
        revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
        clientId: 'swiggy-client-id',
        clientSecret: 'swiggy-client-secret',
        token: 'existing-refresh-token',
        tokenTypeHint: 'refresh_token',
        timeoutMs: 1000,
      }),
    );

    expect(thrown.message).toBe('provider_oauth_token_revoke_failed');
    expect(thrown.cause).toBeInstanceOf(Error);
    expect((thrown.cause as Error).message).toBe('provider_oauth_token_request_failed');
    expect(JSON.stringify(thrown)).not.toMatch(
      /swiggy-client-id|swiggy-client-secret|existing-refresh-token/iu,
    );
  });

  it('sanitizes external revoke failures that reuse the internal failure message', async () => {
    const providerError = new Error('provider_oauth_token_revoke_failed', {
      cause: new Error('cause token=existing-refresh-token client_secret=swiggy-client-secret'),
    });
    Object.assign(providerError, {
      providerPayload: {
        message: 'provider leaked token=existing-refresh-token',
        clientSecret: 'swiggy-client-secret',
      },
    });
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(providerError)));
    const client = new FetchProviderOAuthClient();

    const thrown = await captureError(() =>
      client.revokeToken({
        revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
        clientId: 'swiggy-client-id',
        clientSecret: 'swiggy-client-secret',
        token: 'existing-refresh-token',
        tokenTypeHint: 'refresh_token',
        timeoutMs: 1000,
      }),
    );

    expect(thrown.message).toBe('provider_oauth_token_revoke_failed');
    expect(thrown.cause).toBeInstanceOf(Error);
    expect((thrown.cause as Error).message).toBe('provider_oauth_token_request_failed');
    expect(JSON.stringify(thrown)).not.toMatch(
      /swiggy-client-id|swiggy-client-secret|existing-refresh-token|providerPayload/iu,
    );
  });

  it('does not expose invalid refresh response bodies through error cause', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('bad secret invalid json body', { status: 200 }))),
    );
    const client = new FetchProviderOAuthClient();

    const thrown = await captureError(() =>
      client.refreshToken({
        tokenUrl: 'https://auth.swiggy.example/oauth/token',
        clientId: 'swiggy-client-id',
        clientSecret: 'swiggy-client-secret',
        refreshToken: 'existing-refresh-token',
        timeoutMs: 1000,
      }),
    );

    expect(thrown).toBeInstanceOf(Error);
    expect(thrown.message).toBe('provider_oauth_token_refresh_failed');
    expect(thrown.cause).toBeUndefined();
    expect(JSON.stringify(thrown)).not.toMatch(/bad secret invalid json body/iu);
  });

  it('does not expose invalid exchange response bodies through error cause', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('bad secret exchange json body', { status: 200 }))),
    );
    const client = new FetchProviderOAuthClient();

    const thrown = await captureError(() =>
      client.exchangeCode({
        tokenUrl: 'https://auth.swiggy.example/oauth/token',
        clientId: 'swiggy-client-id',
        clientSecret: 'swiggy-client-secret',
        code: 'provider-auth-code',
        codeVerifier: 'provider-code-verifier',
        redirectUri: 'http://127.0.0.1:4000/provider-oauth/callback',
        timeoutMs: 1000,
      }),
    );

    expect(thrown).toBeInstanceOf(Error);
    expect(thrown.message).toBe('provider_oauth_token_exchange_failed');
    expect(thrown.cause).toBeUndefined();
    expect(JSON.stringify(thrown)).not.toMatch(/bad secret exchange json body/iu);
  });

  it('does not expose refresh request secrets through fetch rejection cause', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.reject(
          new Error('failed request with client_secret=swiggy-client-secret', {
            cause: new Error('refresh_token=existing-refresh-token'),
          }),
        ),
      ),
    );
    const client = new FetchProviderOAuthClient();

    const thrown = await captureError(() =>
      client.refreshToken({
        tokenUrl: 'https://auth.swiggy.example/oauth/token',
        clientId: 'swiggy-client-id',
        clientSecret: 'swiggy-client-secret',
        refreshToken: 'existing-refresh-token',
        timeoutMs: 1000,
      }),
    );

    expect(thrown.message).toBe('provider_oauth_token_refresh_failed');
    expect(thrown.cause).toBeInstanceOf(Error);
    expect((thrown.cause as Error).message).toBe('provider_oauth_token_request_failed');
    expect(JSON.stringify(thrown)).not.toMatch(
      /swiggy-client-id|swiggy-client-secret|existing-refresh-token/iu,
    );
  });

  it('does not expose exchange request secrets through fetch rejection cause', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.reject(
          new Error('failed request with code=provider-auth-code', {
            cause: new Error('code_verifier=provider-code-verifier'),
          }),
        ),
      ),
    );
    const client = new FetchProviderOAuthClient();

    const thrown = await captureError(() =>
      client.exchangeCode({
        tokenUrl: 'https://auth.swiggy.example/oauth/token',
        clientId: 'swiggy-client-id',
        clientSecret: 'swiggy-client-secret',
        code: 'provider-auth-code',
        codeVerifier: 'provider-code-verifier',
        redirectUri: 'http://127.0.0.1:4000/provider-oauth/callback',
        timeoutMs: 1000,
      }),
    );

    expect(thrown.message).toBe('provider_oauth_token_exchange_failed');
    expect(thrown.cause).toBeInstanceOf(Error);
    expect((thrown.cause as Error).message).toBe('provider_oauth_token_request_failed');
    expect(JSON.stringify(thrown)).not.toMatch(
      /swiggy-client-id|swiggy-client-secret|provider-auth-code|provider-code-verifier/iu,
    );
  });
});

async function captureError(operation: () => Promise<unknown>): Promise<Error> {
  try {
    await operation();
  } catch (error) {
    if (error instanceof Error) {
      return error;
    }
  }

  throw new Error('expected operation to throw');
}
