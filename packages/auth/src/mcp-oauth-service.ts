import { createHash, randomBytes } from 'node:crypto';
import type { PineRole } from './auth-schemas.js';
import type {
  McpOAuthRepository,
  RegisteredMcpOAuthClient,
} from './auth-ports.js';
import {
  authorizationRequestSchema,
  clientRegistrationRequestSchema,
  tokenRequestSchema,
  type AuthorizationRequest,
  type ClientRegistrationRequest,
  type TokenRequest,
} from './mcp-oauth-schemas.js';
import type {
  McpAccessTokenCodec,
  VerifiedMcpAccessToken,
} from './mcp-oauth-token-codec.js';

const invalidAuthorizationRequestMessage = 'Invalid MCP OAuth authorization request';
const invalidTokenRequestMessage = 'Invalid MCP OAuth token request';

/**
 * Clock function injected for deterministic OAuth service tests.
 */
export type McpOAuthClock = () => Date;

/**
 * Dependencies required by the MCP OAuth domain service.
 */
export interface McpOAuthServiceOptions {
  /** Persistence adapter for dynamic clients and authorization codes. */
  readonly repository: McpOAuthRepository;
  /** Access-token signing and verification codec. */
  readonly accessTokenCodec: McpAccessTokenCodec;
  /** Pine Connect OAuth issuer URL. */
  readonly issuer: string;
  /** MCP resource audience URL. */
  readonly audience: string;
  /** Authorization-code lifetime in seconds. */
  readonly authCodeTtlSeconds: number;
  /** Access-token lifetime in seconds. */
  readonly accessTokenTtlSeconds: number;
  /** Clock used for deterministic tests. */
  readonly now?: McpOAuthClock;
}

/**
 * Result returned after creating an MCP OAuth authorization code.
 */
export interface CreateAuthorizationCodeResult {
  /** Raw redirect URL to the registered client redirect URI. */
  readonly redirectTo: string;
}

/**
 * Result returned after exchanging an MCP OAuth authorization code.
 */
export interface ExchangeAuthorizationCodeResult {
  /** Raw bearer access token returned once to the OAuth client. */
  readonly accessToken: string;
  /** OAuth token type. */
  readonly tokenType: 'Bearer';
  /** Access-token lifetime in seconds. */
  readonly expiresIn: number;
  /** Space-separated granted scope string. */
  readonly scope: string;
}

/**
 * Pine Connect MCP OAuth service for client registration, PKCE authorization, and token exchange.
 */
export class McpOAuthService {
  private readonly repository: McpOAuthRepository;
  private readonly accessTokenCodec: McpAccessTokenCodec;
  private readonly issuer: string;
  private readonly audience: string;
  private readonly authCodeTtlSeconds: number;
  private readonly accessTokenTtlSeconds: number;
  private readonly now: McpOAuthClock;

  /**
   * Creates an MCP OAuth service.
   */
  constructor(options: McpOAuthServiceOptions) {
    this.repository = options.repository;
    this.accessTokenCodec = options.accessTokenCodec;
    this.issuer = options.issuer;
    this.audience = options.audience;
    this.authCodeTtlSeconds = options.authCodeTtlSeconds;
    this.accessTokenTtlSeconds = options.accessTokenTtlSeconds;
    this.now = options.now ?? (() => new Date());

    if (!Number.isInteger(this.authCodeTtlSeconds) || this.authCodeTtlSeconds < 60) {
      throw new Error('MCP OAuth authorization-code TTL must be at least 60 seconds.');
    }
    if (!Number.isInteger(this.accessTokenTtlSeconds) || this.accessTokenTtlSeconds < 60) {
      throw new Error('MCP OAuth access-token TTL must be at least 60 seconds.');
    }
  }

  /**
   * Registers a dynamic public MCP OAuth client.
   */
  async registerClient(input: ClientRegistrationRequest): Promise<RegisteredMcpOAuthClient> {
    const parsed = clientRegistrationRequestSchema.parse(input);
    return this.repository.createClient({
      clientId: createClientId(),
      clientName: parsed.client_name,
      redirectUris: parsed.redirect_uris,
      scope: parseScope(parsed.scope),
      createdAt: this.now(),
    });
  }

  /**
   * Creates a short-lived authorization code and returns a redirect to the client.
   */
  async createAuthorizationCode(input: {
    readonly request: AuthorizationRequest;
    readonly userId: string;
    readonly roles: readonly PineRole[];
  }): Promise<CreateAuthorizationCodeResult> {
    const request = authorizationRequestSchema.parse(input.request);
    const client = await this.repository.findClient(request.client_id);
    if (
      client === null ||
      !client.redirectUris.includes(request.redirect_uri) ||
      request.resource !== this.audience
    ) {
      throw new Error(invalidAuthorizationRequestMessage);
    }

    const scopes = parseScope(request.scope);
    if (!isScopeSubset(scopes, client.scope)) {
      throw new Error(invalidAuthorizationRequestMessage);
    }

    const code = randomBytes(32).toString('base64url');
    const createdAt = this.now();
    const expiresAt = new Date(createdAt.getTime() + this.authCodeTtlSeconds * 1000);
    await this.repository.createAuthorizationCode({
      codeHash: hashAuthorizationCode(code),
      clientId: client.clientId,
      userId: input.userId,
      roles: input.roles,
      redirectUri: request.redirect_uri,
      resource: request.resource,
      scopes,
      codeChallenge: request.code_challenge,
      expiresAt,
      createdAt,
    });

    const redirectUrl = new URL(request.redirect_uri);
    redirectUrl.searchParams.set('code', code);
    if (request.state) {
      redirectUrl.searchParams.set('state', request.state);
    }

    return { redirectTo: redirectUrl.toString() };
  }

  /**
   * Exchanges a valid authorization code and PKCE verifier for an MCP access token.
   */
  async exchangeAuthorizationCode(
    input: TokenRequest,
  ): Promise<ExchangeAuthorizationCodeResult> {
    const request = tokenRequestSchema.parse(input);
    const record = await this.repository.consumeAuthorizationCode({
      codeHash: hashAuthorizationCode(request.code),
      now: this.now(),
    });

    if (
      record === null ||
      record.clientId !== request.client_id ||
      record.redirectUri !== request.redirect_uri ||
      record.resource !== request.resource ||
      record.codeChallenge !== createPkceChallenge(request.code_verifier)
    ) {
      throw new Error(invalidTokenRequestMessage);
    }

    const expiresAt = new Date(this.now().getTime() + this.accessTokenTtlSeconds * 1000);
    const accessToken = await this.accessTokenCodec.sign({
      issuer: this.issuer,
      audience: record.resource,
      userId: record.userId,
      clientId: record.clientId,
      roles: record.roles,
      scope: record.scopes,
      expiresAt,
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: this.accessTokenTtlSeconds,
      scope: record.scopes.join(' '),
    };
  }

  /**
   * Verifies a Pine Connect MCP access token.
   */
  async verifyAccessToken(input: {
    readonly token: string;
    readonly audience: string;
  }): Promise<VerifiedMcpAccessToken> {
    return this.accessTokenCodec.verify(input.token, {
      issuer: this.issuer,
      audience: input.audience,
      currentDate: this.now(),
    });
  }
}

/**
 * Hashes a raw MCP OAuth authorization code for persistence.
 */
export function hashMcpAuthorizationCode(code: string): string {
  return hashAuthorizationCode(code);
}

function hashAuthorizationCode(code: string): string {
  return `sha256:${createHash('sha256').update(code).digest('hex')}`;
}

function createPkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

function createClientId(): string {
  return `pc_client_${randomBytes(18).toString('base64url')}`;
}

function parseScope(scope: string): readonly string[] {
  return [...new Set(scope.split(/\s+/u).map((value) => value.trim()).filter(Boolean))];
}

function isScopeSubset(requested: readonly string[], available: readonly string[]): boolean {
  const availableScopes = new Set(available);
  return requested.every((scope) => availableScopes.has(scope));
}
