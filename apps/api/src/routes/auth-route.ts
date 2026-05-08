import type { PineConfig } from '@pine-connect/config';
import type { AuditEventWriter } from '@pine-connect/audit';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import type { ApiAuthService } from '../auth/auth-service-factory.js';
import type { KeycloakAuthStateStore } from '../auth/keycloak-auth-state-store.js';
import type { KeycloakAuthAdapter } from '../auth/keycloak-auth-adapter.js';

const safeAuthorizeKeys = ['client_name', 'client_type', 'redirect_uri', 'scope'] as const;
const validClientTypes = new Set(['chatgpt', 'claude', 'local_test', 'unknown']);

/**
 * Dependencies required to register Pine Connect auth routes.
 */
export interface AuthRouteDependencies {
  /** Auth service used for session creation, resolution, and logout. */
  readonly authService: ApiAuthService;
  /** Keycloak adapter used to start and eventually complete browser auth. */
  readonly keycloakAuthAdapter: KeycloakAuthAdapter;
  /** Short-lived store used to persist browser auth state across Keycloak redirects. */
  readonly keycloakAuthStateStore: Pick<KeycloakAuthStateStore, 'save' | 'consume'>;
  /** Audit writer used for auth events emitted by browser sign-in routes. */
  readonly auditWriter: AuditEventWriter;
}

/**
 * Registers Pine Connect auth and current-session routes.
 */
export function registerAuthRoute(
  app: FastifyInstance,
  config: PineConfig,
  dependencies: AuthRouteDependencies,
): Promise<void> {
  app.get('/auth/pine-connect/authorize', async (request, reply) => {
    const parsed = parseAuthorizeQuery(request.query);
    if (!parsed.valid) {
      return reply.code(400).send({
        error: 'invalid_authorize_request',
        message: 'Authorize request contains invalid parameters.',
      });
    }

    const redirectUrl = new URL('/auth/pine-connect', config.urls.appBaseUrl);
    for (const key of safeAuthorizeKeys) {
      const value = parsed.values[key];
      if (value) {
        redirectUrl.searchParams.set(key, value);
      }
    }

    return reply.redirect(redirectUrl.toString());
  });

  app.post('/auth/dev/continue', async (request, reply) => {
    if (!isLocalDevAuthAvailable(config)) {
      return reply.code(403).send({
        error: 'local_dev_auth_not_available',
        message: 'Local dev-auth is available only in the local environment.',
      });
    }

    const parsed = parseDevContinueBody(request.body);
    if (!parsed.valid) {
      return reply.code(400).send({
        error: 'invalid_dev_auth_request',
        message: 'Local dev-auth request contains invalid parameters.',
      });
    }

    let result: Awaited<ReturnType<ApiAuthService['continueAsLocalUser']>>;
    try {
      result = await dependencies.authService.continueAsLocalUser({
        requestId: request.id,
        environment: config.environment,
        ...(parsed.aiClient ? { aiClient: parsed.aiClient } : {}),
      });
    } catch {
      return reply.code(503).send({
        error: 'local_dev_auth_failed',
        message: 'Local dev-auth could not be completed. Please try again.',
      });
    }
    setSessionCookie(reply, config, result.sessionCookieValue);

    if (isFormRequest(request)) {
      return reply.redirect(new URL('/connectors', config.urls.appBaseUrl).toString());
    }

    return reply.send({
      authenticated: true,
      user: toSafeUser(result.user),
    });
  });

  app.get('/auth/keycloak/start', async (request, reply) => {
    const mode = parseKeycloakMode(request.query);
    if (!mode) {
      return reply.code(400).send({
        error: 'invalid_keycloak_start_request',
        message: 'Keycloak start request contains invalid parameters.',
      });
    }

    const redirectUri = new URL('/auth/keycloak/callback', config.urls.apiPublicUrl).toString();
    let authorizationUrl: string;
    try {
      authorizationUrl = await dependencies.keycloakAuthAdapter.buildAuthorizationUrl({
        mode,
        state: randomUUID(),
        redirectUri,
      });
    } catch {
      return reply.code(503).send({
        error: 'keycloak_start_failed',
        message: 'Keycloak sign-in could not be started. Please try again.',
      });
    }

    return reply.redirect(authorizationUrl);
  });

  app.get('/auth/keycloak/callback', async (request, reply) => {
    const parsed = parseKeycloakCallbackQuery(request.query);
    if (!parsed.valid) {
      return reply.code(400).send({
        error: 'invalid_keycloak_callback',
        message: 'Keycloak callback contains invalid parameters.',
      });
    }

    return reply.code(501).send({
      error: 'keycloak_callback_not_available',
      message: 'Keycloak callback persistence is not available in this API slice.',
    });
  });

  app.get('/auth/session', async (request, reply) => {
    const sessionCookieValue = readSessionCookie(request, config);
    if (!sessionCookieValue) {
      return { authenticated: false };
    }

    try {
      const session = await dependencies.authService.resolveSession({
        requestId: request.id,
        environment: config.environment,
        sessionCookieValue,
      });

      return {
        authenticated: true,
        user: toSafeUser(session.user),
      };
    } catch (error) {
      if (isInvalidSessionError(error)) {
        return { authenticated: false };
      }

      return reply.code(503).send({
        error: 'session_lookup_failed',
        message: 'Session could not be checked. Please try again.',
      });
    }
  });

  app.post('/auth/logout', async (request, reply) => {
    const sessionCookieValue = readSessionCookie(request, config);
    if (!sessionCookieValue) {
      clearSessionCookie(reply, config);
      return reply.send({ authenticated: false });
    }

    try {
      await dependencies.authService.resolveSession({
        requestId: request.id,
        environment: config.environment,
        sessionCookieValue,
      });
    } catch (error) {
      if (isInvalidSessionError(error)) {
        clearSessionCookie(reply, config);
        return reply.send({ authenticated: false });
      }

      return reply.code(503).send({
        error: 'logout_failed',
        message: 'Logout could not be completed. Please try again.',
      });
    }

    try {
      await dependencies.authService.logout({
        requestId: request.id,
        environment: config.environment,
        sessionCookieValue,
      });
    } catch {
      return reply.code(503).send({
        error: 'logout_failed',
        message: 'Logout could not be completed. Please try again.',
      });
    }

    clearSessionCookie(reply, config);
    return reply.send({ authenticated: false });
  });
  return Promise.resolve();
}

function isInvalidSessionError(error: unknown): boolean {
  return error instanceof Error && error.message === 'Invalid Pine Connect session';
}

function isLocalDevAuthAvailable(config: PineConfig): boolean {
  return config.environment === 'local' && config.auth.mode === 'dev';
}

function setSessionCookie(reply: FastifyReply, config: PineConfig, value: string): void {
  reply.setCookie(config.session.cookieName, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.session.cookieSecure,
    path: '/',
    maxAge: config.session.ttlSeconds,
  });
}

function clearSessionCookie(reply: FastifyReply, config: PineConfig): void {
  reply.clearCookie(config.session.cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.session.cookieSecure,
    path: '/',
  });
}

function readSessionCookie(request: FastifyRequest, config: PineConfig): string | undefined {
  return request.cookies?.[config.session.cookieName];
}

function toSafeUser(user: {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly roles: readonly string[];
}) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    roles: user.roles,
  };
}

function parseAuthorizeQuery(query: unknown):
  | { readonly valid: true; readonly values: Partial<Record<(typeof safeAuthorizeKeys)[number], string>> }
  | { readonly valid: false } {
  if (!query || typeof query !== 'object') {
    return { valid: true, values: {} };
  }

  const source = query as Record<string, unknown>;
  const values: Partial<Record<(typeof safeAuthorizeKeys)[number], string>> = {};
  for (const key of safeAuthorizeKeys) {
    const value = readOptionalString(source[key]);
    if (value === null) {
      return { valid: false };
    }
    if (value) {
      values[key] = value;
    }
  }

  if (values.redirect_uri && !isSafeRedirectUri(values.redirect_uri)) {
    return { valid: false };
  }

  return { valid: true, values };
}

function parseDevContinueBody(body: unknown):
  | {
      readonly valid: true;
      readonly aiClient:
        | {
            readonly clientName: string;
            readonly clientType: 'chatgpt' | 'claude' | 'local_test' | 'unknown';
            readonly externalClientId: string | null;
            readonly redirectUri?: string | null;
            readonly requestedScopes: string[];
          }
        | undefined;
    }
  | { readonly valid: false } {
  if (!body || typeof body !== 'object') {
    return { valid: true, aiClient: undefined };
  }

  const source = body as Record<string, unknown>;
  const clientName = readOptionalString(source.clientName);
  const clientType = readOptionalString(source.clientType);
  const redirectUri = readOptionalString(source.redirectUri);
  const requestedScopes = readStringList(source.requestedScopes);

  if (clientName === null || clientType === null || redirectUri === null || requestedScopes === null) {
    return { valid: false };
  }
  if (redirectUri && !isSafeRedirectUri(redirectUri)) {
    return { valid: false };
  }
  if (!clientName && !clientType && !redirectUri && requestedScopes.length === 0) {
    return { valid: true, aiClient: undefined };
  }
  if (!clientName || !clientType || !validClientTypes.has(clientType)) {
    return { valid: false };
  }

  return {
    valid: true,
    aiClient: {
      clientName,
      clientType: clientType as 'chatgpt' | 'claude' | 'local_test' | 'unknown',
      externalClientId: null,
      redirectUri: redirectUri ?? null,
      requestedScopes,
    },
  };
}

function parseKeycloakMode(query: unknown): 'login' | 'register' | null {
  if (!query || typeof query !== 'object') {
    return null;
  }

  const mode = readOptionalString((query as Record<string, unknown>).mode);
  return mode === 'login' || mode === 'register' ? mode : null;
}

function parseKeycloakCallbackQuery(query: unknown):
  | { readonly valid: true; readonly code: string; readonly state: string }
  | { readonly valid: false } {
  if (!query || typeof query !== 'object') {
    return { valid: false };
  }

  const source = query as Record<string, unknown>;
  const code = readOptionalString(source.code);
  const state = readOptionalString(source.state);
  if (!code || !state) {
    return { valid: false };
  }

  return { valid: true, code, state };
}

function isFormRequest(request: FastifyRequest): boolean {
  return String(request.headers['content-type'] ?? '').includes('application/x-www-form-urlencoded');
}

function readOptionalString(value: unknown): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readStringList(value: unknown): string[] | null {
  if (value === undefined) {
    return [];
  }
  if (typeof value === 'string') {
    return value
      .split(/[,\s]+/)
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
  }
  if (Array.isArray(value) && value.every((entry) => typeof entry === 'string')) {
    return value.map((entry) => entry.trim()).filter((entry) => entry.length > 0);
  }

  return null;
}

function isSafeRedirectUri(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password;
  } catch {
    return false;
  }
}
