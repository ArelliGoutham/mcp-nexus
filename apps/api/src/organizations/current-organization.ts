import type { CurrentUserDetails } from '../auth/current-user.js';

/**
 * Authenticated actor context used by organization policy application services.
 */
export interface OrganizationPolicyActor {
  /** Current authenticated Pine Connect user. */
  readonly user: CurrentUserDetails;
  /** Request correlation identifier written to logs and audit events. */
  readonly requestId: string;
}

/**
 * Returns true when the actor can read organization marketplace policy routes.
 */
export function canReadOrganizationMarketplacePolicy(user: CurrentUserDetails): boolean {
  return (
    user.roles.includes('organization_admin') ||
    user.roles.includes('pine_admin') ||
    user.roles.includes('pine_security_admin') ||
    user.roles.includes('pine_readonly_admin')
  );
}

/**
 * Returns true when the actor can mutate organization marketplace policies.
 */
export function canMutateOrganizationMarketplacePolicy(user: CurrentUserDetails): boolean {
  return (
    user.roles.includes('organization_admin') ||
    user.roles.includes('pine_admin') ||
    user.roles.includes('pine_security_admin')
  );
}
