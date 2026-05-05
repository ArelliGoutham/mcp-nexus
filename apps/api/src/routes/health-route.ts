import type { PineConfig } from '@pine-connect/config';
import type { FastifyInstance } from 'fastify';

interface HealthResponse {
  readonly status: 'ok';
  readonly service: 'pine-connect-api';
  readonly environment: PineConfig['environment'];
}

/**
 * Registers operational health routes that expose no sensitive configuration values.
 */
export function registerHealthRoute(app: FastifyInstance, config: PineConfig): Promise<void> {
  app.get<{ Reply: HealthResponse }>('/health', () => ({
    status: 'ok',
    service: 'pine-connect-api',
    environment: config.environment,
  }));

  return Promise.resolve();
}
