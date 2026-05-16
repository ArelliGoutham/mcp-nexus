import { isAbsolute } from 'node:path';

import { z } from 'zod';

const environmentSchema = z.enum(['local', 'dev', 'uat', 'prod']);
const nodeEnvironmentSchema = z.enum(['development', 'test', 'production']).default('development');
const authModeSchema = z.enum(['dev', 'keycloak']);
const logLevelSchema = z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);
const tokenEncryptionModeSchema = z.enum(['local', 'kms']);
const tokenEncryptionKmsProviderSchema = z.enum(['local-fake', 'aws', 'gcp', 'azure']);
const runtimeSafetyPolicySourceSchema = z.enum(['database', 'none']);
const runtimeSafetyCounterAdapterSchema = z.enum(['memory', 'redis']);
const highRiskConfirmationStoreSchema = z.enum(['memory', 'redis']);
const mcpEndpointValidationQueueAdapterSchema = z.enum(['memory', 'bullmq']);
const providerAnalyticsDefaultBucketSchema = z.enum(['hour', 'day']);
const highRiskConfirmationRiskLevelSchema = z.enum([
  'low',
  'medium',
  'high',
  'restricted',
  'unknown',
]);
const evidenceSinkSchema = z.enum(['memory', 'file', 'disabled']);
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
const booleanStringSchema = z.enum(['true', 'false']).transform((value) => value === 'true');
const ttlSecondsSchema = z.coerce
  .number()
  .int()
  .min(60)
  .max(60 * 60 * 24 * 30);
const providerCallTimeoutMsSchema = z.coerce.number().int().min(100).max(30000);
const providerCallMaxRetriesSchema = z.coerce.number().int().min(0).max(3);
const providerAnalyticsRetentionDaysSchema = z.coerce
  .number()
  .int()
  .min(1, { message: 'PROVIDER_ANALYTICS_RETENTION_DAYS must be at least 1' })
  .max(366, { message: 'PROVIDER_ANALYTICS_RETENTION_DAYS must be at most 366' });
const providerAnalyticsMaxBucketsSchema = z.coerce
  .number()
  .int()
  .min(1, { message: 'PROVIDER_ANALYTICS_MAX_BUCKETS must be at least 1' })
  .max(744, { message: 'PROVIDER_ANALYTICS_MAX_BUCKETS must be at most 744' });
const providerAnalyticsSmallCountThresholdSchema = z.coerce
  .number()
  .int()
  .min(0, { message: 'PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD must be at least 0' })
  .max(20, { message: 'PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD must be at most 20' });
const mcpEndpointValidationWorkerConcurrencySchema = z.coerce
  .number()
  .int()
  .min(1, { message: 'MCP_ENDPOINT_VALIDATION_WORKER_CONCURRENCY must be at least 1' })
  .max(64, { message: 'MCP_ENDPOINT_VALIDATION_WORKER_CONCURRENCY must be at most 64' });
const mcpEndpointValidationTimeoutMsSchema = z.coerce
  .number()
  .int()
  .min(100, { message: 'MCP_ENDPOINT_VALIDATION_TIMEOUT_MS must be at least 100' })
  .max(60000, { message: 'MCP_ENDPOINT_VALIDATION_TIMEOUT_MS must be at most 60000' });
const mcpEndpointValidationMaxRetriesSchema = z.coerce
  .number()
  .int()
  .min(0, { message: 'MCP_ENDPOINT_VALIDATION_MAX_RETRIES must be at least 0' })
  .max(5, { message: 'MCP_ENDPOINT_VALIDATION_MAX_RETRIES must be at most 5' });
const mcpEndpointValidationStaleAfterSecondsSchema = z.coerce
  .number()
  .int()
  .min(60, { message: 'MCP_ENDPOINT_VALIDATION_STALE_AFTER_SECONDS must be at least 60' })
  .max(60 * 60 * 24 * 30, {
    message: 'MCP_ENDPOINT_VALIDATION_STALE_AFTER_SECONDS must be at most 2592000',
  });
const mcpToolPreviewMaxToolsPerRunSchema = z.coerce
  .number()
  .int()
  .min(1, { message: 'MCP_TOOL_PREVIEW_MAX_TOOLS_PER_RUN must be at least 1' })
  .max(500, { message: 'MCP_TOOL_PREVIEW_MAX_TOOLS_PER_RUN must be at most 500' });
const mcpToolPreviewMaxDescriptionCharsSchema = z.coerce
  .number()
  .int()
  .min(80, { message: 'MCP_TOOL_PREVIEW_MAX_DESCRIPTION_CHARS must be at least 80' })
  .max(8000, { message: 'MCP_TOOL_PREVIEW_MAX_DESCRIPTION_CHARS must be at most 8000' });
const mcpToolPreviewMaxSchemaBytesSchema = z.coerce
  .number()
  .int()
  .min(256, { message: 'MCP_TOOL_PREVIEW_MAX_SCHEMA_BYTES must be at least 256' })
  .max(262144, { message: 'MCP_TOOL_PREVIEW_MAX_SCHEMA_BYTES must be at most 262144' });
const mcpToolPreviewMaxDeveloperNotesCharsSchema = z.coerce
  .number()
  .int()
  .min(80, { message: 'MCP_TOOL_PREVIEW_MAX_DEVELOPER_NOTES_CHARS must be at least 80' })
  .max(8000, { message: 'MCP_TOOL_PREVIEW_MAX_DEVELOPER_NOTES_CHARS must be at most 8000' });
const highRiskConfirmationTtlSecondsSchema = z.coerce.number().int().min(60).max(900);
const highRiskConfirmationRequiredRiskLevelsSchema = z
  .string()
  .default('high,restricted')
  .transform((value, ctx) => {
    const parsed = value
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);

    if (parsed.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one risk level is required',
      });
      return z.NEVER;
    }

    return parsed.map((entry) => highRiskConfirmationRiskLevelSchema.parse(entry));
  });
const providerOAuthConfigRefPattern =
  /^(provider-auth-config|mcp-auth-config):[a-z0-9]+([_-][a-z0-9]+)*$/u;
const sensitiveProviderOAuthQueryKeyPattern =
  /(^|[_-])(access[_-]?token|auth[_-]?code|client[_-]?secret|code|password|refresh[_-]?token|secret|token)([_-]|$)/iu;

const providerOAuthRuntimeConfigSchema = z.object({
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
  authorizationUrl: z.string().url(),
  tokenUrl: z.string().url(),
  revocationUrl: z.string().url().optional(),
  scopes: z.array(z.string().trim().min(1)).default([]),
});

const rawConfigSchema = z
  .object({
    PINE_ENV: environmentSchema,
    NODE_ENV: nodeEnvironmentSchema,
    API_HOST: z.string().min(1),
    API_PORT: z.coerce.number().int().min(1).max(65535),
    API_PUBLIC_URL: httpUrlSchema,
    APP_BASE_URL: httpUrlSchema,
    MCP_PUBLIC_URL: httpUrlSchema,
    DATABASE_URL: databaseUrlSchema,
    REDIS_URL: redisUrlSchema,
    KEYCLOAK_ISSUER_URL: httpUrlSchema,
    KEYCLOAK_CLIENT_ID: z.string().min(1),
    KEYCLOAK_CLIENT_SECRET: z.string().min(1),
    AUTH_MODE: authModeSchema,
    SESSION_COOKIE_NAME: z.string().min(1).default('pine_connect_session'),
    SESSION_SECRET: z.string().min(32),
    SESSION_TTL_SECONDS: ttlSecondsSchema.default(3600),
    SESSION_COOKIE_SECURE: booleanStringSchema.default('false'),
    AUTH_STATE_TTL_SECONDS: ttlSecondsSchema.default(600),
    DEEP_LINK_TTL_SECONDS: ttlSecondsSchema.default(600),
    MCP_OAUTH_AUTH_CODE_TTL_SECONDS: ttlSecondsSchema.default(300),
    MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS: ttlSecondsSchema.default(3600),
    TOKEN_ENCRYPTION_MODE: tokenEncryptionModeSchema,
    TOKEN_ENCRYPTION_LOCAL_SECRET: z.string().optional(),
    TOKEN_ENCRYPTION_KMS_PROVIDER: tokenEncryptionKmsProviderSchema.optional(),
    TOKEN_ENCRYPTION_KMS_KEY_ID: z.string().trim().min(1).optional(),
    TOKEN_ENCRYPTION_KEY_VERSION: z.string().min(1),
    LOG_LEVEL: logLevelSchema.default('info'),
    LOGGING_ENABLED: booleanStringSchema.default('true'),
    AUDIT_ENABLED: booleanStringSchema.default('true'),
    IMMUTABLE_AUDIT_SINK: evidenceSinkSchema.default('memory'),
    IMMUTABLE_AUDIT_FAIL_CLOSED: booleanStringSchema.default('false'),
    IMMUTABLE_AUDIT_FILE_PATH: z.string().trim().min(1).optional(),
    ALERT_SINK: evidenceSinkSchema.default('memory'),
    ALERT_FILE_PATH: z.string().trim().min(1).optional(),
    ALLOW_NO_AUTH_MCP: booleanStringSchema.default('false'),
    RUNTIME_SAFETY_POLICY_SOURCE: runtimeSafetyPolicySourceSchema.optional(),
    RUNTIME_SAFETY_COUNTER_ADAPTER: runtimeSafetyCounterAdapterSchema.optional(),
    HIGH_RISK_CONFIRMATION_ENABLED: booleanStringSchema.default('true'),
    HIGH_RISK_CONFIRMATION_STORE: highRiskConfirmationStoreSchema.optional(),
    HIGH_RISK_CONFIRMATION_TTL_SECONDS: highRiskConfirmationTtlSecondsSchema.default(300),
    HIGH_RISK_CONFIRMATION_BASE_URL: httpUrlSchema.optional(),
    HIGH_RISK_CONFIRMATION_REQUIRED_RISK_LEVELS:
      highRiskConfirmationRequiredRiskLevelsSchema.default('high,restricted'),
    PROVIDER_CALL_TIMEOUT_MS: providerCallTimeoutMsSchema.default(5000),
    PROVIDER_CALL_MAX_RETRIES: providerCallMaxRetriesSchema.default(1),
    PROVIDER_ANALYTICS_RETENTION_DAYS: providerAnalyticsRetentionDaysSchema.default(30),
    PROVIDER_ANALYTICS_DEFAULT_BUCKET: providerAnalyticsDefaultBucketSchema.default('day'),
    PROVIDER_ANALYTICS_MAX_BUCKETS: providerAnalyticsMaxBucketsSchema.default(90),
    PROVIDER_ANALYTICS_EXPORT_ENABLED: booleanStringSchema.default('true'),
    PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD:
      providerAnalyticsSmallCountThresholdSchema.default(3),
    MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER:
      mcpEndpointValidationQueueAdapterSchema.optional(),
    MCP_ENDPOINT_VALIDATION_QUEUE_NAME: z
      .string()
      .trim()
      .min(1)
      .max(160)
      .default('pine-connect:mcp-endpoint-validation'),
    MCP_ENDPOINT_VALIDATION_WORKER_CONCURRENCY:
      mcpEndpointValidationWorkerConcurrencySchema.default(1),
    MCP_ENDPOINT_VALIDATION_TIMEOUT_MS:
      mcpEndpointValidationTimeoutMsSchema.default(5000),
    MCP_ENDPOINT_VALIDATION_MAX_RETRIES:
      mcpEndpointValidationMaxRetriesSchema.default(1),
    MCP_ENDPOINT_VALIDATION_STALE_AFTER_SECONDS:
      mcpEndpointValidationStaleAfterSecondsSchema.default(86400),
    MCP_TOOL_PREVIEW_MAX_TOOLS_PER_RUN: mcpToolPreviewMaxToolsPerRunSchema.default(100),
    MCP_TOOL_PREVIEW_MAX_DESCRIPTION_CHARS:
      mcpToolPreviewMaxDescriptionCharsSchema.default(2000),
    MCP_TOOL_PREVIEW_MAX_SCHEMA_BYTES: mcpToolPreviewMaxSchemaBytesSchema.default(32768),
    MCP_TOOL_PREVIEW_MAX_DEVELOPER_NOTES_CHARS:
      mcpToolPreviewMaxDeveloperNotesCharsSchema.default(2000),
    MCP_TOOL_PREVIEW_ALLOW_LOWER_ENVIRONMENT_WITHOUT_VALIDATION:
      booleanStringSchema.optional(),
    PROVIDER_OAUTH_CONFIGS_JSON: z.string().default('{}'),
  })
  .superRefine((value, ctx) => {
    if (value.PINE_ENV !== 'local' && value.AUTH_MODE === 'dev') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AUTH_MODE'],
        message: 'AUTH_MODE=dev is allowed only when PINE_ENV=local',
      });
    }

    if (
      value.TOKEN_ENCRYPTION_MODE === 'local' &&
      value.PINE_ENV !== 'local' &&
      value.PINE_ENV !== 'dev'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TOKEN_ENCRYPTION_MODE'],
        message: 'TOKEN_ENCRYPTION_MODE=local is allowed only when PINE_ENV is local or dev',
      });
    }

    if (
      (value.PINE_ENV === 'uat' || value.PINE_ENV === 'prod') &&
      value.TOKEN_ENCRYPTION_MODE !== 'kms'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TOKEN_ENCRYPTION_MODE'],
        message: 'TOKEN_ENCRYPTION_MODE=kms is required when PINE_ENV is uat or prod',
      });
    }

    if (
      value.TOKEN_ENCRYPTION_MODE === 'local' &&
      (value.TOKEN_ENCRYPTION_LOCAL_SECRET === undefined ||
        value.TOKEN_ENCRYPTION_LOCAL_SECRET.length < 32)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TOKEN_ENCRYPTION_LOCAL_SECRET'],
        message:
          'TOKEN_ENCRYPTION_LOCAL_SECRET must be at least 32 characters when TOKEN_ENCRYPTION_MODE=local',
      });
    }

    if (
      value.TOKEN_ENCRYPTION_MODE === 'kms' &&
      (value.TOKEN_ENCRYPTION_KMS_PROVIDER === undefined ||
        value.TOKEN_ENCRYPTION_KMS_KEY_ID === undefined)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TOKEN_ENCRYPTION_KMS_PROVIDER'],
        message:
          'TOKEN_ENCRYPTION_KMS_PROVIDER and TOKEN_ENCRYPTION_KMS_KEY_ID are required when TOKEN_ENCRYPTION_MODE=kms',
      });
    }

    if (
      (value.PINE_ENV === 'uat' || value.PINE_ENV === 'prod') &&
      value.TOKEN_ENCRYPTION_KMS_PROVIDER === 'local-fake'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TOKEN_ENCRYPTION_KMS_PROVIDER'],
        message:
          'TOKEN_ENCRYPTION_KMS_PROVIDER=local-fake is allowed only when PINE_ENV is local or dev',
      });
    }

    if (value.PINE_ENV !== 'local' && !value.SESSION_COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SESSION_COOKIE_SECURE'],
        message: 'SESSION_COOKIE_SECURE=false is allowed only when PINE_ENV=local',
      });
    }

    if (
      value.PINE_ENV !== 'local' &&
      value.SESSION_COOKIE_SECURE &&
      new URL(value.APP_BASE_URL).protocol !== 'https:'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SESSION_COOKIE_SECURE'],
        message: 'SESSION_COOKIE_SECURE=true requires an HTTPS APP_BASE_URL outside local',
      });
    }

    if (
      value.PINE_ENV !== 'local' &&
      value.SESSION_COOKIE_SECURE &&
      new URL(value.API_PUBLIC_URL).protocol !== 'https:'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['API_PUBLIC_URL'],
        message: 'SESSION_COOKIE_SECURE=true requires an HTTPS API_PUBLIC_URL outside local',
      });
    }

    if (value.PINE_ENV !== 'local' && new URL(value.MCP_PUBLIC_URL).protocol !== 'https:') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MCP_PUBLIC_URL'],
        message: 'MCP_PUBLIC_URL must use HTTPS outside local',
      });
    }

    if (value.PINE_ENV !== 'local' && new URL(value.KEYCLOAK_ISSUER_URL).protocol !== 'https:') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['KEYCLOAK_ISSUER_URL'],
        message: 'KEYCLOAK_ISSUER_URL must use HTTPS outside local',
      });
    }

    if (value.PINE_ENV === 'local' && !value.SESSION_COOKIE_SECURE) {
      const appUrl = new URL(value.APP_BASE_URL);
      const apiUrl = new URL(value.API_PUBLIC_URL);
      if (
        appUrl.protocol === 'http:' &&
        apiUrl.protocol === 'http:' &&
        isLoopbackHostname(appUrl.hostname) &&
        isLoopbackHostname(apiUrl.hostname) &&
        appUrl.hostname !== apiUrl.hostname
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['API_PUBLIC_URL'],
          message:
            'Local insecure browser sessions require APP_BASE_URL and API_PUBLIC_URL to use the same loopback hostname',
        });
      }
    }

    if (value.PINE_ENV !== 'local' && !value.AUDIT_ENABLED) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AUDIT_ENABLED'],
        message: 'AUDIT_ENABLED=false is allowed only in local',
      });
    }

    if (value.PINE_ENV === 'prod' && value.IMMUTABLE_AUDIT_SINK !== 'file') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['IMMUTABLE_AUDIT_SINK'],
        message: 'IMMUTABLE_AUDIT_SINK=file is required when PINE_ENV=prod',
      });
    }

    if (value.PINE_ENV === 'prod' && !value.IMMUTABLE_AUDIT_FAIL_CLOSED) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['IMMUTABLE_AUDIT_FAIL_CLOSED'],
        message: 'IMMUTABLE_AUDIT_FAIL_CLOSED=true is required when PINE_ENV=prod',
      });
    }

    if (value.IMMUTABLE_AUDIT_SINK === 'file' && value.IMMUTABLE_AUDIT_FILE_PATH === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['IMMUTABLE_AUDIT_FILE_PATH'],
        message: 'IMMUTABLE_AUDIT_FILE_PATH is required when IMMUTABLE_AUDIT_SINK=file',
      });
    }

    if (
      value.PINE_ENV === 'prod' &&
      value.IMMUTABLE_AUDIT_SINK === 'file' &&
      value.IMMUTABLE_AUDIT_FILE_PATH !== undefined &&
      !isAbsolute(value.IMMUTABLE_AUDIT_FILE_PATH)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['IMMUTABLE_AUDIT_FILE_PATH'],
        message: 'IMMUTABLE_AUDIT_FILE_PATH must be absolute when PINE_ENV=prod',
      });
    }

    if (value.PINE_ENV === 'prod' && value.ALERT_SINK !== 'file') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ALERT_SINK'],
        message: 'ALERT_SINK=file is required when PINE_ENV=prod',
      });
    }

    if (value.ALERT_SINK === 'file' && value.ALERT_FILE_PATH === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ALERT_FILE_PATH'],
        message: 'ALERT_FILE_PATH is required when ALERT_SINK=file',
      });
    }

    if (
      value.PINE_ENV === 'prod' &&
      value.ALERT_SINK === 'file' &&
      value.ALERT_FILE_PATH !== undefined &&
      !isAbsolute(value.ALERT_FILE_PATH)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ALERT_FILE_PATH'],
        message: 'ALERT_FILE_PATH must be absolute when PINE_ENV=prod',
      });
    }

    if (value.ALLOW_NO_AUTH_MCP && value.PINE_ENV !== 'local' && value.PINE_ENV !== 'dev') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ALLOW_NO_AUTH_MCP'],
        message: `No-auth MCP exposure is not allowed in ${value.PINE_ENV}`,
      });
    }

    if (value.PINE_ENV === 'prod' && value.RUNTIME_SAFETY_POLICY_SOURCE !== 'database') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['RUNTIME_SAFETY_POLICY_SOURCE'],
        message: 'RUNTIME_SAFETY_POLICY_SOURCE=database is required when PINE_ENV=prod',
      });
    }

    if (value.PINE_ENV === 'prod' && value.RUNTIME_SAFETY_COUNTER_ADAPTER === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['RUNTIME_SAFETY_COUNTER_ADAPTER'],
        message: 'RUNTIME_SAFETY_COUNTER_ADAPTER is required when PINE_ENV=prod',
      });
    }

    if (
      value.PINE_ENV !== 'local' &&
      value.PINE_ENV !== 'dev' &&
      value.RUNTIME_SAFETY_COUNTER_ADAPTER === 'memory'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['RUNTIME_SAFETY_COUNTER_ADAPTER'],
        message:
          'RUNTIME_SAFETY_COUNTER_ADAPTER=memory is allowed only when PINE_ENV is local or dev',
      });
    }

    const highRiskConfirmationStore =
      value.HIGH_RISK_CONFIRMATION_STORE ?? (value.PINE_ENV === 'prod' ? 'redis' : 'memory');
    const endpointValidationQueueAdapter =
      value.MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER ??
      (value.PINE_ENV === 'prod' ? 'bullmq' : 'memory');
    const productionRuntime =
      value.PINE_ENV === 'prod' || value.NODE_ENV === 'production';

    if (
      productionRuntime &&
      value.HIGH_RISK_CONFIRMATION_ENABLED &&
      highRiskConfirmationStore === 'memory'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['HIGH_RISK_CONFIRMATION_STORE'],
        message:
          'HIGH_RISK_CONFIRMATION_STORE=memory is not allowed when NODE_ENV=production or PINE_ENV=prod and high-risk confirmation is enabled',
      });
    }

    if (value.PINE_ENV === 'prod' && endpointValidationQueueAdapter !== 'bullmq') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER'],
        message:
          'MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER=bullmq is required when PINE_ENV=prod',
      });
    }

    if (
      value.MCP_TOOL_PREVIEW_ALLOW_LOWER_ENVIRONMENT_WITHOUT_VALIDATION === true &&
      value.PINE_ENV !== 'local' &&
      value.PINE_ENV !== 'dev'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MCP_TOOL_PREVIEW_ALLOW_LOWER_ENVIRONMENT_WITHOUT_VALIDATION'],
        message:
          'MCP_TOOL_PREVIEW_ALLOW_LOWER_ENVIRONMENT_WITHOUT_VALIDATION=true is allowed only when PINE_ENV is local or dev',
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
 * Supported KMS providers for token vault encryption.
 */
export type TokenEncryptionKmsProvider = z.infer<typeof tokenEncryptionKmsProviderSchema>;

/**
 * Source of runtime safety kill-switch and rate-limit policy records.
 */
export type RuntimeSafetyPolicySource = z.infer<typeof runtimeSafetyPolicySourceSchema>;

/**
 * Adapter used to consume runtime rate-limit counters.
 */
export type RuntimeSafetyCounterAdapter = z.infer<typeof runtimeSafetyCounterAdapterSchema>;

/**
 * Store adapter used for short-lived high-risk confirmation sessions.
 */
export type HighRiskConfirmationStore = z.infer<typeof highRiskConfirmationStoreSchema>;

/**
 * Queue adapter used for provider-side MCP endpoint validation jobs.
 */
export type McpEndpointValidationQueueAdapter = z.infer<
  typeof mcpEndpointValidationQueueAdapterSchema
>;

/**
 * Bucket size used for provider analytics time-series aggregates.
 */
export type ProviderAnalyticsDefaultBucket = z.infer<
  typeof providerAnalyticsDefaultBucketSchema
>;

/**
 * Risk levels that can require runtime high-risk confirmation.
 */
export type HighRiskConfirmationRiskLevel = z.infer<typeof highRiskConfirmationRiskLevelSchema>;

/**
 * Local evidence sink mode for immutable audit receipts and operational alerts.
 */
export type EvidenceSink = z.infer<typeof evidenceSinkSchema>;

/**
 * Runtime OAuth configuration for an external MCP provider auth reference.
 */
export interface ProviderOAuthRuntimeConfig {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly authorizationUrl: string;
  readonly tokenUrl: string;
  readonly revocationUrl: string | null;
  readonly scopes: readonly string[];
}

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
    readonly apiPublicUrl: string;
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
    readonly stateTtlSeconds: number;
  };
  readonly deepLinks: {
    readonly ttlSeconds: number;
  };
  readonly mcpOAuth: {
    readonly authCodeTtlSeconds: number;
    readonly accessTokenTtlSeconds: number;
  };
  readonly vault: {
    readonly encryptionMode: 'local' | 'kms';
    readonly localSecret: string | null;
    readonly keyVersion: string;
    readonly kms: null | {
      readonly provider: TokenEncryptionKmsProvider;
      readonly keyId: string;
    };
  };
  readonly session: {
    readonly cookieName: string;
    readonly secret: string;
    readonly ttlSeconds: number;
    readonly cookieSecure: boolean;
  };
  readonly logging: {
    readonly level: z.infer<typeof logLevelSchema>;
    readonly enabled: boolean;
  };
  readonly audit: {
    readonly enabled: boolean;
    readonly immutable: {
      readonly sink: EvidenceSink;
      readonly failClosed: boolean;
      readonly filePath: string | null;
    };
  };
  readonly alerting: {
    readonly sink: EvidenceSink;
    readonly filePath: string | null;
  };
  readonly provider: {
    readonly allowNoAuthMcp: boolean;
    readonly callTimeoutMs: number;
    readonly callMaxRetries: number;
  };
  readonly providerAnalytics: {
    readonly retentionDays: number;
    readonly defaultBucket: ProviderAnalyticsDefaultBucket;
    readonly maxBuckets: number;
    readonly exportEnabled: boolean;
    readonly smallCountThreshold: number;
  };
  readonly endpointValidation: {
    readonly queueAdapter: McpEndpointValidationQueueAdapter;
    readonly queueName: string;
    readonly workerConcurrency: number;
    readonly timeoutMs: number;
    readonly maxRetries: number;
    readonly staleAfterSeconds: number;
  };
  readonly toolPreview: {
    readonly maxToolsPerRun: number;
    readonly maxDescriptionChars: number;
    readonly maxSchemaBytes: number;
    readonly maxDeveloperNotesChars: number;
    readonly allowLowerEnvironmentPreviewWithoutValidation: boolean;
  };
  readonly runtimeSafety: {
    readonly policySource: RuntimeSafetyPolicySource;
    readonly counterAdapter: RuntimeSafetyCounterAdapter | null;
  };
  readonly highRiskConfirmation: {
    readonly enabled: boolean;
    readonly store: HighRiskConfirmationStore;
    readonly ttlSeconds: number;
    readonly baseUrl: string;
    readonly requiredRiskLevels: readonly HighRiskConfirmationRiskLevel[];
  };
  readonly providerOAuth: {
    readonly configs: Readonly<Record<string, ProviderOAuthRuntimeConfig>>;
  };
}

/**
 * Parses and validates Pine Connect runtime configuration from environment variables.
 */
export function loadConfigFromEnv(env: NodeJS.ProcessEnv | Record<string, string>): PineConfig {
  const parsed = rawConfigSchema.parse(env);
  const providerOAuthConfigs = parseProviderOAuthConfigs(
    parsed.PROVIDER_OAUTH_CONFIGS_JSON,
    parsed.PINE_ENV,
  );

  return {
    environment: parsed.PINE_ENV,
    nodeEnvironment: parsed.NODE_ENV,
    api: {
      host: parsed.API_HOST,
      port: parsed.API_PORT,
    },
    urls: {
      appBaseUrl: parsed.APP_BASE_URL,
      apiPublicUrl: parsed.API_PUBLIC_URL,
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
      stateTtlSeconds: parsed.AUTH_STATE_TTL_SECONDS,
    },
    deepLinks: {
      ttlSeconds: parsed.DEEP_LINK_TTL_SECONDS,
    },
    mcpOAuth: {
      authCodeTtlSeconds: parsed.MCP_OAUTH_AUTH_CODE_TTL_SECONDS,
      accessTokenTtlSeconds: parsed.MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS,
    },
    vault: {
      encryptionMode: parsed.TOKEN_ENCRYPTION_MODE,
      localSecret:
        parsed.TOKEN_ENCRYPTION_MODE === 'local'
          ? (parsed.TOKEN_ENCRYPTION_LOCAL_SECRET ?? null)
          : null,
      keyVersion: parsed.TOKEN_ENCRYPTION_KEY_VERSION,
      kms:
        parsed.TOKEN_ENCRYPTION_MODE === 'kms' &&
        parsed.TOKEN_ENCRYPTION_KMS_PROVIDER !== undefined &&
        parsed.TOKEN_ENCRYPTION_KMS_KEY_ID !== undefined
          ? {
              provider: parsed.TOKEN_ENCRYPTION_KMS_PROVIDER,
              keyId: parsed.TOKEN_ENCRYPTION_KMS_KEY_ID,
            }
          : null,
    },
    session: {
      cookieName: parsed.SESSION_COOKIE_NAME,
      secret: parsed.SESSION_SECRET,
      ttlSeconds: parsed.SESSION_TTL_SECONDS,
      cookieSecure: parsed.SESSION_COOKIE_SECURE,
    },
    logging: {
      level: parsed.LOG_LEVEL,
      enabled: parsed.LOGGING_ENABLED,
    },
    audit: {
      enabled: parsed.AUDIT_ENABLED,
      immutable: {
        sink: parsed.IMMUTABLE_AUDIT_SINK,
        failClosed: parsed.IMMUTABLE_AUDIT_FAIL_CLOSED,
        filePath: parsed.IMMUTABLE_AUDIT_FILE_PATH ?? null,
      },
    },
    alerting: {
      sink: parsed.ALERT_SINK,
      filePath: parsed.ALERT_FILE_PATH ?? null,
    },
    provider: {
      allowNoAuthMcp: parsed.ALLOW_NO_AUTH_MCP,
      callTimeoutMs: parsed.PROVIDER_CALL_TIMEOUT_MS,
      callMaxRetries: parsed.PROVIDER_CALL_MAX_RETRIES,
    },
    providerAnalytics: {
      retentionDays: parsed.PROVIDER_ANALYTICS_RETENTION_DAYS,
      defaultBucket: parsed.PROVIDER_ANALYTICS_DEFAULT_BUCKET,
      maxBuckets: parsed.PROVIDER_ANALYTICS_MAX_BUCKETS,
      exportEnabled: parsed.PROVIDER_ANALYTICS_EXPORT_ENABLED,
      smallCountThreshold: parsed.PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD,
    },
    endpointValidation: {
      queueAdapter:
        parsed.MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER ??
        (parsed.PINE_ENV === 'prod' ? 'bullmq' : 'memory'),
      queueName: parsed.MCP_ENDPOINT_VALIDATION_QUEUE_NAME,
      workerConcurrency: parsed.MCP_ENDPOINT_VALIDATION_WORKER_CONCURRENCY,
      timeoutMs: parsed.MCP_ENDPOINT_VALIDATION_TIMEOUT_MS,
      maxRetries: parsed.MCP_ENDPOINT_VALIDATION_MAX_RETRIES,
      staleAfterSeconds: parsed.MCP_ENDPOINT_VALIDATION_STALE_AFTER_SECONDS,
    },
    toolPreview: {
      maxToolsPerRun: parsed.MCP_TOOL_PREVIEW_MAX_TOOLS_PER_RUN,
      maxDescriptionChars: parsed.MCP_TOOL_PREVIEW_MAX_DESCRIPTION_CHARS,
      maxSchemaBytes: parsed.MCP_TOOL_PREVIEW_MAX_SCHEMA_BYTES,
      maxDeveloperNotesChars: parsed.MCP_TOOL_PREVIEW_MAX_DEVELOPER_NOTES_CHARS,
      allowLowerEnvironmentPreviewWithoutValidation:
        parsed.MCP_TOOL_PREVIEW_ALLOW_LOWER_ENVIRONMENT_WITHOUT_VALIDATION ??
        parsed.PINE_ENV === 'local',
    },
    runtimeSafety: {
      policySource: parsed.RUNTIME_SAFETY_POLICY_SOURCE ?? 'none',
      counterAdapter: parsed.RUNTIME_SAFETY_COUNTER_ADAPTER ?? null,
    },
    highRiskConfirmation: {
      enabled: parsed.HIGH_RISK_CONFIRMATION_ENABLED,
      store:
        parsed.HIGH_RISK_CONFIRMATION_STORE ?? (parsed.PINE_ENV === 'prod' ? 'redis' : 'memory'),
      ttlSeconds: parsed.HIGH_RISK_CONFIRMATION_TTL_SECONDS,
      baseUrl: parsed.HIGH_RISK_CONFIRMATION_BASE_URL ?? parsed.APP_BASE_URL,
      requiredRiskLevels: parsed.HIGH_RISK_CONFIRMATION_REQUIRED_RISK_LEVELS,
    },
    providerOAuth: {
      configs: providerOAuthConfigs,
    },
  };
}

function isLoopbackHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

function parseProviderOAuthConfigs(
  rawJson: string,
  environment: PineEnvironment,
): Readonly<Record<string, ProviderOAuthRuntimeConfig>> {
  let parsedJson: unknown;

  try {
    parsedJson = JSON.parse(rawJson);
  } catch {
    throw new Error('PROVIDER_OAUTH_CONFIGS_JSON must be valid JSON');
  }

  if (!isPlainRecord(parsedJson)) {
    throw new Error('PROVIDER_OAUTH_CONFIGS_JSON must be a JSON object');
  }

  const configs: Record<string, ProviderOAuthRuntimeConfig> = {};

  for (const [authConfigRef, rawConfig] of Object.entries(parsedJson)) {
    if (!providerOAuthConfigRefPattern.test(authConfigRef)) {
      throw new Error('PROVIDER_OAUTH_CONFIGS_JSON contains an invalid auth config reference');
    }

    const config = providerOAuthRuntimeConfigSchema.safeParse(rawConfig);
    if (!config.success) {
      throw new Error('PROVIDER_OAUTH_CONFIGS_JSON contains an invalid provider OAuth config');
    }

    validateProviderOAuthUrl(config.data.authorizationUrl, environment);
    validateProviderOAuthUrl(config.data.tokenUrl, environment);
    if (config.data.revocationUrl !== undefined) {
      validateProviderOAuthUrl(config.data.revocationUrl, environment);
    }

    configs[authConfigRef] = {
      clientId: config.data.clientId,
      clientSecret: config.data.clientSecret,
      authorizationUrl: config.data.authorizationUrl,
      tokenUrl: config.data.tokenUrl,
      revocationUrl: config.data.revocationUrl ?? null,
      scopes: config.data.scopes,
    };
  }

  return configs;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateProviderOAuthUrl(value: string, environment: PineEnvironment): void {
  const url = new URL(value);

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('PROVIDER_OAUTH_CONFIGS_JSON URLs must use http or https');
  }

  if (environment !== 'local' && url.protocol !== 'https:') {
    throw new Error('PROVIDER_OAUTH_CONFIGS_JSON URLs must use https outside local');
  }

  if (url.username !== '' || url.password !== '') {
    throw new Error('PROVIDER_OAUTH_CONFIGS_JSON URLs must not include credentials');
  }

  for (const key of url.searchParams.keys()) {
    if (sensitiveProviderOAuthQueryKeyPattern.test(key)) {
      throw new Error('PROVIDER_OAUTH_CONFIGS_JSON URLs must not include secret query parameters');
    }
  }
}
