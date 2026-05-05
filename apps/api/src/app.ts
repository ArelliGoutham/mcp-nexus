import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import type { PineConfig } from '@pine-connect/config';
import Fastify from 'fastify';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';

import { registerHealthRoute } from './routes/health-route.js';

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

function buildLoggerOptions(config: PineConfig): LoggerOptions {
  if (!config.logging.enabled) {
    return false;
  }

  return {
    level: config.logging.level,
    redact: REDACTED_LOG_PATHS,
  };
}

/**
 * Builds the Fastify API app with security plugins, request IDs, logging, and routes registered.
 */
export async function buildApiApp(config: PineConfig): Promise<FastifyInstance> {
  const app = Fastify<Server>({
    logger: buildLoggerOptions(config),
    genReqId: (request) => {
      const requestId = request.headers['x-request-id'];
      return typeof requestId === 'string' ? requestId : randomUUID();
    },
  });

  await app.register(helmet);
  await app.register(cors, {
    origin: config.urls.appBaseUrl,
  });
  await registerHealthRoute(app, config);

  return app;
}
