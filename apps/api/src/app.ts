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
  type ApiAuthService,
  type ApiAuthServiceFactory,
  type ApiAuthServiceFactoryResult,
} from './auth/auth-service-factory.js';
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
  readonly authServiceFactory?: ApiAuthServiceFactory | (() => Promise<ApiAuthService> | ApiAuthService);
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
  const serviceBundle = overrides.serviceFactory
    ? await normalizeServiceFactory(overrides.serviceFactory)
    : await normalizeAuthServiceFactory(overrides.authServiceFactory ?? createApiServiceFactory(config));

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

async function normalizeAuthServiceFactory(
  factory: ApiAppOverrides['authServiceFactory'],
): Promise<ApiServiceBundle> {
  if (!factory) {
    throw new Error('Pine Connect auth service factory is required.');
  }

  const result = await factory();
  if (isApiServiceBundle(result)) {
    return result;
  }
  if (isAuthServiceFactoryResult(result)) {
    return {
      ...result,
      registryRepository: createUnsupportedRegistryRepository(),
    };
  }

  return {
    authService: result,
    registryRepository: createUnsupportedRegistryRepository(),
  };
}

function isApiServiceBundle(value: unknown): value is ApiServiceBundle {
  return (
    isAuthServiceFactoryResult(value) &&
    'registryRepository' in value &&
    typeof (value as { readonly registryRepository?: unknown }).registryRepository === 'object'
  );
}

function isAuthServiceFactoryResult(value: unknown): value is ApiAuthServiceFactoryResult {
  return (
    value !== null &&
    typeof value === 'object' &&
    'authService' in value &&
    typeof (value as { readonly authService?: unknown }).authService === 'object'
  );
}

function createUnsupportedRegistryRepository(): ApiServiceBundle['registryRepository'] {
  const fail = () => {
    throw new Error('Registry repository is unavailable for deprecated authServiceFactory overrides.');
  };

  return {
    upsertCategory: fail,
    upsertProvider: fail,
    upsertMcpServer: fail,
    upsertMcpEndpoint: fail,
    upsertMcpTool: fail,
    listProviderServers: fail,
    getMcpServerWithTools: fail,
    listMcpServerCatalog: fail,
  };
}
