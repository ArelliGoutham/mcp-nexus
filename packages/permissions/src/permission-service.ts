import type { AuditEventWriter } from '@pine-connect/audit';
import type {
  ConnectionAuthBoundary,
  ConnectionEnvironment,
  UserConnection,
  UserConnectionRepository,
} from '@pine-connect/connections';
import type { UserToolPermission, UserToolPermissionRepository } from './permission-ports.js';
import type {
  EffectiveToolPermission,
  ExplicitToolPermission,
  ToolDefaultPermission,
} from './permission-schemas.js';

/**
 * Input required to resolve a runtime tool permission.
 */
export interface ResolveEffectiveToolPermissionInput {
  /** Current connection lifecycle status. */
  readonly connectionStatus: string;
  /** Default registry policy for the tool. */
  readonly defaultPermission: ToolDefaultPermission;
  /** Active explicit user decision, when one exists. */
  readonly explicitPermission: ExplicitToolPermission | null;
}

/**
 * Input required to resolve a runtime tool permission that also depends on provider scopes.
 */
export interface ResolveScopedEffectiveToolPermissionInput
  extends ResolveEffectiveToolPermissionInput {
  /** Scopes granted on the current user connection. */
  readonly connectionScopes: readonly string[];
  /** Provider scopes required by the tool before an allow decision can be effective. */
  readonly requiredScopes: readonly string[];
}

/**
 * Resolves the runtime permission decision for a tool call.
 */
export const resolveEffectiveToolPermission = (
  input: ResolveEffectiveToolPermissionInput,
): EffectiveToolPermission => {
  if (input.connectionStatus !== 'active') {
    return { permission: 'deny', source: 'inactive_connection' };
  }

  if (input.explicitPermission === 'allow') {
    return { permission: 'allow', source: 'explicit_allow' };
  }

  if (input.explicitPermission === 'deny') {
    return { permission: 'deny', source: 'explicit_deny' };
  }

  if (input.defaultPermission === 'allow_after_connection') {
    return { permission: 'allow', source: 'default_allow_after_connection' };
  }

  if (input.defaultPermission === 'ask_user') {
    return { permission: 'deny', source: 'default_ask_user' };
  }

  return { permission: 'deny', source: 'default_deny' };
};

/**
 * Resolves the runtime permission decision after applying required provider scope checks.
 */
export const resolveScopedEffectiveToolPermission = (
  input: ResolveScopedEffectiveToolPermissionInput,
): EffectiveToolPermission => {
  const effectivePermission = resolveEffectiveToolPermission(input);

  if (
    effectivePermission.permission === 'allow' &&
    !hasRequiredScopes(input.connectionScopes, input.requiredScopes)
  ) {
    return { permission: 'deny', source: 'missing_required_scope' };
  }

  return effectivePermission;
};

/**
 * Clock function injected into permission services for deterministic timestamps.
 */
export type PermissionClock = () => Date;

/**
 * Dependencies required by PermissionService.
 */
export interface PermissionServiceOptions {
  /** Repository used to persist explicit user tool permissions. */
  readonly permissionRepository: UserToolPermissionRepository;
  /** Repository used to resolve user connection state for provider and MCP-server boundaries. */
  readonly connectionRepository: UserConnectionRepository;
  /** Audit writer used for masked permission grant and revoke events. */
  readonly auditWriter: AuditEventWriter;
  /** Clock retained for deterministic service construction and future timestamped ports. */
  readonly now: PermissionClock;
}

/**
 * Request context shared by permission service operations.
 */
export interface PermissionRequestContext {
  /** Request correlation ID for audit events. */
  readonly requestId: string;
  /** Pine Connect runtime environment. */
  readonly environment: ConnectionEnvironment;
  /** Authenticated actor user ID responsible for the operation. */
  readonly actorUserId: string;
}

/**
 * Tool context required to resolve a user's effective tool permission.
 */
export interface ResolveToolPermissionInput extends PermissionRequestContext {
  /** Pine Connect user ID that owns the permission decision. */
  readonly userId: string;
  /** Provider registry ID that owns the MCP server. */
  readonly providerId: string;
  /** Provider registry slug for safe audit metadata. */
  readonly providerSlug: string;
  /** MCP server registry ID that owns the tool. */
  readonly mcpServerId: string;
  /** MCP server registry slug for safe audit metadata. */
  readonly mcpServerSlug: string;
  /** Connector auth boundary selected by the registry MCP server. */
  readonly authBoundary: ConnectionAuthBoundary;
  /** MCP tool registry ID being resolved. */
  readonly mcpToolId: string;
  /** Default registry policy for this tool. */
  readonly defaultPermission: ToolDefaultPermission;
  /** Provider scopes required by this tool before an allow decision can be effective. */
  readonly requiredScopes: readonly string[];
}

/**
 * Input for granting an explicit tool permission.
 */
export interface GrantToolPermissionInput extends ResolveToolPermissionInput {
  /** Explicit allow or deny decision to store. */
  readonly permission: ExplicitToolPermission;
}

/**
 * Registry tool metadata required to list effective user permission state.
 */
export interface PermissionToolContext {
  /** MCP tool registry ID being resolved. */
  readonly mcpToolId: string;
  /** Stable registry tool name. */
  readonly name: string;
  /** Wire name exposed to MCP clients. */
  readonly wireName: string;
  /** Human-readable tool label. */
  readonly displayName: string;
  /** Registry risk label for the tool. */
  readonly riskLevel: string;
  /** Default registry policy for this tool. */
  readonly defaultPermission: ToolDefaultPermission;
  /** Provider scopes required by this tool before an allow decision can be effective. */
  readonly requiredScopes: readonly string[];
}

/**
 * Input for listing all effective permission states for one connector.
 */
export interface ListToolPermissionsInput extends PermissionRequestContext {
  /** Pine Connect user ID that owns the permission decision. */
  readonly userId: string;
  /** Provider registry ID that owns the MCP server. */
  readonly providerId: string;
  /** Provider registry slug for safe audit metadata. */
  readonly providerSlug: string;
  /** MCP server registry ID that owns the tools. */
  readonly mcpServerId: string;
  /** MCP server registry slug for safe audit metadata. */
  readonly mcpServerSlug: string;
  /** Connector auth boundary selected by the registry MCP server. */
  readonly authBoundary: ConnectionAuthBoundary;
  /** Registry tools selected for permission state resolution. */
  readonly tools: readonly PermissionToolContext[];
}

/**
 * Result returned after granting an explicit tool permission.
 */
export interface GrantToolPermissionResult {
  /** Stored active explicit permission record. */
  readonly explicitPermission: UserToolPermission;
}

/**
 * Result returned after revoking an explicit tool permission.
 */
export interface RevokeToolPermissionResult {
  /** Revoked explicit permission record, or null when no active decision existed. */
  readonly revokedPermission: UserToolPermission | null;
  /** Effective permission after the explicit decision has been cleared. */
  readonly effectivePermission: EffectiveToolPermission;
}

/**
 * Safe permission state exposed by connector permission APIs.
 */
export interface ToolPermissionState extends EffectiveToolPermission {
  /** MCP tool registry ID. */
  readonly toolId: string;
}

/**
 * Safe permission state with registry tool metadata.
 */
export interface ListedToolPermissionState extends ToolPermissionState {
  /** Stable registry tool name. */
  readonly name: string;
  /** Wire name exposed to MCP clients. */
  readonly wireName: string;
  /** Human-readable tool label. */
  readonly displayName: string;
  /** Registry risk label for the tool. */
  readonly riskLevel: string;
  /** Default registry policy for this tool. */
  readonly defaultPermission: ToolDefaultPermission;
}

/**
 * Typed, route-safe permission service failure codes.
 */
export type PermissionServiceErrorCode =
  | 'PERMISSION_REPOSITORY_FAILURE'
  | 'PERMISSION_CONNECTION_LOOKUP_FAILURE';

/**
 * Permission service operation names safe for route-level error mapping.
 */
export type PermissionServiceOperation =
  | 'grant_permission'
  | 'revoke_permission'
  | 'resolve_tool_permission'
  | 'resolve_connection_status';

/**
 * Error raised by PermissionService for request-path failures.
 */
export class PermissionServiceError extends Error {
  readonly code: PermissionServiceErrorCode;
  readonly operation: PermissionServiceOperation;
  readonly publicMessage = 'Permission operation failed.';

  constructor(code: PermissionServiceErrorCode, operation: PermissionServiceOperation) {
    super('Permission operation failed.');
    this.name = 'PermissionServiceError';
    this.code = code;
    this.operation = operation;
  }
}

/**
 * Application service for explicit grants and runtime effective permission resolution.
 */
export class PermissionService {
  private readonly permissionRepository: UserToolPermissionRepository;
  private readonly connectionRepository: UserConnectionRepository;
  private readonly auditWriter: AuditEventWriter;
  private readonly now: PermissionClock;

  /**
   * Creates a permission service with injected persistence, audit, and clock ports.
   */
  constructor(options: PermissionServiceOptions) {
    this.permissionRepository = options.permissionRepository;
    this.connectionRepository = options.connectionRepository;
    this.auditWriter = options.auditWriter;
    this.now = options.now;
  }

  /**
   * Stores an explicit allow or deny decision for one user tool permission.
   */
  async grantPermission(input: GrantToolPermissionInput): Promise<GrantToolPermissionResult> {
    const grantedAt = this.now();
    let explicitPermission: UserToolPermission;
    try {
      explicitPermission = await this.permissionRepository.setPermission({
        userId: input.userId,
        mcpToolId: input.mcpToolId,
        permission: input.permission,
        grantedAt,
      });
    } catch {
      throw new PermissionServiceError('PERMISSION_REPOSITORY_FAILURE', 'grant_permission');
    }

    await this.auditWriter.write({
      eventType: 'permission.granted',
      actorUserId: input.actorUserId,
      targetType: 'mcp_tool',
      targetId: input.mcpToolId,
      requestId: input.requestId,
      environment: input.environment,
      decision: input.permission,
      reason: 'user_permission_granted',
      metadata: {
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        permission: input.permission,
        source: 'user',
      },
    });

    return { explicitPermission };
  }

  /**
   * Lists effective permission state for each tool on a selected connector.
   */
  async listToolPermissions(
    input: ListToolPermissionsInput,
  ): Promise<readonly ListedToolPermissionState[]> {
    const results: ListedToolPermissionState[] = [];

    for (const tool of input.tools) {
      const effectivePermission = await this.resolveToolPermission({
        requestId: input.requestId,
        environment: input.environment,
        actorUserId: input.actorUserId,
        userId: input.userId,
        providerId: input.providerId,
        providerSlug: input.providerSlug,
        mcpServerId: input.mcpServerId,
        mcpServerSlug: input.mcpServerSlug,
        authBoundary: input.authBoundary,
        mcpToolId: tool.mcpToolId,
        defaultPermission: tool.defaultPermission,
        requiredScopes: tool.requiredScopes,
      });

      results.push({
        toolId: tool.mcpToolId,
        name: tool.name,
        wireName: tool.wireName,
        displayName: tool.displayName,
        riskLevel: tool.riskLevel,
        defaultPermission: tool.defaultPermission,
        ...effectivePermission,
      });
    }

    return results;
  }

  /**
   * Stores an explicit tool permission and returns the resulting effective state.
   */
  async setToolPermission(input: GrantToolPermissionInput): Promise<ToolPermissionState> {
    await this.grantPermission(input);
    const effectivePermission = await this.resolveToolPermission(input);

    return {
      toolId: input.mcpToolId,
      ...effectivePermission,
    };
  }

  /**
   * Revokes an explicit decision and returns the effective default after revocation.
   */
  async revokePermission(input: ResolveToolPermissionInput): Promise<RevokeToolPermissionResult> {
    const revokedAt = this.now();
    let revokedPermission: UserToolPermission | null;
    try {
      revokedPermission = await this.permissionRepository.revokePermission({
        userId: input.userId,
        mcpToolId: input.mcpToolId,
        revokedAt,
      });
    } catch {
      throw new PermissionServiceError('PERMISSION_REPOSITORY_FAILURE', 'revoke_permission');
    }
    const effectivePermission = await this.resolveToolPermission(input);

    await this.auditWriter.write({
      eventType: 'permission.revoked',
      actorUserId: input.actorUserId,
      targetType: 'mcp_tool',
      targetId: input.mcpToolId,
      requestId: input.requestId,
      environment: input.environment,
      decision: effectivePermission.permission,
      reason: revokedPermission ? 'user_permission_revoked' : 'user_permission_absent',
      metadata: {
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        permission: effectivePermission.permission,
        source: effectivePermission.source,
      },
    });

    return { revokedPermission, effectivePermission };
  }

  /**
   * Revokes an explicit tool permission and returns the effective state after revocation.
   */
  async revokeToolPermission(input: ResolveToolPermissionInput): Promise<ToolPermissionState> {
    const result = await this.revokePermission(input);

    return {
      toolId: input.mcpToolId,
      ...result.effectivePermission,
    };
  }

  /**
   * Resolves the effective permission after considering explicit decisions and connection scope.
   */
  async resolveToolPermission(input: ResolveToolPermissionInput): Promise<EffectiveToolPermission> {
    let explicitPermission: UserToolPermission | null;
    try {
      explicitPermission = await this.permissionRepository.findActivePermission({
        userId: input.userId,
        mcpToolId: input.mcpToolId,
      });
    } catch {
      throw new PermissionServiceError('PERMISSION_REPOSITORY_FAILURE', 'resolve_tool_permission');
    }
    const connection = await this.resolveConnection(input);
    const connectionStatus = connection?.status ?? 'missing_connection';
    return resolveScopedEffectiveToolPermission({
      connectionStatus,
      defaultPermission: input.defaultPermission,
      explicitPermission: explicitPermission?.permission ?? null,
      connectionScopes: connection?.scopes ?? [],
      requiredScopes: input.requiredScopes,
    });
  }

  private async resolveConnection(input: ResolveToolPermissionInput): Promise<UserConnection | null> {
    try {
      return await this.connectionRepository.findCurrentConnection({
        userId: input.userId,
        providerId: input.providerId,
        mcpServerId: input.authBoundary === 'provider' ? null : input.mcpServerId,
        authBoundary: input.authBoundary,
        environment: input.environment,
      });
    } catch {
      throw new PermissionServiceError(
        'PERMISSION_CONNECTION_LOOKUP_FAILURE',
        'resolve_connection_status',
      );
    }
  }
}

const hasRequiredScopes = (
  connectionScopes: readonly string[],
  requiredScopes: readonly string[],
): boolean => {
  const grantedScopes = new Set(connectionScopes);

  return requiredScopes.every((scope) => grantedScopes.has(scope));
};
