import { describe, expect, it, vi } from 'vitest';
import type { AuditEventWriter } from '@pine-connect/audit';
import type { RegistryRepository } from '@pine-connect/registry';
import { AdminRegistryMutationService } from '../admin-registry-mutation-service.js';

function createHarness() {
  const repository = {
    createAdminProvider: vi.fn<RegistryRepository['createAdminProvider']>(async () => ({
      id: 'provider-id',
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: 'Food and quick commerce.',
      status: 'draft' as const,
    })),
    updateAdminProvider: vi.fn<RegistryRepository['updateAdminProvider']>(async () => ({
      id: 'provider-id',
      slug: 'swiggy',
      displayName: 'Swiggy Platform',
      description: 'Food, quick commerce, and dining.',
      status: 'active' as const,
    })),
    getAdminProvider: vi.fn<RegistryRepository['getAdminProvider']>(async () => ({
      id: 'provider-id',
      providerSlug: 'swiggy',
      providerDisplayName: 'Swiggy',
      description: 'Food and quick commerce.',
      status: 'draft' as const,
      mcpServerCount: 1,
      activeMcpServerCount: 0,
      toolCount: 0,
      endpointEnvironmentCount: 0,
    })),
    createAdminMcpServer: vi.fn<RegistryRepository['createAdminMcpServer']>(async () => ({
      id: 'mcp-server-id',
      providerId: 'provider-id',
      categoryId: null,
      slug: 'instamart',
      displayName: 'Instamart MCP',
      description: 'Quick commerce.',
      authBoundary: 'provider' as const,
      status: 'draft' as const,
    })),
    updateAdminMcpServer: vi.fn<RegistryRepository['updateAdminMcpServer']>(async () => ({
      id: 'mcp-server-id',
      providerId: 'provider-id',
      categoryId: null,
      slug: 'instamart',
      displayName: 'Swiggy Instamart MCP',
      description: 'Quick commerce.',
      authBoundary: 'mcp_server' as const,
      status: 'active' as const,
    })),
    listAdminMcpServers: vi.fn<RegistryRepository['listAdminMcpServers']>(async () => [
      {
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        mcpServerDisplayName: 'Instamart MCP',
        description: 'Quick commerce.',
        categorySlug: null,
        authBoundary: 'provider' as const,
        status: 'draft' as const,
        endpointCount: 1,
        activeEndpointCount: 1,
        toolCount: 0,
        highRiskToolCount: 0,
        restrictedToolCount: 0,
      },
    ]),
  };
  const auditWriter = { write: vi.fn<AuditEventWriter['write']>(async () => undefined) };
  const service = new AdminRegistryMutationService({
    registryRepository: repository,
    auditWriter,
    environment: 'local',
  });

  return { auditWriter, repository, service };
}

describe('AdminRegistryMutationService', () => {
  it('creates providers and writes safe audit metadata', async () => {
    const { auditWriter, repository, service } = createHarness();

    const input = {
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: 'Food and quick commerce.',
      status: 'draft' as const,
    };
    const result = await service.createProvider({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      input,
    });

    expect(result.slug).toBe('swiggy');
    expect(repository.createAdminProvider).toHaveBeenCalledWith(input);
    expect(auditWriter.write).toHaveBeenCalledWith({
      eventType: 'admin.provider_created',
      actorUserId: 'admin-user-id',
      targetType: 'provider',
      targetId: 'provider-id',
      requestId: 'request-id',
      environment: 'local',
      decision: 'allow',
      reason: 'admin.provider_created',
      metadata: {
        providerSlug: 'swiggy',
        changedFields: ['slug', 'displayName', 'description', 'status'],
        newStatus: 'draft',
      },
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(
      /token|secret|cookie|code|state|endpointUrl|authConfigRef/iu,
    );
  });

  it('updates MCP servers and writes safe changed-field audit metadata', async () => {
    const { auditWriter, repository, service } = createHarness();

    const input = {
      displayName: 'Swiggy Instamart MCP',
      description: 'Quick commerce.',
      categorySlug: null,
      authBoundary: 'mcp_server' as const,
      status: 'active' as const,
    };
    const result = await service.updateMcpServer({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      input,
    });

    expect(result?.slug).toBe('instamart');
    expect(repository.updateAdminMcpServer).toHaveBeenCalledWith('swiggy', 'instamart', input);
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'admin.mcp_server_updated',
        actorUserId: 'admin-user-id',
        targetType: 'mcp_server',
        targetId: 'mcp-server-id',
        requestId: 'request-id',
        environment: 'local',
        decision: 'allow',
        reason: 'admin.mcp_server_updated',
        metadata: {
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          changedFields: ['displayName', 'description', 'categorySlug', 'authBoundary', 'status'],
          previousStatus: 'draft',
          newStatus: 'active',
          authBoundary: 'mcp_server',
          categorySlug: null,
        },
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(
      /token|secret|cookie|code|state|endpointUrl|authConfigRef/iu,
    );
  });

  it('updates providers and writes previous and new status audit metadata', async () => {
    const { auditWriter, repository, service } = createHarness();

    const input = {
      displayName: 'Swiggy Platform',
      description: 'Food, quick commerce, and dining.',
      status: 'active' as const,
    };
    const result = await service.updateProvider({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      providerSlug: 'swiggy',
      input,
    });

    expect(result?.slug).toBe('swiggy');
    expect(repository.getAdminProvider).toHaveBeenCalledWith('swiggy', 'local');
    expect(repository.updateAdminProvider).toHaveBeenCalledWith('swiggy', input);
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'admin.provider_updated',
        metadata: {
          providerSlug: 'swiggy',
          changedFields: ['displayName', 'description', 'status'],
          previousStatus: 'draft',
          newStatus: 'active',
        },
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(
      /token|secret|cookie|code|state|endpointUrl|authConfigRef/iu,
    );
  });

  it('returns null and skips audit when provider updates miss', async () => {
    const { auditWriter, repository, service } = createHarness();
    repository.updateAdminProvider.mockResolvedValueOnce(null);

    const input = {
      displayName: 'Missing Provider',
      description: null,
      status: 'active' as const,
    };
    const result = await service.updateProvider({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      providerSlug: 'missing-provider',
      input,
    });

    expect(result).toBeNull();
    expect(repository.updateAdminProvider).toHaveBeenCalledWith('missing-provider', input);
    expect(auditWriter.write).not.toHaveBeenCalled();
  });

  it('returns null and skips audit when MCP server updates miss', async () => {
    const { auditWriter, repository, service } = createHarness();
    repository.updateAdminMcpServer.mockResolvedValueOnce(null);

    const input = {
      displayName: 'Missing MCP',
      description: null,
      categorySlug: null,
      authBoundary: 'provider' as const,
      status: 'active' as const,
    };
    const result = await service.updateMcpServer({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      providerSlug: 'swiggy',
      mcpServerSlug: 'missing-server',
      input,
    });

    expect(result).toBeNull();
    expect(repository.updateAdminMcpServer).toHaveBeenCalledWith('swiggy', 'missing-server', input);
    expect(auditWriter.write).not.toHaveBeenCalled();
  });
});
