import { describe, expect, it } from 'vitest';
import * as permissionsPackage from '../index.js';

describe('permissions package boundary', () => {
  it('exports the domain resolver and real service without pass-through leaks', () => {
    expect(permissionsPackage).toHaveProperty('resolveEffectiveToolPermission');
    expect(permissionsPackage).toHaveProperty('PermissionService');
    expect(permissionsPackage).not.toHaveProperty('getRepository');
  });
});
