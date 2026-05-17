import type { PineRole } from '@pine-connect/auth';
import { describe, expect, it } from 'vitest';
import { resolveAdminAccess } from '../admin/admin-rbac.js';
import type { CurrentUserDetails } from '../auth/current-user.js';

type ExpectedAdminAccess = {
  readonly isAdmin: boolean;
  readonly canReadRegistry: boolean;
  readonly canMutateRegistry: boolean;
  readonly canViewSecurity: boolean;
  readonly canReadRuntimeSafety: boolean;
  readonly canActivateRuntimeSafetyKillSwitch: boolean;
  readonly canDeactivateRuntimeSafetyKillSwitch: boolean;
  readonly canUpdateRuntimeSafetyPolicy: boolean;
  readonly canReadOrganizationMarketplacePolicy: boolean;
  readonly canMutateOrganizationMarketplacePolicy: boolean;
  readonly canReadCommercial: boolean;
  readonly canMutateCommercial: boolean;
  readonly canGenerateCommercialReports: boolean;
  readonly role: PineRole | null;
};

function createCurrentUser(roles: readonly string[]): CurrentUserDetails {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'admin-rbac@pineconnect.local',
    displayName: 'Admin RBAC Test User',
    roles,
  };
}

describe('resolveAdminAccess', () => {
  const cases: ReadonlyArray<{
    readonly name: string;
    readonly roles: readonly string[];
    readonly expected: ExpectedAdminAccess;
  }> = [
    {
      name: 'pine_admin',
      roles: ['pine_admin'],
      expected: {
        isAdmin: true,
        canReadRegistry: true,
        canMutateRegistry: true,
        canViewSecurity: true,
        canReadRuntimeSafety: true,
        canActivateRuntimeSafetyKillSwitch: true,
        canDeactivateRuntimeSafetyKillSwitch: false,
        canUpdateRuntimeSafetyPolicy: false,
        canReadOrganizationMarketplacePolicy: true,
        canMutateOrganizationMarketplacePolicy: false,
        canReadCommercial: true,
        canMutateCommercial: false,
        canGenerateCommercialReports: false,
        role: 'pine_admin',
      },
    },
    {
      name: 'pine_security_admin',
      roles: ['pine_security_admin'],
      expected: {
        isAdmin: true,
        canReadRegistry: true,
        canMutateRegistry: false,
        canViewSecurity: true,
        canReadRuntimeSafety: true,
        canActivateRuntimeSafetyKillSwitch: true,
        canDeactivateRuntimeSafetyKillSwitch: true,
        canUpdateRuntimeSafetyPolicy: true,
        canReadOrganizationMarketplacePolicy: true,
        canMutateOrganizationMarketplacePolicy: false,
        canReadCommercial: false,
        canMutateCommercial: false,
        canGenerateCommercialReports: false,
        role: 'pine_security_admin',
      },
    },
    {
      name: 'pine_readonly_admin',
      roles: ['pine_readonly_admin'],
      expected: {
        isAdmin: true,
        canReadRegistry: true,
        canMutateRegistry: false,
        canViewSecurity: false,
        canReadRuntimeSafety: true,
        canActivateRuntimeSafetyKillSwitch: false,
        canDeactivateRuntimeSafetyKillSwitch: false,
        canUpdateRuntimeSafetyPolicy: false,
        canReadOrganizationMarketplacePolicy: true,
        canMutateOrganizationMarketplacePolicy: false,
        canReadCommercial: true,
        canMutateCommercial: false,
        canGenerateCommercialReports: false,
        role: 'pine_readonly_admin',
      },
    },
    {
      name: 'pine_commercial_operator',
      roles: ['pine_commercial_operator'],
      expected: {
        isAdmin: true,
        canReadRegistry: false,
        canMutateRegistry: false,
        canViewSecurity: false,
        canReadRuntimeSafety: false,
        canActivateRuntimeSafetyKillSwitch: false,
        canDeactivateRuntimeSafetyKillSwitch: false,
        canUpdateRuntimeSafetyPolicy: false,
        canReadOrganizationMarketplacePolicy: false,
        canMutateOrganizationMarketplacePolicy: false,
        canReadCommercial: true,
        canMutateCommercial: true,
        canGenerateCommercialReports: true,
        role: 'pine_commercial_operator',
      },
    },
    {
      name: 'organization_admin',
      roles: ['organization_admin'],
      expected: {
        isAdmin: true,
        canReadRegistry: false,
        canMutateRegistry: false,
        canViewSecurity: false,
        canReadRuntimeSafety: false,
        canActivateRuntimeSafetyKillSwitch: false,
        canDeactivateRuntimeSafetyKillSwitch: false,
        canUpdateRuntimeSafetyPolicy: false,
        canReadOrganizationMarketplacePolicy: true,
        canMutateOrganizationMarketplacePolicy: true,
        canReadCommercial: false,
        canMutateCommercial: false,
        canGenerateCommercialReports: false,
        role: 'organization_admin',
      },
    },
    {
      name: 'end_user',
      roles: ['end_user'],
      expected: {
        isAdmin: false,
        canReadRegistry: false,
        canMutateRegistry: false,
        canViewSecurity: false,
        canReadRuntimeSafety: false,
        canActivateRuntimeSafetyKillSwitch: false,
        canDeactivateRuntimeSafetyKillSwitch: false,
        canUpdateRuntimeSafetyPolicy: false,
        canReadOrganizationMarketplacePolicy: false,
        canMutateOrganizationMarketplacePolicy: false,
        canReadCommercial: false,
        canMutateCommercial: false,
        canGenerateCommercialReports: false,
        role: null,
      },
    },
    {
      name: 'pine_admin as strongest mixed role',
      roles: ['end_user', 'pine_readonly_admin', 'pine_security_admin', 'pine_admin'],
      expected: {
        isAdmin: true,
        canReadRegistry: true,
        canMutateRegistry: true,
        canViewSecurity: true,
        canReadRuntimeSafety: true,
        canActivateRuntimeSafetyKillSwitch: true,
        canDeactivateRuntimeSafetyKillSwitch: true,
        canUpdateRuntimeSafetyPolicy: true,
        canReadOrganizationMarketplacePolicy: true,
        canMutateOrganizationMarketplacePolicy: false,
        canReadCommercial: true,
        canMutateCommercial: false,
        canGenerateCommercialReports: false,
        role: 'pine_admin',
      },
    },
    {
      name: 'pine_security_admin over readonly mixed role',
      roles: ['end_user', 'pine_readonly_admin', 'pine_security_admin'],
      expected: {
        isAdmin: true,
        canReadRegistry: true,
        canMutateRegistry: false,
        canViewSecurity: true,
        canReadRuntimeSafety: true,
        canActivateRuntimeSafetyKillSwitch: true,
        canDeactivateRuntimeSafetyKillSwitch: true,
        canUpdateRuntimeSafetyPolicy: true,
        canReadOrganizationMarketplacePolicy: true,
        canMutateOrganizationMarketplacePolicy: false,
        canReadCommercial: true,
        canMutateCommercial: false,
        canGenerateCommercialReports: false,
        role: 'pine_security_admin',
      },
    },
  ];

  it.each(cases)('resolves $name access', ({ roles, expected }) => {
    expect(resolveAdminAccess(createCurrentUser(roles))).toEqual(expected);
  });
});
