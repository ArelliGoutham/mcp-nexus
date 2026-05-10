import type { PineRole } from '@pine-connect/auth';
import type { CurrentUserDetails } from '../auth/current-user.js';

/**
 * Server-side admin authorization flags resolved from a Pine Connect user's roles.
 */
export interface AdminAccess {
  /** Indicates whether the user has any recognized admin role. */
  readonly isAdmin: boolean;
  /** Indicates whether the user can read admin registry views. */
  readonly canReadRegistry: boolean;
  /** Indicates whether the user can mutate admin registry objects. */
  readonly canMutateRegistry: boolean;
  /** Indicates whether the user can view security-sensitive admin screens. */
  readonly canViewSecurity: boolean;
  /** Strongest recognized admin role assigned to the user. */
  readonly role: PineRole | null;
}

/**
 * Resolves the strongest server-side admin access policy for a current user.
 */
export function resolveAdminAccess(user: CurrentUserDetails): AdminAccess {
  if (user.roles.includes('pine_admin')) {
    return {
      isAdmin: true,
      canReadRegistry: true,
      canMutateRegistry: true,
      canViewSecurity: true,
      role: 'pine_admin',
    };
  }

  if (user.roles.includes('pine_security_admin')) {
    return {
      isAdmin: true,
      canReadRegistry: true,
      canMutateRegistry: false,
      canViewSecurity: true,
      role: 'pine_security_admin',
    };
  }

  if (user.roles.includes('pine_readonly_admin')) {
    return {
      isAdmin: true,
      canReadRegistry: true,
      canMutateRegistry: false,
      canViewSecurity: false,
      role: 'pine_readonly_admin',
    };
  }

  return {
    isAdmin: false,
    canReadRegistry: false,
    canMutateRegistry: false,
    canViewSecurity: false,
    role: null,
  };
}
