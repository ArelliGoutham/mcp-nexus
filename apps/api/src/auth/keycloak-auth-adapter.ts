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
    const endSessionUrl = new URL(
      `${new URL(this.config.keycloak.issuerUrl).pathname.replace(/\/$/, '')}/protocol/openid-connect/logout`,
      this.config.keycloak.issuerUrl,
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

    const tokenResponse = await authorizationCodeGrant(configuration, currentUrl, {
      expectedState: input.expectedState,
    });
    const claims = tokenResponse.claims();
    const accessTokenClaims = decodeJwtPayload(tokenResponse.access_token);
    const subject = readStringClaim(claims, 'sub');
    if (!subject) {
      throw new Error('Invalid Keycloak identity.');
    }

    const userInfo =
      typeof tokenResponse.access_token === 'string'
        ? await fetchUserInfo(configuration, tokenResponse.access_token, subject)
        : undefined;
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
      roles: [...mapKeycloakRoles(claims, userInfo, accessTokenClaims)],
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

    // Try discovery with internal URL first
    this.configurationPromise = discovery(
      new URL(this.config.keycloak.issuerUrl),
      this.config.keycloak.clientId,
      undefined,
      ClientSecretPost(this.config.keycloak.clientSecret),
      this.config.environment === 'local' ? { execute: [allowInsecureRequests] } : undefined,
    )
      .then((config) => {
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
      .catch((error) => {
        // If issuer mismatch occurs due to KC_HOSTNAME difference, manually construct config
        if (
          needsUrlRewrite &&
          error instanceof Error &&
          error.message.includes('issuer')
        ) {
          console.log(
            '[Keycloak Discovery] Issuer mismatch detected, using constructed endpoints',
          );
          // Keycloak uses standard OIDC endpoint paths - construct them manually
          const baseUrl = this.config.keycloak.issuerUrl;
          const config: Configuration = {
            issuer: baseUrl,
            authorization_endpoint: `${baseUrl}/protocol/openid-connect/auth`,
            token_endpoint: `${baseUrl}/protocol/openid-connect/token`,
            userinfo_endpoint: `${baseUrl}/protocol/openid-connect/userinfo`,
            jwks_uri: `${baseUrl}/protocol/openid-connect/certs`,
            introspection_endpoint: `${baseUrl}/protocol/openid-connect/token/introspect`,
            revocation_endpoint: `${baseUrl}/protocol/openid-connect/revoke`,
            registration_endpoint: `${baseUrl}/clients-registrations/openid-connect`,
            end_session_endpoint: `${baseUrl}/protocol/openid-connect/logout`,
            check_session_iframe: `${baseUrl}/protocol/openid-connect/check-session-iframe`,
            pushed_authorization_request_endpoint: `${baseUrl}/protocol/openid-connect/ext/par/request`,
            // Add additional OIDC standard fields
            response_types_supported: ['code', 'id_token', 'token id_token'],
            subject_types_supported: ['public'],
            id_token_alg_values_supported: ['RS256'],
            response_modes_supported: ['query', 'fragment', 'form_post'],
            token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
            claims_supported: [
              'sub',
              'iss',
              'auth_time',
              'name',
              'given_name',
              'family_name',
              'preferred_username',
              'email',
              'email_verified',
            ],
          } as Configuration;
          console.log('[Keycloak Discovery] Constructed config:', {
            issuer: config.issuer,
            token_endpoint: config.token_endpoint,
          });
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
