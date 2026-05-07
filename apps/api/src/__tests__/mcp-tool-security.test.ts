import { describe, expect, it } from 'vitest';
import { createMcpToolSecurityMetadata } from '../mcp/mcp-tool-security.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();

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
