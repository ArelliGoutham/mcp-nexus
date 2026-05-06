import { describe, expect, it } from 'vitest';
import { formatDatabaseMigrationError } from '../cli/migrate.js';

describe('formatDatabaseMigrationError', () => {
  it('formats config-like migration errors without leaking raw inputs or secrets', () => {
    const error = {
      name: 'PostgresError',
      message:
        'Could not connect to postgres://user:pass@example.com/db with token=secret-token',
      payload: {
        databaseUrl: 'postgres://user:pass@example.com/db',
        apiKey: 'pine_secret_api_key',
        authCode: 'oauth-auth-code',
      },
    };

    const formatted = formatDatabaseMigrationError(error);

    expect(formatted).toBe(
      'Database migration failed. Retry after fixing configuration or database availability.',
    );
    expect(formatted).not.toContain('PostgresError');
    expect(formatted).not.toContain('postgres://user:pass@example.com/db');
    expect(formatted).not.toContain('pass');
    expect(formatted).not.toContain('secret-token');
    expect(formatted).not.toContain('pine_secret_api_key');
    expect(formatted).not.toContain('oauth-auth-code');
  });

  it('does not echo arbitrary error names or messages', () => {
    const formatted = formatDatabaseMigrationError({
      name: 'secret-token',
      message: 'postgres://user:pass@example/db',
    });

    expect(formatted).toBe(
      'Database migration failed. Retry after fixing configuration or database availability.',
    );
    expect(formatted).not.toContain('secret-token');
    expect(formatted).not.toContain('postgres://user:pass@example/db');
  });
});
