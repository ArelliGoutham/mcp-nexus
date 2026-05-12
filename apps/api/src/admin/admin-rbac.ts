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
  /** Indicates whether the user can read runtime safety controls. */
  readonly canReadRuntimeSafety: boolean;
  /** Indicates whether the user can activate emergency runtime kill switches. */
  readonly canActivateRuntimeSafetyKillSwitch: boolean;
  /** Indicates whether the user can deactivate emergency runtime kill switches. */
  readonly canDeactivateRuntimeSafetyKillSwitch: boolean;
  /** Indicates whether the user can update runtime rate-limit policies. */
  readonly canUpdateRuntimeSafetyPolicy: boolean;
  /** Strongest recognized admin role assigned to the user. */
  readonly role: PineRole | null;
}

/**
 * Resolves the strongest server-side admin access policy for a current user.
 */
export function resolveAdminAccess(user: CurrentUserDetails): AdminAccess {
  const hasPineAdmin = user.roles.includes('pine_admin');
  const hasPineSecurityAdmin = user.roles.includes('pine_security_admin');
  const hasPineReadonlyAdmin = user.roles.includes('pine_readonly_admin');

  const canReadRuntimeSafety = hasPineAdmin || hasPineSecurityAdmin || hasPineReadonlyAdmin;
  const canActivateRuntimeSafetyKillSwitch = hasPineAdmin || hasPineSecurityAdmin;
  const canDeactivateRuntimeSafetyKillSwitch = hasPineSecurityAdmin;
  const canUpdateRuntimeSafetyPolicy = hasPineSecurityAdmin;

  if (user.roles.includes('pine_admin')) {
    return {
      isAdmin: true,
      canReadRegistry: true,
      canMutateRegistry: true,
      canViewSecurity: true,
      canReadRuntimeSafety,
      canActivateRuntimeSafetyKillSwitch,
      canDeactivateRuntimeSafetyKillSwitch,
      canUpdateRuntimeSafetyPolicy,
      role: 'pine_admin',
    };
  }

  if (user.roles.includes('pine_security_admin')) {
    return {
      isAdmin: true,
      canReadRegistry: true,
      canMutateRegistry: false,
      canViewSecurity: true,
      canReadRuntimeSafety,
      canActivateRuntimeSafetyKillSwitch,
      canDeactivateRuntimeSafetyKillSwitch,
      canUpdateRuntimeSafetyPolicy,
      role: 'pine_security_admin',
    };
  }

  if (user.roles.includes('pine_readonly_admin')) {
    return {
      isAdmin: true,
      canReadRegistry: true,
      canMutateRegistry: false,
      canViewSecurity: false,
      canReadRuntimeSafety,
      canActivateRuntimeSafetyKillSwitch,
      canDeactivateRuntimeSafetyKillSwitch,
      canUpdateRuntimeSafetyPolicy,
      role: 'pine_readonly_admin',
    };
  }

  return {
    isAdmin: false,
    canReadRegistry: false,
    canMutateRegistry: false,
    canViewSecurity: false,
    canReadRuntimeSafety: false,
    canActivateRuntimeSafetyKillSwitch: false,
    canDeactivateRuntimeSafetyKillSwitch: false,
    canUpdateRuntimeSafetyPolicy: false,
    role: null,
  };
}
