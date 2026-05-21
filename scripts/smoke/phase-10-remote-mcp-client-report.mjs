import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export const phase10RemoteMcpCheckIds = [
  'target_configuration',
  'auth_material_boundary',
  'remote_mcp_initialize',
  'remote_mcp_tools_list',
  'remote_mcp_safe_tool_call',
  'negative_missing_bearer',
  'hosted_ai_client_ui_boundary',
];

export const defaultPhase10RemoteMcpClientOutputPath =
  'docs/templates/phase-10-remote-mcp-client-evidence.md';

const defaultGeneratedAt = '2026-05-21T00:00:00.000Z';

const unsafeEvidencePattern =
  /(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|authorization:\s*(?:bearer|basic)|client_secret|access_token|refresh_token|KEYCLOAK_SESSION|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|https?:\/\/[^\s"'<>|`]*\?(?:[^"'<>|`]*)(?:code|state|token|session)=|\braw\s+(?:provider\s+payload|provider\s+response|prompts?|tool\s+arguments?)\b)/iu;

export async function buildPhase10RemoteMcpClientReport(options = {}) {
  const mcpUrl = normalizeUrl(options.mcpUrl ?? process.env.PHASE10_REMOTE_MCP_URL);
  const bearerToken = options.bearerToken ?? process.env.PHASE10_REMOTE_MCP_BEARER_TOKEN ?? '';
  const generatedAt = options.generatedAt ?? defaultGeneratedAt;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const safeToolName = options.safeToolName ?? process.env.PHASE10_REMOTE_MCP_SAFE_TOOL_NAME ?? '';

  if (!mcpUrl) {
    const checks = phase10RemoteMcpCheckIds.map((id) => ({
      id,
      status: id === 'hosted_ai_client_ui_boundary' ? 'not_validated' : 'blocked_missing_config',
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
      hostedUiStatus: 'not_validated',
      status: 'blocked_missing_config',
    });
    assertNoSensitivePhase10RemoteMcpEvidence(markdown);
    return { checks, generatedAt, hostedUiStatus: 'not_validated', markdown, status: 'blocked_missing_config' };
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

  if (bearerToken) {
    const initialize = await sendMcpRequest(fetchImpl, mcpUrl, bearerToken, {
      id: 1,
      jsonrpc: '2.0',
      method: 'initialize',
      params: {
        capabilities: {},
        clientInfo: { name: 'mcp-nexus-phase-10-validator', version: '0.0.0' },
        protocolVersion: '2025-11-25',
      },
    });
    checks.push({
      id: 'remote_mcp_initialize',
      status:
        initialize.response.status === 200 &&
        typeof initialize.body?.result?.protocolVersion === 'string' &&
        typeof initialize.body?.result?.serverInfo?.name === 'string'
          ? 'protocol_boundary_pass'
          : 'automated_fail',
      evidence:
        initialize.response.status === 200
          ? 'Remote MCP initialize returned protocol version and server info.'
          : `Remote MCP initialize returned HTTP ${initialize.response.status}.`,
    });

    const toolsList = await sendMcpRequest(fetchImpl, mcpUrl, bearerToken, {
      id: 2,
      jsonrpc: '2.0',
      method: 'tools/list',
      params: {},
    });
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
        : await sendMcpRequest(fetchImpl, mcpUrl, bearerToken, {
            id: 3,
            jsonrpc: '2.0',
            method: 'tools/call',
            params: { arguments: {}, name: resolvedToolName },
          });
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
  checks.push({
    id: 'hosted_ai_client_ui_boundary',
    status: 'not_validated',
    evidence: 'Hosted ChatGPT and Claude UI acceptance is not validated by this simulation.',
  });

  const machineChecks = checks.filter((check) => check.status !== 'not_validated');
  const status = machineChecks.every((check) => check.status === 'protocol_boundary_pass')
    ? 'protocol_boundary_pass'
    : machineChecks.some((check) => check.status === 'automated_fail')
      ? 'automated_fail'
      : 'blocked_missing_config';
  const hostedUiStatus = 'not_validated';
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
  if (unsafeEvidencePattern.test(value)) {
    throw new Error('Generated content contains sensitive Phase 10 remote MCP evidence.');
  }
}

async function validateMissingBearer(fetchImpl, mcpUrl) {
  const response = await fetchImpl(mcpUrl, {
    body: JSON.stringify({ id: 4, jsonrpc: '2.0', method: 'initialize', params: {} }),
    headers: { 'content-type': 'application/json' },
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

async function sendMcpRequest(fetchImpl, mcpUrl, bearerToken, payload) {
  const response = await fetchImpl(mcpUrl, {
    body: JSON.stringify(payload),
    headers: {
      authorization: `Bearer ${bearerToken}`,
      'content-type': 'application/json',
    },
    method: 'POST',
  });
  const body = await safeJson(response);
  return { body, response };
}

async function safeJson(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

function normalizeUrl(value) {
  if (typeof value !== 'string' || value.trim() === '') return '';
  return value.trim().replace(/\/$/u, '');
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
