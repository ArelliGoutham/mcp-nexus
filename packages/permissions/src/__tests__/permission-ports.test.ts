import { describe, expectTypeOf, it } from 'vitest';
import type { UserToolPermission, UserToolPermissionRepository } from '../permission-ports.js';

describe('UserToolPermissionRepository', () => {
  it('returns persistence records from revoke without resolving effective policy', () => {
    expectTypeOf<UserToolPermissionRepository['revokePermission']>().returns.resolves.toEqualTypeOf<
      UserToolPermission | null
    >();
  });
});
