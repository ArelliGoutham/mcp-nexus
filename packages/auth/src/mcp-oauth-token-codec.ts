import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';
import { pineRoleSchema, type PineRole } from './auth-schemas.js';

const invalidAccessTokenMessage = 'Invalid MCP access token';

const accessTokenClaimsSchema = z.object({
  sub: z.uuid(),
  client_id: z.string().min(1),
  roles: z.array(pineRoleSchema).min(1),
  scope: z.string().min(1),
});

/**
 * Input used to sign a MCP Nexus MCP access token.
 */
export interface SignMcpAccessTokenInput {
  /** Issuer URL for MCP Nexus's MCP OAuth authorization server. */
  readonly issuer: string;
  /** MCP resource audience URI this access token is valid for. */
  readonly audience: string;
  /** MCP Nexus user ID receiving access. */
  readonly userId: string;
  /** Registered MCP OAuth client ID. */
  readonly clientId: string;
  /** MCP Nexus user roles embedded for MCP request authorization. */
  readonly roles: readonly PineRole[];
  /** Granted OAuth scopes embedded in the token. */
  readonly scope: readonly string[];
  /** Token expiration timestamp. */
  readonly expiresAt: Date;
}

/**
 * Verification options for MCP Nexus MCP access tokens.
 */
export interface VerifyMcpAccessTokenInput {
  /** Expected MCP Nexus issuer URL. */
  readonly issuer: string;
  /** Expected MCP resource audience URI. */
  readonly audience: string;
  /** Clock used for deterministic expiration tests. */
  readonly currentDate?: Date;
}

/**
 * Safe claims returned after verifying a MCP Nexus MCP access token.
 */
export interface VerifiedMcpAccessToken {
  /** MCP Nexus user ID. */
  readonly userId: string;
  /** Registered MCP OAuth client ID. */
  readonly clientId: string;
  /** MCP Nexus user roles. */
  readonly roles: readonly PineRole[];
  /** Granted OAuth scopes. */
  readonly scope: readonly string[];
  /** Token expiration timestamp. */
  readonly expiresAt: Date;
}

/**
 * Signs and verifies MCP Nexus MCP access tokens.
 */
export interface McpAccessTokenCodec {
  /** Signs a short-lived MCP access token. */
  sign(input: SignMcpAccessTokenInput): Promise<string>;
  /** Verifies an MCP access token and returns safe claims. */
  verify(token: string, input: VerifyMcpAccessTokenInput): Promise<VerifiedMcpAccessToken>;
}

/**
 * JOSE-backed HS256 codec for MCP Nexus MCP access tokens.
 */
export class JoseMcpAccessTokenCodec implements McpAccessTokenCodec {
  private readonly secret: Uint8Array;

  /**
   * Creates an MCP access-token codec using a symmetric signing secret.
   */
  constructor(secret: string) {
    if (secret.length < 32) {
      throw new Error('MCP Nexus MCP access-token secret must be at least 32 characters.');
    }
    this.secret = new TextEncoder().encode(secret);
  }

  /**
   * Signs a MCP Nexus MCP access token.
   */
  async sign(input: SignMcpAccessTokenInput): Promise<string> {
    return new SignJWT({
      client_id: input.clientId,
      roles: [...input.roles],
      scope: input.scope.join(' '),
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer(input.issuer)
      .setAudience(input.audience)
      .setSubject(input.userId)
      .setExpirationTime(Math.floor(input.expiresAt.getTime() / 1000))
      .sign(this.secret);
  }

  /**
   * Verifies a MCP Nexus MCP access token.
   */
  async verify(
    token: string,
    input: VerifyMcpAccessTokenInput,
  ): Promise<VerifiedMcpAccessToken> {
    try {
      const verifyOptions = {
        algorithms: ['HS256'],
        issuer: input.issuer,
        audience: input.audience,
        ...(input.currentDate ? { currentDate: input.currentDate } : {}),
      };
      const result = await jwtVerify(token, this.secret, verifyOptions);
      const claims = accessTokenClaimsSchema.parse(result.payload);
      if (typeof result.payload.exp !== 'number') {
        throw new Error(invalidAccessTokenMessage);
      }

      return {
        userId: claims.sub,
        clientId: claims.client_id,
        roles: claims.roles,
        scope: claims.scope.split(/\s+/u).filter((scope) => scope.length > 0),
        expiresAt: new Date(result.payload.exp * 1000),
      };
    } catch {
      throw new Error(invalidAccessTokenMessage);
    }
  }
}
