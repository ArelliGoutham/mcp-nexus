import type { PineConfig } from '@pine-connect/config';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';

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
} as const satisfies PineConfig;

describe('buildApiApp service bundle wiring', () => {
  it('closes shared API service resources when the app closes', async () => {
    const close = vi.fn(() => Promise.resolve());
    const app = await buildApiApp(config, {
      serviceFactory: () => ({
        authService: {
          continueAsLocalUser: vi.fn(),
          resolveSession: vi.fn(),
          logout: vi.fn(),
        },
        registryRepository: {
          upsertCategory: vi.fn(),
          upsertProvider: vi.fn(),
          upsertMcpServer: vi.fn(),
          upsertMcpEndpoint: vi.fn(),
          upsertMcpTool: vi.fn(),
          listProviderServers: vi.fn(),
          getMcpServerWithTools: vi.fn(),
          listMcpServerCatalog: vi.fn(),
        },
        close,
      }),
    });

    await app.close();

    expect(close).toHaveBeenCalledOnce();
  });
});
