import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { assertNoSensitivePhase10Evidence } from './phase-10-evidence-safety.mjs';

export const phase10OauthProtocolCheckIds = [
  'target_configuration',
  'oauth_protected_resource_metadata',
  'authorization_server_metadata',
  'www_authenticate_challenge',
  'dynamic_client_registration',
  'token_endpoint_safety',
];

export const defaultPhase10OauthProtocolValidationOutputPath =
  'docs/templates/phase-10-oauth-protocol-validation-evidence.md';

const defaultGeneratedAt = '2026-05-21T00:00:00.000Z';
const blockedStatus = 'blocked_missing_config';
const mcpProtocolVersion = '2025-11-25';

export async function buildPhase10OauthProtocolValidationReport(options = {}) {
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? process.env.PHASE10_VALIDATION_BASE_URL);
  const allowDcrMutation =
    options.allowDcrMutation ?? process.env.PHASE10_ALLOW_DCR_MUTATION === 'true';
  const generatedAt = options.generatedAt ?? defaultGeneratedAt;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const redirectUri = options.redirectUri ?? process.env.PHASE10_VALIDATION_REDIRECT_URI ?? '';

  if (!baseUrl) {
    const checks = phase10OauthProtocolCheckIds.map((id) => ({
      id,
      status: blockedStatus,
      evidence:
        id === 'target_configuration'
          ? 'Set PHASE10_VALIDATION_BASE_URL to run live OAuth and MCP protocol checks.'
          : 'Blocked because PHASE10_VALIDATION_BASE_URL is not configured.',
    }));
    const markdown = renderReport({ checks, generatedAt, status: blockedStatus });
    assertNoSensitivePhase10OauthProtocolEvidence(markdown);
    return { checks, generatedAt, markdown, status: blockedStatus };
  }

  if (typeof fetchImpl !== 'function') {
    throw new Error('Phase 10 OAuth protocol validation requires a fetch implementation.');
  }

  const checks = [];
  try {
    checks.push({
      id: 'target_configuration',
      status: 'automated_pass',
      evidence: `Configured validation target ${safeOrigin(baseUrl)}.`,
    });

    const protectedResource = await validateProtectedResourceMetadata(fetchImpl, baseUrl);
    checks.push(protectedResource.check);

    const authorizationServer = await validateAuthorizationServerMetadata(fetchImpl, protectedResource.metadata);
    checks.push(authorizationServer.check);

    checks.push(await validateMcpChallenge(fetchImpl, baseUrl));
    checks.push(
      await validateDynamicClientRegistration(fetchImpl, authorizationServer.metadata, {
        allowDcrMutation,
        redirectUri,
      }),
    );
    checks.push(await validateTokenEndpointSafety(fetchImpl, authorizationServer.metadata));
  } catch (error) {
    if (!isConnectivityError(error)) {
      throw error;
    }
    const blockedChecks = buildUnreachableTargetChecks();
    const markdown = renderReport({ checks: blockedChecks, generatedAt, status: blockedStatus });
    assertNoSensitivePhase10OauthProtocolEvidence(markdown);
    return { checks: blockedChecks, generatedAt, markdown, status: blockedStatus };
  }

  const status = deriveOauthValidationStatus(checks);
  const markdown = renderReport({ checks, generatedAt, status });
  assertNoSensitivePhase10OauthProtocolEvidence(markdown);

  return { checks, generatedAt, markdown, status };
}

export async function runPhase10OauthProtocolValidationReport(options = {}) {
  const outputPath = options.outputPath ?? defaultPhase10OauthProtocolValidationOutputPath;
  const report = await buildPhase10OauthProtocolValidationReport(options);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, report.markdown, 'utf8');
  console.log(`Phase 10 OAuth protocol validation: ${report.status}`);
  console.log(`Wrote ${outputPath}`);
  return report;
}

export function assertNoSensitivePhase10OauthProtocolEvidence(value) {
  assertNoSensitivePhase10Evidence(value, 'OAuth protocol');
}

async function validateProtectedResourceMetadata(fetchImpl, baseUrl) {
  const response = await fetchImpl(`${baseUrl}/.well-known/oauth-protected-resource`, {
    headers: { accept: 'application/json' },
  });
  const metadata = await safeJson(response);
  const hasRequiredShape =
    response.status === 200 &&
    typeof metadata.resource === 'string' &&
    Array.isArray(metadata.authorization_servers) &&
    metadata.authorization_servers.length > 0;

  return {
    check: {
      id: 'oauth_protected_resource_metadata',
      status: hasRequiredShape ? 'automated_pass' : 'automated_fail',
      evidence: hasRequiredShape
        ? 'Protected resource metadata exposes resource and authorization server references.'
        : `Protected resource metadata returned HTTP ${response.status} or missing required fields.`,
    },
    metadata,
  };
}

async function validateAuthorizationServerMetadata(fetchImpl, protectedResourceMetadata) {
  const authorizationServerUrl = protectedResourceMetadata?.authorization_servers?.[0];
  if (typeof authorizationServerUrl !== 'string' || authorizationServerUrl.trim() === '') {
    return {
      check: {
        id: 'authorization_server_metadata',
        status: 'automated_fail',
        evidence: 'Protected resource metadata does not expose an authorization server reference.',
      },
      metadata: {},
    };
  }

  const response = await fetchImpl(buildAuthorizationServerMetadataUrl(authorizationServerUrl), {
    headers: { accept: 'application/json' },
  });
  const metadata = await safeJson(response);
  const hasRequiredShape =
    response.status === 200 &&
    typeof metadata.issuer === 'string' &&
    typeof metadata.authorization_endpoint === 'string' &&
    typeof metadata.token_endpoint === 'string' &&
    Array.isArray(metadata.response_types_supported) &&
    metadata.response_types_supported.includes('code') &&
    Array.isArray(metadata.code_challenge_methods_supported) &&
    metadata.code_challenge_methods_supported.includes('S256');

  return {
    check: {
      id: 'authorization_server_metadata',
      status: hasRequiredShape ? 'automated_pass' : 'automated_fail',
      evidence: hasRequiredShape
        ? 'Authorization server metadata exposes issuer, authorization endpoint, token endpoint, code response type, and S256 PKCE.'
        : `Authorization server metadata returned HTTP ${response.status} or missing required fields.`,
    },
    metadata,
  };
}

async function validateMcpChallenge(fetchImpl, baseUrl) {
  const response = await fetchImpl(`${baseUrl}/mcp`, {
    body: JSON.stringify({ id: 1, jsonrpc: '2.0', method: 'initialize', params: {} }),
    headers: {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      'mcp-protocol-version': mcpProtocolVersion,
    },
    method: 'POST',
  });
  const challenge = response.headers.get('www-authenticate') ?? '';
  const validChallenge =
    response.status === 401 &&
    /^Bearer\b/iu.test(challenge) &&
    /resource_metadata=/iu.test(challenge);

  return {
    id: 'www_authenticate_challenge',
    status: validChallenge ? 'automated_pass' : 'automated_fail',
    evidence: validChallenge
      ? 'Unauthenticated MCP access returns a Bearer challenge with resource metadata.'
      : `Unauthenticated MCP access returned HTTP ${response.status} without the expected challenge.`,
  };
}

async function validateDynamicClientRegistration(fetchImpl, metadata, options) {
  const registrationEndpoint = metadata?.registration_endpoint;
  if (typeof registrationEndpoint !== 'string' || registrationEndpoint.length === 0) {
    return {
      id: 'dynamic_client_registration',
      status: 'automated_fail',
      evidence: 'Authorization server metadata does not expose dynamic client registration.',
    };
  }

  if (!options.allowDcrMutation) {
    return {
      id: 'dynamic_client_registration',
      status: blockedStatus,
      evidence:
        'Set PHASE10_ALLOW_DCR_MUTATION=true to run dynamic client registration against a validation target.',
    };
  }

  if (!isSafeLoopbackRedirectUri(options.redirectUri)) {
    return {
      id: 'dynamic_client_registration',
      status: blockedStatus,
      evidence:
        'Set PHASE10_VALIDATION_REDIRECT_URI to a sanitized loopback OAuth callback before running dynamic client registration.',
    };
  }

  const response = await fetchImpl(registrationEndpoint, {
    body: JSON.stringify({
      client_name: 'MCP Nexus automated validation client',
      grant_types: ['authorization_code'],
      redirect_uris: [options.redirectUri],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  });
  const body = await safeJson(response);
  const accepted = response.status >= 200 && response.status < 300 && typeof body.client_id === 'string';

  return {
    id: 'dynamic_client_registration',
    status: accepted ? 'automated_pass' : 'automated_fail',
    evidence: accepted
      ? 'Dynamic client registration accepted sanitized metadata.'
      : `Dynamic client registration returned HTTP ${response.status}.`,
  };
}

async function validateTokenEndpointSafety(fetchImpl, metadata) {
  const tokenEndpoint = metadata?.token_endpoint;
  if (typeof tokenEndpoint !== 'string' || tokenEndpoint.length === 0) {
    return {
      id: 'token_endpoint_safety',
      status: 'automated_fail',
      evidence: 'Authorization server metadata does not expose a token endpoint.',
    };
  }

  const response = await fetchImpl(tokenEndpoint, {
    body: new URLSearchParams({ grant_type: 'authorization_code' }),
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    method: 'POST',
  });
  const safeRejection = response.status >= 400 && response.status < 500;

  return {
    id: 'token_endpoint_safety',
    status: safeRejection ? 'automated_pass' : 'automated_fail',
    evidence: safeRejection
      ? 'Token endpoint rejected malformed request safely.'
      : `Token endpoint returned HTTP ${response.status} for malformed request.`,
  };
}

async function safeJson(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

function normalizeBaseUrl(value) {
  if (typeof value !== 'string' || value.trim() === '') return '';
  try {
    const url = new URL(value.trim());
    url.search = '';
    url.hash = '';
    return url.toString().replace(/\/$/u, '');
  } catch {
    return value.trim().replace(/[?#].*$/u, '').replace(/\/$/u, '');
  }
}

function buildAuthorizationServerMetadataUrl(value) {
  const normalized = normalizeBaseUrl(value);
  if (normalized.endsWith('/.well-known/oauth-authorization-server')) {
    return normalized;
  }
  return `${normalized}/.well-known/oauth-authorization-server`;
}

function deriveOauthValidationStatus(checks) {
  if (checks.some((check) => check.status === 'automated_fail')) return 'automated_fail';
  if (checks.some((check) => check.status === blockedStatus)) return blockedStatus;
  return 'automated_pass';
}

function isSafeLoopbackRedirectUri(value) {
  if (typeof value !== 'string' || value.trim() === '') return false;
  try {
    const url = new URL(value);
    const loopbackHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
    return (
      url.protocol === 'http:' &&
      loopbackHosts.has(url.hostname) &&
      url.pathname.length > 1 &&
      url.search === '' &&
      url.hash === ''
    );
  } catch {
    return false;
  }
}

function safeOrigin(value) {
  try {
    return new URL(value).origin;
  } catch {
    return 'configured target';
  }
}

function buildUnreachableTargetChecks() {
  return phase10OauthProtocolCheckIds.map((id) => ({
    id,
    status: blockedStatus,
    evidence:
      id === 'target_configuration'
        ? 'The configured validation target was not reachable; verify PHASE10_VALIDATION_BASE_URL and network access.'
        : 'Blocked because the configured validation target was not reachable.',
  }));
}

function isConnectivityError(error) {
  if (error?.code === 'ERR_ASSERTION') return false;
  const message = String(error?.message ?? error);
  return /(?:fetch failed|network|econnrefused|enotfound|etimedout|econnreset|unreachable|could not connect|connect\b)/iu.test(
    message,
  );
}

function renderReport(input) {
  const lines = [
    '# Phase 10 OAuth Protocol Validation Evidence',
    '',
    `Generated: ${input.generatedAt}`,
    '',
    `Phase 10 OAuth protocol validation status: ${input.status}`,
    '',
    '| Check | Status | Evidence |',
    '| --- | --- | --- |',
  ];

  for (const check of input.checks) {
    lines.push(`| ${check.id} | ${check.status} | ${check.evidence} |`);
  }

  lines.push(
    '',
    '## Evidence boundary',
    '',
    'This report validates OAuth and MCP protocol behavior only. Hosted AI-client UI acceptance remains not validated by this automated check.',
    '',
  );

  return `${lines.join('\n')}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase10OauthProtocolValidationReport().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
