import type { PineConfig } from '@pine-connect/config';
import type { AuditEventWriter } from '@pine-connect/audit';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import type { ApiAuthService } from '../auth/auth-service-factory.js';
import {
  hashKeycloakAuthState,
  type KeycloakAuthStateAiClient,
  type KeycloakAuthStateStore,
} from '../auth/keycloak-auth-state-store.js';
import type { KeycloakAuthAdapter } from '../auth/keycloak-auth-adapter.js';
import {
  isSafeAuthRedirectUri,
  isSafeAuthScopeValue,
  resolveSafeAuthReturnTo,
} from '../auth/auth-url-policy.js';
import {
  authSessionResponseSchema,
  errorResponseSchema,
  redirectResponseSchema,
} from '../openapi/http-schemas.js';
import {
  openApiResponses,
  openApiResponsesWithBody,
} from '../openapi/openapi-route-transform.js';

const safeAuthorizeKeys = ['client_name', 'client_type', 'redirect_uri', 'scope', 'return_to'] as const;
const validClientTypes = new Set(['chatgpt', 'claude', 'local_test', 'unknown']);

const keycloakLogoutRequestBodyJsonSchema = {
  type: 'object',
  additionalProperties: true,
  properties: {
    returnTo: {
      type: 'string',
      description: 'Optional Pine Connect app URL to return to after Keycloak logout.',
    },
  },
} as const;

const keycloakLogoutResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['authenticated', 'keycloakLogoutUrl'],
  properties: {
    authenticated: { type: 'boolean', const: false },
    keycloakLogoutUrl: {
      type: 'string',
      format: 'uri',
      description: 'Keycloak end-session URL. Redirect the browser to this URL.',
    },
  },
} as const;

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

interface ParsedKeycloakStartQuery {
  readonly mode: 'login' | 'register';
  readonly clientName: string | undefined;
  readonly clientType: string | undefined;
  readonly redirectUri: string | undefined;
  readonly scope: string | undefined;
  readonly returnTo: string | undefined;
  readonly promptLogin: boolean;
}

/**
 * Registers Pine Connect auth and current-session routes.
 */
export function registerAuthRoute(
  app: FastifyInstance,
  config: PineConfig,
  dependencies: AuthRouteDependencies,
): Promise<void> {
  app.get('/auth/pine-connect/authorize', {
    config: {
      swaggerTransform: openApiResponses({
        302: redirectResponseSchema,
        400: errorResponseSchema,
      }),
    },
    schema: {
      tags: ['Auth'],
      summary: 'Start Pine Connect browser authorization',
    },
  }, async (request, reply) => {
    const parsed = parseAuthorizeQuery(config, request.query);
    if (!parsed.valid) {
      await writeAuthRouteDenied({
        auditWriter: dependencies.auditWriter,
        logger: request.log,
        requestId: request.id,
        environment: config.environment,
        eventType: 'auth.pine_connect_authorize_denied',
        targetType: 'auth_redirect',
        reason: 'invalid_authorize_request',
      });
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

  app.post('/auth/dev/continue', {
    config: {
      swaggerTransform: openApiResponses({
        200: authSessionResponseSchema,
        302: redirectResponseSchema,
        400: errorResponseSchema,
        403: errorResponseSchema,
        503: errorResponseSchema,
      }),
    },
    schema: {
      tags: ['Auth'],
      summary: 'Continue as local development user',
    },
  }, async (request, reply) => {
    if (!isLocalDevAuthAvailable(config)) {
      return reply.code(403).send({
        error: 'local_dev_auth_not_available',
        message: 'Local dev-auth is available only in the local environment.',
      });
    }

    const parsed = parseDevContinueBody(config, request.body);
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
      return reply.redirect(parsed.returnTo ?? new URL('/connectors', config.urls.appBaseUrl).toString());
    }

    return reply.send({
      authenticated: true,
      user: toSafeUser(result.user),
    });
  });

  app.get('/auth/keycloak/start', {
    config: {
      swaggerTransform: openApiResponses({
        302: redirectResponseSchema,
        400: errorResponseSchema,
        503: errorResponseSchema,
      }),
    },
    schema: {
      tags: ['Auth'],
      summary: 'Start Keycloak sign-in or registration',
    },
  }, async (request, reply) => {
    const parsed = parseKeycloakStartQuery(request.query);
    const returnTo = parsed ? resolveSafeAuthReturnTo(config, parsed.returnTo) : null;
    if (!parsed || returnTo === null) {
      await writeAuthRouteDenied({
        auditWriter: dependencies.auditWriter,
        logger: request.log,
        requestId: request.id,
        environment: config.environment,
        eventType: 'auth.keycloak_start_denied',
        targetType: 'keycloak_auth_state',
        reason: 'invalid_keycloak_start_request',
      });
      return reply.code(400).send({
        error: 'invalid_keycloak_start_request',
        message: 'Keycloak start request contains invalid parameters.',
      });
    }

    const redirectUri = new URL('/auth/keycloak/callback', config.urls.apiPublicUrl).toString();
    const state = randomUUID();
    const now = new Date();
    const stateHash = hashKeycloakAuthState(state);
    const aiClient = toAiClientFromStart(parsed);
    let authorizationUrl: string;
    try {
      await dependencies.keycloakAuthStateStore.save(
        {
          stateHash,
          mode: parsed.mode,
          environment: config.environment,
          redirectUri,
          returnTo,
          aiClient,
          createdAt: now,
          expiresAt: new Date(now.getTime() + config.auth.stateTtlSeconds * 1000),
          consumedAt: null,
        },
        config.auth.stateTtlSeconds,
      );
      await dependencies.auditWriter.write({
        eventType: 'auth.keycloak_start_created',
        actorUserId: null,
        targetType: 'keycloak_auth_state',
        targetId: stateHash,
        requestId: request.id,
        environment: config.environment,
        decision: 'allow',
        reason: 'keycloak_start_created',
        metadata: {
          mode: parsed.mode,
          hasAiClient: aiClient !== null,
          returnToPath: new URL(returnTo).pathname,
          ...(parsed.promptLogin ? { promptLogin: true } : {}),
        },
      });
      authorizationUrl = await dependencies.keycloakAuthAdapter.buildAuthorizationUrl({
        mode: parsed.mode,
        state,
        redirectUri,
        ...(parsed.promptLogin ? { promptLogin: true } : {}),
      });
    } catch {
      return reply.code(503).send({
        error: 'keycloak_start_failed',
        message: 'Keycloak sign-in could not be started. Please try again.',
      });
    }

    return reply.redirect(authorizationUrl);
  });

  app.get('/auth/keycloak/callback', {
    config: {
      swaggerTransform: openApiResponses({
        302: redirectResponseSchema,
        400: errorResponseSchema,
        403: errorResponseSchema,
        503: errorResponseSchema,
      }),
    },
    schema: {
      tags: ['Auth'],
      summary: 'Complete Keycloak callback',
    },
  }, async (request, reply) => {
    const parsed = parseKeycloakCallbackQuery(request.query);
    if (!parsed.valid) {
      await writeKeycloakCallbackDenied({
        auditWriter: dependencies.auditWriter,
        logger: request.log,
        requestId: request.id,
        environment: config.environment,
        reason: 'invalid_query',
        metadata: { reason: 'invalid_query' },
      });
      return reply.code(400).send({
        error: 'invalid_keycloak_callback',
        message: 'Keycloak callback contains invalid parameters.',
      });
    }

    const stateHash = hashKeycloakAuthState(parsed.state);
    let stored: Awaited<ReturnType<KeycloakAuthStateStore['consume']>>;
    try {
      stored = await dependencies.keycloakAuthStateStore.consume({
        stateHash,
        environment: config.environment,
        now: new Date(),
      });
    } catch {
      await writeKeycloakCallbackDenied({
        auditWriter: dependencies.auditWriter,
        logger: request.log,
        requestId: request.id,
        environment: config.environment,
        targetId: stateHash,
        reason: 'state_store_failed',
        metadata: { reason: 'state_store_failed', stateHash },
      });
      return reply.code(503).send({
        error: 'keycloak_callback_failed',
        message: 'Keycloak sign-in could not be completed. Please try again.',
      });
    }

    if (!stored) {
      await writeKeycloakCallbackDenied({
        auditWriter: dependencies.auditWriter,
        logger: request.log,
        requestId: request.id,
        environment: config.environment,
        targetId: stateHash,
        reason: 'invalid_or_expired_state',
        metadata: { reason: 'invalid_or_expired_state', stateHash },
      });
      return reply.code(400).send({
        error: 'invalid_keycloak_callback',
        message: 'Keycloak callback contains invalid parameters.',
      });
    }

    let identity: Awaited<ReturnType<KeycloakAuthAdapter['handleCallback']>>;
    try {
      identity = await dependencies.keycloakAuthAdapter.handleCallback({
        code: parsed.code,
        state: parsed.state,
        expectedState: parsed.state,
        redirectUri: stored.redirectUri,
        ...(parsed.issuer ? { issuer: parsed.issuer } : {}),
        ...(parsed.sessionState ? { sessionState: parsed.sessionState } : {}),
      });
    } catch (error) {
      console.error('[keycloak/callback] Exchange failed:', error instanceof Error ? error.message : error);
      await writeKeycloakCallbackDenied({
        auditWriter: dependencies.auditWriter,
        logger: request.log,
        requestId: request.id,
        environment: config.environment,
        targetId: stateHash,
        reason: 'keycloak_exchange_failed',
        metadata: { reason: 'keycloak_exchange_failed', mode: stored.mode, stateHash },
      });
      return reply.code(503).send({
        error: 'keycloak_callback_failed',
        message: 'Keycloak sign-in could not be completed. Please try again.',
      });
    }

    let result: Awaited<ReturnType<ApiAuthService['continueWithIdentity']>>;
    try {
      result = await dependencies.authService.continueWithIdentity({
        requestId: request.id,
        environment: config.environment,
        identity,
        reason: 'identity_provider_auth',
        ...(stored.aiClient ? { aiClient: toAuthServiceAiClient(stored.aiClient) } : {}),
      });
    } catch (error) {
      if (isInvalidSessionError(error)) {
        await writeKeycloakCallbackDenied({
          auditWriter: dependencies.auditWriter,
          logger: request.log,
          requestId: request.id,
          environment: config.environment,
          targetId: stateHash,
          reason: 'keycloak_user_disabled',
          metadata: { reason: 'keycloak_user_disabled', mode: stored.mode, stateHash },
        });
        return reply.code(403).send({
          error: 'keycloak_user_disabled',
          message: 'This Pine Connect user is disabled.',
        });
      }

      await writeKeycloakCallbackDenied({
        auditWriter: dependencies.auditWriter,
        logger: request.log,
        requestId: request.id,
        environment: config.environment,
        targetId: stateHash,
        reason: 'identity_continuation_failed',
        metadata: { reason: 'identity_continuation_failed', mode: stored.mode, stateHash },
      });
      return reply.code(503).send({
        error: 'keycloak_callback_failed',
        message: 'Keycloak sign-in could not be completed. Please try again.',
      });
    }

    setSessionCookie(reply, config, result.sessionCookieValue);
    return reply.redirect(stored.returnTo);
  });

  app.get('/auth/session', {
    config: {
      swaggerTransform: openApiResponses({
        200: authSessionResponseSchema,
        503: errorResponseSchema,
      }),
    },
    schema: {
      tags: ['Auth'],
      summary: 'Read Pine Connect browser session',
    },
  }, async (request, reply) => {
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

  app.post('/auth/logout', {
    config: {
      swaggerTransform: openApiResponses({
        200: authSessionResponseSchema,
        503: errorResponseSchema,
      }),
    },
    schema: {
      tags: ['Auth'],
      summary: 'Logout Pine Connect browser session',
    },
  }, async (request, reply) => {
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

  app.post('/auth/keycloak/logout', {
    config: {
      swaggerTransform: openApiResponsesWithBody({
        body: keycloakLogoutRequestBodyJsonSchema,
        response: {
          200: keycloakLogoutResponseSchema,
          400: errorResponseSchema,
          503: errorResponseSchema,
        },
      }),
    },
    schema: {
      tags: ['Auth'],
      summary: 'Logout Pine Connect and Keycloak browser sessions',
    },
  }, async (request, reply) => {
    const parsed = parseKeycloakLogoutBody(config, request.body);
    if (!parsed.valid) {
      return reply.code(400).send({
        error: 'invalid_keycloak_logout_request',
        message: 'Keycloak logout request contains invalid parameters.',
      });
    }
    const sendKeycloakLogoutResponse = async () => reply.send({
      authenticated: false,
      keycloakLogoutUrl: await dependencies.keycloakAuthAdapter.buildEndSessionUrl({
        postLogoutRedirectUri: parsed.returnTo,
      }),
    });

    const sessionCookieValue = readSessionCookie(request, config);
    if (sessionCookieValue) {
      try {
        await dependencies.authService.logout({
          requestId: request.id,
          environment: config.environment,
          sessionCookieValue,
        });
      } catch (error) {
        if (isInvalidSessionError(error)) {
          clearSessionCookie(reply, config);
          return sendKeycloakLogoutResponse();
        }

        return reply.code(503).send({
          error: 'logout_failed',
          message: 'Logout could not be completed. Please try again.',
        });
      }
    }

    clearSessionCookie(reply, config);
    return sendKeycloakLogoutResponse();
  });
  return Promise.resolve();
}

function isInvalidSessionError(error: unknown): boolean {
  return error instanceof Error && error.message === 'Invalid Pine Connect session';
}

async function writeKeycloakCallbackDenied(input: {
  readonly auditWriter: AuditEventWriter;
  readonly logger?: Pick<FastifyRequest['log'], 'warn'>;
  readonly requestId: string;
  readonly environment: PineConfig['environment'];
  readonly targetId?: string;
  readonly reason: string;
  readonly metadata: {
    readonly reason: string;
    readonly mode?: 'login' | 'register';
    readonly stateHash?: string;
  };
}): Promise<void> {
  try {
    await input.auditWriter.write({
      eventType: 'auth.keycloak_callback_denied',
      actorUserId: null,
      targetType: 'keycloak_auth_state',
      targetId: input.targetId ?? null,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'deny',
      reason: input.reason,
      metadata: input.metadata,
    });
  } catch {
    input.logger?.warn(
      {
        auditEventType: 'auth.keycloak_callback_denied',
        auditReason: input.reason,
        targetId: input.targetId ?? null,
      },
      'keycloak callback denied audit write failed',
    );
  }
}

async function writeAuthRouteDenied(input: {
  readonly auditWriter: AuditEventWriter;
  readonly logger?: Pick<FastifyRequest['log'], 'warn'>;
  readonly requestId: string;
  readonly environment: PineConfig['environment'];
  readonly eventType: 'auth.pine_connect_authorize_denied' | 'auth.keycloak_start_denied';
  readonly targetType: 'auth_redirect' | 'keycloak_auth_state';
  readonly reason: 'invalid_authorize_request' | 'invalid_keycloak_start_request';
}): Promise<void> {
  try {
    await input.auditWriter.write({
      eventType: input.eventType,
      actorUserId: null,
      targetType: input.targetType,
      targetId: null,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'deny',
      reason: input.reason,
      metadata: { reason: input.reason },
    });
  } catch {
    input.logger?.warn(
      {
        auditEventType: input.eventType,
        auditReason: input.reason,
        targetId: null,
      },
      'auth route denied audit write failed',
    );
  }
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

function parseAuthorizeQuery(
  config: PineConfig,
  query: unknown,
):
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

  if (values.redirect_uri && !isSafeAuthRedirectUri(values.redirect_uri)) {
    return { valid: false };
  }
  if (values.scope && !isSafeAuthScopeValue(values.scope)) {
    return { valid: false };
  }
  if (values.return_to && !resolveSafeAuthReturnTo(config, values.return_to)) {
    return { valid: false };
  }

  return { valid: true, values };
}

function parseDevContinueBody(config: PineConfig, body: unknown):
  | {
      readonly valid: true;
      readonly returnTo: string | undefined;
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
    return { valid: true, returnTo: undefined, aiClient: undefined };
  }

  const source = body as Record<string, unknown>;
  const clientName = readOptionalString(source.clientName);
  const clientType = readOptionalString(source.clientType);
  const redirectUri = readOptionalString(source.redirectUri);
  const returnToValue = readOptionalString(source.returnTo);
  const requestedScopes = readStringList(source.requestedScopes);

  if (
    clientName === null ||
    clientType === null ||
    redirectUri === null ||
    returnToValue === null ||
    requestedScopes === null
  ) {
    return { valid: false };
  }
  if (redirectUri && !isSafeAuthRedirectUri(redirectUri)) {
    return { valid: false };
  }
  if (requestedScopes.some((scope) => !isSafeAuthScopeValue(scope))) {
    return { valid: false };
  }
  let returnTo: string | undefined;
  if (returnToValue) {
    const resolvedReturnTo = resolveSafeAuthReturnTo(config, returnToValue);
    if (!resolvedReturnTo) {
      return { valid: false };
    }
    returnTo = resolvedReturnTo;
  }
  if (!clientName && !clientType && !redirectUri && !returnTo && requestedScopes.length === 0) {
    return { valid: true, returnTo: undefined, aiClient: undefined };
  }
  if (!clientName || !clientType || !validClientTypes.has(clientType)) {
    return { valid: false };
  }

  return {
    valid: true,
    returnTo,
    aiClient: {
      clientName,
      clientType: clientType as 'chatgpt' | 'claude' | 'local_test' | 'unknown',
      externalClientId: null,
      redirectUri: redirectUri ?? null,
      requestedScopes,
    },
  };
}

function parseKeycloakStartQuery(query: unknown): ParsedKeycloakStartQuery | null {
  if (!query || typeof query !== 'object') {
    return null;
  }

  const source = query as Record<string, unknown>;
  const mode = readOptionalString(source.mode);
  const clientName = readOptionalString(source.client_name);
  const clientType = readOptionalString(source.client_type);
  const redirectUri = readOptionalString(source.redirect_uri);
  const scope = readOptionalString(source.scope);
  const returnTo = readOptionalString(source.return_to);
  const prompt = readOptionalString(source.prompt);
  if (
    (mode !== 'login' && mode !== 'register') ||
    clientName === null ||
    clientType === null ||
    redirectUri === null ||
    scope === null ||
    returnTo === null ||
    prompt === null
  ) {
    return null;
  }
  const promptLogin = prompt === 'login';
  if (prompt !== undefined && (!promptLogin || mode !== 'login')) {
    return null;
  }
  if (clientType && !validClientTypes.has(clientType)) {
    return null;
  }
  if (redirectUri && !isSafeAuthRedirectUri(redirectUri)) {
    return null;
  }
  if (scope && !isSafeAuthScopeValue(scope)) {
    return null;
  }

  return {
    mode,
    clientName,
    clientType,
    redirectUri,
    scope,
    returnTo,
    promptLogin,
  };
}

function parseKeycloakLogoutBody(
  config: PineConfig,
  body: unknown,
):
  | { readonly valid: true; readonly returnTo: string }
  | { readonly valid: false } {
  const defaultReturnTo = new URL('/auth/pine-connect?force_login=true', config.urls.appBaseUrl).toString();
  if (body === undefined || body === null) {
    return { valid: true, returnTo: defaultReturnTo };
  }
  if (typeof body !== 'object') {
    return { valid: false };
  }

  const source = body as Record<string, unknown>;
  const returnTo = readOptionalString(source.returnTo);
  if (returnTo === null) {
    return { valid: false };
  }

  const resolvedReturnTo = resolveSafeAuthReturnTo(config, returnTo ?? defaultReturnTo);
  return resolvedReturnTo ? { valid: true, returnTo: resolvedReturnTo } : { valid: false };
}

function toAiClientFromStart(values: ParsedKeycloakStartQuery): KeycloakAuthStateAiClient | null {
  if (!values.clientName && !values.clientType && !values.redirectUri && !values.scope) {
    return null;
  }
  if (!values.clientName || !values.clientType || !validClientTypes.has(values.clientType)) {
    return null;
  }

  return {
    clientName: values.clientName,
    clientType: values.clientType as KeycloakAuthStateAiClient['clientType'],
    externalClientId: null,
    redirectUri: values.redirectUri ?? null,
    requestedScopes: readStringList(values.scope) ?? [],
  };
}

function toAuthServiceAiClient(aiClient: KeycloakAuthStateAiClient): {
  readonly clientName: string;
  readonly clientType: KeycloakAuthStateAiClient['clientType'];
  readonly externalClientId: string | null;
  readonly redirectUri: string | null;
  readonly requestedScopes: string[];
} {
  return {
    ...aiClient,
    requestedScopes: [...aiClient.requestedScopes],
  };
}

function parseKeycloakCallbackQuery(query: unknown):
  | {
      readonly valid: true;
      readonly code: string;
      readonly state: string;
      readonly issuer?: string;
      readonly sessionState?: string;
    }
  | { readonly valid: false } {
  if (!query || typeof query !== 'object') {
    return { valid: false };
  }

  const source = query as Record<string, unknown>;
  const code = readOptionalString(source.code);
  const state = readOptionalString(source.state);
  const issuer = readOptionalString(source.iss);
  const sessionState = readOptionalString(source.session_state);
  if (!code || !state) {
    return { valid: false };
  }
  if (issuer === null || sessionState === null) {
    return { valid: false };
  }

  return {
    valid: true,
    code,
    state,
    ...(issuer ? { issuer } : {}),
    ...(sessionState ? { sessionState } : {}),
  };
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
