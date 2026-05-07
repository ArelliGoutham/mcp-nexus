import type {
  EffectiveToolPermission,
  ExplicitToolPermission,
  ToolDefaultPermission,
} from './permission-schemas.js';
import type { UserToolPermissionRepository } from './permission-ports.js';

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
 * Domain service placeholder for future user tool permission workflows.
 */
export class PermissionService {
  /**
   * Creates a permission service around a replaceable repository port.
   */
  constructor(private readonly repository: UserToolPermissionRepository) {}

  /**
   * Returns the repository used by higher-level permission workflows.
   */
  getRepository(): UserToolPermissionRepository {
    return this.repository;
  }
}
