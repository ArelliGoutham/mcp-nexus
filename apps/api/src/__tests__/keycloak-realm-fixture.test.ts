import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const realmPath = resolve(process.cwd(), '../../infra/keycloak/pine-connect-realm.json');

describe('local Keycloak realm fixture', () => {
  it('allows local HTTP OIDC discovery and worktree web origins', () => {
    const realm = JSON.parse(readFileSync(realmPath, 'utf8')) as {
      readonly sslRequired?: string;
      readonly clients?: readonly {
        readonly clientId?: string;
        readonly redirectUris?: readonly string[];
        readonly webOrigins?: readonly string[];
      }[];
    };

    const webClient = realm.clients?.find((client) => client.clientId === 'pine-connect-web');

    expect(realm.sslRequired).toBe('none');
    expect(webClient?.redirectUris).toContain('http://localhost:3001/*');
    expect(webClient?.redirectUris).toContain('http://127.0.0.1:3001/*');
    expect(webClient?.webOrigins).toContain('http://localhost:3001');
    expect(webClient?.webOrigins).toContain('http://127.0.0.1:3001');
  });
});
