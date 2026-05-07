import { describe, expect, it } from 'vitest';

import { runtimeDenialReasonSchema } from '../router-schemas.js';

describe('runtimeDenialReasonSchema', () => {
  it('parses registered runtime denial reasons', () => {
    expect(runtimeDenialReasonSchema.parse('permission_not_granted')).toBe('permission_not_granted');
  });

  it('rejects raw access-token-shaped reasons', () => {
    expect(runtimeDenialReasonSchema.safeParse('raw_access_token').success).toBe(false);
  });
});
