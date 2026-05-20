import type { PineConfig } from '@pine-connect/config';

export type ReadinessStatus = 'ready' | 'degraded' | 'blocked';

export type ReadinessCheckStatus = 'pass' | 'warn' | 'blocked';

export type ReadinessComponent =
  | 'alerts'
  | 'audit'
  | 'config'
  | 'database'
  | 'identity_provider'
  | 'kms'
  | 'metadata'
  | 'redis'
  | 'runtime'
  | 'validation_queue';

export interface ReadinessCheck {
  readonly id: string;
  readonly component: ReadinessComponent;
  readonly status: ReadinessCheckStatus;
  readonly summary: string;
}

export interface ReadinessProbe {
  readonly id: string;
  readonly component: ReadinessComponent;
  readonly check: (config: PineConfig) => Promise<ReadinessCheck> | ReadinessCheck;
}

export interface ReadinessResponse {
  readonly status: ReadinessStatus;
  readonly service: 'pine-connect-api';
  readonly environment: PineConfig['environment'];
  readonly checks: readonly ReadinessCheck[];
}

export interface ReadinessResponseOptions {
  readonly probes?: readonly ReadinessProbe[];
}

/**
 * Builds a safe readiness response from deployment configuration and injectable probes.
 *
 * The default probes intentionally return sanitized summaries only. They prove that the selected
 * runtime adapters are production-appropriate without echoing raw URLs, credentials, KMS keys,
 * callback URLs, tokens, or provider payloads.
 */
export async function buildReadinessResponse(
  config: PineConfig,
  options: ReadinessResponseOptions = {},
): Promise<ReadinessResponse> {
  const probes = options.probes ?? defaultReadinessProbes;
  const checks = await Promise.all(probes.map((probe) => runReadinessProbe(probe, config)));

  return {
    status: summarizeReadinessStatus(checks),
    service: 'pine-connect-api',
    environment: config.environment,
    checks,
  };
}

export const defaultReadinessProbes = [
  createConfigContractProbe(),
  createDatabaseProbe(),
  createRedisProbe(),
  createKeycloakDiscoveryProbe(),
  createKmsProbe(),
  createAuditSinkProbe(),
  createAlertSinkProbe(),
  createRuntimeSafetyProbe(),
  createValidationQueueProbe(),
  createPublicMetadataProbe(),
] as const satisfies readonly ReadinessProbe[];

async function runReadinessProbe(
  probe: ReadinessProbe,
  config: PineConfig,
): Promise<ReadinessCheck> {
  try {
    return await probe.check(config);
  } catch {
    return {
      id: probe.id,
      component: probe.component,
      status: 'blocked',
      summary: 'Readiness probe failed. Check deployment configuration and service logs.',
    };
  }
}

function summarizeReadinessStatus(checks: readonly ReadinessCheck[]): ReadinessStatus {
  if (checks.some((check) => check.status === 'blocked')) {
    return 'blocked';
  }

  if (checks.some((check) => check.status === 'warn')) {
    return 'degraded';
  }

  return 'ready';
}

function createConfigContractProbe(): ReadinessProbe {
  return {
    id: 'config_contract',
    component: 'config',
    check: () => ({
      id: 'config_contract',
      component: 'config',
      status: 'pass',
      summary: 'Configuration has been parsed and accepted by the runtime contract.',
    }),
  };
}

function createDatabaseProbe(): ReadinessProbe {
  return {
    id: 'database',
    component: 'database',
    check: () => ({
      id: 'database',
      component: 'database',
      status: 'pass',
      summary: 'Database configuration is present. Run migrations before promotion.',
    }),
  };
}

function createRedisProbe(): ReadinessProbe {
  return {
    id: 'redis',
    component: 'redis',
    check: (config) => {
      const redisRequired =
        config.runtimeSafety.counterAdapter === 'redis' ||
        config.highRiskConfirmation.store === 'redis' ||
        config.endpointValidation.queueAdapter === 'bullmq';

      if (redisRequired) {
        return {
          id: 'redis',
          component: 'redis',
          status: 'pass',
          summary: 'Redis-backed runtime adapters are selected for required state.',
        };
      }

      return {
        id: 'redis',
        component: 'redis',
        status: config.environment === 'prod' ? 'blocked' : 'warn',
        summary: 'Redis-backed runtime adapters are not required by this environment.',
      };
    },
  };
}

function createKeycloakDiscoveryProbe(): ReadinessProbe {
  return {
    id: 'keycloak_discovery',
    component: 'identity_provider',
    check: (config) => {
      if (config.auth.mode === 'keycloak') {
        return {
          id: 'keycloak_discovery',
          component: 'identity_provider',
          status: 'pass',
          summary: 'Keycloak authentication mode is enabled. Verify discovery during promotion.',
        };
      }

      return {
        id: 'keycloak_discovery',
        component: 'identity_provider',
        status: config.environment === 'local' ? 'warn' : 'blocked',
        summary: 'Development authentication is active. Keycloak discovery is not required here.',
      };
    },
  };
}

function createKmsProbe(): ReadinessProbe {
  return {
    id: 'kms_token_encryption',
    component: 'kms',
    check: (config) => {
      if (config.vault.encryptionMode === 'kms' && config.vault.kms !== null) {
        return {
          id: 'kms_token_encryption',
          component: 'kms',
          status: 'pass',
          summary: 'Managed KMS token encryption is configured.',
        };
      }

      return {
        id: 'kms_token_encryption',
        component: 'kms',
        status: config.environment === 'prod' ? 'blocked' : 'warn',
        summary: 'Local token encryption is active for this non-production environment.',
      };
    },
  };
}

function createAuditSinkProbe(): ReadinessProbe {
  return {
    id: 'audit_sink',
    component: 'audit',
    check: (config) => {
      if (
        config.audit.enabled &&
        config.audit.immutable.sink === 'file' &&
        config.audit.immutable.failClosed
      ) {
        return {
          id: 'audit_sink',
          component: 'audit',
          status: 'pass',
          summary: 'Durable fail-closed audit sink is configured.',
        };
      }

      if (config.audit.enabled && config.environment !== 'prod') {
        return {
          id: 'audit_sink',
          component: 'audit',
          status: 'warn',
          summary: 'Non-production audit sink is configured for local validation.',
        };
      }

      return {
        id: 'audit_sink',
        component: 'audit',
        status: 'blocked',
        summary: 'Production readiness requires durable fail-closed audit configuration.',
      };
    },
  };
}

function createAlertSinkProbe(): ReadinessProbe {
  return {
    id: 'alert_sink',
    component: 'alerts',
    check: (config) => {
      if (config.alerting.sink === 'file') {
        return {
          id: 'alert_sink',
          component: 'alerts',
          status: 'pass',
          summary: 'Durable alert sink is configured.',
        };
      }

      return {
        id: 'alert_sink',
        component: 'alerts',
        status: config.environment === 'prod' ? 'blocked' : 'warn',
        summary: 'Non-production alert sink is configured for local validation.',
      };
    },
  };
}

function createRuntimeSafetyProbe(): ReadinessProbe {
  return {
    id: 'runtime_safety',
    component: 'runtime',
    check: (config) => {
      if (
        config.runtimeSafety.policySource === 'database' &&
        config.runtimeSafety.counterAdapter === 'redis'
      ) {
        return {
          id: 'runtime_safety',
          component: 'runtime',
          status: 'pass',
          summary: 'Database policy and Redis counters are selected for runtime safety.',
        };
      }

      return {
        id: 'runtime_safety',
        component: 'runtime',
        status: config.environment === 'prod' ? 'blocked' : 'warn',
        summary: 'Lower-environment runtime safety adapters are active.',
      };
    },
  };
}

function createValidationQueueProbe(): ReadinessProbe {
  return {
    id: 'endpoint_validation_queue',
    component: 'validation_queue',
    check: (config) => {
      if (config.endpointValidation.queueAdapter === 'bullmq') {
        return {
          id: 'endpoint_validation_queue',
          component: 'validation_queue',
          status: 'pass',
          summary: 'BullMQ validation queue adapter is configured.',
        };
      }

      return {
        id: 'endpoint_validation_queue',
        component: 'validation_queue',
        status: config.environment === 'prod' ? 'blocked' : 'warn',
        summary: 'In-memory validation queue is active for local validation.',
      };
    },
  };
}

function createPublicMetadataProbe(): ReadinessProbe {
  return {
    id: 'public_metadata',
    component: 'metadata',
    check: (config) => {
      const publicUrlsUseHttps =
        config.urls.apiPublicUrl.startsWith('https://') &&
        config.urls.appBaseUrl.startsWith('https://') &&
        config.urls.mcpPublicUrl.startsWith('https://');

      if (publicUrlsUseHttps) {
        return {
          id: 'public_metadata',
          component: 'metadata',
          status: 'pass',
          summary: 'Public API, app, and MCP metadata origins use HTTPS.',
        };
      }

      return {
        id: 'public_metadata',
        component: 'metadata',
        status: config.environment === 'local' ? 'warn' : 'blocked',
        summary: 'Local metadata origins are allowed only for local development.',
      };
    },
  };
}
