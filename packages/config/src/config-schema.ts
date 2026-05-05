import { z } from 'zod';

const environmentSchema = z.enum(['local', 'dev', 'uat', 'prod']);
const nodeEnvironmentSchema = z.enum(['development', 'test', 'production']).default('development');
const authModeSchema = z.enum(['dev', 'keycloak']);
const logLevelSchema = z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);
const httpUrlSchema = z
  .string()
  .url()
  .refine(
    (value) => {
      const protocol = new URL(value).protocol;
      return protocol === 'http:' || protocol === 'https:';
    },
    {
      message: 'URL must use http or https',
    },
  );
const databaseUrlSchema = z
  .string()
  .url()
  .refine(
    (value) => {
      const protocol = new URL(value).protocol;
      return protocol === 'postgres:' || protocol === 'postgresql:';
    },
    {
      message: 'URL must use postgres or postgresql',
    },
  );
const redisUrlSchema = z
  .string()
  .url()
  .refine(
    (value) => {
      const protocol = new URL(value).protocol;
      return protocol === 'redis:' || protocol === 'rediss:';
    },
    {
      message: 'URL must use redis or rediss',
    },
  );

const rawConfigSchema = z
  .object({
    PINE_ENV: environmentSchema,
    NODE_ENV: nodeEnvironmentSchema,
    API_HOST: z.string().min(1),
    API_PORT: z.coerce.number().int().min(1).max(65535),
    APP_BASE_URL: httpUrlSchema,
    MCP_PUBLIC_URL: httpUrlSchema,
    DATABASE_URL: databaseUrlSchema,
    REDIS_URL: redisUrlSchema,
    KEYCLOAK_ISSUER_URL: httpUrlSchema,
    KEYCLOAK_CLIENT_ID: z.string().min(1),
    KEYCLOAK_CLIENT_SECRET: z.string().min(1),
    AUTH_MODE: authModeSchema,
    LOG_LEVEL: logLevelSchema.default('info'),
    LOGGING_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
  })
  .superRefine((value, ctx) => {
    if (value.PINE_ENV !== 'local' && value.AUTH_MODE === 'dev') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AUTH_MODE'],
        message: 'AUTH_MODE=dev is allowed only when PINE_ENV=local',
      });
    }
  });

/**
 * Supported Pine Connect deployment environments.
 */
export type PineEnvironment = z.infer<typeof environmentSchema>;

/**
 * Supported authentication modes for Pine Connect startup configuration.
 */
export type AuthMode = z.infer<typeof authModeSchema>;

/**
 * Parsed and validated Pine Connect runtime configuration.
 */
export interface PineConfig {
  readonly environment: PineEnvironment;
  readonly nodeEnvironment: 'development' | 'test' | 'production';
  readonly api: {
    readonly host: string;
    readonly port: number;
  };
  readonly urls: {
    readonly appBaseUrl: string;
    readonly mcpPublicUrl: string;
  };
  readonly database: {
    readonly url: string;
  };
  readonly redis: {
    readonly url: string;
  };
  readonly keycloak: {
    readonly issuerUrl: string;
    readonly clientId: string;
    readonly clientSecret: string;
  };
  readonly auth: {
    readonly mode: AuthMode;
  };
  readonly logging: {
    readonly level: z.infer<typeof logLevelSchema>;
    readonly enabled: boolean;
  };
}

/**
 * Parses and validates Pine Connect runtime configuration from environment variables.
 */
export function loadConfigFromEnv(env: NodeJS.ProcessEnv | Record<string, string>): PineConfig {
  const parsed = rawConfigSchema.parse(env);

  return {
    environment: parsed.PINE_ENV,
    nodeEnvironment: parsed.NODE_ENV,
    api: {
      host: parsed.API_HOST,
      port: parsed.API_PORT,
    },
    urls: {
      appBaseUrl: parsed.APP_BASE_URL,
      mcpPublicUrl: parsed.MCP_PUBLIC_URL,
    },
    database: {
      url: parsed.DATABASE_URL,
    },
    redis: {
      url: parsed.REDIS_URL,
    },
    keycloak: {
      issuerUrl: parsed.KEYCLOAK_ISSUER_URL,
      clientId: parsed.KEYCLOAK_CLIENT_ID,
      clientSecret: parsed.KEYCLOAK_CLIENT_SECRET,
    },
    auth: {
      mode: parsed.AUTH_MODE,
    },
    logging: {
      level: parsed.LOG_LEVEL,
      enabled: parsed.LOGGING_ENABLED,
    },
  };
}
