import type { PineConfig } from '@pine-connect/config';
import type { FastifyInstance } from 'fastify';
import { healthResponseSchema, readinessResponseSchema } from '../openapi/http-schemas.js';
import {
  buildReadinessResponse,
  type ReadinessProbe,
  type ReadinessResponse,
} from '../readiness/readiness-service.js';

interface HealthResponse {
  readonly status: 'ok';
  readonly service: 'pine-connect-api';
  readonly environment: PineConfig['environment'];
}

interface HealthRouteOptions {
  readonly probes?: readonly ReadinessProbe[];
}

/**
 * Registers operational health routes that expose no sensitive configuration values.
 */
export function registerHealthRoute(
  app: FastifyInstance,
  config: PineConfig,
  options: HealthRouteOptions = {},
): Promise<void> {
  app.get<{ Reply: HealthResponse }>(
    '/health',
    {
      schema: {
        tags: ['Health'],
        summary: 'Read API health',
        response: {
          200: healthResponseSchema,
        },
      },
    },
    () => ({
      status: 'ok',
      service: 'pine-connect-api',
      environment: config.environment,
    }),
  );
  app.get<{ Reply: ReadinessResponse }>(
    '/ready',
    {
      schema: {
        tags: ['Health'],
        summary: 'Read API readiness',
        response: {
          200: readinessResponseSchema,
          503: readinessResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      const readinessOptions = options.probes === undefined ? {} : { probes: options.probes };
      const readiness = await buildReadinessResponse(config, readinessOptions);
      if (readiness.status === 'blocked') {
        reply.code(503);
      }
      return readiness;
    },
  );

  return Promise.resolve();
}
