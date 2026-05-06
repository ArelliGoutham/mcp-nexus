import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import formbody from '@fastify/formbody';
import helmet from '@fastify/helmet';
import type { PineConfig } from '@pine-connect/config';
import Fastify from 'fastify';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';

import {
  createKeycloakAuthAdapter,
  type KeycloakAuthAdapter,
} from './auth/keycloak-auth-adapter.js';
import { registerAuthRoute } from './routes/auth-route.js';
import { registerHealthRoute } from './routes/health-route.js';
import {
  createApiServiceFactory,
  type ApiServiceBundle,
  type ApiServiceFactory,
} from './runtime/api-service-factory.js';

const REDACTED_LOG_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'authorization',
  'Authorization',
  'database.url',
  'redis.url',
  'keycloak.clientSecret',
  'config.database.url',
  'config.redis.url',
  'config.keycloak.clientSecret',
  '*.authorization',
  '*.Authorization',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.secret',
  '*.clientSecret',
  '*.password',
  '*.apiKey',
  '*.*.token',
  '*.*.accessToken',
  '*.*.refreshToken',
  '*.*.secret',
  '*.*.clientSecret',
  '*.*.password',
  '*.*.apiKey',
];

type LoggerOptions = Exclude<FastifyServerOptions['logger'], undefined>;

const MAX_REQUEST_ID_LENGTH = 128;
const PRINTABLE_ASCII_PATTERN = /^[\x20-\x7E]+$/;

/**
 * Optional service overrides used by tests to avoid live PostgreSQL or Keycloak dependencies.
 */
export interface ApiAppOverrides {
  /** Factory for test or production API service dependencies. */
  readonly serviceFactory?: ApiServiceFactory;
  /** Deprecated compatibility override for auth-only tests. */
  readonly authServiceFactory?: ApiServiceFactory;
  /** Keycloak adapter used by auth routes. */
  readonly keycloakAuthAdapter?: KeycloakAuthAdapter;
}

function buildLoggerOptions(config: PineConfig): LoggerOptions {
  if (!config.logging.enabled) {
    return false;
  }

  return {
    level: config.logging.level,
    redact: REDACTED_LOG_PATHS,
  };
}

function resolveRequestId(requestId: string | string[] | undefined): string {
  if (
    typeof requestId === 'string' &&
    requestId.trim().length > 0 &&
    requestId.length <= MAX_REQUEST_ID_LENGTH &&
    PRINTABLE_ASCII_PATTERN.test(requestId)
  ) {
    return requestId;
  }

  return randomUUID();
}

/**
 * Builds the Fastify API app with security plugins, request IDs, logging, and routes registered.
 */
export async function buildApiApp(
  config: PineConfig,
  overrides: ApiAppOverrides = {},
): Promise<FastifyInstance> {
  const app = Fastify<Server>({
    logger: buildLoggerOptions(config),
    genReqId: (request) => {
      return resolveRequestId(request.headers['x-request-id']);
    },
  });
  const serviceBundle = await normalizeServiceFactory(
    overrides.serviceFactory ?? overrides.authServiceFactory ?? createApiServiceFactory(config),
  );

  await app.register(helmet);
  await app.register(cors, {
    origin: config.urls.appBaseUrl,
  });
  await app.register(cookie, {
    secret: config.session.secret,
  });
  await app.register(formbody);
  await registerHealthRoute(app, config);
  await registerAuthRoute(app, config, {
    authService: serviceBundle.authService,
    keycloakAuthAdapter: overrides.keycloakAuthAdapter ?? createKeycloakAuthAdapter(config),
  });

  if (serviceBundle.close) {
    app.addHook('onClose', async () => {
      await serviceBundle.close?.();
    });
  }

  return app;
}

async function normalizeServiceFactory(factory: ApiServiceFactory): Promise<ApiServiceBundle> {
  return factory();
}
