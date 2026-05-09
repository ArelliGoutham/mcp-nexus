import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('Swiggy live preflight blocks when required prerequisites are missing', async () => {
  const module = await import(`./swiggy-live-validation-report.mjs?blocked=${Date.now()}`);

  const preflight = module.buildSwiggyLivePreflight({
    PINE_ENV: 'uat',
    API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
    APP_BASE_URL: 'https://app.uat.pineconnect.example',
    AUTH_MODE: 'keycloak',
    AUDIT_ENABLED: 'true',
    LOGGING_ENABLED: 'true',
    TOKEN_ENCRYPTION_MODE: 'kms',
    SWIGGY_OAUTH_CLIENT_SECRET: 'super-secret-value',
  });

  assert.equal(preflight.status, 'blocked');
  assert.equal(
    preflight.checks.some((check) => check.id === 'swiggy_provider_slug'),
    true,
  );
  assert.equal(
    preflight.checks.some((check) => check.id === 'provider_oauth_client_id_present'),
    true,
  );
  assert.equal(
    preflight.checks.some((check) => check.id === 'swiggy_callback_allowlist'),
    true,
  );

  const report = module.formatSwiggyLivePreflightReport(preflight);
  assert.match(report, /Pine Connect Swiggy Live Validation Preflight/u);
  assert.match(report, /BLOCKED/u);
  assert.equal(report.includes('super-secret-value'), false);
  assert.equal(report.includes('SWIGGY_OAUTH_CLIENT_SECRET'), false);
});

test('Swiggy live preflight passes only with safe metadata and explicit confirmations', async () => {
  const module = await import(`./swiggy-live-validation-report.mjs?ready=${Date.now()}`);

  const preflight = module.buildSwiggyLivePreflight({
    PINE_ENV: 'uat',
    API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
    APP_BASE_URL: 'https://app.uat.pineconnect.example',
    AUTH_MODE: 'keycloak',
    AUDIT_ENABLED: 'true',
    LOGGING_ENABLED: 'true',
    ALLOW_NO_AUTH_MCP: 'false',
    TOKEN_ENCRYPTION_MODE: 'kms',
    SWIGGY_PROVIDER_SLUG: 'swiggy',
    SWIGGY_MCP_SERVER_SLUG: 'instamart',
    SWIGGY_APPROVED_TOOL_WIRE_NAME: 'swiggy_instamart__search_products',
    SWIGGY_BLOCKED_TOOL_WIRE_NAME: 'swiggy_instamart__place_order',
    SWIGGY_APPROVED_REQUIRED_SCOPE: 'products.read',
    SWIGGY_VALIDATION_OPERATOR: 'qa-operator',
    SWIGGY_AUTH_CONFIG_REF: 'provider-auth-config:swiggy',
    PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
      'provider-auth-config:swiggy': {
        clientId: 'live-client-id',
        clientSecret: 'live-client-secret',
        authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
        tokenUrl: 'https://auth.swiggy.example/oauth/token',
        scopes: ['products.read'],
      },
    }),
    SWIGGY_CALLBACK_ALLOWLIST_CONFIRMED: 'true',
    SWIGGY_MCP_ENDPOINT_ACTIVE_CONFIRMED: 'true',
    SWIGGY_LOW_RISK_TOOL_CONFIRMED: 'true',
  });

  assert.equal(preflight.status, 'ready');
  assert.equal(
    preflight.checks.every((check) => check.status === 'pass'),
    true,
  );

  const report = module.formatSwiggyLivePreflightReport(preflight);
  assert.match(report, /READY/u);
  assert.match(report, /swiggy\/instamart/u);
  assert.match(report, /swiggy_instamart__search_products/u);
  assert.equal(report.includes('live-client-id'), false);
  assert.equal(report.includes('live-client-secret'), false);
});

test('Swiggy live preflight blocks when provider OAuth runtime config is absent', async () => {
  const module = await import(`./swiggy-live-validation-report.mjs?oauth-missing=${Date.now()}`);

  const preflight = module.buildSwiggyLivePreflight({
    PINE_ENV: 'uat',
    API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
    APP_BASE_URL: 'https://app.uat.pineconnect.example',
    AUTH_MODE: 'keycloak',
    AUDIT_ENABLED: 'true',
    LOGGING_ENABLED: 'true',
    ALLOW_NO_AUTH_MCP: 'false',
    TOKEN_ENCRYPTION_MODE: 'kms',
    SWIGGY_PROVIDER_SLUG: 'swiggy',
    SWIGGY_MCP_SERVER_SLUG: 'instamart',
    SWIGGY_APPROVED_TOOL_WIRE_NAME: 'swiggy_instamart__search_products',
    SWIGGY_APPROVED_REQUIRED_SCOPE: 'products.read',
    SWIGGY_BLOCKED_TOOL_WIRE_NAME: 'swiggy_instamart__place_order',
    SWIGGY_VALIDATION_OPERATOR: 'qa-operator',
    SWIGGY_CALLBACK_ALLOWLIST_CONFIRMED: 'true',
    SWIGGY_MCP_ENDPOINT_ACTIVE_CONFIRMED: 'true',
    SWIGGY_LOW_RISK_TOOL_CONFIRMED: 'true',
  });

  assert.equal(preflight.status, 'blocked');
  assert.equal(
    preflight.checks.find((check) => check.id === 'provider_oauth_config_present')?.status,
    'fail',
  );
  assert.equal(
    preflight.checks.find((check) => check.id === 'provider_oauth_required_scope')?.status,
    'fail',
  );
});

test('Swiggy live preflight report rejects sensitive text', async () => {
  const module = await import(`./swiggy-live-validation-report.mjs?sensitive=${Date.now()}`);

  assert.throws(
    () =>
      module.formatSwiggyLivePreflightReport({
        status: 'ready',
        checks: [{ id: 'bad', label: 'authorization Bearer abc', status: 'pass' }],
        safeMetadata: {},
      }),
    /Swiggy validation report contains sensitive text/u,
  );
});

test('Swiggy live preflight report rejects provided credential values if they enter safe metadata', async () => {
  const module = await import(`./swiggy-live-validation-report.mjs?provided=${Date.now()}`);

  const preflight = module.buildSwiggyLivePreflight({
    PINE_ENV: 'uat',
    API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
    APP_BASE_URL: 'https://app.uat.pineconnect.example',
    AUTH_MODE: 'keycloak',
    AUDIT_ENABLED: 'true',
    LOGGING_ENABLED: 'true',
    ALLOW_NO_AUTH_MCP: 'false',
    TOKEN_ENCRYPTION_MODE: 'kms',
    SWIGGY_PROVIDER_SLUG: 'swiggy',
    SWIGGY_MCP_SERVER_SLUG: 'instamart',
    SWIGGY_APPROVED_TOOL_WIRE_NAME: 'swiggy_instamart__search_products',
    SWIGGY_BLOCKED_TOOL_WIRE_NAME: 'swiggy_instamart__place_order',
    SWIGGY_VALIDATION_OPERATOR: 'credential-value',
    SWIGGY_AUTH_CONFIG_REF: 'provider-auth-config:swiggy',
    PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
      'provider-auth-config:swiggy': {
        clientId: 'live-client-id',
        clientSecret: 'credential-value',
        authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
        tokenUrl: 'https://auth.swiggy.example/oauth/token',
        scopes: ['products.read'],
      },
    }),
    SWIGGY_CALLBACK_ALLOWLIST_CONFIRMED: 'true',
    SWIGGY_MCP_ENDPOINT_ACTIVE_CONFIRMED: 'true',
    SWIGGY_LOW_RISK_TOOL_CONFIRMED: 'true',
  });

  assert.throws(
    () => module.formatSwiggyLivePreflightReport(preflight),
    /Swiggy validation report contains sensitive text/u,
  );
});

test('Swiggy live preflight blocks when live runtime guardrails are omitted', async () => {
  const module = await import(`./swiggy-live-validation-report.mjs?guardrails=${Date.now()}`);

  const preflight = module.buildSwiggyLivePreflight({
    PINE_ENV: 'uat',
    API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
    APP_BASE_URL: 'https://app.uat.pineconnect.example',
    AUTH_MODE: 'keycloak',
    AUDIT_ENABLED: 'true',
    TOKEN_ENCRYPTION_MODE: 'kms',
    SWIGGY_PROVIDER_SLUG: 'swiggy',
    SWIGGY_MCP_SERVER_SLUG: 'instamart',
    SWIGGY_APPROVED_TOOL_WIRE_NAME: 'swiggy_instamart__search_products',
    SWIGGY_BLOCKED_TOOL_WIRE_NAME: 'swiggy_instamart__place_order',
    SWIGGY_VALIDATION_OPERATOR: 'qa-operator',
    SWIGGY_AUTH_CONFIG_REF: 'provider-auth-config:swiggy',
    PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
      'provider-auth-config:swiggy': {
        clientId: 'live-client-id',
        clientSecret: 'live-client-secret',
        authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
        tokenUrl: 'https://auth.swiggy.example/oauth/token',
        scopes: ['products.read'],
      },
    }),
    SWIGGY_CALLBACK_ALLOWLIST_CONFIRMED: 'true',
    SWIGGY_MCP_ENDPOINT_ACTIVE_CONFIRMED: 'true',
    SWIGGY_LOW_RISK_TOOL_CONFIRMED: 'true',
  });

  assert.equal(preflight.status, 'blocked');
  assert.equal(preflight.checks.find((check) => check.id === 'logging_enabled')?.status, 'fail');
  assert.equal(
    preflight.checks.find((check) => check.id === 'no_auth_mcp_disabled')?.status,
    'fail',
  );
});

test('Swiggy live preflight blocks unsafe public URL metadata', async () => {
  const module = await import(`./swiggy-live-validation-report.mjs?unsafe-url=${Date.now()}`);

  const preflight = module.buildSwiggyLivePreflight({
    PINE_ENV: 'uat',
    API_PUBLIC_URL: 'postgres://user:password@db.internal:5432/pine',
    APP_BASE_URL: 'https://app.uat.pineconnect.example?token=unsafe',
    AUTH_MODE: 'keycloak',
    AUDIT_ENABLED: 'true',
    LOGGING_ENABLED: 'true',
    ALLOW_NO_AUTH_MCP: 'false',
    TOKEN_ENCRYPTION_MODE: 'kms',
    SWIGGY_PROVIDER_SLUG: 'swiggy',
    SWIGGY_MCP_SERVER_SLUG: 'instamart',
    SWIGGY_APPROVED_TOOL_WIRE_NAME: 'swiggy_instamart__search_products',
    SWIGGY_BLOCKED_TOOL_WIRE_NAME: 'swiggy_instamart__place_order',
    SWIGGY_VALIDATION_OPERATOR: 'qa-operator',
    SWIGGY_AUTH_CONFIG_REF: 'provider-auth-config:swiggy',
    PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
      'provider-auth-config:swiggy': {
        clientId: 'live-client-id',
        clientSecret: 'live-client-secret',
        authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
        tokenUrl: 'https://auth.swiggy.example/oauth/token',
        scopes: ['products.read'],
      },
    }),
    SWIGGY_CALLBACK_ALLOWLIST_CONFIRMED: 'true',
    SWIGGY_MCP_ENDPOINT_ACTIVE_CONFIRMED: 'true',
    SWIGGY_LOW_RISK_TOOL_CONFIRMED: 'true',
  });

  assert.equal(preflight.status, 'blocked');
  assert.equal(preflight.safeMetadata.apiPublicUrl, '');
  assert.equal(preflight.safeMetadata.appBaseUrl, '');

  const report = module.formatSwiggyLivePreflightReport(preflight);
  assert.equal(report.includes('postgres://'), false);
  assert.equal(report.includes('password'), false);
  assert.equal(report.includes('token=unsafe'), false);
});

test('Swiggy live preflight CLI exits zero for ready config with short client id', () => {
  const scriptPath = fileURLToPath(new URL('./swiggy-live-validation-report.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [scriptPath], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PINE_ENV: 'uat',
      API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
      APP_BASE_URL: 'https://app.uat.pineconnect.example',
      AUTH_MODE: 'keycloak',
      AUDIT_ENABLED: 'true',
      LOGGING_ENABLED: 'true',
      ALLOW_NO_AUTH_MCP: 'false',
      TOKEN_ENCRYPTION_MODE: 'kms',
      SWIGGY_PROVIDER_SLUG: 'swiggy',
      SWIGGY_MCP_SERVER_SLUG: 'instamart',
      SWIGGY_APPROVED_TOOL_WIRE_NAME: 'swiggy_instamart__search_products',
      SWIGGY_BLOCKED_TOOL_WIRE_NAME: 'swiggy_instamart__place_order',
      SWIGGY_VALIDATION_OPERATOR: 'qa-operator',
      SWIGGY_AUTH_CONFIG_REF: 'provider-auth-config:swiggy',
      PROVIDER_OAUTH_CONFIGS_JSON: JSON.stringify({
        'provider-auth-config:swiggy': {
          clientId: 'id',
          clientSecret: 'live-client-secret',
          authorizationUrl: 'https://auth.swiggy.example/oauth/authorize',
          tokenUrl: 'https://auth.swiggy.example/oauth/token',
          scopes: ['products.read'],
        },
      }),
      SWIGGY_CALLBACK_ALLOWLIST_CONFIRMED: 'true',
      SWIGGY_MCP_ENDPOINT_ACTIVE_CONFIRMED: 'true',
      SWIGGY_LOW_RISK_TOOL_CONFIRMED: 'true',
    },
  });

  assert.equal(result.status, 0);
  assert.match(result.stdout, /Status: READY/u);
  assert.match(result.stdout, /Pine Connect Swiggy live validation preflight passed/u);
  assert.equal(result.stdout.includes('live-client-secret'), false);
  assert.equal(result.stderr, '');
});

test('Swiggy live preflight CLI exits nonzero for blocked config without stack traces', () => {
  const scriptPath = fileURLToPath(new URL('./swiggy-live-validation-report.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [scriptPath], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PINE_ENV: 'uat',
      API_PUBLIC_URL: 'https://api.uat.pineconnect.example',
      APP_BASE_URL: 'https://app.uat.pineconnect.example',
      AUTH_MODE: 'keycloak',
      AUDIT_ENABLED: 'true',
      TOKEN_ENCRYPTION_MODE: 'kms',
    },
  });

  assert.equal(result.status, 1);
  assert.match(result.stdout, /Status: BLOCKED/u);
  assert.equal(result.stderr.includes('at '), false);
});
