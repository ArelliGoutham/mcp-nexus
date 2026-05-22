import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { assertNoSensitivePhase10Evidence } from './phase-10-evidence-safety.mjs';

export const phase10RemoteMcpCheckIds = [
  'target_configuration',
  'auth_material_boundary',
  'remote_mcp_initialize',
  'remote_mcp_tools_list',
  'remote_mcp_safe_tool_call',
  'negative_missing_bearer',
  'negative_invalid_token_or_missing_scope',
  'negative_denied_tool',
  'negative_unavailable_target',
  'hosted_ai_client_ui_boundary',
];

export const defaultPhase10RemoteMcpClientOutputPath =
  'docs/templates/phase-10-remote-mcp-client-evidence.md';

const defaultGeneratedAt = '2026-05-21T00:00:00.000Z';
const hostedUiStatusValue = 'hosted_ui_not_validated';
const mcpProtocolVersion = '2025-11-25';

export async function buildPhase10RemoteMcpClientReport(options = {}) {
  const mcpUrl = normalizeUrl(options.mcpUrl ?? process.env.PHASE10_REMOTE_MCP_URL);
  const bearerToken = options.bearerToken ?? process.env.PHASE10_REMOTE_MCP_BEARER_TOKEN ?? '';
  const generatedAt = options.generatedAt ?? defaultGeneratedAt;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const safeToolName = options.safeToolName ?? process.env.PHASE10_REMOTE_MCP_SAFE_TOOL_NAME ?? '';
  const invalidBearerToken =
    options.invalidBearerToken ?? process.env.PHASE10_REMOTE_MCP_INVALID_BEARER_TOKEN ?? '';
  const deniedToolName = options.deniedToolName ?? process.env.PHASE10_REMOTE_MCP_DENIED_TOOL_NAME ?? '';
  const unavailableMcpUrl = normalizeUrl(
    options.unavailableMcpUrl ?? process.env.PHASE10_REMOTE_MCP_UNAVAILABLE_URL,
  );

  if (!mcpUrl) {
    const checks = phase10RemoteMcpCheckIds.map((id) => ({
      id,
      status: id === 'hosted_ai_client_ui_boundary' ? hostedUiStatusValue : 'blocked_missing_config',
      evidence:
        id === 'target_configuration'
          ? 'Set PHASE10_REMOTE_MCP_URL to run remote MCP client simulation.'
          : id === 'hosted_ai_client_ui_boundary'
            ? 'Hosted ChatGPT and Claude UI acceptance is not validated by this simulation.'
            : 'Blocked because PHASE10_REMOTE_MCP_URL is not configured.',
    }));
    const markdown = renderReport({
      checks,
      generatedAt,
      hostedUiStatus: hostedUiStatusValue,
      status: 'blocked_missing_config',
    });
    assertNoSensitivePhase10RemoteMcpEvidence(markdown);
    return { checks, generatedAt, hostedUiStatus: hostedUiStatusValue, markdown, status: 'blocked_missing_config' };
  }

  if (typeof fetchImpl !== 'function') {
    throw new Error('Phase 10 remote MCP client simulation requires a fetch implementation.');
  }

  const checks = [
    {
      id: 'target_configuration',
      status: 'protocol_boundary_pass',
      evidence: 'Remote MCP URL is configured for protocol boundary validation.',
    },
    {
      id: 'auth_material_boundary',
      status: bearerToken ? 'protocol_boundary_pass' : 'blocked_missing_config',
      evidence: bearerToken
        ? 'Bearer credential was supplied by the caller and was not serialized into evidence.'
        : 'Set PHASE10_REMOTE_MCP_BEARER_TOKEN to run authenticated remote MCP checks.',
    },
  ];

  let sessionId = '';
  if (bearerToken) {
    try {
      const initialize = await sendMcpRequest(fetchImpl, mcpUrl, bearerToken, {
        id: 1,
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          capabilities: {},
          clientInfo: { name: 'mcp-nexus-phase-10-validator', version: '0.0.0' },
          protocolVersion: mcpProtocolVersion,
        },
      });
      sessionId = initialize.response.headers.get('mcp-session-id') ?? '';
      const initializedNotification =
        initialize.response.status === 200
          ? await sendMcpNotification(
              fetchImpl,
              mcpUrl,
              bearerToken,
              {
                jsonrpc: '2.0',
                method: 'notifications/initialized',
                params: {},
              },
              { sessionId },
            )
          : null;
      const initializedNotificationAccepted =
        initializedNotification === null ||
        (initializedNotification.response.status >= 200 && initializedNotification.response.status < 400);
      checks.push({
        id: 'remote_mcp_initialize',
        status:
          initialize.response.status === 200 &&
          typeof initialize.body?.result?.protocolVersion === 'string' &&
          typeof initialize.body?.result?.serverInfo?.name === 'string' &&
          initializedNotificationAccepted
            ? 'protocol_boundary_pass'
            : 'automated_fail',
        evidence:
          initialize.response.status === 200 && initializedNotificationAccepted
            ? 'Remote MCP initialize returned protocol version and server info.'
            : `Remote MCP initialize returned HTTP ${initialize.response.status}.`,
      });

      const toolsList = await sendMcpRequest(
        fetchImpl,
        mcpUrl,
        bearerToken,
        {
          id: 2,
          jsonrpc: '2.0',
          method: 'tools/list',
          params: {},
        },
        { sessionId },
      );
      const tools = Array.isArray(toolsList.body?.result?.tools) ? toolsList.body.result.tools : [];
      const resolvedToolName = safeToolName;
      checks.push({
        id: 'remote_mcp_tools_list',
        status: toolsList.response.status === 200 && tools.length > 0 ? 'protocol_boundary_pass' : 'automated_fail',
        evidence:
          toolsList.response.status === 200 && tools.length > 0
            ? `Remote MCP tools/list returned ${tools.length} tool descriptor(s).`
            : `Remote MCP tools/list returned HTTP ${toolsList.response.status} or no tools.`,
      });

      const safeToolCall =
        resolvedToolName === ''
          ? null
          : await sendMcpRequest(
              fetchImpl,
              mcpUrl,
              bearerToken,
              {
                id: 3,
                jsonrpc: '2.0',
                method: 'tools/call',
                params: { arguments: {}, name: resolvedToolName },
              },
              { sessionId },
            );
      checks.push({
        id: 'remote_mcp_safe_tool_call',
        status:
          safeToolCall?.response.status === 200 && Array.isArray(safeToolCall.body?.result?.content)
            ? 'protocol_boundary_pass'
            : resolvedToolName === ''
              ? 'blocked_missing_config'
              : 'automated_fail',
        evidence:
          safeToolCall?.response.status === 200
            ? 'Safe tool-call probe returned MCP content without raw arguments.'
            : resolvedToolName === ''
              ? 'Set PHASE10_REMOTE_MCP_SAFE_TOOL_NAME before running a tool-call probe.'
              : `Safe tool-call probe returned HTTP ${safeToolCall.response.status}.`,
      });
    } catch (error) {
      if (!isConnectivityError(error)) {
        throw error;
      }
      const blockedChecks = buildUnreachablePrimaryTargetChecks();
      const markdown = renderReport({
        checks: blockedChecks,
        generatedAt,
        hostedUiStatus: hostedUiStatusValue,
        status: 'blocked_missing_config',
      });
      assertNoSensitivePhase10RemoteMcpEvidence(markdown);
      return {
        checks: blockedChecks,
        generatedAt,
        hostedUiStatus: hostedUiStatusValue,
        markdown,
        status: 'blocked_missing_config',
      };
    }
  } else {
    checks.push(
      {
        id: 'remote_mcp_initialize',
        status: 'blocked_missing_config',
        evidence: 'Blocked because PHASE10_REMOTE_MCP_BEARER_TOKEN is not configured.',
      },
      {
        id: 'remote_mcp_tools_list',
        status: 'blocked_missing_config',
        evidence: 'Blocked because PHASE10_REMOTE_MCP_BEARER_TOKEN is not configured.',
      },
      {
        id: 'remote_mcp_safe_tool_call',
        status: 'blocked_missing_config',
        evidence: 'Blocked because PHASE10_REMOTE_MCP_BEARER_TOKEN is not configured.',
      },
    );
  }

  checks.push(await validateMissingBearer(fetchImpl, mcpUrl));
  checks.push(await validateInvalidTokenOrMissingScope(fetchImpl, mcpUrl, invalidBearerToken));
  checks.push(await validateDeniedTool(fetchImpl, mcpUrl, bearerToken, deniedToolName, sessionId));
  checks.push(await validateUnavailableTarget(fetchImpl, unavailableMcpUrl));
  checks.push({
    id: 'hosted_ai_client_ui_boundary',
    status: hostedUiStatusValue,
    evidence: 'Hosted ChatGPT and Claude UI acceptance is not validated by this simulation.',
  });

  const machineChecks = checks.filter((check) => check.status !== hostedUiStatusValue);
  const status = machineChecks.every((check) => check.status === 'protocol_boundary_pass')
    ? 'protocol_boundary_pass'
    : machineChecks.some((check) => check.status === 'automated_fail')
      ? 'automated_fail'
      : 'blocked_missing_config';
  const hostedUiStatus = hostedUiStatusValue;
  const markdown = renderReport({ checks, generatedAt, hostedUiStatus, status });
  assertNoSensitivePhase10RemoteMcpEvidence(markdown);

  return { checks, generatedAt, hostedUiStatus, markdown, status };
}

export async function runPhase10RemoteMcpClientReport(options = {}) {
  const outputPath = options.outputPath ?? defaultPhase10RemoteMcpClientOutputPath;
  const report = await buildPhase10RemoteMcpClientReport(options);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, report.markdown, 'utf8');
  console.log(`Phase 10 remote MCP client simulation: ${report.status}`);
  console.log(`Hosted AI-client UI: ${report.hostedUiStatus}`);
  console.log(`Wrote ${outputPath}`);
  return report;
}

export function assertNoSensitivePhase10RemoteMcpEvidence(value) {
  assertNoSensitivePhase10Evidence(value, 'remote MCP');
}

async function validateMissingBearer(fetchImpl, mcpUrl) {
  const response = await fetchImpl(mcpUrl, {
    body: JSON.stringify({ id: 4, jsonrpc: '2.0', method: 'initialize', params: {} }),
    headers: buildMcpHeaders(),
    method: 'POST',
  });
  const challenge = response.headers.get('www-authenticate') ?? '';
  const pass = response.status === 401 && /^Bearer\b/iu.test(challenge);
  return {
    id: 'negative_missing_bearer',
    status: pass ? 'protocol_boundary_pass' : 'automated_fail',
    evidence: pass
      ? 'Missing bearer credential is rejected with a Bearer challenge.'
      : `Missing bearer credential returned HTTP ${response.status}.`,
  };
}

async function validateInvalidTokenOrMissingScope(fetchImpl, mcpUrl, invalidBearerToken) {
  if (!invalidBearerToken) {
    return {
      id: 'negative_invalid_token_or_missing_scope',
      status: 'blocked_missing_config',
      evidence: 'Set PHASE10_REMOTE_MCP_INVALID_BEARER_TOKEN to run invalid-token or missing-scope negative coverage.',
    };
  }

  const response = await sendMcpRequest(fetchImpl, mcpUrl, invalidBearerToken, {
    id: 5,
    jsonrpc: '2.0',
    method: 'initialize',
    params: { capabilities: {}, protocolVersion: mcpProtocolVersion },
  });
  const pass = response.response.status === 401 || response.response.status === 403 || Boolean(response.body?.error);
  return {
    id: 'negative_invalid_token_or_missing_scope',
    status: pass ? 'protocol_boundary_pass' : 'automated_fail',
    evidence: pass
      ? 'Invalid bearer or missing-scope credential was rejected safely.'
      : `Invalid bearer or missing-scope credential returned HTTP ${response.response.status}.`,
  };
}

async function validateDeniedTool(fetchImpl, mcpUrl, bearerToken, deniedToolName, sessionId) {
  if (!bearerToken) {
    return {
      id: 'negative_denied_tool',
      status: 'blocked_missing_config',
      evidence: 'Blocked because PHASE10_REMOTE_MCP_BEARER_TOKEN is not configured.',
    };
  }

  if (!deniedToolName) {
    return {
      id: 'negative_denied_tool',
      status: 'blocked_missing_config',
      evidence: 'Set PHASE10_REMOTE_MCP_DENIED_TOOL_NAME to run denied-tool negative coverage.',
    };
  }

  const response = await sendMcpRequest(
    fetchImpl,
    mcpUrl,
    bearerToken,
    {
      id: 6,
      jsonrpc: '2.0',
      method: 'tools/call',
      params: { arguments: {}, name: deniedToolName },
    },
    { sessionId },
  );
  const pass =
    response.response.status === 401 ||
    response.response.status === 403 ||
    response.response.status === 404 ||
    Boolean(response.body?.error);
  return {
    id: 'negative_denied_tool',
    status: pass ? 'protocol_boundary_pass' : 'automated_fail',
    evidence: pass
      ? 'Denied tool-call probe was rejected safely.'
      : `Denied tool-call probe returned HTTP ${response.response.status}.`,
  };
}

async function validateUnavailableTarget(fetchImpl, unavailableMcpUrl) {
  if (!unavailableMcpUrl) {
    return {
      id: 'negative_unavailable_target',
      status: 'blocked_missing_config',
      evidence: 'Set PHASE10_REMOTE_MCP_UNAVAILABLE_URL to run unavailable-target negative coverage.',
    };
  }

  try {
    const response = await fetchImpl(unavailableMcpUrl, {
      body: JSON.stringify({ id: 7, jsonrpc: '2.0', method: 'initialize', params: {} }),
      headers: buildMcpHeaders(),
      method: 'POST',
    });
    const pass = [404, 502, 503, 504].includes(response.status);
    return {
      id: 'negative_unavailable_target',
      status: pass ? 'protocol_boundary_pass' : 'automated_fail',
      evidence: pass
        ? 'Unavailable MCP target probe failed safely.'
        : `Unavailable MCP target probe returned HTTP ${response.status}.`,
    };
  } catch (error) {
    if (!isConnectivityError(error)) {
      throw error;
    }
    return {
      id: 'negative_unavailable_target',
      status: 'protocol_boundary_pass',
      evidence: 'Unavailable MCP target probe failed safely.',
    };
  }
}

async function sendMcpNotification(fetchImpl, mcpUrl, bearerToken, payload, options = {}) {
  return sendMcpRequest(fetchImpl, mcpUrl, bearerToken, payload, options);
}

async function sendMcpRequest(fetchImpl, mcpUrl, bearerToken, payload, options = {}) {
  const response = await fetchImpl(mcpUrl, {
    body: JSON.stringify(payload),
    headers: buildMcpHeaders({ bearerToken, sessionId: options.sessionId }),
    method: 'POST',
  });
  const body = await safeMcpBody(response);
  return { body, response };
}

async function safeMcpBody(response) {
  try {
    const text = await response.text();
    if (text.trim() === '') return {};
    if (/text\/event-stream/iu.test(response.headers.get('content-type') ?? '')) {
      return parseEventStreamJson(text);
    }
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function parseEventStreamJson(value) {
  for (const line of value.split(/\r?\n/u)) {
    if (!line.startsWith('data:')) continue;
    const data = line.slice('data:'.length).trim();
    if (data === '' || data === '[DONE]') continue;
    try {
      return JSON.parse(data);
    } catch {
      continue;
    }
  }
  return {};
}

function buildMcpHeaders(options = {}) {
  const headers = {
    accept: 'application/json, text/event-stream',
    'content-type': 'application/json',
    'mcp-protocol-version': mcpProtocolVersion,
  };
  if (options.bearerToken) headers.authorization = `Bearer ${options.bearerToken}`;
  if (options.sessionId) headers['mcp-session-id'] = options.sessionId;
  return headers;
}

function normalizeUrl(value) {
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

function buildUnreachablePrimaryTargetChecks() {
  return phase10RemoteMcpCheckIds.map((id) => ({
    id,
    status: id === 'hosted_ai_client_ui_boundary' ? hostedUiStatusValue : 'blocked_missing_config',
    evidence:
      id === 'target_configuration'
        ? 'The configured remote MCP target was not reachable; verify PHASE10_REMOTE_MCP_URL and network access.'
        : id === 'hosted_ai_client_ui_boundary'
          ? 'Hosted ChatGPT and Claude UI acceptance is not validated by this simulation.'
          : 'Blocked because the configured remote MCP target was not reachable.',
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
    '# Phase 10 Remote MCP Client Simulation Evidence',
    '',
    `Generated: ${input.generatedAt}`,
    '',
    `Phase 10 remote MCP client simulation status: ${input.status}`,
    `Hosted AI-client UI status: ${input.hostedUiStatus}`,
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
    'This report simulates a remote MCP client at the JSON-RPC protocol boundary. It does not validate hosted ChatGPT or Claude UI acceptance.',
    '',
  );

  return `${lines.join('\n')}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase10RemoteMcpClientReport().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
