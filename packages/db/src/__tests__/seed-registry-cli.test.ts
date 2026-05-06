import { describe, expect, it } from 'vitest';
import { formatSeedRegistryError } from '../cli/seed-registry.js';

describe('formatSeedRegistryError', () => {
  it('formats config-like errors without leaking raw inputs or secrets', () => {
    const error = {
      name: 'ZodError',
      issues: [
        {
          code: 'invalid_string',
          path: ['DATABASE_URL'],
          input: 'postgres://user:pass@example.com/db',
          message: 'Invalid url',
        },
      ],
      message:
        "Invalid DATABASE_URL input postgres://user:pass@example.com/db token=secret-token",
    };

    const formatted = formatSeedRegistryError(error);

    expect(formatted).toContain('Registry seed failed');
    expect(formatted).toContain('ZodError');
    expect(formatted).not.toContain('postgres://user:pass@example.com/db');
    expect(formatted).not.toContain('pass');
    expect(formatted).not.toContain('secret-token');
  });
});
