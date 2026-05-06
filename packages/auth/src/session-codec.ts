import { SignJWT, jwtVerify } from 'jose';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { pineRoleSchema, type PineRole } from './auth-schemas.js';

const invalidSessionMessage = 'Invalid Pine Connect session';

const sessionClaimsSchema = z.object({
  sid: z.uuid(),
  sub: z.uuid(),
  jti: z.uuid(),
  roles: z.array(pineRoleSchema).min(1),
});

/**
 * Claims signed into a Pine Connect session token.
 */
export interface SignSessionInput {
  /** Server-side session ID to include in signed claims. */
  readonly sessionId: string;
  /** Opaque token identifier used to bind the cookie to the server session. */
  readonly sessionTokenId: string;
  /** Pine Connect user ID to include as the token subject. */
  readonly userId: string;
  /** Roles to include in signed claims. */
  readonly roles: readonly PineRole[];
  /** Signed token expiration time. */
  readonly expiresAt: Date;
}

/**
 * Verified Pine Connect session claims returned by a session codec.
 */
export interface VerifiedSessionClaims {
  /** Verified server-side session ID. */
  readonly sessionId: string;
  /** SHA-256 binding derived from the verified opaque token identifier. */
  readonly sessionBinding: string;
  /** Verified Pine Connect user ID. */
  readonly userId: string;
  /** Verified roles from the signed token. */
  readonly roles: readonly PineRole[];
  /** Verified signed token expiration time. */
  readonly expiresAt: Date;
}

/**
 * Options used while verifying Pine Connect session tokens.
 */
export interface VerifySessionOptions {
  /** Clock value used for expiration checks. */
  readonly currentDate?: Date;
}

/**
 * Signs and verifies Pine Connect session cookie values.
 */
export interface SessionCodec {
  /** Signs Pine Connect session claims into a cookie-safe value. */
  sign(input: SignSessionInput): Promise<string>;
  /** Verifies a Pine Connect session cookie value and returns safe claims. */
  verify(token: string, options?: VerifySessionOptions): Promise<VerifiedSessionClaims>;
}

/**
 * JOSE-backed HS256 session codec for Pine Connect server sessions.
 */
export class JoseSessionCodec implements SessionCodec {
  private readonly secret: Uint8Array;

  /**
   * Creates a session codec using a symmetric signing secret.
   */
  constructor(secret: string) {
    if (secret.length < 32) {
      throw new Error('Pine Connect session secret must be at least 32 characters.');
    }
    this.secret = new TextEncoder().encode(secret);
  }

  /**
   * Signs a Pine Connect session token without exposing the signing secret.
   */
  async sign(input: SignSessionInput): Promise<string> {
    return new SignJWT({
      sid: input.sessionId,
      jti: input.sessionTokenId,
      roles: [...input.roles],
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(input.userId)
      .setExpirationTime(Math.floor(input.expiresAt.getTime() / 1000))
      .sign(this.secret);
  }

  /**
   * Verifies a Pine Connect session token and returns parsed claims.
   */
  async verify(
    token: string,
    options: VerifySessionOptions = {},
  ): Promise<VerifiedSessionClaims> {
    try {
      const verifyOptions = {
        algorithms: ['HS256'],
        ...(options.currentDate ? { currentDate: options.currentDate } : {}),
      };
      const result = await jwtVerify(token, this.secret, verifyOptions);
      const claims = sessionClaimsSchema.parse(result.payload);
      if (typeof result.payload.exp !== 'number') {
        throw new Error(invalidSessionMessage);
      }

      return {
        sessionId: claims.sid,
        sessionBinding: createSessionBinding(claims.jti),
        userId: claims.sub,
        roles: claims.roles,
        expiresAt: new Date(result.payload.exp * 1000),
      };
    } catch {
      throw new Error(invalidSessionMessage);
    }
  }
}

/**
 * Derives the stored one-way session binding from an opaque signed token identifier.
 */
export const createSessionBinding = (sessionTokenId: string): string =>
  `sha256:${createHash('sha256').update(sessionTokenId).digest('hex')}`;
