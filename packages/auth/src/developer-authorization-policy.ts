import type { PineRole } from './auth-schemas.js';

/**
 * Membership status values for provider developer access.
 */
export type ProviderDeveloperMembershipStatus = 'active' | 'inactive';

/**
 * Provider-scoped developer roles. These are not MCP Nexus admin roles.
 */
export type ProviderDeveloperMembershipRole = 'developer' | 'owner';

/**
 * Safe provider developer membership data used by authorization policies.
 */
export interface ProviderDeveloperMembership {
  readonly id: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly userId: string;
  readonly userSubject: string;
  readonly userEmail: string;
  readonly displayName: string;
  readonly membershipRole: ProviderDeveloperMembershipRole;
  readonly status: ProviderDeveloperMembershipStatus;
}

/**
 * Actor details needed to evaluate developer-provider ownership.
 */
export interface ProviderDeveloperActor {
  readonly id: string;
  readonly roles: readonly PineRole[];
}

/**
 * Input for provider developer ownership evaluation.
 */
export interface ProviderDeveloperAccessInput {
  readonly actor: ProviderDeveloperActor;
  readonly providerId: string;
  readonly memberships: readonly ProviderDeveloperMembership[];
}

/**
 * Provider developer ownership decision.
 */
export type ProviderDeveloperAccessDecision =
  | {
      readonly allowed: true;
      readonly reason: 'active_provider_membership';
      readonly membershipId: string;
    }
  | {
      readonly allowed: false;
      readonly reason:
        | 'provider_developer_role_required'
        | 'provider_membership_not_found'
        | 'provider_membership_inactive';
    };

/**
 * Developer portal capability result for the current actor.
 */
export interface DeveloperSessionCapabilities {
  readonly canAccessDeveloperPortal: boolean;
  readonly canManageProviderSubmissions: false;
  readonly reason:
    | 'active_provider_membership'
    | 'active_provider_membership_required'
    | 'provider_developer_role_required';
}

/**
 * Evaluates whether a provider developer can access resources owned by one provider.
 */
export function evaluateProviderDeveloperAccess(
  input: ProviderDeveloperAccessInput,
): ProviderDeveloperAccessDecision {
  if (!input.actor.roles.includes('provider_developer')) {
    return {
      allowed: false,
      reason: 'provider_developer_role_required',
    };
  }

  const matchingMembership = input.memberships.find(
    (membership) => membership.providerId === input.providerId,
  );

  if (!matchingMembership) {
    return {
      allowed: false,
      reason: 'provider_membership_not_found',
    };
  }

  if (matchingMembership.status !== 'active') {
    return {
      allowed: false,
      reason: 'provider_membership_inactive',
    };
  }

  return {
    allowed: true,
    reason: 'active_provider_membership',
    membershipId: matchingMembership.id,
  };
}

/**
 * Resolves developer portal capabilities from current roles and memberships.
 */
export function resolveDeveloperSessionCapabilities(input: {
  readonly actor: ProviderDeveloperActor;
  readonly memberships: readonly ProviderDeveloperMembership[];
}): DeveloperSessionCapabilities {
  if (!input.actor.roles.includes('provider_developer')) {
    return {
      canAccessDeveloperPortal: false,
      canManageProviderSubmissions: false,
      reason: 'provider_developer_role_required',
    };
  }

  if (!input.memberships.some((membership) => membership.status === 'active')) {
    return {
      canAccessDeveloperPortal: false,
      canManageProviderSubmissions: false,
      reason: 'active_provider_membership_required',
    };
  }

  return {
    canAccessDeveloperPortal: true,
    canManageProviderSubmissions: false,
    reason: 'active_provider_membership',
  };
}
