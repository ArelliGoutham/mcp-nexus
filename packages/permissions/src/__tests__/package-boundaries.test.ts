import { describe, expect, it } from 'vitest';
import * as permissionsPackage from '../index.js';

describe('permissions package boundary', () => {
  it('exports the domain resolver without pass-through service placeholders', () => {
    expect(permissionsPackage).toHaveProperty('resolveEffectiveToolPermission');
    expect(permissionsPackage).not.toHaveProperty('PermissionService');
  });
});
