import type { PineConfig } from '@pine-connect/config';
import { describe, expect, it } from 'vitest';
import { createMcpToolSecurityMetadata } from '../mcp/mcp-tool-security.js';

const config = {
  environment: 'local',
  nodeEnvironment: 'test',
  api: { host: '127.0.0.1', port: 4000 },
  urls: {
    appBaseUrl: 'http://localhost:3000',
    apiPublicUrl: 'http://127.0.0.1:4000',
    mcpPublicUrl: 'http://localhost:4000/mcp',
  },
  database: { url: 'postgres://pine:pinedev@localhost:5432/pine_connect' },
  redis: { url: 'redis://localhost:6379' },
  keycloak: {
    issuerUrl: 'http://localhost:8080/realms/pine-connect',
    clientId: 'pine-connect-web',
    clientSecret: 'local-secret',
  },
  auth: { mode: 'dev', stateTtlSeconds: 600 },
  session: {
    cookieName: 'pine_connect_session',
    secret: 'local-development-session-secret-change-me-0001',
    ttlSeconds: 3600,
    cookieSecure: false,
  },
  logging: { level: 'silent', enabled: false },
  deepLinks: { ttlSeconds: 600 },
  mcpOAuth: {
    authCodeTtlSeconds: 300,
    accessTokenTtlSeconds: 3600,
  },
} as const satisfies PineConfig;

describe('createMcpToolSecurityMetadata', () => {
  it('describes Pine Connect MCP OAuth protection without secrets', () => {
    const metadata = createMcpToolSecurityMetadata(config);

    expect(metadata).toEqual({
      securitySchemes: [
        {
          type: 'oauth2',
          authorizationUrl: 'http://127.0.0.1:4000/oauth/authorize',
          tokenUrl: 'http://127.0.0.1:4000/oauth/token',
          resource: 'http://localhost:4000/mcp',
          scopes: ['mcp:tools.read', 'mcp:tools.call'],
        },
      ],
    });
    expect(JSON.stringify(metadata)).not.toMatch(/secret|password|client_secret/iu);
  });
});
