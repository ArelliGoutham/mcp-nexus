import { describe, expect, it } from 'vitest';
import {
  evaluateProviderDeveloperAccess,
  resolveDeveloperSessionCapabilities,
  type ProviderDeveloperMembership,
} from '../developer-authorization-policy.js';

const actorId = '22222222-2222-4222-8222-222222222222';
const providerId = '11111111-1111-4111-8111-111111111111';

const activeMembership: ProviderDeveloperMembership = {
  id: '33333333-3333-4333-8333-333333333333',
  providerId,
  providerSlug: 'swiggy',
  providerDisplayName: 'Swiggy',
  userId: actorId,
  userSubject: 'keycloak|developer',
  userEmail: 'developer@example.test',
  displayName: 'Developer',
  membershipRole: 'developer',
  status: 'active',
};

describe('developer authorization policy', () => {
  it('allows provider developers with active membership for the exact provider', () => {
    const decision = evaluateProviderDeveloperAccess({
      actor: {
        id: actorId,
        roles: ['provider_developer'],
      },
      providerId,
      memberships: [activeMembership],
    });

    expect(decision).toEqual({
      allowed: true,
      reason: 'active_provider_membership',
      membershipId: activeMembership.id,
    });
  });

  it('denies provider developers for a different provider', () => {
    const decision = evaluateProviderDeveloperAccess({
      actor: {
        id: actorId,
        roles: ['provider_developer'],
      },
      providerId,
      memberships: [],
    });

    expect(decision).toEqual({
      allowed: false,
      reason: 'provider_membership_not_found',
    });
  });

  it('denies inactive memberships', () => {
    const decision = evaluateProviderDeveloperAccess({
      actor: {
        id: actorId,
        roles: ['provider_developer'],
      },
      providerId,
      memberships: [
        {
          ...activeMembership,
          membershipRole: 'owner',
          status: 'inactive',
        },
      ],
    });

    expect(decision).toEqual({
      allowed: false,
      reason: 'provider_membership_inactive',
    });
  });

  it('denies end users even if membership-like input is present', () => {
    const decision = evaluateProviderDeveloperAccess({
      actor: {
        id: actorId,
        roles: ['end_user'],
      },
      providerId,
      memberships: [activeMembership],
    });

    expect(decision).toEqual({
      allowed: false,
      reason: 'provider_developer_role_required',
    });
  });

  it('resolves developer portal capabilities only for active provider memberships', () => {
    expect(
      resolveDeveloperSessionCapabilities({
        actor: {
          id: actorId,
          roles: ['provider_developer'],
        },
        memberships: [],
      }),
    ).toEqual({
      canAccessDeveloperPortal: false,
      canManageProviderSubmissions: false,
      reason: 'active_provider_membership_required',
    });

    expect(
      resolveDeveloperSessionCapabilities({
        actor: {
          id: actorId,
          roles: ['provider_developer'],
        },
        memberships: [activeMembership],
      }),
    ).toEqual({
      canAccessDeveloperPortal: true,
      canManageProviderSubmissions: false,
      reason: 'active_provider_membership',
    });
  });
});
