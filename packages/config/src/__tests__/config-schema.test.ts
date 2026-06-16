import { describe, expect, expectTypeOf, it } from 'vitest';
import { loadConfigFromEnv, type ProviderOAuthRuntimeConfig } from '../config-schema.js';

const validEnv = {
  PINE_ENV: 'local',
  NODE_ENV: 'development',
  API_HOST: '127.0.0.1',
  API_PORT: '4000',
  API_PUBLIC_URL: 'http://localhost:4000',
  APP_BASE_URL: 'http://localhost:3000',
  MCP_PUBLIC_URL: 'http://localhost:4000/mcp',
  DATABASE_URL: 'postgres://pine:pinedev@localhost:5432/pine_connect',
  REDIS_URL: 'redis://localhost:6379',
  KEYCLOAK_ISSUER_URL: 'http://localhost:8080/realms/pine-connect',
  KEYCLOAK_CLIENT_ID: 'pine-connect-web',
  KEYCLOAK_CLIENT_SECRET: 'local-secret',
  AUTH_MODE: 'dev',
  SESSION_SECRET: 'local-development-session-secret-change-me-0001',
  TOKEN_ENCRYPTION_MODE: 'local',
  TOKEN_ENCRYPTION_LOCAL_SECRET: 'local-development-vault-secret-change-me-0001',
  TOKEN_ENCRYPTION_KEY_VERSION: 'local-v1',
  LOG_LEVEL: 'debug',
  LOGGING_ENABLED: 'false',
};

function buildProductionEnv(
  overrides: Record<string, string | undefined> = {},
): Record<string, string | undefined> {
  return {
    PINE_ENV: 'prod',
    NODE_ENV: 'production',
    API_HOST: '0.0.0.0',
    API_PORT: '4000',
    API_PUBLIC_URL: 'https://api.example.com',
    APP_BASE_URL: 'https://app.example.com',
    MCP_PUBLIC_URL: 'https://api.example.com/mcp',
    DATABASE_URL: 'postgres://pine_user:pine_password@db.example.com:5432/pine_connect',
    REDIS_URL: 'rediss://redis.example.com:6379',
    KEYCLOAK_ISSUER_URL: 'https://idp.example.com/realms/mcp-nexus',
    KEYCLOAK_CLIENT_ID: 'mcp-nexus-api',
    KEYCLOAK_CLIENT_SECRET: 'synthetic-client-credential-value',
    AUTH_MODE: 'keycloak',
    LOG_LEVEL: 'info',
    LOGGING_ENABLED: 'true',
    SESSION_SECRET: 'synthetic-session-credential-value-32chars',
    SESSION_COOKIE_SECURE: 'true',
    TOKEN_ENCRYPTION_MODE: 'kms',
    TOKEN_ENCRYPTION_KMS_PROVIDER: 'aws',
    TOKEN_ENCRYPTION_KMS_KEY_ID: 'alias/mcp-nexus-prod',
    TOKEN_ENCRYPTION_KEY_VERSION: '2026-05',
    IMMUTABLE_AUDIT_SINK: 'file',
    IMMUTABLE_AUDIT_FAIL_CLOSED: 'true',
    IMMUTABLE_AUDIT_FILE_PATH: '/var/log/mcp-nexus/immutable-audit.jsonl',
    ALERT_SINK: 'file',
    ALERT_FILE_PATH: '/var/log/mcp-nexus/alerts.jsonl',
    ALLOW_NO_AUTH_MCP: 'false',
    RUNTIME_SAFETY_POLICY_SOURCE: 'database',
    RUNTIME_SAFETY_COUNTER_ADAPTER: 'redis',
    HIGH_RISK_CONFIRMATION_ENABLED: 'true',
    HIGH_RISK_CONFIRMATION_STORE: 'redis',
    HIGH_RISK_CONFIRMATION_BASE_URL: 'https://app.example.com',
    MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER: 'bullmq',
    PROVIDER_OAUTH_CONFIGS_JSON: '{}',
    ...overrides,
  };
}

const nonLocalHttpsUrls = {
  MCP_PUBLIC_URL: 'https://api.pineconnect.example/mcp',
  KEYCLOAK_ISSUER_URL: 'https://auth.pineconnect.example/realms/pine-connect',
};

const prodRuntimeSafetyEnv = {
  ...validEnv,
  PINE_ENV: 'prod',
  NODE_ENV: 'production',
  DATABASE_URL: 'postgres://pine_user:pine_password@db.pineconnect.example:5432/pine_connect',
  REDIS_URL: 'rediss://redis.pineconnect.example:6379',
  AUTH_MODE: 'keycloak',
  KEYCLOAK_CLIENT_SECRET: 'synthetic-keycloak-credential-value',
  LOG_LEVEL: 'info',
  LOGGING_ENABLED: 'true',
  SESSION_SECRET: 'synthetic-session-credential-value-32chars',
  SESSION_COOKIE_SECURE: 'true',
  APP_BASE_URL: 'https://app.pineconnect.example',
  API_PUBLIC_URL: 'https://api.pineconnect.example',
  ...nonLocalHttpsUrls,
  TOKEN_ENCRYPTION_MODE: 'kms',
  TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
  TOKEN_ENCRYPTION_KEY_VERSION: 'prod-v1',
  TOKEN_ENCRYPTION_KMS_PROVIDER: 'aws',
  TOKEN_ENCRYPTION_KMS_KEY_ID: 'arn:aws:kms:ap-south-1:123456789012:key/prod-key',
};

const prodEnvWithRuntimeSafety = {
  ...prodRuntimeSafetyEnv,
  RUNTIME_SAFETY_POLICY_SOURCE: 'database',
  RUNTIME_SAFETY_COUNTER_ADAPTER: 'redis',
  IMMUTABLE_AUDIT_SINK: 'file',
  IMMUTABLE_AUDIT_FAIL_CLOSED: 'true',
  IMMUTABLE_AUDIT_FILE_PATH: '/var/lib/pine-connect/audit/immutable-audit.jsonl',
  ALERT_SINK: 'file',
  ALERT_FILE_PATH: '/var/log/pine-connect/audit-alerts.jsonl',
};

describe('loadConfigFromEnv', () => {
  it('exposes provider OAuth revocation URLs as required nullable runtime config', () => {
    expectTypeOf<ProviderOAuthRuntimeConfig['revocationUrl']>().toEqualTypeOf<string | null>();
  });

  it('parses a complete local environment', () => {
    const config = loadConfigFromEnv(validEnv);

    expect(config.environment).toBe('local');
    expect(config.api.port).toBe(4000);
    expect(config.auth.mode).toBe('dev');
    expect(config.logging.enabled).toBe(false);
    expect(config.urls.appBaseUrl).toBe('http://localhost:3000');
  });

  it('accepts safe production deployment configuration', () => {
    const config = loadConfigFromEnv(buildProductionEnv());

    expect(config.environment).toBe('prod');
    expect(config.auth.mode).toBe('keycloak');
    expect(config.urls.apiPublicUrl).toBe('https://api.example.com');
    expect(config.urls.mcpPublicUrl).toBe('https://api.example.com/mcp');
  });

  it('accepts public production DNS names that start with fd', () => {
    const config = loadConfigFromEnv(
      buildProductionEnv({
        API_PUBLIC_URL: 'https://fd-api.example.com',
        MCP_PUBLIC_URL: 'https://fd-api.example.com/mcp',
      }),
    );

    expect(config.urls.apiPublicUrl).toBe('https://fd-api.example.com');
    expect(config.urls.mcpPublicUrl).toBe('https://fd-api.example.com/mcp');
  });

  it('accepts safe production secret values that contain non-placeholder words', () => {
    const config = loadConfigFromEnv(
      buildProductionEnv({
        KEYCLOAK_CLIENT_SECRET: 'generated-your-service-credential-value',
        SESSION_SECRET: 'generated-your-service-session-credential-value-32chars',
        TOKEN_ENCRYPTION_KMS_KEY_ID: 'alias/prod-kms-key-id',
      }),
    );

    expect(config.keycloak.clientSecret).toBe('generated-your-service-credential-value');
    expect(config.session.secret).toBe('generated-your-service-session-credential-value-32chars');
    expect(config.vault.kms?.keyId).toBe('alias/prod-kms-key-id');

    const configWithReferenceNames = loadConfigFromEnv(
      buildProductionEnv({
        KEYCLOAK_CLIENT_SECRET: 'prod-keycloak-client-secret-reference-32',
        TOKEN_ENCRYPTION_KMS_KEY_ID: 'alias/prod-your-service-key',
      }),
    );

    expect(configWithReferenceNames.keycloak.clientSecret).toBe(
      'prod-keycloak-client-secret-reference-32',
    );
    expect(configWithReferenceNames.vault.kms?.keyId).toBe('alias/prod-your-service-key');
  });

  it('accepts safe UAT deployment public URLs with lower-environment adapters', () => {
    const config = loadConfigFromEnv(
      buildProductionEnv({
        PINE_ENV: 'uat',
        IMMUTABLE_AUDIT_SINK: 'memory',
        IMMUTABLE_AUDIT_FAIL_CLOSED: 'false',
        IMMUTABLE_AUDIT_FILE_PATH: undefined,
        ALERT_SINK: 'memory',
        ALERT_FILE_PATH: undefined,
        MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER: 'memory',
        RUNTIME_SAFETY_POLICY_SOURCE: 'none',
      }),
    );

    expect(config.environment).toBe('uat');
    expect(config.urls.apiPublicUrl).toBe('https://api.example.com');
    expect(config.urls.mcpPublicUrl).toBe('https://api.example.com/mcp');
    expect(config.audit.immutable.sink).toBe('memory');
  });

  const unsafeProductionCases: ReadonlyArray<{
    readonly name: string;
    readonly overrides: Record<string, string | undefined>;
    readonly expectedMessage: RegExp;
  }> = [
    {
      name: 'dev auth',
      overrides: { AUTH_MODE: 'dev' },
      expectedMessage: /AUTH_MODE must use production authentication/u,
    },
    {
      name: 'localhost API public URL',
      overrides: { API_PUBLIC_URL: 'https://localhost:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'private API public URL',
      overrides: { API_PUBLIC_URL: 'https://10.0.0.5:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'loopback IPv4 API public URL',
      overrides: { API_PUBLIC_URL: 'https://127.0.0.1:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'wildcard bind API public URL',
      overrides: { API_PUBLIC_URL: 'https://0.0.0.0:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'loopback IPv6 API public URL',
      overrides: { API_PUBLIC_URL: 'https://[::1]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'local TLD API public URL',
      overrides: { API_PUBLIC_URL: 'https://api.example.local' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'test TLD API public URL',
      overrides: { API_PUBLIC_URL: 'https://api.example.test' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'container-only API public URL',
      overrides: { API_PUBLIC_URL: 'https://host.docker.internal:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'single-label API public URL',
      overrides: { API_PUBLIC_URL: 'https://api:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'single-label app URL',
      overrides: { APP_BASE_URL: 'https://app' },
      expectedMessage: /APP_BASE_URL must use a public production hostname/u,
    },
    {
      name: 'single-label MCP public URL',
      overrides: { MCP_PUBLIC_URL: 'https://mcp/mcp' },
      expectedMessage: /MCP_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'single-label Keycloak issuer URL',
      overrides: { KEYCLOAK_ISSUER_URL: 'https://keycloak/realms/mcp-nexus' },
      expectedMessage: /KEYCLOAK_ISSUER_URL must use a public production hostname/u,
    },
    {
      name: 'single-label high-risk confirmation URL',
      overrides: { HIGH_RISK_CONFIRMATION_BASE_URL: 'https://confirm' },
      expectedMessage: /HIGH_RISK_CONFIRMATION_BASE_URL must use a public production hostname/u,
    },
    {
      name: 'invalid TLD API public URL',
      overrides: { API_PUBLIC_URL: 'https://api.example.invalid' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'credential-bearing API public URL',
      overrides: { API_PUBLIC_URL: 'https://user:pass@api.example.com' },
      expectedMessage: /API_PUBLIC_URL must not include credentials in production/u,
    },
    {
      name: 'credential-bearing app URL',
      overrides: { APP_BASE_URL: 'https://user:pass@app.example.com' },
      expectedMessage: /APP_BASE_URL must not include credentials in production/u,
    },
    {
      name: 'credential-bearing MCP public URL',
      overrides: { MCP_PUBLIC_URL: 'https://user:pass@api.example.com/mcp' },
      expectedMessage: /MCP_PUBLIC_URL must not include credentials in production/u,
    },
    {
      name: 'credential-bearing Keycloak issuer URL',
      overrides: { KEYCLOAK_ISSUER_URL: 'https://user:pass@idp.example.com/realms/mcp-nexus' },
      expectedMessage: /KEYCLOAK_ISSUER_URL must not include credentials in production/u,
    },
    {
      name: 'credential-bearing high-risk confirmation URL',
      overrides: { HIGH_RISK_CONFIRMATION_BASE_URL: 'https://user:pass@app.example.com' },
      expectedMessage: /HIGH_RISK_CONFIRMATION_BASE_URL must not include credentials in production/u,
    },
    {
      name: 'query-bearing API public URL',
      overrides: { API_PUBLIC_URL: 'https://api.example.com?code=abc123' },
      expectedMessage: /API_PUBLIC_URL must not include query strings or fragments in production/u,
    },
    {
      name: 'fragment-bearing app URL',
      overrides: { APP_BASE_URL: 'https://app.example.com#callback' },
      expectedMessage: /APP_BASE_URL must not include query strings or fragments in production/u,
    },
    {
      name: 'query-bearing Keycloak issuer URL',
      overrides: { KEYCLOAK_ISSUER_URL: 'https://idp.example.com/realms/mcp-nexus?token=abc123' },
      expectedMessage:
        /KEYCLOAK_ISSUER_URL must not include query strings or fragments in production/u,
    },
    {
      name: 'multiple trailing-dot invalid TLD API public URL',
      overrides: { API_PUBLIC_URL: 'https://api.example.invalid..:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'double-dot API public URL',
      overrides: { API_PUBLIC_URL: 'https://api..example.com:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'leading-dot API public URL',
      overrides: { API_PUBLIC_URL: 'https://.api.example.com:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'trailing-dot container-only API public URL',
      overrides: { API_PUBLIC_URL: 'https://host.docker.internal.:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'localhost subdomain API public URL',
      overrides: { API_PUBLIC_URL: 'https://api.localhost' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'trailing-dot localhost subdomain API public URL',
      overrides: { API_PUBLIC_URL: 'https://api.localhost.:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'localhost localdomain API public URL',
      overrides: { API_PUBLIC_URL: 'https://localhost.localdomain' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'trailing-dot localhost API public URL',
      overrides: { API_PUBLIC_URL: 'https://localhost.:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'trailing-dot local TLD API public URL',
      overrides: { API_PUBLIC_URL: 'https://api.example.local.:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'multiple trailing-dot local TLD API public URL',
      overrides: { API_PUBLIC_URL: 'https://api.example.local..:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'trailing-dot test TLD API public URL',
      overrides: { API_PUBLIC_URL: 'https://api.example.test.:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'carrier-grade NAT API public URL',
      overrides: { API_PUBLIC_URL: 'https://100.64.0.1:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'test-net 1 API public URL',
      overrides: { API_PUBLIC_URL: 'https://192.0.2.1:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'IETF protocol assignment API public URL',
      overrides: { API_PUBLIC_URL: 'https://192.0.0.1:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'IETF protocol assignment mid-range API public URL',
      overrides: { API_PUBLIC_URL: 'https://192.0.0.2:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'IETF protocol assignment all-zero API public URL',
      overrides: { API_PUBLIC_URL: 'https://192.0.0.0:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'non-global 192.0.0.8 API public URL',
      overrides: { API_PUBLIC_URL: 'https://192.0.0.8:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'NAT64 discovery API public URL',
      overrides: { API_PUBLIC_URL: 'https://192.0.0.170:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'benchmarking API public URL',
      overrides: { API_PUBLIC_URL: 'https://198.18.0.1:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: '6to4 relay anycast API public URL',
      overrides: { API_PUBLIC_URL: 'https://192.88.99.1:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'test-net 2 API public URL',
      overrides: { API_PUBLIC_URL: 'https://198.51.100.1:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'test-net 3 API public URL',
      overrides: { API_PUBLIC_URL: 'https://203.0.113.1:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'multicast API public URL',
      overrides: { API_PUBLIC_URL: 'https://224.0.0.1:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'ULA IPv6 API public URL',
      overrides: { API_PUBLIC_URL: 'https://[fd00::1]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'link-local IPv6 API public URL',
      overrides: { API_PUBLIC_URL: 'https://[fe80::1]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'non-fe80 link-local IPv6 API public URL',
      overrides: { API_PUBLIC_URL: 'https://[fe90::1]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'documentation IPv6 API public URL',
      overrides: { API_PUBLIC_URL: 'https://[2001:db8::1]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'multicast IPv6 API public URL',
      overrides: { API_PUBLIC_URL: 'https://[ff02::1]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'site-local IPv6 API public URL',
      overrides: { API_PUBLIC_URL: 'https://[fec0::1]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'discard-only IPv6 API public URL',
      overrides: { API_PUBLIC_URL: 'https://[100::1]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'benchmarking IPv6 API public URL',
      overrides: { API_PUBLIC_URL: 'https://[2001:2::1]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: '6to4 IPv6 API public URL',
      overrides: { API_PUBLIC_URL: 'https://[2002::1]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'IPv4-mapped loopback API public URL',
      overrides: { API_PUBLIC_URL: 'https://[::ffff:127.0.0.1]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'IPv4-mapped private class A API public URL',
      overrides: { API_PUBLIC_URL: 'https://[::ffff:10.0.0.5]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'IPv4-mapped private class C API public URL',
      overrides: { API_PUBLIC_URL: 'https://[::ffff:192.168.1.1]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'IPv4-mapped carrier-grade NAT API public URL',
      overrides: { API_PUBLIC_URL: 'https://[::ffff:6440:1]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'IPv4-compatible private API public URL',
      overrides: { API_PUBLIC_URL: 'https://[::c0a8:101]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'unspecified-adjacent IPv6 API public URL',
      overrides: { API_PUBLIC_URL: 'https://[::2]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'IPv4-mapped zero-word private API public URL',
      overrides: { API_PUBLIC_URL: 'https://[::ffff:0:10.0.0.5]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'NAT64 embedded private API public URL',
      overrides: { API_PUBLIC_URL: 'https://[64:ff9b::10.0.0.5]:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'multiple trailing-dot container-only API public URL',
      overrides: { API_PUBLIC_URL: 'https://host.docker.internal..:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'non-HTTPS API public URL',
      overrides: { API_PUBLIC_URL: 'http://api.example.invalid' },
      expectedMessage: /API_PUBLIC_URL must use https in production/u,
    },
    {
      name: 'non-HTTPS app URL',
      overrides: { APP_BASE_URL: 'http://app.example.invalid' },
      expectedMessage: /APP_BASE_URL must use https in production/u,
    },
    {
      name: 'non-HTTPS MCP public URL',
      overrides: { MCP_PUBLIC_URL: 'http://api.example.invalid/mcp' },
      expectedMessage: /MCP_PUBLIC_URL must use https in production/u,
    },
    {
      name: 'non-HTTPS Keycloak issuer URL',
      overrides: { KEYCLOAK_ISSUER_URL: 'http://idp.example.invalid/realms/mcp-nexus' },
      expectedMessage: /KEYCLOAK_ISSUER_URL must use https in production/u,
    },
    {
      name: 'non-HTTPS high-risk confirmation URL',
      overrides: { HIGH_RISK_CONFIRMATION_BASE_URL: 'http://app.example.invalid' },
      expectedMessage: /HIGH_RISK_CONFIRMATION_BASE_URL must use https in production/u,
    },
    {
      name: 'MCP URL without mcp path',
      overrides: { MCP_PUBLIC_URL: 'https://api.example.invalid' },
      expectedMessage: /MCP_PUBLIC_URL must end with \/mcp in production/u,
    },
    {
      name: 'MCP URL with trailing slash after mcp path',
      overrides: { MCP_PUBLIC_URL: 'https://api.example.com/mcp/' },
      expectedMessage: /MCP_PUBLIC_URL must end with \/mcp in production/u,
    },
    {
      name: 'MCP URL with query after mcp path',
      overrides: { MCP_PUBLIC_URL: 'https://api.example.com/mcp?debug=1' },
      expectedMessage: /MCP_PUBLIC_URL must end with \/mcp in production/u,
    },
    {
      name: 'MCP URL with fragment after mcp path',
      overrides: { MCP_PUBLIC_URL: 'https://api.example.com/mcp#debug' },
      expectedMessage: /MCP_PUBLIC_URL must end with \/mcp in production/u,
    },
    {
      name: 'MCP URL origin mismatch',
      overrides: { MCP_PUBLIC_URL: 'https://mcp.example.invalid/mcp' },
      expectedMessage: /MCP_PUBLIC_URL must use the same origin as API_PUBLIC_URL in production/u,
    },
    {
      name: 'no-auth MCP exposure',
      overrides: { ALLOW_NO_AUTH_MCP: 'true' },
      expectedMessage: /ALLOW_NO_AUTH_MCP must be disabled in prod/u,
    },
    {
      name: 'non-production node environment',
      overrides: { NODE_ENV: undefined },
      expectedMessage: /NODE_ENV must be production in prod/u,
    },
    {
      name: 'disabled production logging',
      overrides: { LOGGING_ENABLED: 'false' },
      expectedMessage: /LOGGING_ENABLED must be true in prod/u,
    },
    {
      name: 'silent production logging',
      overrides: { LOG_LEVEL: 'silent' },
      expectedMessage: /LOG_LEVEL must not be silent in prod/u,
    },
    {
      name: 'local token encryption',
      overrides: { TOKEN_ENCRYPTION_MODE: 'local' },
      expectedMessage: /TOKEN_ENCRYPTION_MODE must be kms in prod/u,
    },
    {
      name: 'fake KMS provider',
      overrides: { TOKEN_ENCRYPTION_KMS_PROVIDER: 'local-fake' },
      expectedMessage: /TOKEN_ENCRYPTION_KMS_PROVIDER must use a managed provider in prod/u,
    },
    {
      name: 'missing KMS key ID',
      overrides: { TOKEN_ENCRYPTION_KMS_KEY_ID: undefined },
      expectedMessage: /TOKEN_ENCRYPTION_KMS_KEY_ID is required in prod/u,
    },
    {
      name: 'placeholder KMS key ID',
      overrides: { TOKEN_ENCRYPTION_KMS_KEY_ID: 'replace-me-kms-key-id' },
      expectedMessage: /TOKEN_ENCRYPTION_KMS_KEY_ID must not use placeholder values in prod/u,
    },
    {
      name: 'documented placeholder KMS key ID',
      overrides: {
        TOKEN_ENCRYPTION_KMS_KEY_ID: '<secret-manager-reference-or-key-alias>',
      },
      expectedMessage: /TOKEN_ENCRYPTION_KMS_KEY_ID must not use placeholder values in prod/u,
    },
    {
      name: 'local fake KMS key ID',
      overrides: { TOKEN_ENCRYPTION_KMS_KEY_ID: 'local-fake-key' },
      expectedMessage: /TOKEN_ENCRYPTION_KMS_KEY_ID must not use placeholder values in prod/u,
    },
    {
      name: 'dummy KMS key ID',
      overrides: { TOKEN_ENCRYPTION_KMS_KEY_ID: 'dummy-kms-key-id' },
      expectedMessage: /TOKEN_ENCRYPTION_KMS_KEY_ID must not use placeholder values in prod/u,
    },
    {
      name: 'template variable KMS key ID',
      overrides: { TOKEN_ENCRYPTION_KMS_KEY_ID: 'YOUR_KMS_KEY_ID' },
      expectedMessage: /TOKEN_ENCRYPTION_KMS_KEY_ID must not use placeholder values in prod/u,
    },
    {
      name: 'env-var-name KMS key ID placeholder',
      overrides: { TOKEN_ENCRYPTION_KMS_KEY_ID: 'TOKEN_ENCRYPTION_KMS_KEY_ID' },
      expectedMessage: /TOKEN_ENCRYPTION_KMS_KEY_ID must not use placeholder values in prod/u,
    },
    {
      name: 'placeholder Keycloak client secret',
      overrides: { KEYCLOAK_CLIENT_SECRET: 'placeholder-client-secret-value' },
      expectedMessage: /KEYCLOAK_CLIENT_SECRET must not use placeholder values in prod/u,
    },
    {
      name: 'generic Keycloak client secret placeholder',
      overrides: { KEYCLOAK_CLIENT_SECRET: 'CLIENT_SECRET' },
      expectedMessage: /KEYCLOAK_CLIENT_SECRET must not use placeholder values in prod/u,
    },
    {
      name: 'dummy Keycloak client secret placeholder',
      overrides: { KEYCLOAK_CLIENT_SECRET: 'dummy' },
      expectedMessage: /KEYCLOAK_CLIENT_SECRET must not use placeholder values in prod/u,
    },
    {
      name: 'fake Keycloak client secret placeholder',
      overrides: { KEYCLOAK_CLIENT_SECRET: 'fake-client-secret-value' },
      expectedMessage: /KEYCLOAK_CLIENT_SECRET must not use placeholder values in prod/u,
    },
    {
      name: 'local Keycloak client secret placeholder',
      overrides: { KEYCLOAK_CLIENT_SECRET: 'local-secret' },
      expectedMessage: /KEYCLOAK_CLIENT_SECRET must not use placeholder values in prod/u,
    },
    {
      name: 'env-var-name Keycloak client secret placeholder',
      overrides: { KEYCLOAK_CLIENT_SECRET: 'KEYCLOAK_CLIENT_SECRET' },
      expectedMessage: /KEYCLOAK_CLIENT_SECRET must not use placeholder values in prod/u,
    },
    {
      name: 'placeholder session secret',
      overrides: { SESSION_SECRET: 'replace-me-session-credential-value-32chars' },
      expectedMessage: /SESSION_SECRET must not use placeholder values in prod/u,
    },
    {
      name: 'fake session secret placeholder',
      overrides: { SESSION_SECRET: 'fake-session-credential-value-32chars' },
      expectedMessage: /SESSION_SECRET must not use placeholder values in prod/u,
    },
    {
      name: 'env-var-name session secret placeholder',
      overrides: { SESSION_SECRET: 'SESSION_SECRET'.repeat(4) },
      expectedMessage: /SESSION_SECRET must not use placeholder values in prod/u,
    },
    {
      name: 'localhost database URL',
      overrides: { DATABASE_URL: 'postgres://pine_user:pine_password@localhost:5432/pine_connect' },
      expectedMessage: /DATABASE_URL must not use local or container-only hosts in prod/u,
    },
    {
      name: 'container database URL',
      overrides: {
        DATABASE_URL: 'postgres://pine_user:pine_password@host.docker.internal:5432/pine_connect',
      },
      expectedMessage: /DATABASE_URL must not use local or container-only hosts in prod/u,
    },
    {
      name: 'single-label database URL',
      overrides: { DATABASE_URL: 'postgres://pine_user:pine_password@postgres:5432/pine_connect' },
      expectedMessage: /DATABASE_URL must not use local or container-only hosts in prod/u,
    },
    {
      name: 'localhost Redis URL',
      overrides: { REDIS_URL: 'redis://localhost:6379' },
      expectedMessage: /REDIS_URL must not use local or container-only hosts in prod/u,
    },
    {
      name: 'container Redis URL',
      overrides: { REDIS_URL: 'rediss://host.docker.internal:6379' },
      expectedMessage: /REDIS_URL must not use local or container-only hosts in prod/u,
    },
    {
      name: 'single-label Redis URL',
      overrides: { REDIS_URL: 'rediss://redis:6379' },
      expectedMessage: /REDIS_URL must not use local or container-only hosts in prod/u,
    },
    {
      name: 'disabled runtime safety policy source',
      overrides: { RUNTIME_SAFETY_POLICY_SOURCE: 'none' },
      expectedMessage: /RUNTIME_SAFETY_POLICY_SOURCE must be database in prod/u,
    },
    {
      name: 'memory rate limit counter',
      overrides: { RUNTIME_SAFETY_COUNTER_ADAPTER: 'memory' },
      expectedMessage: /RUNTIME_SAFETY_COUNTER_ADAPTER must be redis in prod/u,
    },
    {
      name: 'memory high-risk confirmation store',
      overrides: { HIGH_RISK_CONFIRMATION_STORE: 'memory' },
      expectedMessage: /HIGH_RISK_CONFIRMATION_STORE must be redis in prod/u,
    },
    {
      name: 'memory endpoint validation queue',
      overrides: { MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER: 'memory' },
      expectedMessage: /MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER must be bullmq in prod/u,
    },
    {
      name: 'non-durable immutable audit',
      overrides: { IMMUTABLE_AUDIT_SINK: 'memory' },
      expectedMessage: /IMMUTABLE_AUDIT_SINK must be durable in prod/u,
    },
    {
      name: 'disabled immutable audit',
      overrides: { IMMUTABLE_AUDIT_SINK: 'disabled' },
      expectedMessage: /IMMUTABLE_AUDIT_SINK must be durable in prod/u,
    },
    {
      name: 'audit fail-closed disabled',
      overrides: { IMMUTABLE_AUDIT_FAIL_CLOSED: 'false' },
      expectedMessage: /IMMUTABLE_AUDIT_FAIL_CLOSED must be true in prod/u,
    },
    {
      name: 'non-durable alert sink',
      overrides: { ALERT_SINK: 'memory' },
      expectedMessage: /ALERT_SINK must be durable in prod/u,
    },
    {
      name: 'disabled alert sink',
      overrides: { ALERT_SINK: 'disabled' },
      expectedMessage: /ALERT_SINK must be durable in prod/u,
    },
    {
      name: 'high-risk confirmation URL origin mismatch',
      overrides: { HIGH_RISK_CONFIRMATION_BASE_URL: 'https://confirm.example.invalid' },
      expectedMessage:
        /HIGH_RISK_CONFIRMATION_BASE_URL must use the same origin as APP_BASE_URL in production/u,
    },
  ];

  it.each(unsafeProductionCases)(
    'rejects unsafe production config: $name',
    ({ overrides, expectedMessage }) => {
      expect(() => loadConfigFromEnv(buildProductionEnv(overrides))).toThrow(expectedMessage);
    },
  );

  const unsafeUatPublicUrlCases: ReadonlyArray<{
    readonly name: string;
    readonly overrides: Record<string, string | undefined>;
    readonly expectedMessage: RegExp;
  }> = [
    {
      name: 'localhost API public URL',
      overrides: { API_PUBLIC_URL: 'https://localhost:4000' },
      expectedMessage: /API_PUBLIC_URL must use a public production hostname/u,
    },
    {
      name: 'credential-bearing app URL',
      overrides: { APP_BASE_URL: 'https://user:pass@app.example.com' },
      expectedMessage: /APP_BASE_URL must not include credentials in production/u,
    },
    {
      name: 'fragment-bearing MCP public URL',
      overrides: { MCP_PUBLIC_URL: 'https://api.example.com/mcp#debug' },
      expectedMessage: /MCP_PUBLIC_URL must end with \/mcp in production/u,
    },
    {
      name: 'MCP URL origin mismatch',
      overrides: { MCP_PUBLIC_URL: 'https://mcp.example.com/mcp' },
      expectedMessage: /MCP_PUBLIC_URL must use the same origin as API_PUBLIC_URL in production/u,
    },
    {
      name: 'high-risk confirmation URL origin mismatch',
      overrides: { HIGH_RISK_CONFIRMATION_BASE_URL: 'https://confirm.example.com' },
      expectedMessage:
        /HIGH_RISK_CONFIRMATION_BASE_URL must use the same origin as APP_BASE_URL in production/u,
    },
    {
      name: 'localhost Keycloak issuer URL',
      overrides: { KEYCLOAK_ISSUER_URL: 'https://localhost:8080/realms/mcp-nexus' },
      expectedMessage: /KEYCLOAK_ISSUER_URL must use a public production hostname/u,
    },
  ];

  it.each(unsafeUatPublicUrlCases)(
    'rejects unsafe UAT public URL config: $name',
    ({ overrides, expectedMessage }) => {
      expect(() =>
        loadConfigFromEnv(
          buildProductionEnv({
            PINE_ENV: 'uat',
            IMMUTABLE_AUDIT_SINK: 'memory',
            IMMUTABLE_AUDIT_FAIL_CLOSED: 'false',
            IMMUTABLE_AUDIT_FILE_PATH: undefined,
            ALERT_SINK: 'memory',
            ALERT_FILE_PATH: undefined,
            MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER: 'memory',
            RUNTIME_SAFETY_POLICY_SOURCE: 'none',
            ...overrides,
          }),
        ),
      ).toThrow(expectedMessage);
    },
  );

  it('keeps local dev-auth and local public URLs available for local development', () => {
    const config = loadConfigFromEnv(validEnv);

    expect(config.environment).toBe('local');
    expect(config.auth.mode).toBe('dev');
    expect(config.urls.apiPublicUrl).toBe('http://localhost:4000');
  });

  it('loads provider runtime and audit settings with defaults', () => {
    const config = loadConfigFromEnv(validEnv);

    expect(config.audit.enabled).toBe(true);
    expect(config.audit.immutable).toEqual({
      sink: 'memory',
      failClosed: false,
      filePath: null,
    });
    expect(config.alerting).toEqual({
      sink: 'memory',
      filePath: null,
    });
    expect(config.provider.allowNoAuthMcp).toBe(false);
    expect(config.provider.callTimeoutMs).toBe(5000);
    expect(config.provider.callMaxRetries).toBe(1);
  });

  it('loads HTTP guardrail settings with defaults', () => {
    const config = loadConfigFromEnv(validEnv);

    expect(config.http).toEqual({
      bodyLimitBytes: 1_048_576,
      rateLimitEnabled: true,
      rateLimitMaxRequests: 600,
      rateLimitWindowSeconds: 60,
    });
  });

  it('loads configured HTTP guardrail settings', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      HTTP_BODY_LIMIT_BYTES: '2048',
      HTTP_RATE_LIMIT_ENABLED: 'false',
      HTTP_RATE_LIMIT_MAX_REQUESTS: '25',
      HTTP_RATE_LIMIT_WINDOW_SECONDS: '10',
    });

    expect(config.http).toEqual({
      bodyLimitBytes: 2048,
      rateLimitEnabled: false,
      rateLimitMaxRequests: 25,
      rateLimitWindowSeconds: 10,
    });
  });

  it('loads provider analytics defaults', () => {
    const config = loadConfigFromEnv(validEnv);

    expect(config.providerAnalytics).toEqual({
      retentionDays: 30,
      defaultBucket: 'day',
      maxBuckets: 90,
      exportEnabled: true,
      smallCountThreshold: 3,
    });
  });

  it('loads configured provider analytics settings', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      PROVIDER_ANALYTICS_RETENTION_DAYS: '14',
      PROVIDER_ANALYTICS_DEFAULT_BUCKET: 'hour',
      PROVIDER_ANALYTICS_MAX_BUCKETS: '168',
      PROVIDER_ANALYTICS_EXPORT_ENABLED: 'false',
      PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD: '0',
    });

    expect(config.providerAnalytics).toEqual({
      retentionDays: 14,
      defaultBucket: 'hour',
      maxBuckets: 168,
      exportEnabled: false,
      smallCountThreshold: 0,
    });
  });

  it('rejects provider analytics settings outside supported values', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PROVIDER_ANALYTICS_RETENTION_DAYS: '0',
      }),
    ).toThrow(/PROVIDER_ANALYTICS_RETENTION_DAYS/u);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PROVIDER_ANALYTICS_RETENTION_DAYS: '367',
      }),
    ).toThrow(/PROVIDER_ANALYTICS_RETENTION_DAYS/u);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PROVIDER_ANALYTICS_DEFAULT_BUCKET: 'week',
      }),
    ).toThrow(/PROVIDER_ANALYTICS_DEFAULT_BUCKET/u);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PROVIDER_ANALYTICS_MAX_BUCKETS: '0',
      }),
    ).toThrow(/PROVIDER_ANALYTICS_MAX_BUCKETS/u);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PROVIDER_ANALYTICS_MAX_BUCKETS: '745',
      }),
    ).toThrow(/PROVIDER_ANALYTICS_MAX_BUCKETS/u);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PROVIDER_ANALYTICS_EXPORT_ENABLED: 'yes',
      }),
    ).toThrow(/PROVIDER_ANALYTICS_EXPORT_ENABLED/u);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD: '-1',
      }),
    ).toThrow(/PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD/u);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD: '21',
      }),
    ).toThrow(/PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD/u);
  });

  it('loads local high-risk confirmation defaults', () => {
    const config = loadConfigFromEnv(validEnv);

    expect(config.highRiskConfirmation).toEqual({
      enabled: true,
      store: 'memory',
      ttlSeconds: 300,
      baseUrl: 'http://localhost:3000',
      requiredRiskLevels: ['high', 'restricted'],
    });
  });

  it('loads deterministic local MCP endpoint validation queue defaults', () => {
    const config = loadConfigFromEnv(validEnv);

    expect(config.endpointValidation).toEqual({
      queueAdapter: 'memory',
      queueName: 'pine-connect:mcp-endpoint-validation',
      workerConcurrency: 1,
      timeoutMs: 5000,
      maxRetries: 1,
      staleAfterSeconds: 86400,
    });
  });

  it('loads deterministic local MCP tool preview defaults', () => {
    const config = loadConfigFromEnv(validEnv);

    expect(config.toolPreview).toEqual({
      maxToolsPerRun: 100,
      maxDescriptionChars: 2000,
      maxSchemaBytes: 32768,
      maxDeveloperNotesChars: 2000,
      allowLowerEnvironmentPreviewWithoutValidation: true,
    });
  });

  it('defaults preview without validation to false outside local', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      PINE_ENV: 'dev',
      AUTH_MODE: 'keycloak',
      SESSION_COOKIE_SECURE: 'true',
      APP_BASE_URL: 'https://app.dev.pineconnect.example',
      API_PUBLIC_URL: 'https://api.dev.pineconnect.example',
      ...nonLocalHttpsUrls,
      TOKEN_ENCRYPTION_MODE: 'local',
    });

    expect(config.toolPreview.allowLowerEnvironmentPreviewWithoutValidation).toBe(false);
  });

  it('loads configured MCP tool preview limits', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      MCP_TOOL_PREVIEW_MAX_TOOLS_PER_RUN: '42',
      MCP_TOOL_PREVIEW_MAX_DESCRIPTION_CHARS: '512',
      MCP_TOOL_PREVIEW_MAX_SCHEMA_BYTES: '4096',
      MCP_TOOL_PREVIEW_MAX_DEVELOPER_NOTES_CHARS: '1024',
      MCP_TOOL_PREVIEW_ALLOW_LOWER_ENVIRONMENT_WITHOUT_VALIDATION: 'false',
    });

    expect(config.toolPreview).toEqual({
      maxToolsPerRun: 42,
      maxDescriptionChars: 512,
      maxSchemaBytes: 4096,
      maxDeveloperNotesChars: 1024,
      allowLowerEnvironmentPreviewWithoutValidation: false,
    });
  });

  it('validates MCP tool preview limit ranges', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        MCP_TOOL_PREVIEW_MAX_TOOLS_PER_RUN: '0',
      }),
    ).toThrow(/MCP_TOOL_PREVIEW_MAX_TOOLS_PER_RUN/u);
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        MCP_TOOL_PREVIEW_MAX_DESCRIPTION_CHARS: '79',
      }),
    ).toThrow(/MCP_TOOL_PREVIEW_MAX_DESCRIPTION_CHARS/u);
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        MCP_TOOL_PREVIEW_MAX_SCHEMA_BYTES: '255',
      }),
    ).toThrow(/MCP_TOOL_PREVIEW_MAX_SCHEMA_BYTES/u);
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        MCP_TOOL_PREVIEW_MAX_DEVELOPER_NOTES_CHARS: '79',
      }),
    ).toThrow(/MCP_TOOL_PREVIEW_MAX_DEVELOPER_NOTES_CHARS/u);
  });

  it('rejects preview without validation outside lower environments', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        MCP_TOOL_PREVIEW_ALLOW_LOWER_ENVIRONMENT_WITHOUT_VALIDATION: 'true',
      }),
    ).toThrow(/MCP_TOOL_PREVIEW_ALLOW_LOWER_ENVIRONMENT_WITHOUT_VALIDATION/u);
  });

  it('requires production MCP endpoint validation to use BullMQ', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER: 'memory',
      }),
    ).toThrow(/MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER=bullmq/u);
  });

  it('validates MCP endpoint validation queue ranges', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        MCP_ENDPOINT_VALIDATION_WORKER_CONCURRENCY: '0',
      }),
    ).toThrow(/MCP_ENDPOINT_VALIDATION_WORKER_CONCURRENCY/u);
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        MCP_ENDPOINT_VALIDATION_TIMEOUT_MS: '50',
      }),
    ).toThrow(/MCP_ENDPOINT_VALIDATION_TIMEOUT_MS/u);
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        MCP_ENDPOINT_VALIDATION_MAX_RETRIES: '9',
      }),
    ).toThrow(/MCP_ENDPOINT_VALIDATION_MAX_RETRIES/u);
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        MCP_ENDPOINT_VALIDATION_STALE_AFTER_SECONDS: '30',
      }),
    ).toThrow(/MCP_ENDPOINT_VALIDATION_STALE_AFTER_SECONDS/u);
  });

  it('defaults production high-risk confirmation storage to redis when enabled', () => {
    const config = loadConfigFromEnv(prodEnvWithRuntimeSafety);

    expect(config.highRiskConfirmation).toMatchObject({
      enabled: true,
      store: 'redis',
    });
  });

  it('rejects production high-risk confirmation memory storage when enabled', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        HIGH_RISK_CONFIRMATION_STORE: 'memory',
      }),
    ).toThrow(/HIGH_RISK_CONFIRMATION_STORE must use durable storage/u);
  });

  it('rejects NODE_ENV production high-risk confirmation memory storage when enabled', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        NODE_ENV: 'production',
        HIGH_RISK_CONFIRMATION_ENABLED: 'true',
        HIGH_RISK_CONFIRMATION_STORE: 'memory',
      }),
    ).toThrow(/HIGH_RISK_CONFIRMATION_STORE must use durable storage/u);
  });

  it('parses configured high-risk confirmation risk levels', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      HIGH_RISK_CONFIRMATION_REQUIRED_RISK_LEVELS: 'restricted, high',
    });

    expect(config.highRiskConfirmation.requiredRiskLevels).toEqual(['restricted', 'high']);
  });

  it('loads production immutable audit and alerting file sinks', () => {
    const config = loadConfigFromEnv(prodEnvWithRuntimeSafety);

    expect(config.audit.immutable).toEqual({
      sink: 'file',
      failClosed: true,
      filePath: '/var/lib/pine-connect/audit/immutable-audit.jsonl',
    });
    expect(config.alerting).toEqual({
      sink: 'file',
      filePath: '/var/log/pine-connect/audit-alerts.jsonl',
    });
  });

  it('requires production immutable audit to use the file sink', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        IMMUTABLE_AUDIT_SINK: 'memory',
      }),
    ).toThrow(/IMMUTABLE_AUDIT_SINK=file/u);
  });

  it('requires production immutable audit to fail closed', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        IMMUTABLE_AUDIT_FAIL_CLOSED: 'false',
      }),
    ).toThrow(/IMMUTABLE_AUDIT_FAIL_CLOSED=true/u);
  });

  it('requires production immutable audit file path', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        IMMUTABLE_AUDIT_FILE_PATH: undefined,
      }),
    ).toThrow(/IMMUTABLE_AUDIT_FILE_PATH/u);
  });

  it('requires production immutable audit file paths to be absolute', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        IMMUTABLE_AUDIT_FILE_PATH: 'var/lib/pine-connect/audit/immutable-audit.jsonl',
      }),
    ).toThrow(/IMMUTABLE_AUDIT_FILE_PATH.*absolute/u);
  });

  it('requires immutable audit file sinks to declare a file path in any environment', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        IMMUTABLE_AUDIT_SINK: 'file',
        IMMUTABLE_AUDIT_FILE_PATH: undefined,
      }),
    ).toThrow(/IMMUTABLE_AUDIT_FILE_PATH/u);
  });

  it('requires production alerting to use the file sink', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        ALERT_SINK: 'memory',
      }),
    ).toThrow(/ALERT_SINK=file/u);
  });

  it('requires production alerting file path', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        ALERT_FILE_PATH: undefined,
      }),
    ).toThrow(/ALERT_FILE_PATH/u);
  });

  it('requires production alert file paths to be absolute', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        ALERT_FILE_PATH: 'var/log/pine-connect/audit-alerts.jsonl',
      }),
    ).toThrow(/ALERT_FILE_PATH.*absolute/u);
  });

  it('requires alert file sinks to declare a file path in any environment', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        ALERT_SINK: 'file',
        ALERT_FILE_PATH: undefined,
      }),
    ).toThrow(/ALERT_FILE_PATH/u);
  });

  it('requires production to explicitly configure a rate-limit counter adapter', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        RUNTIME_SAFETY_COUNTER_ADAPTER: undefined,
      }),
    ).toThrow(/RUNTIME_SAFETY_COUNTER_ADAPTER/u);
  });

  it('requires production to use the database-backed runtime safety policy repository', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        RUNTIME_SAFETY_POLICY_SOURCE: 'none',
      }),
    ).toThrow(/RUNTIME_SAFETY_POLICY_SOURCE=database/u);
  });

  it('allows local and dev to use deterministic in-memory rate-limit counters', () => {
    const localConfig = loadConfigFromEnv({
      ...validEnv,
      RUNTIME_SAFETY_POLICY_SOURCE: 'database',
      RUNTIME_SAFETY_COUNTER_ADAPTER: 'memory',
    });
    const devConfig = loadConfigFromEnv({
      ...validEnv,
      PINE_ENV: 'dev',
      AUTH_MODE: 'keycloak',
      SESSION_COOKIE_SECURE: 'true',
      APP_BASE_URL: 'https://app.dev.pineconnect.example',
      API_PUBLIC_URL: 'https://api.dev.pineconnect.example',
      ...nonLocalHttpsUrls,
      TOKEN_ENCRYPTION_MODE: 'local',
      RUNTIME_SAFETY_POLICY_SOURCE: 'database',
      RUNTIME_SAFETY_COUNTER_ADAPTER: 'memory',
    });

    expect(localConfig.runtimeSafety.counterAdapter).toBe('memory');
    expect(devConfig.runtimeSafety.counterAdapter).toBe('memory');
  });

  it('does not hardcode production numeric rate-limit defaults in config output', () => {
    const config = loadConfigFromEnv({
      ...prodEnvWithRuntimeSafety,
    });

    expect(config.runtimeSafety).toEqual({
      policySource: 'database',
      counterAdapter: 'redis',
    });
  });

  it('parses provider OAuth configs from JSON', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
        'provider-auth-config:swiggy': {
          clientId: 'swiggy-client-id',
          clientSecret: 'swiggy-client-secret',
          authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
          tokenUrl: 'https://auth.swiggy.example/oauth/token',
          revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
          scopes: ['products.read'],
        },
      }),
    });

    expect(config.providerOAuth.configs['provider-auth-config:swiggy']).toMatchObject({
      clientId: 'swiggy-client-id',
      clientSecret: 'swiggy-client-secret',
      authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
      tokenUrl: 'https://auth.swiggy.example/oauth/token',
      revocationUrl: 'https://auth.swiggy.example/oauth/revoke',
      scopes: ['products.read'],
    });
  });

  it('defaults provider OAuth revocation URLs to null when omitted', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
        'provider-auth-config:swiggy': {
          clientId: 'swiggy-client-id',
          clientSecret: 'swiggy-client-secret',
          authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
          tokenUrl: 'https://auth.swiggy.example/oauth/token',
          scopes: ['products.read'],
        },
      }),
    });

    expect(config.providerOAuth.configs['provider-auth-config:swiggy']?.revocationUrl).toBeNull();
  });

  it('rejects provider OAuth config refs that do not match registry auth config refs', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
          'swiggy-provider': {
            clientId: 'swiggy-client-id',
            clientSecret: 'swiggy-client-secret',
            authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
            tokenUrl: 'https://auth.swiggy.example/oauth/token',
            scopes: ['products.read'],
          },
        }),
      }),
    ).toThrow(/PROVIDER_OAUTH_CONFIGS_JSON/u);
  });

  it('rejects provider OAuth config URLs with embedded credentials or non-http protocols', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
          'provider-auth-config:swiggy': {
            clientId: 'swiggy-client-id',
            clientSecret: 'swiggy-client-secret',
            authorizationUrl: 'https://user:pass@auth.swiggy.example/oauth/authorize',
            tokenUrl: 'postgres://db.internal/token',
            scopes: ['products.read'],
          },
        }),
      }),
    ).toThrow(/PROVIDER_OAUTH_CONFIGS_JSON/u);
  });

  it('requires https provider OAuth URLs outside local', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'uat',
        AUTH_MODE: 'keycloak',
        TOKEN_ENCRYPTION_MODE: 'kms',
        TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
        TOKEN_ENCRYPTION_KMS_PROVIDER: 'aws',
        TOKEN_ENCRYPTION_KMS_KEY_ID: 'arn:aws:kms:ap-south-1:123456789012:key/uat-key',
        SESSION_COOKIE_SECURE: 'true',
        APP_BASE_URL: 'https://app.uat.pineconnect.example',
        API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
        MCP_PUBLIC_URL: 'https://api.uat.pineconnect.example/mcp',
        KEYCLOAK_ISSUER_URL: 'https://auth.uat.pineconnect.example/realms/pine-connect',
        PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
          'provider-auth-config:swiggy': {
            clientId: 'swiggy-client-id',
            clientSecret: 'swiggy-client-secret',
            authorizationUrl: 'http://auth.swiggy.example/oauth/authorize',
            tokenUrl: 'http://auth.swiggy.example/oauth/token',
            scopes: ['products.read'],
          },
        }),
      }),
    ).toThrow(/PROVIDER_OAUTH_CONFIGS_JSON/u);
  });

  it('requires https provider OAuth revocation URLs outside local', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
          'provider-auth-config:swiggy': {
            clientId: 'swiggy-client-id',
            clientSecret: 'swiggy-client-secret',
            authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
            tokenUrl: 'https://auth.swiggy.example/oauth/token',
            revocationUrl: 'http://auth.swiggy.example/oauth/revoke',
            scopes: ['products.read'],
          },
        }),
      }),
    ).toThrow(/PROVIDER_OAUTH_CONFIGS_JSON/u);
  });

  it('rejects private provider OAuth runtime URLs in production', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
          'provider-auth-config:swiggy': {
            clientId: 'swiggy-client-id',
            clientSecret: 'swiggy-live-credential-value',
            authorizationUrl: 'https://localhost/oauth/authorize',
            tokenUrl: 'https://127.0.0.1/oauth/token',
            revocationUrl: 'https://10.0.0.5/oauth/revoke',
            scopes: ['products.read'],
          },
        }),
      }),
    ).toThrow(/PROVIDER_OAUTH_CONFIGS_JSON URLs must use public production hostnames/u);
  });

  it('rejects provider OAuth placeholder client secrets in production', () => {
    const unsafeSecretValues = ['placeholder-client-secret-value', 'local', 'template'];

    for (const clientSecret of unsafeSecretValues) {
      expect(() =>
        loadConfigFromEnv({
          ...prodEnvWithRuntimeSafety,
          PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
            'provider-auth-config:swiggy': {
              clientId: 'swiggy-client-id',
              clientSecret,
              authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
              tokenUrl: 'https://auth.swiggy.example/oauth/token',
              scopes: ['products.read'],
            },
          }),
        }),
      ).toThrow(/PROVIDER_OAUTH_CONFIGS_JSON client secrets must not use placeholder values/u);
    }
  });

  it('rejects localhost.localdomain DB and Redis endpoints in production', () => {
    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        DATABASE_URL: 'postgres://pine:pine@localhost.localdomain:5432/pine_connect',
      }),
    ).toThrow(/DATABASE_URL must (?:not use local or container-only hosts|use a managed non-local production host)/u);

    expect(() =>
      loadConfigFromEnv({
        ...prodEnvWithRuntimeSafety,
        REDIS_URL: 'rediss://localhost.localdomain:6379',
      }),
    ).toThrow(/REDIS_URL must (?:not use local or container-only hosts|use a managed non-local production host)/u);
  });

  it('allows local no-auth MCP exposure and disabled audit only in local', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      AUDIT_ENABLED: 'false',
      ALLOW_NO_AUTH_MCP: 'true',
      PROVIDER_CALL_TIMEOUT_MS: '100',
      PROVIDER_CALL_MAX_RETRIES: '0',
    });

    expect(config.audit.enabled).toBe(false);
    expect(config.provider.allowNoAuthMcp).toBe(true);
    expect(config.provider.callTimeoutMs).toBe(100);
    expect(config.provider.callMaxRetries).toBe(0);
  });

  it('allows no-auth MCP exposure in dev with audit enabled', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      PINE_ENV: 'dev',
      AUTH_MODE: 'keycloak',
      SESSION_COOKIE_SECURE: 'true',
      APP_BASE_URL: 'https://app.dev.pineconnect.example',
      API_PUBLIC_URL: 'https://api.dev.pineconnect.example',
      ...nonLocalHttpsUrls,
      TOKEN_ENCRYPTION_MODE: 'local',
      ALLOW_NO_AUTH_MCP: 'true',
    });

    expect(config.provider.allowNoAuthMcp).toBe(true);
  });

  it('rejects no-auth MCP exposure outside local and dev', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'prod',
        NODE_ENV: 'production',
        AUTH_MODE: 'keycloak',
        SESSION_COOKIE_SECURE: 'true',
        APP_BASE_URL: 'https://app.pineconnect.example',
        API_PUBLIC_URL: 'https://api.pineconnect.example',
        ...nonLocalHttpsUrls,
        TOKEN_ENCRYPTION_MODE: 'kms',
        TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
        TOKEN_ENCRYPTION_KMS_PROVIDER: 'aws',
        TOKEN_ENCRYPTION_KMS_KEY_ID: 'arn:aws:kms:ap-south-1:123456789012:key/prod-key',
        ALLOW_NO_AUTH_MCP: 'true',
      }),
    ).toThrow(/ALLOW_NO_AUTH_MCP must be disabled outside local or dev/u);
  });

  it('rejects disabled audit outside local', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'uat',
        AUTH_MODE: 'keycloak',
        SESSION_COOKIE_SECURE: 'true',
        APP_BASE_URL: 'https://app.uat.pineconnect.example',
        API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
        ...nonLocalHttpsUrls,
        TOKEN_ENCRYPTION_MODE: 'kms',
        TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
        TOKEN_ENCRYPTION_KMS_PROVIDER: 'aws',
        TOKEN_ENCRYPTION_KMS_KEY_ID: 'arn:aws:kms:ap-south-1:123456789012:key/uat-key',
        AUDIT_ENABLED: 'false',
      }),
    ).toThrow(/AUDIT_ENABLED must remain enabled outside local development/u);
  });

  it('rejects provider call timeout and retry values outside supported ranges', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PROVIDER_CALL_TIMEOUT_MS: '99',
      }),
    ).toThrow(/PROVIDER_CALL_TIMEOUT_MS/);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PROVIDER_CALL_TIMEOUT_MS: '30001',
      }),
    ).toThrow(/PROVIDER_CALL_TIMEOUT_MS/);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PROVIDER_CALL_MAX_RETRIES: '4',
      }),
    ).toThrow(/PROVIDER_CALL_MAX_RETRIES/);
  });

  it('rejects HTTP guardrail settings outside supported ranges', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        HTTP_BODY_LIMIT_BYTES: '1023',
      }),
    ).toThrow(/HTTP_BODY_LIMIT_BYTES/u);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        HTTP_RATE_LIMIT_MAX_REQUESTS: '0',
      }),
    ).toThrow(/HTTP_RATE_LIMIT_MAX_REQUESTS/u);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        HTTP_RATE_LIMIT_WINDOW_SECONDS: '0',
      }),
    ).toThrow(/HTTP_RATE_LIMIT_WINDOW_SECONDS/u);
  });

  it('loads auth session and public API settings', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      API_PUBLIC_URL: 'http://localhost:4000',
      SESSION_COOKIE_NAME: 'pine_connect_session',
      SESSION_SECRET: 'a'.repeat(64),
      SESSION_TTL_SECONDS: '3600',
      SESSION_COOKIE_SECURE: 'false',
      AUTH_STATE_TTL_SECONDS: '600',
    });

    expect(config.urls.apiPublicUrl).toBe('http://localhost:4000');
    expect(config.session.cookieName).toBe('pine_connect_session');
    expect(config.session.ttlSeconds).toBe(3600);
    expect(config.session.cookieSecure).toBe(false);
    expect(config.auth.stateTtlSeconds).toBe(600);
  });

  it('loads deep-link TTL settings', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      DEEP_LINK_TTL_SECONDS: '900',
    });

    expect(config.deepLinks.ttlSeconds).toBe(900);
  });

  it('loads MCP OAuth TTL settings', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      MCP_OAUTH_AUTH_CODE_TTL_SECONDS: '180',
      MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS: '900',
    });

    expect(config.mcpOAuth.authCodeTtlSeconds).toBe(180);
    expect(config.mcpOAuth.accessTokenTtlSeconds).toBe(900);
  });

  it('loads local vault encryption settings and returns config.vault exactly', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      TOKEN_ENCRYPTION_MODE: 'local',
      TOKEN_ENCRYPTION_LOCAL_SECRET: 'local-development-vault-secret-change-me-0001',
      TOKEN_ENCRYPTION_KEY_VERSION: 'local-v1',
    });

    expect(config.vault).toEqual({
      encryptionMode: 'local',
      localSecret: 'local-development-vault-secret-change-me-0001',
      keyVersion: 'local-v1',
      kms: null,
    });
  });

  it('requires KMS provider and key ID when vault encryption is kms', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'prod',
        NODE_ENV: 'production',
        AUTH_MODE: 'keycloak',
        SESSION_COOKIE_SECURE: 'true',
        APP_BASE_URL: 'https://app.pineconnect.example',
        API_PUBLIC_URL: 'https://api.pineconnect.example',
        ...nonLocalHttpsUrls,
        TOKEN_ENCRYPTION_MODE: 'kms',
        TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
        TOKEN_ENCRYPTION_KEY_VERSION: 'prod-v1',
        TOKEN_ENCRYPTION_KMS_PROVIDER: undefined,
        TOKEN_ENCRYPTION_KMS_KEY_ID: undefined,
      }),
    ).toThrow(/TOKEN_ENCRYPTION_KMS/u);
  });

  it('rejects blank KMS key IDs when vault encryption is kms', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'prod',
        NODE_ENV: 'production',
        AUTH_MODE: 'keycloak',
        SESSION_COOKIE_SECURE: 'true',
        APP_BASE_URL: 'https://app.pineconnect.example',
        API_PUBLIC_URL: 'https://api.pineconnect.example',
        ...nonLocalHttpsUrls,
        TOKEN_ENCRYPTION_MODE: 'kms',
        TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
        TOKEN_ENCRYPTION_KEY_VERSION: 'prod-v1',
        TOKEN_ENCRYPTION_KMS_PROVIDER: 'aws',
        TOKEN_ENCRYPTION_KMS_KEY_ID: '   ',
      }),
    ).toThrow(/TOKEN_ENCRYPTION_KMS_KEY_ID/u);
  });

  it('rejects fake KMS provider in production', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'prod',
        NODE_ENV: 'production',
        AUTH_MODE: 'keycloak',
        SESSION_COOKIE_SECURE: 'true',
        APP_BASE_URL: 'https://app.pineconnect.example',
        API_PUBLIC_URL: 'https://api.pineconnect.example',
        ...nonLocalHttpsUrls,
        TOKEN_ENCRYPTION_MODE: 'kms',
        TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
        TOKEN_ENCRYPTION_KEY_VERSION: 'prod-v1',
        TOKEN_ENCRYPTION_KMS_PROVIDER: 'local-fake',
        TOKEN_ENCRYPTION_KMS_KEY_ID: 'fake-prod-key',
      }),
    ).toThrow(/TOKEN_ENCRYPTION_KMS_PROVIDER must use a managed provider/u);
  });

  it('rejects fake KMS provider in UAT', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'uat',
        AUTH_MODE: 'keycloak',
        SESSION_COOKIE_SECURE: 'true',
        APP_BASE_URL: 'https://app.uat.pineconnect.example',
        API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
        ...nonLocalHttpsUrls,
        TOKEN_ENCRYPTION_MODE: 'kms',
        TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
        TOKEN_ENCRYPTION_KEY_VERSION: 'uat-v1',
        TOKEN_ENCRYPTION_KMS_PROVIDER: 'local-fake',
        TOKEN_ENCRYPTION_KMS_KEY_ID: 'fake-uat-key',
      }),
    ).toThrow(/TOKEN_ENCRYPTION_KMS_PROVIDER must use a managed provider/u);
  });

  it('loads fake KMS config in local for deterministic tests', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      TOKEN_ENCRYPTION_MODE: 'kms',
      TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
      TOKEN_ENCRYPTION_KEY_VERSION: 'fake-v1',
      TOKEN_ENCRYPTION_KMS_PROVIDER: 'local-fake',
      TOKEN_ENCRYPTION_KMS_KEY_ID: 'fake-local-key',
    });

    expect(config.vault).toEqual({
      encryptionMode: 'kms',
      localSecret: null,
      keyVersion: 'fake-v1',
      kms: {
        provider: 'local-fake',
        keyId: 'fake-local-key',
      },
    });
  });

  it('rejects local vault encryption outside local and dev', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'prod',
        NODE_ENV: 'production',
        AUTH_MODE: 'keycloak',
        SESSION_COOKIE_SECURE: 'true',
        APP_BASE_URL: 'https://app.pineconnect.example',
        API_PUBLIC_URL: 'https://api.pineconnect.example',
        ...nonLocalHttpsUrls,
        TOKEN_ENCRYPTION_MODE: 'local',
        TOKEN_ENCRYPTION_LOCAL_SECRET: 'local-development-vault-secret-change-me-0001',
        TOKEN_ENCRYPTION_KEY_VERSION: 'local-v1',
      }),
    ).toThrow(/TOKEN_ENCRYPTION_MODE must use managed encryption outside local or dev/);
  });

  it('does not include a too-short local vault secret in parse errors', () => {
    const providedSecret = 'short-local-secret';

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        TOKEN_ENCRYPTION_MODE: 'local',
        TOKEN_ENCRYPTION_LOCAL_SECRET: providedSecret,
        TOKEN_ENCRYPTION_KEY_VERSION: 'local-v1',
      }),
    ).toThrow(/TOKEN_ENCRYPTION_LOCAL_SECRET/);

    try {
      loadConfigFromEnv({
        ...validEnv,
        TOKEN_ENCRYPTION_MODE: 'local',
        TOKEN_ENCRYPTION_LOCAL_SECRET: providedSecret,
        TOKEN_ENCRYPTION_KEY_VERSION: 'local-v1',
      });
    } catch (error) {
      expect(String(error)).not.toContain(providedSecret);
    }
  });

  it('loads kms vault encryption settings in prod with no local secret', () => {
    const config = loadConfigFromEnv({
      ...prodEnvWithRuntimeSafety,
      TOKEN_ENCRYPTION_MODE: 'kms',
      TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
      TOKEN_ENCRYPTION_KEY_VERSION: 'prod-v1',
      TOKEN_ENCRYPTION_KMS_PROVIDER: 'aws',
      TOKEN_ENCRYPTION_KMS_KEY_ID: 'arn:aws:kms:ap-south-1:123456789012:key/prod-key',
    });

    expect(config.vault).toEqual({
      encryptionMode: 'kms',
      localSecret: null,
      keyVersion: 'prod-v1',
      kms: {
        provider: 'aws',
        keyId: 'arn:aws:kms:ap-south-1:123456789012:key/prod-key',
      },
    });
  });

  it('rejects weak session secrets', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        SESSION_SECRET: 'too-short',
      }),
    ).toThrow();
  });

  it('rejects auth TTL values below 60 seconds', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        SESSION_TTL_SECONDS: '59',
      }),
    ).toThrow(/SESSION_TTL_SECONDS/);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        AUTH_STATE_TTL_SECONDS: '59',
      }),
    ).toThrow(/AUTH_STATE_TTL_SECONDS/);
  });

  it('rejects deep-link TTL values below 60 seconds', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        DEEP_LINK_TTL_SECONDS: '59',
      }),
    ).toThrow(/DEEP_LINK_TTL_SECONDS/);
  });

  it('rejects MCP OAuth access-token TTL values below 60 seconds', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS: '59',
      }),
    ).toThrow(/MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS/);
  });

  it('rejects auth TTL values above 30 days', () => {
    const aboveThirtyDaysSeconds = String(60 * 60 * 24 * 30 + 1);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        SESSION_TTL_SECONDS: aboveThirtyDaysSeconds,
      }),
    ).toThrow(/SESSION_TTL_SECONDS/);

    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        AUTH_STATE_TTL_SECONDS: aboveThirtyDaysSeconds,
      }),
    ).toThrow(/AUTH_STATE_TTL_SECONDS/);
  });

  it('rejects secure session cookies on non-https app URLs outside local', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'uat',
        AUTH_MODE: 'keycloak',
        APP_BASE_URL: 'http://localhost:3000',
        API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
        ...nonLocalHttpsUrls,
        SESSION_COOKIE_SECURE: 'true',
      }),
    ).toThrow();
  });

  it('rejects secure session cookies on non-https API URLs outside local', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'uat',
        AUTH_MODE: 'keycloak',
        APP_BASE_URL: 'https://app.uat.pineconnect.example',
        API_PUBLIC_URL: 'http://api.uat.pineconnect.example',
        ...nonLocalHttpsUrls,
        SESSION_COOKIE_SECURE: 'true',
      }),
    ).toThrow(/API_PUBLIC_URL/);
  });

  it('rejects insecure session cookies outside local with HTTPS app and API URLs', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'prod',
        NODE_ENV: 'production',
        AUTH_MODE: 'keycloak',
        APP_BASE_URL: 'https://app.pineconnect.example',
        API_PUBLIC_URL: 'https://api.pineconnect.example',
        ...nonLocalHttpsUrls,
        SESSION_COOKIE_SECURE: 'false',
      }),
    ).toThrow(/SESSION_COOKIE_SECURE must be enabled outside local development/);
  });

  it('rejects mixed loopback hostnames for local insecure browser sessions', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        APP_BASE_URL: 'http://localhost:3000',
        API_PUBLIC_URL: 'http://127.0.0.1:4000',
        SESSION_COOKIE_SECURE: 'false',
      }),
    ).toThrow(/same loopback hostname/);
  });

  it('accepts non-local secure session cookies with HTTPS app and API URLs', () => {
    const config = loadConfigFromEnv({
      ...validEnv,
      PINE_ENV: 'dev',
      AUTH_MODE: 'keycloak',
      APP_BASE_URL: 'https://app.dev.pineconnect.example',
      API_PUBLIC_URL: 'https://api.dev.pineconnect.example',
      MCP_PUBLIC_URL: 'https://api.dev.pineconnect.example/mcp',
      KEYCLOAK_ISSUER_URL: 'https://auth.dev.pineconnect.example/realms/pine-connect',
      SESSION_COOKIE_SECURE: 'true',
    });

    expect(config.environment).toBe('dev');
    expect(config.auth.mode).toBe('keycloak');
    expect(config.session.cookieSecure).toBe(true);
    expect(config.urls.appBaseUrl).toBe('https://app.dev.pineconnect.example');
    expect(config.urls.apiPublicUrl).toBe('https://api.dev.pineconnect.example');
    expect(config.urls.mcpPublicUrl).toBe('https://api.dev.pineconnect.example/mcp');
  });

  it('rejects non-local public MCP URLs that are not HTTPS', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'dev',
        AUTH_MODE: 'keycloak',
        APP_BASE_URL: 'https://app.dev.pineconnect.example',
        API_PUBLIC_URL: 'https://api.dev.pineconnect.example',
        MCP_PUBLIC_URL: 'http://api.dev.pineconnect.example/mcp',
        KEYCLOAK_ISSUER_URL: 'https://auth.dev.pineconnect.example/realms/pine-connect',
        SESSION_COOKIE_SECURE: 'true',
      }),
    ).toThrow(/MCP_PUBLIC_URL/);
  });

  it('rejects non-local Keycloak issuer URLs that are not HTTPS', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'dev',
        AUTH_MODE: 'keycloak',
        APP_BASE_URL: 'https://app.dev.pineconnect.example',
        API_PUBLIC_URL: 'https://api.dev.pineconnect.example',
        MCP_PUBLIC_URL: 'https://api.dev.pineconnect.example/mcp',
        KEYCLOAK_ISSUER_URL: 'http://auth.dev.pineconnect.example/realms/pine-connect',
        SESSION_COOKIE_SECURE: 'true',
      }),
    ).toThrow(/KEYCLOAK_ISSUER_URL/);
  });

  it('rejects invalid public MCP URL values', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        MCP_PUBLIC_URL: 'localhost:4000/mcp',
      }),
    ).toThrow(/MCP_PUBLIC_URL/);
  });

  it('rejects API ports outside the TCP port range', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        API_PORT: '65536',
      }),
    ).toThrow(/API_PORT/);
  });

  it('rejects invalid database URL schemes', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        DATABASE_URL: 'mysql://pine:pinedev@localhost:3306/pine_connect',
      }),
    ).toThrow(/DATABASE_URL/);
  });

  it('rejects invalid Redis URL schemes', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        REDIS_URL: 'http://localhost:6379',
      }),
    ).toThrow(/REDIS_URL/);
  });

  it('requires Keycloak-backed auth outside local environment', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validEnv,
        PINE_ENV: 'prod',
        NODE_ENV: 'production',
        AUTH_MODE: 'dev',
        APP_BASE_URL: 'https://app.pineconnect.example',
        API_PUBLIC_URL: 'https://api.pineconnect.example',
        ...nonLocalHttpsUrls,
        SESSION_COOKIE_SECURE: 'true',
        TOKEN_ENCRYPTION_MODE: 'kms',
        TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
        TOKEN_ENCRYPTION_KMS_PROVIDER: 'aws',
        TOKEN_ENCRYPTION_KMS_KEY_ID: 'arn:aws:kms:ap-south-1:123456789012:key/prod-key',
      }),
    ).toThrow(/AUTH_MODE must use production authentication/);
  });
});
