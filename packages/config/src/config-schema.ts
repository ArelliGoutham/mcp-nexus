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
const httpBodyLimitBytesSchema = z.coerce
  .number()
  .int()
  .min(1024, { message: 'HTTP_BODY_LIMIT_BYTES must be at least 1024' })
  .max(10 * 1024 * 1024, {
    message: 'HTTP_BODY_LIMIT_BYTES must be at most 10485760',
  });
const httpRateLimitMaxRequestsSchema = z.coerce
  .number()
  .int()
  .min(1, { message: 'HTTP_RATE_LIMIT_MAX_REQUESTS must be at least 1' })
  .max(100000, { message: 'HTTP_RATE_LIMIT_MAX_REQUESTS must be at most 100000' });
const httpRateLimitWindowSecondsSchema = z.coerce
  .number()
  .int()
  .min(1, { message: 'HTTP_RATE_LIMIT_WINDOW_SECONDS must be at least 1' })
  .max(3600, { message: 'HTTP_RATE_LIMIT_WINDOW_SECONDS must be at most 3600' });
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
const productionSecretPlaceholderPattern =
  /<[^>]+>|placeholder|changeme|change[-_]?me|replace[-_]?me|todo|dummy|fake|local[-_]?secret|(?:^|[/\s:=])(?:local|template|client[-_]?secret|keycloak[-_]?client[-_]?secret|session[-_]?secret|token[-_]?encryption[-_]?kms[-_]?key[-_]?id)(?:$|[/\s:=])|(?:session[-_]?secret){2,}|(?:^|[/\s:=])your(?:[-_](?:kms[-_]?key[-_]?id|client[-_]?secret|session[-_]?secret|secret|token|password))?(?:$|[/\s:=])|example[-_]?secret|test[-_]?secret/iu;
const containerOnlyProductionHostnames = new Set([
  'docker.for.mac.localhost',
  'docker.for.win.localhost',
  'host.docker.internal',
  'kubernetes.docker.internal',
]);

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
    MCP_NEXUS_ENV: environmentSchema,
    NODE_ENV: nodeEnvironmentSchema,
    API_HOST: z.string().min(1),
    API_PORT: z.coerce.number().int().min(1).max(65535),
    API_PUBLIC_URL: httpUrlSchema,
    APP_BASE_URL: httpUrlSchema,
    MCP_PUBLIC_URL: httpUrlSchema,
    DATABASE_URL: databaseUrlSchema,
    REDIS_URL: redisUrlSchema,
    KEYCLOAK_ISSUER_URL: httpUrlSchema,
    KEYCLOAK_PUBLIC_ISSUER_URL: httpUrlSchema.optional(),
    KEYCLOAK_CLIENT_ID: z.string().min(1),
    KEYCLOAK_CLIENT_SECRET: z.string().min(1),
    AUTH_MODE: authModeSchema,
    SESSION_COOKIE_NAME: z.string().min(1).default('mcp_nexus_session'),
    SESSION_SECRET: z
      .string()
      .min(32)
      .refine(
        (v) => !v.startsWith('local-development') || process.env['MCP_NEXUS_ENV'] !== 'prod',
        { message: 'SESSION_SECRET must not use local development default in production' },
      ),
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
    TOKEN_ENCRYPTION_KEY_VERSION: z
      .string()
      .min(1)
      .refine(
        (v) => v !== 'local-v1' || process.env['MCP_NEXUS_ENV'] !== 'prod',
        { message: 'TOKEN_ENCRYPTION_KEY_VERSION must not use local default in production' },
      ),
    LOG_LEVEL: logLevelSchema.default('info'),
    LOGGING_ENABLED: booleanStringSchema.default('true'),
    HTTP_BODY_LIMIT_BYTES: httpBodyLimitBytesSchema.default(1_048_576),
    HTTP_RATE_LIMIT_ENABLED: booleanStringSchema.default('true'),
    HTTP_RATE_LIMIT_MAX_REQUESTS: httpRateLimitMaxRequestsSchema.default(600),
    HTTP_RATE_LIMIT_WINDOW_SECONDS: httpRateLimitWindowSecondsSchema.default(60),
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
      .default('mcp-nexus:mcp-endpoint-validation'),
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
    if (value.MCP_NEXUS_ENV !== 'local' && value.AUTH_MODE === 'dev') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AUTH_MODE'],
        message: 'AUTH_MODE must use production authentication outside local development',
      });
    }

    if (
      value.TOKEN_ENCRYPTION_MODE === 'local' &&
      value.MCP_NEXUS_ENV !== 'local' &&
      value.MCP_NEXUS_ENV !== 'dev'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TOKEN_ENCRYPTION_MODE'],
        message: 'TOKEN_ENCRYPTION_MODE must use managed encryption outside local or dev',
      });
    }

    if (
      (value.MCP_NEXUS_ENV === 'uat' || value.MCP_NEXUS_ENV === 'prod') &&
      value.TOKEN_ENCRYPTION_MODE !== 'kms'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TOKEN_ENCRYPTION_MODE'],
        message: 'TOKEN_ENCRYPTION_MODE=kms is required when MCP_NEXUS_ENV is uat or prod',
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
      (value.MCP_NEXUS_ENV === 'uat' || value.MCP_NEXUS_ENV === 'prod') &&
      value.TOKEN_ENCRYPTION_KMS_PROVIDER === 'local-fake'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TOKEN_ENCRYPTION_KMS_PROVIDER'],
        message:
          'TOKEN_ENCRYPTION_KMS_PROVIDER must use a managed provider outside local or dev',
      });
    }

    if (value.MCP_NEXUS_ENV !== 'local' && !value.SESSION_COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SESSION_COOKIE_SECURE'],
        message: 'SESSION_COOKIE_SECURE must be enabled outside local development',
      });
    }

    if (
      value.MCP_NEXUS_ENV !== 'local' &&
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
      value.MCP_NEXUS_ENV !== 'local' &&
      value.SESSION_COOKIE_SECURE &&
      new URL(value.API_PUBLIC_URL).protocol !== 'https:'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['API_PUBLIC_URL'],
        message: 'SESSION_COOKIE_SECURE=true requires an HTTPS API_PUBLIC_URL outside local',
      });
    }

    if (value.MCP_NEXUS_ENV !== 'local' && new URL(value.MCP_PUBLIC_URL).protocol !== 'https:') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MCP_PUBLIC_URL'],
        message: 'MCP_PUBLIC_URL must use HTTPS outside local',
      });
    }

    if (value.MCP_NEXUS_ENV !== 'local' && new URL(value.KEYCLOAK_ISSUER_URL).protocol !== 'https:') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['KEYCLOAK_ISSUER_URL'],
        message: 'KEYCLOAK_ISSUER_URL must use HTTPS outside local',
      });
    }

    if (value.MCP_NEXUS_ENV === 'local' && !value.SESSION_COOKIE_SECURE) {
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

    if (value.MCP_NEXUS_ENV !== 'local' && !value.AUDIT_ENABLED) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AUDIT_ENABLED'],
        message: 'AUDIT_ENABLED must remain enabled outside local development',
      });
    }

    if (value.MCP_NEXUS_ENV === 'prod' && value.IMMUTABLE_AUDIT_SINK !== 'file') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['IMMUTABLE_AUDIT_SINK'],
        message: 'IMMUTABLE_AUDIT_SINK=file is required when MCP_NEXUS_ENV=prod',
      });
    }

    if (value.MCP_NEXUS_ENV === 'prod' && !value.IMMUTABLE_AUDIT_FAIL_CLOSED) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['IMMUTABLE_AUDIT_FAIL_CLOSED'],
        message: 'IMMUTABLE_AUDIT_FAIL_CLOSED=true is required when MCP_NEXUS_ENV=prod',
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
      value.MCP_NEXUS_ENV === 'prod' &&
      value.IMMUTABLE_AUDIT_SINK === 'file' &&
      value.IMMUTABLE_AUDIT_FILE_PATH !== undefined &&
      !isAbsolute(value.IMMUTABLE_AUDIT_FILE_PATH)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['IMMUTABLE_AUDIT_FILE_PATH'],
        message: 'IMMUTABLE_AUDIT_FILE_PATH must be absolute when MCP_NEXUS_ENV=prod',
      });
    }

    if (value.MCP_NEXUS_ENV === 'prod' && value.ALERT_SINK !== 'file') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ALERT_SINK'],
        message: 'ALERT_SINK=file is required when MCP_NEXUS_ENV=prod',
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
      value.MCP_NEXUS_ENV === 'prod' &&
      value.ALERT_SINK === 'file' &&
      value.ALERT_FILE_PATH !== undefined &&
      !isAbsolute(value.ALERT_FILE_PATH)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ALERT_FILE_PATH'],
        message: 'ALERT_FILE_PATH must be absolute when MCP_NEXUS_ENV=prod',
      });
    }

    if (value.ALLOW_NO_AUTH_MCP && value.MCP_NEXUS_ENV !== 'local' && value.MCP_NEXUS_ENV !== 'dev') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ALLOW_NO_AUTH_MCP'],
        message: 'ALLOW_NO_AUTH_MCP must be disabled outside local or dev',
      });
    }

    if (value.MCP_NEXUS_ENV === 'prod' && value.RUNTIME_SAFETY_POLICY_SOURCE !== 'database') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['RUNTIME_SAFETY_POLICY_SOURCE'],
        message: 'RUNTIME_SAFETY_POLICY_SOURCE=database is required when MCP_NEXUS_ENV=prod',
      });
    }

    if (value.MCP_NEXUS_ENV === 'prod' && value.RUNTIME_SAFETY_COUNTER_ADAPTER === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['RUNTIME_SAFETY_COUNTER_ADAPTER'],
        message: 'RUNTIME_SAFETY_COUNTER_ADAPTER is required when MCP_NEXUS_ENV=prod',
      });
    }

    if (
      value.MCP_NEXUS_ENV !== 'local' &&
      value.MCP_NEXUS_ENV !== 'dev' &&
      value.RUNTIME_SAFETY_COUNTER_ADAPTER === 'memory'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['RUNTIME_SAFETY_COUNTER_ADAPTER'],
        message:
          'RUNTIME_SAFETY_COUNTER_ADAPTER must use durable counters outside local or dev',
      });
    }

    const highRiskConfirmationStore =
      value.HIGH_RISK_CONFIRMATION_STORE ?? (value.MCP_NEXUS_ENV === 'prod' ? 'redis' : 'memory');
    const endpointValidationQueueAdapter =
      value.MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER ??
      (value.MCP_NEXUS_ENV === 'prod' ? 'bullmq' : 'memory');
    const productionRuntime =
      value.MCP_NEXUS_ENV === 'prod' || value.NODE_ENV === 'production';

    if (
      productionRuntime &&
      value.HIGH_RISK_CONFIRMATION_ENABLED &&
      highRiskConfirmationStore === 'memory'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['HIGH_RISK_CONFIRMATION_STORE'],
        message:
          'HIGH_RISK_CONFIRMATION_STORE must use durable storage when production runtime is active',
      });
    }

    if (value.MCP_NEXUS_ENV === 'prod' && endpointValidationQueueAdapter !== 'bullmq') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER'],
        message:
          'MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER=bullmq is required when MCP_NEXUS_ENV=prod',
      });
    }

    if (
      value.MCP_TOOL_PREVIEW_ALLOW_LOWER_ENVIRONMENT_WITHOUT_VALIDATION === true &&
      value.MCP_NEXUS_ENV !== 'local' &&
      value.MCP_NEXUS_ENV !== 'dev'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MCP_TOOL_PREVIEW_ALLOW_LOWER_ENVIRONMENT_WITHOUT_VALIDATION'],
        message:
          'MCP_TOOL_PREVIEW_ALLOW_LOWER_ENVIRONMENT_WITHOUT_VALIDATION is allowed only when MCP_NEXUS_ENV is local or dev',
      });
    }

    validateProductionDeploymentContract(value, ctx);
  });

/**
 * Supported MCP Nexus deployment environments.
 */
export type PineEnvironment = z.infer<typeof environmentSchema>;

/**
 * Supported authentication modes for MCP Nexus startup configuration.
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
 * Parsed and validated MCP Nexus runtime configuration.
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
    readonly publicIssuerUrl: string;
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
  readonly http: {
    readonly bodyLimitBytes: number;
    readonly rateLimitEnabled: boolean;
    readonly rateLimitMaxRequests: number;
    readonly rateLimitWindowSeconds: number;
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
 * Parses and validates MCP Nexus runtime configuration from environment variables.
 */
export function loadConfigFromEnv(env: NodeJS.ProcessEnv | Record<string, string>): PineConfig {
  const parsed = rawConfigSchema.parse(env);
  const providerOAuthConfigs = parseProviderOAuthConfigs(
    parsed.PROVIDER_OAUTH_CONFIGS_JSON,
    parsed.MCP_NEXUS_ENV,
  );

  return {
    environment: parsed.MCP_NEXUS_ENV,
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
      publicIssuerUrl: parsed.KEYCLOAK_PUBLIC_ISSUER_URL ?? parsed.KEYCLOAK_ISSUER_URL,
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
    http: {
      bodyLimitBytes: parsed.HTTP_BODY_LIMIT_BYTES,
      rateLimitEnabled: parsed.HTTP_RATE_LIMIT_ENABLED,
      rateLimitMaxRequests: parsed.HTTP_RATE_LIMIT_MAX_REQUESTS,
      rateLimitWindowSeconds: parsed.HTTP_RATE_LIMIT_WINDOW_SECONDS,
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
        (parsed.MCP_NEXUS_ENV === 'prod' ? 'bullmq' : 'memory'),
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
        parsed.MCP_NEXUS_ENV === 'local',
    },
    runtimeSafety: {
      policySource: parsed.RUNTIME_SAFETY_POLICY_SOURCE ?? 'none',
      counterAdapter: parsed.RUNTIME_SAFETY_COUNTER_ADAPTER ?? null,
    },
    highRiskConfirmation: {
      enabled: parsed.HIGH_RISK_CONFIRMATION_ENABLED,
      store:
        parsed.HIGH_RISK_CONFIRMATION_STORE ?? (parsed.MCP_NEXUS_ENV === 'prod' ? 'redis' : 'memory'),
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

function addConfigIssue(ctx: z.RefinementCtx, path: string, message: string): void {
  ctx.addIssue({
    code: z.ZodIssueCode.custom,
    path: [path],
    message,
  });
}

function requireHttpsPublicUrlInProduction(
  ctx: z.RefinementCtx,
  path: string,
  value: string | undefined,
): URL | null {
  if (value === undefined) {
    return null;
  }

  const url = new URL(value);

  if (url.protocol !== 'https:') {
    addConfigIssue(ctx, path, `${path} must use https in production`);
  }

  if (!isPublicProductionHostname(url.hostname)) {
    addConfigIssue(ctx, path, `${path} must use a public production hostname`);
  }

  if (url.username !== '' || url.password !== '') {
    addConfigIssue(ctx, path, `${path} must not include credentials in production`);
  }

  if (url.search !== '' || url.hash !== '') {
    addConfigIssue(ctx, path, `${path} must not include query strings or fragments in production`);
  }

  return url;
}

function requireNoLocalProductionEndpoint(
  ctx: z.RefinementCtx,
  path: string,
  value: string,
): void {
  const url = new URL(value);
  if (isLocalOrContainerOnlyProductionEndpointHostname(url.hostname)) {
    addConfigIssue(ctx, path, `${path} must not use local or container-only hosts in prod`);
  }
}

function isPublicProductionHostname(hostname: string): boolean {
  const isIpv6Literal = hostname.startsWith('[') && hostname.endsWith(']');
  const normalized = normalizeProductionHostname(hostname);
  if (normalized === null) {
    return false;
  }

  if (
    normalized === 'localhost' ||
    normalized === 'localhost.localdomain' ||
    normalized === '0.0.0.0' ||
    normalized === '::' ||
    normalized === '::1' ||
    normalized.endsWith('.localhost') ||
    normalized === 'invalid' ||
    normalized.endsWith('.invalid') ||
    normalized.endsWith('.local') ||
    normalized.endsWith('.test') ||
    normalized === 'localhost.localdomain' ||
    containerOnlyProductionHostnames.has(normalized)
  ) {
    return false;
  }

  const ipv4Octets = parseIpv4Octets(normalized);
  if (ipv4Octets !== null) {
    return !isNonPublicIpv4Address(ipv4Octets);
  }

  const mappedIpv4Octets = parseIpv4MappedIpv6Octets(normalized);
  if (mappedIpv4Octets !== null) {
    return !isNonPublicIpv4Address(mappedIpv4Octets);
  }

  const compatibleIpv4Octets = parseIpv4CompatibleIpv6Octets(normalized);
  if (compatibleIpv4Octets !== null) {
    return !isNonPublicIpv4Address(compatibleIpv4Octets);
  }

  if (isIpv6Literal) {
    return !isNonPublicIpv6Literal(normalized);
  }

  if (!isValidProductionDnsHostname(normalized)) {
    return false;
  }

  return true;
}

function isLocalOrContainerOnlyProductionEndpointHostname(hostname: string): boolean {
  const isIpv6Literal = hostname.startsWith('[') && hostname.endsWith(']');
  const normalized = normalizeProductionHostname(hostname);
  if (normalized === null) {
    return true;
  }

  if (
    normalized === 'localhost' ||
    normalized === 'localhost.localdomain' ||
    normalized === '0.0.0.0' ||
    normalized === '::' ||
    normalized === '::1' ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.local') ||
    normalized.endsWith('.test') ||
    normalized.endsWith('.invalid') ||
    containerOnlyProductionHostnames.has(normalized)
  ) {
    return true;
  }

  const ipv4Octets = parseIpv4Octets(normalized);
  if (ipv4Octets !== null) {
    return isLocalOrContainerOnlyIpv4Address(ipv4Octets);
  }

  const mappedIpv4Octets = parseIpv4MappedIpv6Octets(normalized);
  if (mappedIpv4Octets !== null) {
    return isLocalOrContainerOnlyIpv4Address(mappedIpv4Octets);
  }

  const compatibleIpv4Octets = parseIpv4CompatibleIpv6Octets(normalized);
  if (compatibleIpv4Octets !== null) {
    return isLocalOrContainerOnlyIpv4Address(compatibleIpv4Octets);
  }

  if (isIpv6Literal) {
    return isLocalOrContainerOnlyIpv6Literal(normalized);
  }

  return !normalized.includes('.');
}

function isLocalOrContainerOnlyIpv4Address(
  octets: readonly [number, number, number, number],
): boolean {
  const [first, second] = octets;
  return first === 0 || first === 127 || (first === 169 && second === 254) || first >= 224;
}

function isLocalOrContainerOnlyIpv6Literal(hostname: string): boolean {
  if (!hostname.includes(':')) {
    return false;
  }

  const embeddedIpv4Octets = parseEmbeddedIpv4Suffix(hostname);
  if (
    embeddedIpv4Octets !== null &&
    isLocalOrContainerOnlyIpv4Address(embeddedIpv4Octets)
  ) {
    return true;
  }

  if (hostname === '::' || hostname === '::1' || hostname.startsWith('::')) {
    return true;
  }

  const firstHextet = Number.parseInt(hostname.split(':', 1)[0] ?? '', 16);
  if (!Number.isInteger(firstHextet)) {
    return false;
  }

  return (firstHextet & 0xffc0) === 0xfe80 || (firstHextet & 0xff00) === 0xff00;
}

function normalizeProductionHostname(hostname: string): string | null {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/gu, '');
  const withoutTrailingRoot = normalized.endsWith('.') ? normalized.slice(0, -1) : normalized;

  if (
    withoutTrailingRoot.length === 0 ||
    withoutTrailingRoot.startsWith('.') ||
    withoutTrailingRoot.endsWith('.') ||
    withoutTrailingRoot.includes('..')
  ) {
    return null;
  }

  return withoutTrailingRoot;
}

function isValidProductionDnsHostname(hostname: string): boolean {
  if (!hostname.includes('.') || hostname.length > 253) {
    return false;
  }

  return hostname
    .split('.')
    .every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(label));
}

function isNonPublicIpv4Address(octets: readonly [number, number, number, number]): boolean {
  const [first, second] = octets;
  return (
    first === 10 ||
    first === 127 ||
    first === 0 ||
    first >= 224 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 0 && octets[2] === 0) ||
    (first === 192 && second === 0 && octets[2] === 2) ||
    (first === 192 && second === 88 && octets[2] === 99) ||
    (first === 192 && second === 168) ||
    (first === 198 && (second === 18 || second === 19)) ||
    (first === 198 && second === 51 && octets[2] === 100) ||
    (first === 203 && second === 0 && octets[2] === 113) ||
    (first === 169 && second === 254)
  );
}

function isNonPublicIpv6Literal(hostname: string): boolean {
  const embeddedIpv4Octets = parseEmbeddedIpv4Suffix(hostname);
  if (embeddedIpv4Octets !== null && isNonPublicIpv4Address(embeddedIpv4Octets)) {
    return true;
  }

  if (
    hostname === '::' ||
    hostname === '::1' ||
    hostname.startsWith('::') ||
    hostname.startsWith('64:ff9b:')
  ) {
    return true;
  }

  const firstHextet = Number.parseInt(hostname.split(':', 1)[0] ?? '', 16);
  if (!Number.isInteger(firstHextet)) {
    return false;
  }

  const secondHextet = Number.parseInt(hostname.split(':', 2)[1] ?? '', 16);
  return (
    (firstHextet & 0xfe00) === 0xfc00 ||
    (firstHextet & 0xffc0) === 0xfe80 ||
    (firstHextet & 0xffc0) === 0xfec0 ||
    hostname.startsWith('100::') ||
    (firstHextet === 0x2001 && secondHextet === 0x0000) ||
    (firstHextet === 0x2001 && secondHextet === 0x0002) ||
    (firstHextet === 0x2001 && secondHextet === 0x0db8) ||
    firstHextet === 0x2002 ||
    (firstHextet & 0xff00) === 0xff00
  );
}

function parseIpv4MappedIpv6Octets(
  hostname: string,
): readonly [number, number, number, number] | null {
  const mappedPrefix = '::ffff:';
  if (!hostname.startsWith(mappedPrefix)) {
    return null;
  }

  const suffix = hostname.slice(mappedPrefix.length);
  const dottedOctets = parseIpv4Octets(suffix);
  if (dottedOctets !== null) {
    return dottedOctets;
  }

  const hextets = suffix.split(':');
  if (hextets.length !== 2) {
    return null;
  }

  const [highRaw, lowRaw] = hextets;
  if (highRaw === undefined || lowRaw === undefined) {
    return null;
  }

  const high = parseIpv6Hextet(highRaw);
  const low = parseIpv6Hextet(lowRaw);
  if (high === null || low === null) {
    return null;
  }

  return [(high >> 8) & 0xff, high & 0xff, (low >> 8) & 0xff, low & 0xff];
}

function parseIpv4CompatibleIpv6Octets(
  hostname: string,
): readonly [number, number, number, number] | null {
  const compatiblePrefix = '::';
  if (!hostname.startsWith(compatiblePrefix)) {
    return null;
  }

  const suffix = hostname.slice(compatiblePrefix.length);
  const hextets = suffix.split(':');
  if (hextets.length !== 2) {
    return null;
  }

  const [highRaw, lowRaw] = hextets;
  if (highRaw === undefined || lowRaw === undefined) {
    return null;
  }

  const high = parseIpv6Hextet(highRaw);
  const low = parseIpv6Hextet(lowRaw);
  if (high === null || low === null) {
    return null;
  }

  return [(high >> 8) & 0xff, high & 0xff, (low >> 8) & 0xff, low & 0xff];
}

function parseEmbeddedIpv4Suffix(hostname: string): readonly [number, number, number, number] | null {
  const lastSegment = hostname.slice(hostname.lastIndexOf(':') + 1);
  if (!lastSegment.includes('.')) {
    return null;
  }

  return parseIpv4Octets(lastSegment);
}

function parseIpv6Hextet(value: string): number | null {
  if (!/^[0-9a-f]{1,4}$/iu.test(value)) {
    return null;
  }

  return Number.parseInt(value, 16);
}

function parseIpv4Octets(hostname: string): readonly [number, number, number, number] | null {
  const segments = hostname.split('.');
  if (segments.length !== 4) {
    return null;
  }

  const octets = segments.map((segment) => Number(segment));
  if (
    octets.some(
      (octet, index) =>
        !Number.isInteger(octet) ||
        octet < 0 ||
        octet > 255 ||
        String(octet) !== segments[index],
    )
  ) {
    return null;
  }

  return octets as [number, number, number, number];
}

function validateProductionDeploymentContract(
  value: z.infer<typeof rawConfigSchema>,
  ctx: z.RefinementCtx,
): void {
  if (value.MCP_NEXUS_ENV === 'uat' || value.MCP_NEXUS_ENV === 'prod') {
    const apiUrl = requireHttpsPublicUrlInProduction(ctx, 'API_PUBLIC_URL', value.API_PUBLIC_URL);
    const appUrl = requireHttpsPublicUrlInProduction(ctx, 'APP_BASE_URL', value.APP_BASE_URL);
    const mcpUrl = requireHttpsPublicUrlInProduction(ctx, 'MCP_PUBLIC_URL', value.MCP_PUBLIC_URL);
    requireHttpsPublicUrlInProduction(ctx, 'KEYCLOAK_ISSUER_URL', value.KEYCLOAK_ISSUER_URL);
    const confirmationUrl = requireHttpsPublicUrlInProduction(
      ctx,
      'HIGH_RISK_CONFIRMATION_BASE_URL',
      value.HIGH_RISK_CONFIRMATION_BASE_URL,
    );

    if (
      mcpUrl !== null &&
      (mcpUrl.pathname !== '/mcp' || mcpUrl.search !== '' || mcpUrl.hash !== '')
    ) {
      addConfigIssue(ctx, 'MCP_PUBLIC_URL', 'MCP_PUBLIC_URL must end with /mcp in production');
    }

    if (apiUrl !== null && mcpUrl !== null && apiUrl.origin !== mcpUrl.origin) {
      addConfigIssue(
        ctx,
        'MCP_PUBLIC_URL',
        'MCP_PUBLIC_URL must use the same origin as API_PUBLIC_URL in production',
      );
    }

    if (appUrl !== null && confirmationUrl !== null && confirmationUrl.origin !== appUrl.origin) {
      addConfigIssue(
        ctx,
        'HIGH_RISK_CONFIRMATION_BASE_URL',
        'HIGH_RISK_CONFIRMATION_BASE_URL must use the same origin as APP_BASE_URL in production',
      );
    }
  }

  if (value.MCP_NEXUS_ENV !== 'prod') {
    return;
  }

  if (value.NODE_ENV !== 'production') {
    addConfigIssue(ctx, 'NODE_ENV', 'NODE_ENV must be production in prod');
  }

  if (!value.LOGGING_ENABLED) {
    addConfigIssue(ctx, 'LOGGING_ENABLED', 'LOGGING_ENABLED must be true in prod');
  }

  if (value.LOG_LEVEL === 'silent') {
    addConfigIssue(ctx, 'LOG_LEVEL', 'LOG_LEVEL must not be silent in prod');
  }

  requireNoLocalProductionEndpoint(ctx, 'DATABASE_URL', value.DATABASE_URL);
  requireNoLocalProductionEndpoint(ctx, 'REDIS_URL', value.REDIS_URL);

  if (value.AUTH_MODE === 'dev') {
    addConfigIssue(
      ctx,
      'AUTH_MODE',
      'AUTH_MODE must use production authentication in prod',
    );
  }

  if (value.ALLOW_NO_AUTH_MCP) {
    addConfigIssue(ctx, 'ALLOW_NO_AUTH_MCP', 'ALLOW_NO_AUTH_MCP must be disabled in prod');
  }

  if (value.TOKEN_ENCRYPTION_MODE !== 'kms') {
    addConfigIssue(ctx, 'TOKEN_ENCRYPTION_MODE', 'TOKEN_ENCRYPTION_MODE must be kms in prod');
  }

  if (value.TOKEN_ENCRYPTION_KMS_PROVIDER === 'local-fake') {
    addConfigIssue(
      ctx,
      'TOKEN_ENCRYPTION_KMS_PROVIDER',
      'TOKEN_ENCRYPTION_KMS_PROVIDER must use a managed provider in prod',
    );
  }

  if (value.TOKEN_ENCRYPTION_KMS_KEY_ID === undefined) {
    addConfigIssue(
      ctx,
      'TOKEN_ENCRYPTION_KMS_KEY_ID',
      'TOKEN_ENCRYPTION_KMS_KEY_ID is required in prod',
    );
  } else if (productionSecretPlaceholderPattern.test(value.TOKEN_ENCRYPTION_KMS_KEY_ID)) {
    addConfigIssue(
      ctx,
      'TOKEN_ENCRYPTION_KMS_KEY_ID',
      'TOKEN_ENCRYPTION_KMS_KEY_ID must not use placeholder values in prod',
    );
  }

  if (productionSecretPlaceholderPattern.test(value.KEYCLOAK_CLIENT_SECRET)) {
    addConfigIssue(
      ctx,
      'KEYCLOAK_CLIENT_SECRET',
      'KEYCLOAK_CLIENT_SECRET must not use placeholder values in prod',
    );
  }

  if (productionSecretPlaceholderPattern.test(value.SESSION_SECRET)) {
    addConfigIssue(
      ctx,
      'SESSION_SECRET',
      'SESSION_SECRET must not use placeholder values in prod',
    );
  }

  if (value.RUNTIME_SAFETY_POLICY_SOURCE !== 'database') {
    addConfigIssue(
      ctx,
      'RUNTIME_SAFETY_POLICY_SOURCE',
      'RUNTIME_SAFETY_POLICY_SOURCE must be database in prod',
    );
  }

  if (value.RUNTIME_SAFETY_COUNTER_ADAPTER !== 'redis') {
    addConfigIssue(
      ctx,
      'RUNTIME_SAFETY_COUNTER_ADAPTER',
      'RUNTIME_SAFETY_COUNTER_ADAPTER must be redis in prod',
    );
  }

  const highRiskConfirmationStore = value.HIGH_RISK_CONFIRMATION_STORE ?? 'redis';
  const endpointValidationQueueAdapter = value.MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER ?? 'bullmq';

  if (highRiskConfirmationStore !== 'redis') {
    addConfigIssue(
      ctx,
      'HIGH_RISK_CONFIRMATION_STORE',
      'HIGH_RISK_CONFIRMATION_STORE must be redis in prod',
    );
  }

  if (endpointValidationQueueAdapter !== 'bullmq') {
    addConfigIssue(
      ctx,
      'MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER',
      'MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER must be bullmq in prod',
    );
  }

  if (value.IMMUTABLE_AUDIT_SINK !== 'file') {
    addConfigIssue(
      ctx,
      'IMMUTABLE_AUDIT_SINK',
      'IMMUTABLE_AUDIT_SINK must be durable in prod',
    );
  }

  if (!value.IMMUTABLE_AUDIT_FAIL_CLOSED) {
    addConfigIssue(
      ctx,
      'IMMUTABLE_AUDIT_FAIL_CLOSED',
      'IMMUTABLE_AUDIT_FAIL_CLOSED must be true in prod',
    );
  }

  if (value.ALERT_SINK !== 'file') {
    addConfigIssue(ctx, 'ALERT_SINK', 'ALERT_SINK must be durable in prod');
  }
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

    if (
      environment === 'prod' &&
      productionSecretPlaceholderPattern.test(config.data.clientSecret)
    ) {
      throw new Error(
        'PROVIDER_OAUTH_CONFIGS_JSON client secrets must not use placeholder values',
      );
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

  if (
    (environment === 'uat' || environment === 'prod') &&
    !isPublicProductionHostname(url.hostname)
  ) {
    throw new Error('PROVIDER_OAUTH_CONFIGS_JSON URLs must use public production hostnames');
  }
}
