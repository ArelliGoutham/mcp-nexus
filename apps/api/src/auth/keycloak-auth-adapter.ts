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
    const configuration = await this.getConfiguration();
    const authorizationUrl = buildAuthorizationUrl(configuration, {
      redirect_uri: input.redirectUri,
      scope: 'openid email profile roles',
      state: input.state,
      response_type: 'code',
      ...(input.mode === 'register' ? { kc_action: 'register' } : {}),
      ...(input.promptLogin ? { prompt: 'login' } : {}),
    });

    // Replace internal issuer URL with public URL if they differ
    let urlString = authorizationUrl.toString();
    const internalUrl = new URL(this.config.keycloak.issuerUrl);
    const publicUrl = new URL(this.config.keycloak.publicIssuerUrl);
    if (internalUrl.hostname !== publicUrl.hostname || internalUrl.port !== publicUrl.port) {
      urlString = urlString.replace(
        `${internalUrl.protocol}//${internalUrl.host}`,
        `${publicUrl.protocol}//${publicUrl.host}`,
      );
    }

    return urlString;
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

    this.configurationPromise = discovery(
      new URL(this.config.keycloak.issuerUrl),
      this.config.keycloak.clientId,
      undefined,
      ClientSecretPost(this.config.keycloak.clientSecret),
      this.config.environment === 'local' ? { execute: [allowInsecureRequests] } : undefined,
    ).then((config) => {
      // Rewrite all discovered endpoint URLs from public to internal for API usage
      // This is necessary when the API container needs to reach Keycloak via internal DNS
      // but Keycloak advertises public URLs in its discovery response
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
