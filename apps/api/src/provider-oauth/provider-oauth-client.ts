import { setTimeout as sleep } from 'node:timers/promises';

/**
 * Provider OAuth authorization-code exchange input.
 */
export interface ProviderTokenExchangeInput {
  readonly tokenUrl: string;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly code: string;
  readonly codeVerifier: string;
  readonly redirectUri: string;
  readonly timeoutMs: number;
}

/**
 * Provider OAuth refresh-token grant input.
 */
export interface ProviderTokenRefreshInput {
  readonly tokenUrl: string;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly refreshToken: string;
  readonly timeoutMs: number;
}

/**
 * Provider OAuth token revocation input.
 */
export interface ProviderTokenRevokeInput {
  readonly revocationUrl: string;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly token: string;
  readonly tokenTypeHint: 'access_token' | 'refresh_token';
  readonly timeoutMs: number;
}

/**
 * Normalized provider OAuth token revocation result.
 */
export interface ProviderTokenRevokeResult {
  readonly revoked: true;
}

/**
 * Normalized provider OAuth token exchange result.
 */
export interface ProviderTokenExchangeResult {
  readonly accessToken: string;
  readonly refreshToken: string | null;
  readonly expiresAt: Date | null;
  readonly scopes: readonly string[];
  readonly externalAccountRef: string | null;
}

/**
 * Port used to exchange provider OAuth authorization codes.
 */
export interface ProviderOAuthClient {
  /**
   * Exchanges a provider authorization code for provider tokens.
   */
  exchangeCode(input: ProviderTokenExchangeInput): Promise<ProviderTokenExchangeResult>;

  /**
   * Refreshes provider tokens with an OAuth refresh-token grant.
   */
  refreshToken(input: ProviderTokenRefreshInput): Promise<ProviderTokenExchangeResult>;

  /**
   * Revokes a provider token with an OAuth token revocation request.
   */
  revokeToken(input: ProviderTokenRevokeInput): Promise<ProviderTokenRevokeResult>;
}

/**
 * Options for the fetch-based provider OAuth client.
 */
export interface FetchProviderOAuthClientOptions {
  readonly now?: () => Date;
}

type ProviderOAuthFailureCode =
  | 'provider_oauth_token_exchange_failed'
  | 'provider_oauth_token_refresh_failed'
  | 'provider_oauth_token_revoke_failed';

class ProviderOAuthTokenRevokeHttpFailure extends Error {
  constructor() {
    super('provider_oauth_token_revoke_failed');
  }
}

/**
 * Fetch-based OAuth token client using form-encoded authorization-code exchange.
 */
export class FetchProviderOAuthClient implements ProviderOAuthClient {
  private readonly now: () => Date;

  constructor(options: FetchProviderOAuthClientOptions = {}) {
    this.now = options.now ?? (() => new Date());
  }

  async exchangeCode(input: ProviderTokenExchangeInput): Promise<ProviderTokenExchangeResult> {
    return this.requestTokenGrant({
      tokenUrl: input.tokenUrl,
      timeoutMs: input.timeoutMs,
      failureCode: 'provider_oauth_token_exchange_failed',
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: input.clientId,
        client_secret: input.clientSecret,
        code: input.code,
        code_verifier: input.codeVerifier,
        redirect_uri: input.redirectUri,
      }),
    });
  }

  async refreshToken(input: ProviderTokenRefreshInput): Promise<ProviderTokenExchangeResult> {
    return this.requestTokenGrant({
      tokenUrl: input.tokenUrl,
      timeoutMs: input.timeoutMs,
      failureCode: 'provider_oauth_token_refresh_failed',
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: input.clientId,
        client_secret: input.clientSecret,
        refresh_token: input.refreshToken,
      }),
    });
  }

  async revokeToken(input: ProviderTokenRevokeInput): Promise<ProviderTokenRevokeResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), input.timeoutMs);

    try {
      const response = await fetch(input.revocationUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'application/json',
        },
        body: new URLSearchParams({
          token: input.token,
          token_type_hint: input.tokenTypeHint,
          client_id: input.clientId,
          client_secret: input.clientSecret,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new ProviderOAuthTokenRevokeHttpFailure();
      }

      return { revoked: true };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        await sleep(0);
      }
      if (error instanceof ProviderOAuthTokenRevokeHttpFailure) {
        // eslint-disable-next-line preserve-caught-error -- preserve non-OK revoke error shape without exposing internals.
        throw new Error('provider_oauth_token_revoke_failed');
      }
      throw new Error('provider_oauth_token_revoke_failed', {
        // eslint-disable-next-line preserve-caught-error -- token revoke errors can contain OAuth secrets.
        cause: createProviderTokenRequestFailureCause(),
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  private async requestTokenGrant(input: {
    readonly tokenUrl: string;
    readonly timeoutMs: number;
    readonly body: URLSearchParams;
    readonly failureCode: ProviderOAuthFailureCode;
  }): Promise<ProviderTokenExchangeResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), input.timeoutMs);

    try {
      const response = await fetch(input.tokenUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'application/json',
        },
        body: input.body,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(input.failureCode);
      }

      return parseProviderTokenResponse(
        await parseProviderTokenResponseJson(response, input.failureCode),
        this.now(),
        input.failureCode,
      );
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        await sleep(0);
      }
      if (error instanceof Error && error.message === input.failureCode) {
        throw error;
      }
      // eslint-disable-next-line preserve-caught-error -- token request errors can contain OAuth secrets.
      throw new Error(input.failureCode, { cause: createProviderTokenRequestFailureCause() });
    } finally {
      clearTimeout(timeout);
    }
  }
}

function parseProviderTokenResponse(
  response: Record<string, unknown>,
  now: Date,
  failureCode: ProviderOAuthFailureCode,
): ProviderTokenExchangeResult {
  const accessToken = typeof response.access_token === 'string' ? response.access_token : null;
  if (!accessToken) {
    throw new Error(failureCode);
  }

  const refreshToken =
    typeof response.refresh_token === 'string' && response.refresh_token.length > 0
      ? response.refresh_token
      : null;
  const expiresInSeconds =
    typeof response.expires_in === 'number' && Number.isFinite(response.expires_in)
      ? response.expires_in
      : null;
  const scopes =
    typeof response.scope === 'string'
      ? response.scope
          .split(/\s+/u)
          .map((scope) => scope.trim())
          .filter((scope) => scope.length > 0)
      : [];
  const externalAccountRef =
    typeof response.id_token === 'string' && response.id_token.length > 0
      ? response.id_token
      : null;

  return {
    accessToken,
    refreshToken,
    expiresAt:
      expiresInSeconds === null
        ? null
        : new Date(now.getTime() + Math.max(0, expiresInSeconds) * 1000),
    scopes,
    externalAccountRef,
  };
}

async function parseProviderTokenResponseJson(
  response: Response,
  failureCode: ProviderOAuthFailureCode,
): Promise<Record<string, unknown>> {
  let responseBody: unknown;

  try {
    responseBody = await response.json();
  } catch {
    throw new Error(failureCode);
  }

  if (responseBody === null || typeof responseBody !== 'object' || Array.isArray(responseBody)) {
    throw new Error(failureCode);
  }

  return responseBody as Record<string, unknown>;
}

function createProviderTokenRequestFailureCause(): Error {
  return new Error('provider_oauth_token_request_failed');
}
