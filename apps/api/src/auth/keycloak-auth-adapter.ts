import type { AuthenticatedIdentity, PineRole } from '@pine-connect/auth';
import type { PineConfig } from '@pine-connect/config';
import {
  authorizationCodeGrant,
  buildAuthorizationUrl,
  ClientSecretPost,
  allowInsecureRequests,
  discovery,
  fetchUserInfo,
  type Configuration,
  type IDToken,
} from 'openid-client';

const knownRoles = new Set<PineRole>([
  'end_user',
  'pine_admin',
  'pine_security_admin',
  'pine_readonly_admin',
  'organization_admin',
  'provider_developer',
]);

/**
 * Keycloak adapter used by API auth routes.
 */
export interface KeycloakAuthAdapter {
  /** Builds a Keycloak authorization URL for login or registration. */
  buildAuthorizationUrl(input: {
    readonly mode: 'login' | 'register';
    readonly state: string;
    readonly redirectUri: string;
    readonly promptLogin?: boolean;
  }): Promise<string>;
  /** Builds a Keycloak end-session URL that redirects back to Pine Connect after SSO logout. */
  buildEndSessionUrl(input: { readonly postLogoutRedirectUri: string }): Promise<string>;
  /** Exchanges a Keycloak callback authorization code for a safe Pine Connect identity. */
  handleCallback(input: {
    readonly code: string;
    readonly state: string;
    readonly expectedState: string;
    readonly redirectUri: string;
    readonly issuer?: string;
    readonly sessionState?: string;
  }): Promise<AuthenticatedIdentity>;
}

/**
 * OpenID Connect-backed Keycloak auth adapter.
 */
export class OpenIdClientKeycloakAuthAdapter implements KeycloakAuthAdapter {
  private configurationPromise: Promise<Configuration> | null = null;

  /**
   * Creates a Keycloak adapter from Pine Connect runtime configuration.
   */
  constructor(private readonly config: PineConfig) {}

  /**
   * Builds a Keycloak authorization URL without logging or returning client secrets.
   */
  async buildAuthorizationUrl(input: {
    readonly mode: 'login' | 'register';
    readonly state: string;
    readonly redirectUri: string;
    readonly promptLogin?: boolean;
  }): Promise<string> {
    try {
      const configuration = await this.getConfiguration();
      console.log('[buildAuthorizationUrl] Got configuration:', {
        issuer: configuration.issuer,
        authEndpoint: configuration.authorization_endpoint,
      });

      // Check if this is a real Configuration instance or our constructed object
      const authEndpoint = configuration.authorization_endpoint;
      if (!authEndpoint) {
        throw new Error('Missing authorization_endpoint in configuration');
      }

      // Build authorization URL manually if buildAuthorizationUrl needs strict instanceof
      const authUrl = new URL(authEndpoint);
      authUrl.searchParams.set('client_id', this.config.keycloak.clientId);
      authUrl.searchParams.set('redirect_uri', input.redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', 'openid email profile roles');
      authUrl.searchParams.set('state', input.state);

      if (input.mode === 'register') {
        authUrl.searchParams.set('kc_action', 'register');
      }
      if (input.promptLogin) {
        authUrl.searchParams.set('prompt', 'login');
      }

      // Replace internal issuer URL with public URL if they differ
      let urlString = authUrl.toString();
      const internalUrl = new URL(this.config.keycloak.issuerUrl);
      const publicUrl = new URL(this.config.keycloak.publicIssuerUrl);
      if (internalUrl.hostname !== publicUrl.hostname || internalUrl.port !== publicUrl.port) {
        urlString = urlString.replace(
          `${internalUrl.protocol}//${internalUrl.host}`,
          `${publicUrl.protocol}//${publicUrl.host}`,
        );
      }

      console.log('[buildAuthorizationUrl] Success, returning URL');
      return urlString;
    } catch (error) {
      console.error('[buildAuthorizationUrl] Error:', error instanceof Error ? error.message : error);
      throw error;
    }
  }

  /**
   * Builds a Keycloak end-session URL from the configured issuer path.
   */
  buildEndSessionUrl(input: { readonly postLogoutRedirectUri: string }): Promise<string> {
    // Build using public issuer URL so the browser can resolve the hostname
    const publicIssuerUrl = this.config.keycloak.publicIssuerUrl ?? this.config.keycloak.issuerUrl;
    const endSessionUrl = new URL(
      `${new URL(publicIssuerUrl).pathname.replace(/\/$/, '')}/protocol/openid-connect/logout`,
      publicIssuerUrl,
    );
    endSessionUrl.searchParams.set('client_id', this.config.keycloak.clientId);
    endSessionUrl.searchParams.set('post_logout_redirect_uri', input.postLogoutRedirectUri);

    return Promise.resolve(endSessionUrl.toString());
  }

  /**
   * Exchanges an authorization code and maps Keycloak claims to a safe authenticated identity.
   */
  async handleCallback(input: {
    readonly code: string;
    readonly state: string;
    readonly expectedState: string;
    readonly redirectUri: string;
    readonly issuer?: string;
    readonly sessionState?: string;
  }): Promise<AuthenticatedIdentity> {
    assertExpectedState({
      state: input.state,
      expectedState: input.expectedState,
    });

    const configuration = await this.getConfiguration();

    const currentUrl = new URL(input.redirectUri);
    currentUrl.searchParams.set('code', input.code);
    currentUrl.searchParams.set('state', input.state);
    if (input.issuer) {
      currentUrl.searchParams.set('iss', input.issuer);
    }
    if (input.sessionState) {
      currentUrl.searchParams.set('session_state', input.sessionState);
    }

    // Try the openid-client library path first
    try {
      const tokenResponse = await authorizationCodeGrant(configuration, currentUrl, {
        expectedState: input.expectedState,
      });
      const claims = tokenResponse.claims();
      const accessTokenClaims = decodeJwtPayload(tokenResponse.access_token);
      const subject = readStringClaim(claims, 'sub');
      if (!subject) throw new Error('Invalid Keycloak identity.');

      const userInfo =
        typeof tokenResponse.access_token === 'string'
          ? await fetchUserInfo(configuration, tokenResponse.access_token, subject)
          : undefined;

      return this.buildIdentity(claims, userInfo, accessTokenClaims);
    } catch (libraryError) {
      // If library path fails (e.g. due to non-standard Configuration object from .well-known fallback),
      // do the entire exchange manually so no openid-client instanceof checks are hit.
      const isInstanceofError =
        libraryError instanceof Error && libraryError.message.includes('must be an instance of');
      if (!isInstanceofError) throw libraryError;

      console.log('[handleCallback] Falling back to manual token+userinfo exchange');
    }

    // --- Manual path ---
    const tokenEndpoint = configuration.token_endpoint;
    const userinfoEndpoint = configuration.userinfo_endpoint;
    if (!tokenEndpoint) throw new Error('Missing token_endpoint in configuration');

    const tokenResp = await fetch(tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: input.code,
        redirect_uri: input.redirectUri,
        client_id: this.config.keycloak.clientId,
        client_secret: this.config.keycloak.clientSecret,
      }),
    });

    if (!tokenResp.ok) {
      const body = await tokenResp.text();
      throw new Error(`Token exchange failed: ${tokenResp.status} - ${body}`);
    }

    const tokenData = (await tokenResp.json()) as Record<string, unknown>;
    const accessToken = tokenData.access_token as string | undefined;
    const idToken = tokenData.id_token as string | undefined;
    if (!accessToken || !idToken) throw new Error('Missing tokens in token response');

    const idTokenClaims = decodeJwtPayload(idToken);
    const accessTokenClaims = decodeJwtPayload(accessToken);

    // Fetch userinfo manually if endpoint is available
    let userInfo: Record<string, unknown> | undefined;
    if (userinfoEndpoint) {
      const uiResp = await fetch(userinfoEndpoint, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (uiResp.ok) {
        userInfo = (await uiResp.json()) as Record<string, unknown>;
      }
    }

    return this.buildIdentity(idTokenClaims, userInfo, accessTokenClaims);
  }

  private buildIdentity(
    claims: IDToken | Record<string, unknown>,
    userInfo: Record<string, unknown> | undefined,
    accessTokenClaims: Record<string, unknown> | undefined,
  ): AuthenticatedIdentity {
    const subject = readStringClaim(claims, 'sub');
    if (!subject) throw new Error('Invalid Keycloak identity.');

    const email = readStringClaim(claims, 'email') ?? readStringClaim(userInfo, 'email');
    const displayName =
      readStringClaim(claims, 'name') ??
      readStringClaim(userInfo, 'name') ??
      readStringClaim(claims, 'preferred_username') ??
      readStringClaim(userInfo, 'preferred_username') ??
      email;
    const enabled =
      readBooleanClaim(claims, 'enabled') ?? readBooleanClaim(userInfo, 'enabled') ?? true;

    if (!email || !displayName || !enabled) {
      throw new Error('Invalid Keycloak identity.');
    }

    return {
      authProvider: 'keycloak',
      authSubject: subject,
      email,
      displayName,
      roles: [...mapKeycloakRoles(claims as IDToken, userInfo, accessTokenClaims)],
      status: 'active',
    };
  }

  private getConfiguration(): Promise<Configuration> {
    if (this.configurationPromise) {
      return this.configurationPromise;
    }

    const internalUrl = new URL(this.config.keycloak.issuerUrl);
    const publicUrl = new URL(this.config.keycloak.publicIssuerUrl);
    const needsUrlRewrite =
      internalUrl.hostname !== publicUrl.hostname || internalUrl.port !== publicUrl.port;

    console.log('[getConfiguration] needsUrlRewrite:', needsUrlRewrite);

    // Try discovery with internal URL first
    this.configurationPromise = discovery(
      new URL(this.config.keycloak.issuerUrl),
      this.config.keycloak.clientId,
      undefined,
      ClientSecretPost(this.config.keycloak.clientSecret),
      this.config.environment === 'local' ? { execute: [allowInsecureRequests] } : undefined,
    )
      .then((config) => {
        console.log('[getConfiguration] Discovery succeeded');
        // Rewrite all discovered endpoint URLs from public to internal for API usage
        if (needsUrlRewrite) {
          const publicUrlStr = `${publicUrl.protocol}//${publicUrl.host}`;
          const internalUrlStr = `${internalUrl.protocol}//${internalUrl.host}`;

          const rewriteUrl = (url: string | undefined): string | undefined => {
            if (!url) return url;
            return url.startsWith(publicUrlStr)
              ? url.replace(publicUrlStr, internalUrlStr)
              : url;
          };

          return {
            ...config,
            token_endpoint: rewriteUrl(config.token_endpoint),
            userinfo_endpoint: rewriteUrl(config.userinfo_endpoint),
            jwks_uri: rewriteUrl(config.jwks_uri),
            introspection_endpoint: rewriteUrl(config.introspection_endpoint),
            revocation_endpoint: rewriteUrl(config.revocation_endpoint),
            registration_endpoint: rewriteUrl(config.registration_endpoint),
            issuer: rewriteUrl(config.issuer),
          };
        }
        return config;
      })
      .catch(async (error) => {
        console.log('[getConfiguration] Discovery failed:', error instanceof Error ? error.message : error);
        // If discovery fails with issuer mismatch, fetch .well-known directly
        if (
          needsUrlRewrite &&
          error instanceof Error &&
          error.message.includes('issuer')
        ) {
          console.log('[getConfiguration] Fetching .well-known directly from internal URL');
          const wellKnownUrl = `${this.config.keycloak.issuerUrl}/.well-known/openid-configuration`;
          const response = await fetch(wellKnownUrl);
          if (!response.ok) {
            throw new Error(
              `Failed to fetch well-known: ${response.status} ${response.statusText}`,
            );
          }
          const wellKnown = (await response.json()) as Record<string, unknown>;
          console.log('[getConfiguration] Fetched well-known metadata');
          
          // Rewrite URLs from public to internal
          const publicUrlStr = `${publicUrl.protocol}//${publicUrl.host}`;
          const internalUrlStr = `${internalUrl.protocol}//${internalUrl.host}`;

          const rewriteUrl = (url: unknown): unknown => {
            if (typeof url !== 'string') return url;
            return url.startsWith(publicUrlStr)
              ? url.replace(publicUrlStr, internalUrlStr)
              : url;
          };

          const rewrittenMetadata: Record<string, unknown> = {};
          for (const [key, value] of Object.entries(wellKnown)) {
            if (
              key.endsWith('_endpoint') ||
              key === 'issuer' ||
              key === 'jwks_uri' ||
              key === 'check_session_iframe'
            ) {
              rewrittenMetadata[key] = rewriteUrl(value);
            } else {
              rewrittenMetadata[key] = value;
            }
          }

          const config = rewrittenMetadata as Configuration;
          console.log('[getConfiguration] Using rewritten discovery metadata');
          return config;
        }
        throw error;
      });

    return this.configurationPromise;
  }
}

/**
 * Creates the default Keycloak auth adapter for the API app.
 */
export function createKeycloakAuthAdapter(config: PineConfig): KeycloakAuthAdapter {
  return new OpenIdClientKeycloakAuthAdapter(config);
}

/**
 * Verifies that the callback state matches server-side state before OIDC exchange.
 */
export function assertExpectedState(input: {
  /** State received from the Keycloak callback. */
  readonly state: string;
  /** State previously generated and stored by Pine Connect. */
  readonly expectedState: string;
}): void {
  if (input.state !== input.expectedState) {
    throw new Error('Invalid Keycloak callback state.');
  }
}

function mapKeycloakRoles(
  claims: IDToken | undefined,
  userInfo: Record<string, unknown> | undefined,
  accessTokenClaims: Record<string, unknown> | undefined,
): readonly PineRole[] {
  const candidateRoles = [
    ...readRealmRoles(claims),
    ...readRealmRoles(userInfo),
    ...readRealmRoles(accessTokenClaims),
    ...readStringArrayClaim(claims, 'roles'),
    ...readStringArrayClaim(userInfo, 'roles'),
    ...readStringArrayClaim(accessTokenClaims, 'roles'),
  ].filter((role): role is PineRole => knownRoles.has(role as PineRole));

  return candidateRoles.length > 0 ? [...new Set(candidateRoles)] : ['end_user'];
}

function decodeJwtPayload(accessToken: string | undefined): Record<string, unknown> | undefined {
  if (typeof accessToken !== 'string') {
    return undefined;
  }

  const [, payload] = accessToken.split('.');
  if (!payload) {
    return undefined;
  }

  try {
    const decoded: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return decoded && typeof decoded === 'object' && !Array.isArray(decoded)
      ? (decoded as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function readRealmRoles(source: Record<string, unknown> | undefined): readonly string[] {
  const realmAccess = source?.realm_access;
  if (!realmAccess || typeof realmAccess !== 'object' || !('roles' in realmAccess)) {
    return [];
  }

  const roles = (realmAccess as { readonly roles?: unknown }).roles;
  return Array.isArray(roles)
    ? roles.filter((role): role is string => typeof role === 'string')
    : [];
}

function readStringArrayClaim(
  source: Record<string, unknown> | undefined,
  claimName: string,
): readonly string[] {
  const value = source?.[claimName];
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

function readStringClaim(
  source: Record<string, unknown> | undefined,
  claimName: string,
): string | null {
  const value = source?.[claimName];
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function readBooleanClaim(
  source: Record<string, unknown> | undefined,
  claimName: string,
): boolean | null {
  const value = source?.[claimName];
  return typeof value === 'boolean' ? value : null;
}
