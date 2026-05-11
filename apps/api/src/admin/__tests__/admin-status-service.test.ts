import { describe, expect, it, vi } from 'vitest';
import type { AuditEventWriter } from '@pine-connect/audit';
import type { RegistryRepository } from '@pine-connect/registry';
import { AdminStatusService } from '../admin-status-service.js';

function createHarness() {
  const repository = {
    getAdminMcpEndpoint: vi.fn<RegistryRepository['getAdminMcpEndpoint']>(() => Promise.resolve({
        id: '55555555-5555-4555-8555-555555555555',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'uat' as const,
        endpointHost: 'mcp.swiggy.example',
        endpointPath: '/mcp',
        transport: 'streamable_http' as const,
        authType: 'oauth2' as const,
        hasAuthConfigRef: true,
        status: 'draft' as const,
      })),
    updateAdminProviderStatus: vi.fn<RegistryRepository['updateAdminProviderStatus']>(() => Promise.resolve({
      id: '33333333-3333-4333-8333-333333333333',
      providerSlug: 'swiggy',
      providerDisplayName: 'Swiggy',
      description: 'Food and quick commerce.',
      status: 'disabled' as const,
      previousStatus: 'active' as const,
      newStatus: 'disabled' as const,
    })),
    updateAdminMcpServerStatus: vi.fn<RegistryRepository['updateAdminMcpServerStatus']>(
      () => Promise.resolve({
        id: '44444444-4444-4444-8444-444444444444',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        mcpServerDisplayName: 'Instamart MCP',
        description: 'Quick commerce.',
        categorySlug: 'quick-commerce',
        authBoundary: 'mcp_server' as const,
        status: 'archived' as const,
        previousStatus: 'disabled' as const,
        newStatus: 'archived' as const,
      }),
    ),
    updateAdminMcpEndpointStatus: vi.fn<RegistryRepository['updateAdminMcpEndpointStatus']>(
      () => Promise.resolve({
        id: '55555555-5555-4555-8555-555555555555',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'uat' as const,
        endpointHost: 'mcp.swiggy.example',
        endpointPath: '/mcp',
        transport: 'streamable_http' as const,
        authType: 'oauth2' as const,
        hasAuthConfigRef: true,
        status: 'active' as const,
        previousStatus: 'draft' as const,
        newStatus: 'active' as const,
      }),
    ),
    updateAdminMcpToolStatus: vi.fn<RegistryRepository['updateAdminMcpToolStatus']>(() => Promise.resolve({
      id: '66666666-6666-4666-8666-666666666666',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      wireName: 'swiggy_instamart__search_products',
      displayName: 'Search Products',
      riskLevel: 'medium' as const,
      defaultPermission: 'ask_user' as const,
      defaultVisibility: 'visible' as const,
      status: 'disabled' as const,
      previousStatus: 'active' as const,
      newStatus: 'disabled' as const,
    })),
  };
  const auditWriter = { write: vi.fn<AuditEventWriter['write']>(() => Promise.resolve(undefined)) };
  const service = new AdminStatusService({
    registryRepository: repository,
    auditWriter,
    environment: 'local',
  });

  return { auditWriter, repository, service };
}

const context = {
  actorUserId: '11111111-1111-4111-8111-111111111111',
  requestId: 'request-id',
} as const;

describe('AdminStatusService', () => {
  it('updates provider status using only the provider status repository method and audits safely', async () => {
    const { auditWriter, repository, service } = createHarness();

    const result = await service.updateProviderStatus({
      ...context,
      providerSlug: 'swiggy',
      status: 'disabled',
    });

    expect(result?.providerSlug).toBe('swiggy');
    expect(repository.updateAdminProviderStatus).toHaveBeenCalledWith('swiggy', 'disabled');
    expect(repository.updateAdminMcpServerStatus).not.toHaveBeenCalled();
    expect(repository.updateAdminMcpEndpointStatus).not.toHaveBeenCalled();
    expect(repository.updateAdminMcpToolStatus).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith({
      eventType: 'admin.provider_status_updated',
      actorUserId: context.actorUserId,
      targetType: 'provider',
      targetId: '33333333-3333-4333-8333-333333333333',
      requestId: context.requestId,
      environment: 'local',
      decision: 'allow',
      reason: 'admin.provider_status_updated',
      metadata: {
        providerSlug: 'swiggy',
        changedFields: ['status'],
        previousStatus: 'active',
        newStatus: 'disabled',
      },
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeAuditPayloadPattern);
  });

  it('updates MCP server status and audits safe server metadata', async () => {
    const { auditWriter, repository, service } = createHarness();

    const result = await service.updateMcpServerStatus({
      ...context,
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      status: 'archived',
    });

    expect(result?.mcpServerSlug).toBe('instamart');
    expect(repository.updateAdminMcpServerStatus).toHaveBeenCalledWith(
      'swiggy',
      'instamart',
      'archived',
    );
    expect(repository.updateAdminProviderStatus).not.toHaveBeenCalled();
    expect(repository.updateAdminMcpEndpointStatus).not.toHaveBeenCalled();
    expect(repository.updateAdminMcpToolStatus).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'admin.mcp_server_status_updated',
        targetType: 'mcp_server',
        targetId: '44444444-4444-4444-8444-444444444444',
        requestId: context.requestId,
        environment: 'local',
        metadata: {
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          changedFields: ['status'],
          previousStatus: 'disabled',
          newStatus: 'archived',
          authBoundary: 'mcp_server',
          categorySlug: 'quick-commerce',
        },
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeAuditPayloadPattern);
  });

  it('updates MCP endpoint status and audits environment plus safe endpoint summary only', async () => {
    const { auditWriter, repository, service } = createHarness();

    const result = await service.updateMcpEndpointStatus({
      ...context,
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'uat',
      status: 'active',
    });

    expect(result?.environment).toBe('uat');
    expect(repository.getAdminMcpEndpoint).toHaveBeenCalledWith('swiggy', 'instamart', 'uat');
    expect(repository.updateAdminMcpEndpointStatus).toHaveBeenCalledWith(
      'swiggy',
      'instamart',
      'uat',
      'active',
    );
    expect(repository.updateAdminProviderStatus).not.toHaveBeenCalled();
    expect(repository.updateAdminMcpServerStatus).not.toHaveBeenCalled();
    expect(repository.updateAdminMcpToolStatus).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'admin.mcp_endpoint_status_updated',
        targetType: 'mcp_endpoint',
        targetId: '55555555-5555-4555-8555-555555555555',
        requestId: context.requestId,
        environment: 'local',
        metadata: {
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          endpointEnvironment: 'uat',
          changedFields: ['status'],
          previousStatus: 'draft',
          newStatus: 'active',
        },
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeAuditPayloadPattern);
  });

  it('rejects status-only activation of a production no-auth MCP endpoint before mutation and audit', async () => {
    const { auditWriter, repository, service } = createHarness();
    repository.getAdminMcpEndpoint.mockResolvedValueOnce({
      id: '55555555-5555-4555-8555-555555555555',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'prod',
      endpointHost: 'mcp.swiggy.example',
      endpointPath: '/mcp',
      transport: 'streamable_http',
      authType: 'none',
      hasAuthConfigRef: false,
      status: 'draft',
    });

    await expect(
      service.updateMcpEndpointStatus({
        ...context,
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'prod',
        status: 'active',
      }),
    ).rejects.toThrow('No-auth MCP endpoints are not allowed in prod.');

    expect(repository.getAdminMcpEndpoint).toHaveBeenCalledWith('swiggy', 'instamart', 'prod');
    expect(repository.updateAdminMcpEndpointStatus).not.toHaveBeenCalled();
    expect(auditWriter.write).not.toHaveBeenCalled();
  });

  it('updates MCP tool status and audits safe tool metadata', async () => {
    const { auditWriter, repository, service } = createHarness();

    const result = await service.updateMcpToolStatus({
      ...context,
      toolId: '66666666-6666-4666-8666-666666666666',
      status: 'disabled',
    });

    expect(result?.wireName).toBe('swiggy_instamart__search_products');
    expect(repository.updateAdminMcpToolStatus).toHaveBeenCalledWith(
      '66666666-6666-4666-8666-666666666666',
      'disabled',
    );
    expect(repository.updateAdminProviderStatus).not.toHaveBeenCalled();
    expect(repository.updateAdminMcpServerStatus).not.toHaveBeenCalled();
    expect(repository.updateAdminMcpEndpointStatus).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith({
      eventType: 'admin.mcp_tool_status_updated',
      actorUserId: context.actorUserId,
      targetType: 'mcp_tool',
      targetId: '66666666-6666-4666-8666-666666666666',
      requestId: context.requestId,
      environment: 'local',
      decision: 'allow',
      reason: 'admin.mcp_tool_status_updated',
      metadata: {
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        wireName: 'swiggy_instamart__search_products',
        changedFields: ['status'],
        previousStatus: 'active',
        newStatus: 'disabled',
      },
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(unsafeAuditPayloadPattern);
  });

  it('returns null and skips audit when status update targets are missing', async () => {
    const { auditWriter, repository, service } = createHarness();
    repository.updateAdminProviderStatus.mockResolvedValueOnce(null);
    repository.updateAdminMcpServerStatus.mockResolvedValueOnce(null);
    repository.getAdminMcpEndpoint.mockResolvedValueOnce(null);
    repository.updateAdminMcpEndpointStatus.mockResolvedValueOnce(null);
    repository.updateAdminMcpToolStatus.mockResolvedValueOnce(null);

    await expect(
      service.updateProviderStatus({ ...context, providerSlug: 'missing', status: 'active' }),
    ).resolves.toBeNull();
    await expect(
      service.updateMcpServerStatus({
        ...context,
        providerSlug: 'swiggy',
        mcpServerSlug: 'missing',
        status: 'active',
      }),
    ).resolves.toBeNull();
    await expect(
      service.updateMcpEndpointStatus({
        ...context,
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'prod',
        status: 'active',
      }),
    ).resolves.toBeNull();
    await expect(
      service.updateMcpToolStatus({
        ...context,
        toolId: '77777777-7777-4777-8777-777777777777',
        status: 'active',
      }),
    ).resolves.toBeNull();

    expect(repository.updateAdminMcpEndpointStatus).not.toHaveBeenCalled();
    expect(auditWriter.write).not.toHaveBeenCalled();
  });
});

const unsafeAuditPayloadPattern =
  /endpointUrl|"authConfigRef"|rawProviderResponse|providerPayload|token|secret|cookie|code|state/iu;
