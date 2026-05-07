import type { ExplicitToolPermission } from './permission-schemas.js';

/**
 * Stored explicit tool permission record.
 */
export interface UserToolPermission {
  /** Stable permission record ID. */
  readonly id: string;
  /** Pine Connect user ID that owns the permission. */
  readonly userId: string;
  /** Registry tool ID the decision applies to. */
  readonly mcpToolId: string;
  /** Explicit allow or deny decision. */
  readonly permission: ExplicitToolPermission;
  /** Timestamp when the explicit permission was granted. */
  readonly grantedAt: Date;
  /** Timestamp when the explicit permission was revoked, or null while active. */
  readonly revokedAt: Date | null;
}

/**
 * Persistence port for explicit user tool permissions.
 */
export interface UserToolPermissionRepository {
  /** Finds the active explicit permission for a user and tool. */
  findActivePermission(input: {
    readonly userId: string;
    readonly mcpToolId: string;
  }): Promise<UserToolPermission | null>;
  /** Stores an explicit allow or deny decision. */
  setPermission(input: {
    readonly userId: string;
    readonly mcpToolId: string;
    readonly permission: ExplicitToolPermission;
  }): Promise<UserToolPermission>;
  /** Revokes an explicit permission decision and returns the revoked record, or null when none was active. */
  revokePermission(input: { readonly userId: string; readonly mcpToolId: string }): Promise<UserToolPermission | null>;
}
