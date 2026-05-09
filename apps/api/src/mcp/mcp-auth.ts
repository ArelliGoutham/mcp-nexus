import type { PineConfig } from '@pine-connect/config';
import { resolveCurrentUser, type CurrentUserDetails } from '../auth/current-user.js';
import type { ApiAuthService, ApiMcpOAuthService } from '../runtime/api-service-factory.js';

const localDevMcpScopes = ['mcp:tools.read', 'mcp:tools.call'] as const;

export type McpCurrentUser =
  | {
      readonly authenticated: true;
      readonly user: CurrentUserDetails;
      readonly mcpScopes: readonly string[];
    }
  | {
      readonly authenticated: false;
    };

/**
 * Input required to resolve the current Pine Connect user for an MCP request.
 */
export interface ResolveMcpCurrentUserInput {
  /** Runtime config used for environment-aware session resolution. */
  readonly config: PineConfig;
  /** Auth service used to resolve Pine Connect sessions. */
  readonly authService: Pick<ApiAuthService, 'resolveSession'>;
  /** MCP OAuth service used to verify Pine Connect MCP bearer tokens. */
  readonly mcpOAuthService: Pick<ApiMcpOAuthService, 'verifyAccessToken'>;
  /** Request correlation ID used by auth services. */
  readonly requestId: string;
  /** Raw Authorization header value from the MCP request. */
  readonly authorizationHeader: string | string[] | undefined;
  /** Deprecated browser session cookie value. Intentionally ignored for MCP resource access. */
  readonly sessionCookieValue: string | null | undefined;
}

/**
 * Resolves the authenticated Pine Connect user for MCP requests.
 *
 * Supports Pine Connect MCP OAuth bearer tokens, the HTTP-only session cookie,
 * and a local-only bearer-session bridge for MCP Inspector style testing.
 */
export async function resolveMcpCurrentUser(
  input: ResolveMcpCurrentUserInput,
): Promise<McpCurrentUser> {
  const bearerValue = parseBearerValue(input.authorizationHeader);
  if (bearerValue) {
    try {
      const claims = await input.mcpOAuthService.verifyAccessToken({
        token: bearerValue,
        audience: input.config.urls.mcpPublicUrl,
      });

      return {
        authenticated: true,
        user: {
          id: claims.userId,
          email: `${claims.userId}@mcp.pineconnect.local`,
          displayName: 'MCP OAuth User',
          roles: claims.roles,
        },
        mcpScopes: claims.scope,
      };
    } catch {
      // Invalid OAuth bearer values may still be local bearer-session bridge values.
    }
  }

  if (input.config.environment === 'local' && input.config.auth.mode === 'dev' && bearerValue) {
    const localUser = await resolveCurrentUser({
      config: input.config,
      authService: input.authService,
      requestId: input.requestId,
      sessionCookieValue: bearerValue,
    });
    if (localUser.authenticated) {
      return {
        authenticated: true,
        user: localUser.user,
        mcpScopes: localDevMcpScopes,
      };
    }
  }

  return { authenticated: false };
}

function parseBearerValue(header: string | string[] | undefined): string | null {
  if (typeof header !== 'string') {
    return null;
  }

  const match = /^Bearer\s+(.+)$/iu.exec(header.trim());
  return match?.[1] ? match[1] : null;
}
