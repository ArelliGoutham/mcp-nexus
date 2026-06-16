import type { PineConfig } from '@pine-connect/config';

type ApiTestConfigOverrides = {
  readonly environment?: PineConfig['environment'];
  readonly nodeEnvironment?: PineConfig['nodeEnvironment'];
  readonly api?: Partial<PineConfig['api']>;
  readonly urls?: Partial<PineConfig['urls']>;
  readonly database?: Partial<PineConfig['database']>;
  readonly redis?: Partial<PineConfig['redis']>;
  readonly keycloak?: Partial<PineConfig['keycloak']>;
  readonly auth?: Partial<PineConfig['auth']>;
  readonly session?: Partial<PineConfig['session']>;
  readonly logging?: Partial<PineConfig['logging']>;
  readonly http?: Partial<PineConfig['http']>;
  readonly audit?: Partial<PineConfig['audit']>;
  readonly alerting?: Partial<PineConfig['alerting']>;
  readonly provider?: Partial<PineConfig['provider']>;
  readonly runtimeSafety?: Partial<PineConfig['runtimeSafety']>;
  readonly highRiskConfirmation?: Partial<PineConfig['highRiskConfirmation']>;
  readonly providerOAuth?: Partial<PineConfig['providerOAuth']>;
  readonly endpointValidation?: Partial<PineConfig['endpointValidation']>;
  readonly providerAnalytics?: Partial<PineConfig['providerAnalytics']>;
  readonly toolPreview?: Partial<PineConfig['toolPreview']>;
  readonly deepLinks?: Partial<PineConfig['deepLinks']>;
  readonly mcpOAuth?: Partial<PineConfig['mcpOAuth']>;
  readonly vault?: Partial<PineConfig['vault']>;
};

const baseApiTestConfig: PineConfig = {
  environment: 'local',
  nodeEnvironment: 'test',
  api: {
    host: '127.0.0.1',
    port: 4000,
  },
  urls: {
    appBaseUrl: 'http://localhost:3000',
    apiPublicUrl: 'http://127.0.0.1:4000',
    mcpPublicUrl: 'http://localhost:4000/mcp',
  },
  database: {
    url: 'postgres://pine:pinedev@localhost:5432/pine_connect',
  },
  redis: {
    url: 'redis://localhost:6379',
  },
  keycloak: {
    issuerUrl: 'http://localhost:8080/realms/pine-connect',
    clientId: 'pine-connect-web',
    clientSecret: 'local-secret',
  },
  auth: {
    mode: 'dev',
    stateTtlSeconds: 600,
  },
  session: {
    cookieName: 'pine_connect_session',
    secret: 'local-development-session-secret-change-me-0001',
    ttlSeconds: 3600,
    cookieSecure: false,
  },
  logging: {
    level: 'silent',
    enabled: false,
  },
  http: {
    bodyLimitBytes: 1_048_576,
    rateLimitEnabled: true,
    rateLimitMaxRequests: 600,
    rateLimitWindowSeconds: 60,
  },
  audit: {
    enabled: true,
    immutable: {
      sink: 'memory',
      failClosed: false,
      filePath: null,
    },
  },
  alerting: {
    sink: 'memory',
    filePath: null,
  },
  provider: {
    allowNoAuthMcp: true,
    callTimeoutMs: 5000,
    callMaxRetries: 1,
  },
  runtimeSafety: {
    policySource: 'database',
    counterAdapter: 'memory',
  },
  highRiskConfirmation: {
    enabled: true,
    store: 'memory',
    ttlSeconds: 300,
    baseUrl: 'http://localhost:3000',
    requiredRiskLevels: ['high', 'restricted'],
  },
  providerOAuth: {
    configs: {},
  },
  endpointValidation: {
    queueAdapter: 'memory',
    queueName: 'pine-connect:mcp-endpoint-validation',
    workerConcurrency: 1,
    timeoutMs: 5000,
    maxRetries: 1,
    staleAfterSeconds: 86400,
  },
  providerAnalytics: {
    retentionDays: 30,
    defaultBucket: 'day',
    maxBuckets: 90,
    exportEnabled: true,
    smallCountThreshold: 3,
  },
  toolPreview: {
    maxToolsPerRun: 100,
    maxDescriptionChars: 2000,
    maxSchemaBytes: 32768,
    maxDeveloperNotesChars: 2000,
    allowLowerEnvironmentPreviewWithoutValidation: true,
  },
  deepLinks: {
    ttlSeconds: 600,
  },
  mcpOAuth: {
    authCodeTtlSeconds: 300,
    accessTokenTtlSeconds: 3600,
  },
  vault: {
    encryptionMode: 'local',
    localSecret: 'local-development-vault-secret-change-me-0001',
    keyVersion: 'local-v1',
    kms: null,
  },
};

/**
 * Creates a complete PineConfig fixture for API tests with local vault defaults.
 */
export function createApiTestConfig(overrides: ApiTestConfigOverrides = {}): PineConfig {
  const environment = overrides.environment ?? baseApiTestConfig.environment;

  return {
    ...baseApiTestConfig,
    ...overrides,
    api: {
      ...baseApiTestConfig.api,
      ...overrides.api,
    },
    urls: {
      ...baseApiTestConfig.urls,
      ...overrides.urls,
    },
    database: {
      ...baseApiTestConfig.database,
      ...overrides.database,
    },
    redis: {
      ...baseApiTestConfig.redis,
      ...overrides.redis,
    },
    keycloak: {
      ...baseApiTestConfig.keycloak,
      ...overrides.keycloak,
    },
    auth: {
      ...baseApiTestConfig.auth,
      ...overrides.auth,
    },
    session: {
      ...baseApiTestConfig.session,
      ...overrides.session,
    },
    logging: {
      ...baseApiTestConfig.logging,
      ...overrides.logging,
    },
    http: {
      ...baseApiTestConfig.http,
      ...overrides.http,
    },
    audit: {
      ...baseApiTestConfig.audit,
      ...overrides.audit,
      immutable: {
        ...baseApiTestConfig.audit.immutable,
        ...overrides.audit?.immutable,
      },
    },
    alerting: {
      ...baseApiTestConfig.alerting,
      ...overrides.alerting,
    },
    provider: {
      ...baseApiTestConfig.provider,
      ...overrides.provider,
    },
    runtimeSafety: {
      ...baseApiTestConfig.runtimeSafety,
      ...overrides.runtimeSafety,
    },
    highRiskConfirmation: {
      ...baseApiTestConfig.highRiskConfirmation,
      store: environment === 'prod' ? 'redis' : 'memory',
      ...overrides.highRiskConfirmation,
    },
    providerOAuth: {
      ...baseApiTestConfig.providerOAuth,
      ...overrides.providerOAuth,
    },
    endpointValidation: {
      ...baseApiTestConfig.endpointValidation,
      queueAdapter: environment === 'prod' ? 'bullmq' : 'memory',
      ...overrides.endpointValidation,
    },
    providerAnalytics: {
      ...baseApiTestConfig.providerAnalytics,
      ...overrides.providerAnalytics,
    },
    toolPreview: {
      ...baseApiTestConfig.toolPreview,
      allowLowerEnvironmentPreviewWithoutValidation: environment === 'local',
      ...overrides.toolPreview,
    },
    deepLinks: {
      ...baseApiTestConfig.deepLinks,
      ...overrides.deepLinks,
    },
    mcpOAuth: {
      ...baseApiTestConfig.mcpOAuth,
      ...overrides.mcpOAuth,
    },
    vault: {
      ...baseApiTestConfig.vault,
      ...overrides.vault,
    },
  };
}
