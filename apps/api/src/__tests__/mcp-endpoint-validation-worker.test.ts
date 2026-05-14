import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type {
  McpEndpointValidationBackendTarget,
  StoredMcpEndpointValidationRun,
} from '@pine-connect/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  McpEndpointValidationClient,
  type McpEndpointValidationClientFetch,
} from '../developer/mcp-endpoint-validation-client.js';
import {
  McpEndpointValidationWorker,
  type McpEndpointValidationWorkerRepository,
} from '../developer/mcp-endpoint-validation-worker.js';

const validationRunId = '11111111-1111-4111-8111-111111111111';
const endpointSubmissionId = '22222222-2222-4222-8222-222222222222';
const serverSubmissionId = '33333333-3333-4333-8333-333333333333';
const providerId = '44444444-4444-4444-8444-444444444444';
const requestedByUserId = '55555555-5555-4555-8555-555555555555';

const safeRun: StoredMcpEndpointValidationRun = {
  id: validationRunId,
  serverSubmissionId,
  endpointSubmissionId,
  providerId,
  requestedByUserId,
  requestId: 'req_validation',
  queueJobId: null,
  status: 'queued',
  environment: 'local',
  transport: 'streamable_http',
  authType: 'none',
  endpointHost: 'provider.example.test',
  endpointPath: '/mcp',
  safeSummary: null,
  safeFailureCode: null,
  safeFailureMessage: null,
  attemptCount: 0,
  durationMs: null,
  startedAt: null,
  completedAt: null,
  createdAt: new Date('2026-05-14T00:00:00.000Z'),
  updatedAt: new Date('2026-05-14T00:00:00.000Z'),
  checks: [],
};

type MockMcpEndpointValidationWorkerRepository = {
  readonly claimQueuedRun: ReturnType<
    typeof vi.fn<McpEndpointValidationWorkerRepository['claimQueuedRun']>
  >;
  readonly findBackendTargetByRunId: ReturnType<
    typeof vi.fn<McpEndpointValidationWorkerRepository['findBackendTargetByRunId']>
  >;
  readonly writeCheckResult: ReturnType<
    typeof vi.fn<McpEndpointValidationWorkerRepository['writeCheckResult']>
  >;
  readonly completeRun: ReturnType<
    typeof vi.fn<McpEndpointValidationWorkerRepository['completeRun']>
  >;
} & McpEndpointValidationWorkerRepository;

type MockAuditEventWriter = AuditEventWriter & {
  readonly write: ReturnType<typeof vi.fn<AuditEventWriter['write']>>;
};

function createTarget(
  overrides: Partial<McpEndpointValidationBackendTarget> = {},
): McpEndpointValidationBackendTarget {
  return {
    validationRunId,
    serverSubmissionId,
    endpointSubmissionId,
    providerId,
    providerSlug: 'provider-one',
    mcpServerSlug: 'server-one',
    environment: 'local',
    endpointUrl: 'https://provider.example.test/mcp?secret=do-not-store',
    transport: 'streamable_http',
    authType: 'none',
    authConfigRef: null,
    authMetadata: {},
    ...overrides,
  };
}

function createRepository(
  target: McpEndpointValidationBackendTarget | null = createTarget(),
): MockMcpEndpointValidationWorkerRepository {
  return {
    claimQueuedRun: vi.fn(() => Promise.resolve(safeRun)),
    findBackendTargetByRunId: vi.fn(() => Promise.resolve(target)),
    writeCheckResult: vi.fn(() => Promise.resolve(null)),
    completeRun: vi.fn(() => Promise.resolve(null)),
  };
}

function createAuditWriter(): MockAuditEventWriter {
  return {
    write: vi.fn<AuditEventWriter['write']>((event) => {
      auditEventSchema.parse(event);
      expect(JSON.stringify(event)).not.toMatch(
        /do-not-store|secret|token|authorization|client_secret|provider response body/iu,
      );
      return Promise.resolve();
    }),
  };
}

function jsonResponse(payload: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  });
}

function eventStreamResponse(payload: unknown): Response {
  return new Response(`event: message\ndata: ${JSON.stringify(payload)}\n\n`, {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  });
}

describe('McpEndpointValidationClient', () => {
  let fetchMock: ReturnType<typeof vi.fn<McpEndpointValidationClientFetch>>;

  beforeEach(() => {
    fetchMock = vi.fn<McpEndpointValidationClientFetch>();
  });

  it('maps network failures to safe retryable errors', async () => {
    fetchMock.mockRejectedValueOnce(new Error('connect ECONNREFUSED secret-token'));
    const client = new McpEndpointValidationClient({ fetch: fetchMock, timeoutMs: 5000 });

    const result = await client.initialize({
      endpointUrl: 'https://provider.example.test/mcp?token=raw',
      requestId: 'req_network',
    });

    expect(result).toMatchObject({
      status: 'failed',
      safeCode: 'provider_network_error',
      retryable: true,
    });
    expect(JSON.stringify(result)).not.toMatch(/secret-token|token=raw/iu);
  });

  it('maps non-2xx statuses without storing response bodies', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('provider response body with token', {
        status: 500,
        headers: { 'content-type': 'text/plain' },
      }),
    );
    const client = new McpEndpointValidationClient({ fetch: fetchMock, timeoutMs: 5000 });

    const result = await client.initialize({
      endpointUrl: 'https://provider.example.test/mcp',
      requestId: 'req_http',
    });

    expect(result).toMatchObject({
      status: 'failed',
      safeCode: 'provider_http_error',
      httpStatus: 500,
      retryable: true,
    });
    expect(JSON.stringify(result)).not.toMatch(/provider response body|token/iu);
  });

  it('parses event-stream initialize responses into safe protocol facts', async () => {
    fetchMock.mockResolvedValueOnce(
      eventStreamResponse({
        jsonrpc: '2.0',
        id: 'req_initialize',
        result: {
          protocolVersion: '2025-11-25',
          serverInfo: { name: 'provider-server', version: '1.0.0' },
        },
      }),
    );
    const client = new McpEndpointValidationClient({ fetch: fetchMock, timeoutMs: 5000 });

    const result = await client.initialize({
      endpointUrl: 'https://provider.example.test/mcp',
      requestId: 'req_initialize',
    });

    expect(result).toMatchObject({
      status: 'passed',
      safeCode: 'mcp_initialize_ok',
      safeMetadata: {
        protocolVersion: '2025-11-25',
        serverInfoPresent: true,
      },
    });
  });

  it('parses tools/list responses into safe tool counts only', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        jsonrpc: '2.0',
        id: 'req_tools',
        result: {
          tools: [
            { name: 'checkout', description: 'Contains provider-specific copy' },
            { name: 'search' },
          ],
        },
      }),
    );
    const client = new McpEndpointValidationClient({ fetch: fetchMock, timeoutMs: 5000 });

    const result = await client.listTools({
      endpointUrl: 'https://provider.example.test/mcp',
      requestId: 'req_tools',
    });

    expect(result).toMatchObject({
      status: 'passed',
      safeCode: 'mcp_tools_list_ok',
      safeMetadata: { toolCount: 2 },
    });
    expect(JSON.stringify(result)).not.toMatch(/checkout|provider-specific copy/iu);
  });

  it('validates OAuth challenge and metadata without returning raw metadata URLs', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response('', {
          status: 401,
          headers: {
            'www-authenticate':
              'Bearer resource_metadata="https://auth.example.test/.well-known/oauth-protected-resource", scope="mcp:tools.read"',
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          resource: 'https://provider.example.test/mcp',
          authorization_servers: ['https://auth.example.test'],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          issuer: 'https://auth.example.test',
          authorization_endpoint: 'https://auth.example.test/authorize',
          token_endpoint: 'https://auth.example.test/token',
        }),
      );
    const client = new McpEndpointValidationClient({ fetch: fetchMock, timeoutMs: 5000 });

    const result = await client.validateOAuthMetadata({
      endpointUrl: 'https://provider.example.test/mcp',
      requestId: 'req_oauth',
    });

    expect(result).toMatchObject({
      status: 'passed',
      safeCode: 'oauth_metadata_ok',
      safeMetadata: {
        wwwAuthenticatePresent: true,
        resourceMetadataPresent: true,
        authorizationServerMetadataPresent: true,
      },
    });
    expect(JSON.stringify(result)).not.toMatch(/auth\.example|authorize|token|resource_metadata/iu);
  });
});

describe('McpEndpointValidationWorker', () => {
  let fetchMock: ReturnType<typeof vi.fn<McpEndpointValidationClientFetch>>;

  beforeEach(() => {
    fetchMock = vi.fn<McpEndpointValidationClientFetch>();
  });

  it('passes no-auth endpoints after reachability, initialize, and tools/list checks', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
      .mockResolvedValueOnce(
        eventStreamResponse({
          jsonrpc: '2.0',
          id: 'req_initialize',
          result: {
            protocolVersion: '2025-11-25',
            serverInfo: { name: 'provider-server' },
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          jsonrpc: '2.0',
          id: 'req_tools',
          result: { tools: [{ name: 'search' }, { name: 'cart' }] },
        }),
      );
    const repository = createRepository();
    const auditWriter = createAuditWriter();
    const worker = new McpEndpointValidationWorker({
      repository,
      client: new McpEndpointValidationClient({ fetch: fetchMock, timeoutMs: 5000 }),
      auditWriter,
      environment: 'local',
      now: () => new Date('2026-05-14T00:00:05.000Z'),
    });

    await worker.process({
      validationRunId,
      requestId: 'req_validation',
      queueJobId: 'queue-job-1',
    });

    expect(repository.claimQueuedRun).toHaveBeenCalledWith(validationRunId, 'queue-job-1');
    expect(repository.writeCheckResult).toHaveBeenCalledTimes(3);
    expect(repository.completeRun).toHaveBeenCalledWith(
      expect.objectContaining({
        validationRunId,
        status: 'passed',
        safeFailureCode: null,
      }),
    );
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'system.mcp_endpoint_validation_completed',
        decision: 'allow',
      }),
    );
  });

  it('emits safe structured validation logs for worker lifecycle and checks', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
      .mockResolvedValueOnce(
        eventStreamResponse({
          jsonrpc: '2.0',
          id: 'req_initialize',
          result: {
            protocolVersion: '2025-11-25',
            serverInfo: { name: 'provider-server' },
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          jsonrpc: '2.0',
          id: 'req_tools',
          result: { tools: [{ name: 'search' }] },
        }),
      );
    const logger = {
      info: vi.fn(),
    };
    const worker = new McpEndpointValidationWorker({
      repository: createRepository(),
      client: new McpEndpointValidationClient({ fetch: fetchMock, timeoutMs: 5000 }),
      auditWriter: createAuditWriter(),
      environment: 'local',
      logger,
    });

    await worker.process({
      validationRunId,
      requestId: 'req_validation_log',
      queueJobId: 'queue-job-log',
    });

    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: 'req_validation_log',
        validationRunId,
        endpointSubmissionId,
        providerSlug: 'provider-one',
        mcpServerSlug: 'server-one',
        environment: 'local',
        status: 'running',
      }),
      'mcp_endpoint_validation_started',
    );
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: 'req_validation_log',
        validationRunId,
        endpointSubmissionId,
        providerSlug: 'provider-one',
        mcpServerSlug: 'server-one',
        environment: 'local',
        checkType: 'mcp_tools_list',
        status: 'passed',
        safeFailureCode: null,
        retryable: false,
      }),
      'mcp_endpoint_validation_check_completed',
    );
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: 'req_validation_log',
        validationRunId,
        endpointSubmissionId,
        providerSlug: 'provider-one',
        mcpServerSlug: 'server-one',
        environment: 'local',
        status: 'passed',
        safeFailureCode: null,
      }),
      'mcp_endpoint_validation_completed',
    );
    expect(JSON.stringify(logger.info.mock.calls)).not.toMatch(
      /do-not-store|secret|token|authConfigRef|https:\/\/provider\.example\.test/iu,
    );
  });

  it('fails no-auth endpoints safely when initialize fails', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
      .mockResolvedValueOnce(
        jsonResponse({
          jsonrpc: '2.0',
          id: 'req_initialize',
          error: { code: -32000, message: 'raw provider error token' },
        }),
      );
    const repository = createRepository();
    const worker = new McpEndpointValidationWorker({
      repository,
      client: new McpEndpointValidationClient({ fetch: fetchMock, timeoutMs: 5000 }),
      auditWriter: createAuditWriter(),
      environment: 'local',
    });

    await worker.process({
      validationRunId,
      requestId: 'req_validation',
      queueJobId: 'queue-job-2',
    });

    expect(repository.writeCheckResult).toHaveBeenCalledWith(
      expect.objectContaining({
        checkType: 'mcp_initialize',
        status: 'failed',
        safeCode: 'provider_json_rpc_error',
      }),
    );
    expect(repository.completeRun).toHaveBeenCalledWith(
      expect.objectContaining({
        validationRunId,
        status: 'failed',
        safeFailureCode: 'provider_json_rpc_error',
      }),
    );
    expect(JSON.stringify(repository.completeRun.mock.calls)).not.toMatch(/raw provider error token/iu);
  });

  it('passes OAuth endpoints when challenge and metadata validate', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
      .mockResolvedValueOnce(
        new Response('', {
          status: 401,
          headers: {
            'www-authenticate':
              'Bearer resource_metadata="https://auth.example.test/.well-known/oauth-protected-resource"',
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          authorization_servers: ['https://auth.example.test'],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          authorization_endpoint: 'https://auth.example.test/authorize',
          token_endpoint: 'https://auth.example.test/token',
        }),
      );
    const repository = createRepository(
      createTarget({
        authType: 'oauth2',
        authConfigRef: 'mcp-auth-config:swiggy',
        authMetadata: { clientSecret: 'must-not-store' },
      }),
    );
    const worker = new McpEndpointValidationWorker({
      repository,
      client: new McpEndpointValidationClient({ fetch: fetchMock, timeoutMs: 5000 }),
      auditWriter: createAuditWriter(),
      environment: 'local',
    });

    await worker.process({
      validationRunId,
      requestId: 'req_oauth_validation',
      queueJobId: 'queue-job-3',
    });

    expect(repository.writeCheckResult).toHaveBeenCalledWith(
      expect.objectContaining({
        checkType: 'oauth_metadata',
        status: 'passed',
        safeCode: 'oauth_metadata_ok',
        safeMetadata: {
          wwwAuthenticatePresent: true,
          resourceMetadataPresent: true,
          authorizationServerMetadataPresent: true,
        },
      }),
    );
    expect(repository.completeRun).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'passed',
      }),
    );
    expect(JSON.stringify(repository.writeCheckResult.mock.calls)).not.toMatch(
      /mcp-auth-config|must-not-store|auth\.example|authorize|token/iu,
    );
  });

  it('blocks unsupported transports and missing backend targets without leaving runs running', async () => {
    const unsupportedRepository = createRepository(createTarget({ transport: 'sse' }));
    const missingTargetRepository = createRepository(null);
    const worker = new McpEndpointValidationWorker({
      repository: unsupportedRepository,
      client: new McpEndpointValidationClient({ fetch: fetchMock, timeoutMs: 5000 }),
      auditWriter: createAuditWriter(),
      environment: 'local',
    });

    await worker.process({
      validationRunId,
      requestId: 'req_blocked',
      queueJobId: 'queue-job-4',
    });

    expect(unsupportedRepository.completeRun).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'blocked',
        safeFailureCode: 'unsupported_transport',
      }),
    );

    const missingTargetWorker = new McpEndpointValidationWorker({
      repository: missingTargetRepository,
      client: new McpEndpointValidationClient({ fetch: fetchMock, timeoutMs: 5000 }),
      auditWriter: createAuditWriter(),
      environment: 'local',
    });

    await missingTargetWorker.process({
      validationRunId,
      requestId: 'req_missing_target',
      queueJobId: 'queue-job-5',
    });

    expect(missingTargetRepository.completeRun).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'blocked',
        safeFailureCode: 'validation_target_missing',
      }),
    );
  });
});
