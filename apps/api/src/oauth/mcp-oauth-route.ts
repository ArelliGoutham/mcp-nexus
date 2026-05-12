import {
  type AuthorizationRequest,
  authorizationRequestSchema,
  clientRegistrationRequestSchema,
  mcpOAuthSupportedScopes,
  pineRoleSchema,
  tokenRequestSchema,
} from '@pine-connect/auth';
import type { AuditEventType } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  CurrentUserResolutionError,
  resolveCurrentUser,
  type CurrentUserDetails,
} from '../auth/current-user.js';
import {
  authorizationQueryJsonSchema,
  clientRegistrationRequestJsonSchema,
  clientRegistrationResponseJsonSchema,
  errorResponseSchema,
  genericObjectResponseSchema,
  redirectResponseSchema,
  tokenRequestJsonSchema,
  tokenResponseJsonSchema,
} from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

const supportedScopes = mcpOAuthSupportedScopes;

type McpOAuthRouteServices = Pick<
  ApiServiceBundle,
  'auditWriter' | 'authService' | 'mcpOAuthService'
>;

type OAuthAuditEventType = Extract<AuditEventType, `oauth.${string}`>;

type OAuthUserResolution =
  | { readonly authenticated: true; readonly user: CurrentUserDetails }
  | { readonly authenticated: false; readonly statusCode: 503 }
  | { readonly authenticated: false; readonly loginRedirectTo: string };

const protectedResourceMetadataPaths = [
  '/.well-known/oauth-protected-resource',
  '/.well-known/oauth-protected-resource/mcp',
  '/mcp/.well-known/oauth-protected-resource',
] as const;

const authorizationServerMetadataPaths = [
  '/.well-known/oauth-authorization-server',
  '/.well-known/oauth-authorization-server/mcp',
  '/mcp/.well-known/oauth-authorization-server',
] as const;

/**
 * Registers Pine Connect OAuth metadata, dynamic registration, authorize, and token routes.
 */
export function registerMcpOAuthRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: McpOAuthRouteServices,
): Promise<void> {
  registerOAuthMetadataRoutes({
    app,
    paths: protectedResourceMetadataPaths,
    canonicalSummary: 'Read MCP OAuth protected resource metadata',
    aliasSummary: 'Read MCP OAuth protected resource metadata alias',
    handler: () => buildProtectedResourceMetadata(config),
  });

  registerOAuthMetadataRoutes({
    app,
    paths: authorizationServerMetadataPaths,
    canonicalSummary: 'Read MCP OAuth authorization server metadata',
    aliasSummary: 'Read MCP OAuth authorization server metadata alias',
    handler: () => buildAuthorizationServerMetadata(config),
  });

  app.get(
    '/oauth/jwks',
    {
      config: {
        swaggerTransform: openApiResponses({
          200: genericObjectResponseSchema,
        }),
      },
      schema: {
        tags: ['OAuth'],
        summary: 'Read Pine Connect OAuth JWKS',
      },
    },
    () => ({ keys: [] }),
  );

  app.post('/oauth/register', {
    attachValidation: true,
    schema: {
      tags: ['OAuth'],
      summary: 'Register a public MCP OAuth client',
      body: clientRegistrationRequestJsonSchema,
      response: {
        201: clientRegistrationResponseJsonSchema,
        400: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const parsed = clientRegistrationRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      await writeOAuthAuditEvent({
        services,
        requestId: request.id,
        environment: config.environment,
        actorUserId: null,
        eventType: 'oauth.client_registration_denied',
        targetType: 'mcp_oauth_client',
        targetId: null,
        decision: 'deny',
        reason: 'invalid_client_registration_request',
      });
      return reply.code(400).send({
        error: 'invalid_client_metadata',
        message: 'MCP OAuth client registration contains invalid parameters.',
      });
    }

    let client: Awaited<ReturnType<ApiServiceBundle['mcpOAuthService']['registerClient']>>;
    try {
      client = await services.mcpOAuthService.registerClient(parsed.data);
    } catch {
      await writeOAuthAuditEvent({
        services,
        requestId: request.id,
        environment: config.environment,
        actorUserId: null,
        eventType: 'oauth.client_registration_denied',
        targetType: 'mcp_oauth_client',
        targetId: null,
        decision: 'deny',
        reason: 'client_registration_failed',
      });
      return reply.code(400).send({
        error: 'invalid_client_metadata',
        message: 'MCP OAuth client registration could not be completed.',
      });
    }

    await writeOAuthAuditEvent({
      services,
      requestId: request.id,
      environment: config.environment,
      actorUserId: null,
      eventType: 'oauth.client_registered',
      targetType: 'mcp_oauth_client',
      targetId: client.clientId,
      decision: 'allow',
      reason: 'dynamic_client_registered',
      metadata: {
        clientName: client.clientName,
        redirectUriCount: client.redirectUris.length,
        scopes: client.scope,
      },
    });

    return reply.code(201).send({
      client_id: client.clientId,
      client_name: client.clientName,
      redirect_uris: client.redirectUris,
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: client.scope.join(' '),
      client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000),
    });
  });

  app.get('/oauth/authorize', {
    attachValidation: true,
    config: {
      swaggerTransform: openApiResponses({
        302: redirectResponseSchema,
        400: errorResponseSchema,
        503: errorResponseSchema,
      }),
    },
    schema: {
      tags: ['OAuth'],
      summary: 'Authorize MCP client access to Pine Connect',
      querystring: authorizationQueryJsonSchema,
      response: {
        400: errorResponseSchema,
        503: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const parsed = authorizationRequestSchema.safeParse(request.query);
    if (!parsed.success) {
      await writeOAuthAuditEvent({
        services,
        requestId: request.id,
        environment: config.environment,
        actorUserId: null,
        eventType: 'oauth.authorization_denied',
        targetType: 'mcp_oauth_authorization',
        targetId: null,
        decision: 'deny',
        reason: 'invalid_authorization_request',
      });
      return reply.code(400).send({
        error: 'invalid_request',
        message: 'MCP OAuth authorization request contains invalid parameters.',
      });
    }

    const user = await resolveAuthorizeUser(request, config, services, parsed.data);
    if (!user.authenticated) {
      if ('loginRedirectTo' in user) {
        await writeOAuthAuditEvent({
          services,
          requestId: request.id,
          environment: config.environment,
          actorUserId: null,
          eventType: 'oauth.authorization_denied',
          targetType: 'mcp_oauth_authorization',
          targetId: parsed.data.client_id,
          decision: 'deny',
          reason: 'authentication_required',
        });
        return reply.redirect(user.loginRedirectTo);
      }

      await writeOAuthAuditEvent({
        services,
        requestId: request.id,
        environment: config.environment,
        actorUserId: null,
        eventType: 'oauth.authorization_denied',
        targetType: 'mcp_oauth_authorization',
        targetId: parsed.data.client_id,
        decision: 'deny',
        reason: 'authentication_unavailable',
      });
      return reply.code(503).send({
        error: 'temporarily_unavailable',
        message: 'Sign in to Pine Connect before authorizing MCP access.',
      });
    }

    let result: Awaited<ReturnType<ApiServiceBundle['mcpOAuthService']['createAuthorizationCode']>>;
    try {
      result = await services.mcpOAuthService.createAuthorizationCode({
        request: parsed.data,
        userId: user.user.id,
        roles: parsePineRoles(user.user.roles),
      });
    } catch {
      await writeOAuthAuditEvent({
        services,
        requestId: request.id,
        environment: config.environment,
        actorUserId: user.user.id,
        eventType: 'oauth.authorization_denied',
        targetType: 'mcp_oauth_authorization',
        targetId: parsed.data.client_id,
        decision: 'deny',
        reason: 'authorization_request_denied',
      });
      return reply.code(400).send({
        error: 'invalid_request',
        message: 'MCP OAuth authorization request could not be completed.',
      });
    }

    await writeOAuthAuditEvent({
      services,
      requestId: request.id,
      environment: config.environment,
      actorUserId: user.user.id,
      eventType: 'oauth.authorization_code_issued',
      targetType: 'mcp_oauth_authorization',
      targetId: parsed.data.client_id,
      decision: 'allow',
      reason: 'authorization_code_issued',
      metadata: {
        resource: parsed.data.resource,
        scopes: parseScope(parsed.data.scope),
      },
    });

    return reply.redirect(result.redirectTo);
  });

  app.post('/oauth/token', {
    attachValidation: true,
    schema: {
      tags: ['OAuth'],
      summary: 'Exchange MCP OAuth authorization code for access token',
      body: tokenRequestJsonSchema,
      response: {
        200: tokenResponseJsonSchema,
        400: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const parsed = tokenRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      await writeOAuthAuditEvent({
        services,
        requestId: request.id,
        environment: config.environment,
        actorUserId: null,
        eventType: 'oauth.token_denied',
        targetType: 'mcp_oauth_token_exchange',
        targetId: null,
        decision: 'deny',
        reason: 'invalid_token_request',
      });
      return reply.code(400).send({
        error: 'invalid_request',
        message: 'MCP OAuth token request contains invalid parameters.',
      });
    }

    let result: Awaited<ReturnType<ApiServiceBundle['mcpOAuthService']['exchangeAuthorizationCode']>>;
    try {
      result = await services.mcpOAuthService.exchangeAuthorizationCode(parsed.data);
    } catch {
      await writeOAuthAuditEvent({
        services,
        requestId: request.id,
        environment: config.environment,
        actorUserId: null,
        eventType: 'oauth.token_denied',
        targetType: 'mcp_oauth_token_exchange',
        targetId: parsed.data.client_id,
        decision: 'deny',
        reason: 'authorization_code_exchange_failed',
      });
      return reply.code(400).send({
        error: 'invalid_grant',
        message: 'MCP OAuth token request could not be completed.',
      });
    }

    await writeOAuthAuditEvent({
      services,
      requestId: request.id,
      environment: config.environment,
      actorUserId: null,
      eventType: 'oauth.token_issued',
      targetType: 'mcp_oauth_token_exchange',
      targetId: parsed.data.client_id,
      decision: 'allow',
      reason: 'access_granted',
      metadata: {
        resource: parsed.data.resource,
        scopes: result.scope.split(/\s+/u).filter(Boolean),
        expiresInSeconds: result.expiresIn,
      },
    });

    return reply.send({
      access_token: result.accessToken,
      token_type: result.tokenType,
      expires_in: result.expiresIn,
      scope: result.scope,
    });
  });

  return Promise.resolve();
}

function registerOAuthMetadataRoutes(input: {
  readonly app: FastifyInstance;
  readonly paths: readonly [string, ...string[]];
  readonly canonicalSummary: string;
  readonly aliasSummary: string;
  readonly handler: () => Record<string, unknown>;
}): void {
  const [canonicalPath, ...aliasPaths] = input.paths;
  input.app.get(canonicalPath, createMetadataRouteOptions(input.canonicalSummary), input.handler);

  for (const path of aliasPaths) {
    input.app.get(path, createMetadataRouteOptions(input.aliasSummary, true), input.handler);
  }
}

function createMetadataRouteOptions(summary: string, hide = false) {
  return {
    config: {
      swaggerTransform: openApiResponses({
        200: genericObjectResponseSchema,
      }),
    },
    schema: {
      hide,
      tags: ['OAuth'],
      summary,
    },
  };
}

function buildProtectedResourceMetadata(config: PineConfig): Record<string, unknown> {
  return {
    resource: config.urls.mcpPublicUrl,
    authorization_servers: [config.urls.apiPublicUrl],
    bearer_methods_supported: ['header'],
    scopes_supported: supportedScopes,
  };
}

function buildAuthorizationServerMetadata(config: PineConfig): Record<string, unknown> {
  return {
    issuer: config.urls.apiPublicUrl,
    authorization_endpoint: buildApiUrl(config, '/oauth/authorize'),
    token_endpoint: buildApiUrl(config, '/oauth/token'),
    registration_endpoint: buildApiUrl(config, '/oauth/register'),
    jwks_uri: buildApiUrl(config, '/oauth/jwks'),
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code'],
    token_endpoint_auth_methods_supported: ['none'],
    code_challenge_methods_supported: ['S256'],
    scopes_supported: supportedScopes,
  };
}

async function resolveAuthorizeUser(
  request: FastifyRequest,
  config: PineConfig,
  services: Pick<ApiServiceBundle, 'authService'>,
  authorizationRequest: AuthorizationRequest,
): Promise<OAuthUserResolution> {
  try {
    const currentUser = await resolveCurrentUser({
      config,
      authService: services.authService,
      requestId: request.id,
      sessionCookieValue: request.cookies[config.session.cookieName],
    });
    if (currentUser.authenticated) {
      return currentUser;
    }
  } catch (error) {
    if (error instanceof CurrentUserResolutionError) {
      return { authenticated: false, statusCode: 503 };
    }
    throw error;
  }

  if (config.environment !== 'local' || config.auth.mode !== 'dev') {
    return {
      authenticated: false,
      loginRedirectTo: buildAuthorizeLoginRedirect(config, authorizationRequest),
    };
  }

  try {
    const localResult = await services.authService.continueAsLocalUser({
      requestId: request.id,
      environment: config.environment,
      aiClient: {
        clientName: authorizationRequest.client_id,
        clientType: 'unknown',
        externalClientId: null,
        redirectUri: authorizationRequest.redirect_uri,
        requestedScopes: [...parseScope(authorizationRequest.scope)],
      },
    });
    return {
      authenticated: true,
      user: {
        id: localResult.user.id,
        email: localResult.user.email,
        displayName: localResult.user.displayName,
        roles: localResult.user.roles,
      },
    };
  } catch {
    return { authenticated: false, statusCode: 503 };
  }
}

function parsePineRoles(roles: readonly string[]) {
  return roles.map((role) => pineRoleSchema.parse(role));
}

function parseScope(scope: string): readonly string[] {
  return scope.split(/\s+/u).map((value) => value.trim()).filter(Boolean);
}

function buildApiUrl(config: PineConfig, path: string): string {
  return new URL(path, config.urls.apiPublicUrl).toString();
}

function buildAuthorizeLoginRedirect(
  config: PineConfig,
  authorizationRequest: AuthorizationRequest,
): string {
  const returnTo = new URL('/oauth/authorize', config.urls.apiPublicUrl);
  returnTo.searchParams.set('response_type', authorizationRequest.response_type);
  returnTo.searchParams.set('client_id', authorizationRequest.client_id);
  returnTo.searchParams.set('redirect_uri', authorizationRequest.redirect_uri);
  returnTo.searchParams.set('code_challenge', authorizationRequest.code_challenge);
  returnTo.searchParams.set(
    'code_challenge_method',
    authorizationRequest.code_challenge_method,
  );
  returnTo.searchParams.set('resource', authorizationRequest.resource);
  returnTo.searchParams.set('scope', authorizationRequest.scope);
  if (authorizationRequest.state) {
    returnTo.searchParams.set('state', authorizationRequest.state);
  }

  const login = new URL('/auth/pine-connect/authorize', config.urls.apiPublicUrl);
  login.searchParams.set('client_name', authorizationRequest.client_id);
  login.searchParams.set('client_type', 'unknown');
  login.searchParams.set('redirect_uri', authorizationRequest.redirect_uri);
  login.searchParams.set('scope', authorizationRequest.scope);
  login.searchParams.set('return_to', `${returnTo.pathname}${returnTo.search}`);
  return login.toString();
}

async function writeOAuthAuditEvent(input: {
  readonly services: Pick<ApiServiceBundle, 'auditWriter'>;
  readonly requestId: string;
  readonly environment: PineConfig['environment'];
  readonly actorUserId: string | null;
  readonly eventType: OAuthAuditEventType;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly decision: 'allow' | 'deny' | 'error';
  readonly reason: string;
  readonly metadata?: Record<string, string | number | boolean | null | readonly string[]>;
}): Promise<void> {
  await input.services.auditWriter.write({
    eventType: input.eventType,
    actorUserId: input.actorUserId,
    targetType: input.targetType,
    targetId: input.targetId,
    requestId: input.requestId,
    environment: input.environment,
    decision: input.decision,
    reason: input.reason,
    metadata: input.metadata ?? {},
  });
}
