import type { PineConfig } from '@pine-connect/config';
import { resolveCurrentUser, type CurrentUser } from '../auth/current-user.js';
import type { ApiAuthService } from '../runtime/api-service-factory.js';

/**
 * Input required to resolve the current Pine Connect user for an MCP request.
 */
export interface ResolveMcpCurrentUserInput {
  /** Runtime config used for environment-aware session resolution. */
  readonly config: PineConfig;
  /** Auth service used to resolve Pine Connect sessions. */
  readonly authService: Pick<ApiAuthService, 'resolveSession'>;
  /** Request correlation ID used by auth services. */
  readonly requestId: string;
  /** Raw Authorization header value from the MCP request. */
  readonly authorizationHeader: string | string[] | undefined;
  /** Raw Pine Connect session cookie value, if present. */
  readonly sessionCookieValue: string | null | undefined;
}

/**
 * Resolves the authenticated Pine Connect user for MCP requests.
 *
 * Slice 4 supports the HTTP-only session cookie and a local bearer-session bridge.
 */
export async function resolveMcpCurrentUser(
  input: ResolveMcpCurrentUserInput,
): Promise<CurrentUser> {
  const bearerSessionValue =
    input.config.environment === 'local' ? parseBearerSessionValue(input.authorizationHeader) : null;
  return resolveCurrentUser({
    config: input.config,
    authService: input.authService,
    requestId: input.requestId,
    sessionCookieValue: bearerSessionValue ?? input.sessionCookieValue,
  });
}

function parseBearerSessionValue(header: string | string[] | undefined): string | null {
  if (typeof header !== 'string') {
    return null;
  }

  const match = /^Bearer\s+(.+)$/iu.exec(header.trim());
  return match?.[1] ? match[1] : null;
}
