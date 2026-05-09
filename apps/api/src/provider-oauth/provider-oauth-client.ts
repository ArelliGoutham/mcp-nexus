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
}

/**
 * Fetch-based OAuth token client using form-encoded authorization-code exchange.
 */
export class FetchProviderOAuthClient implements ProviderOAuthClient {
  async exchangeCode(input: ProviderTokenExchangeInput): Promise<ProviderTokenExchangeResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), input.timeoutMs);

    try {
      const response = await fetch(input.tokenUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'application/json',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: input.clientId,
          client_secret: input.clientSecret,
          code: input.code,
          code_verifier: input.codeVerifier,
          redirect_uri: input.redirectUri,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error('provider_oauth_token_exchange_failed');
      }

      return parseProviderTokenResponse((await response.json()) as Record<string, unknown>);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        await sleep(0);
      }
      throw new Error('provider_oauth_token_exchange_failed');
    } finally {
      clearTimeout(timeout);
    }
  }
}

function parseProviderTokenResponse(
  response: Record<string, unknown>,
): ProviderTokenExchangeResult {
  const accessToken = typeof response.access_token === 'string' ? response.access_token : null;
  if (!accessToken) {
    throw new Error('provider_oauth_token_exchange_failed');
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
        : new Date(Date.now() + Math.max(0, expiresInSeconds) * 1000),
    scopes,
    externalAccountRef,
  };
}
