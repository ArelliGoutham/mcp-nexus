import { describe, expect, it } from 'vitest';
import {
  authorizationRequestSchema,
  clientRegistrationRequestSchema,
  tokenRequestSchema,
} from '../mcp-oauth-schemas.js';

describe('MCP OAuth schemas', () => {
  const baseAuthorizationRequest = {
    response_type: 'code',
    client_id: 'pc_client_test',
    redirect_uri: 'https://chat.openai.com/aip/plugin',
    code_challenge: 'a'.repeat(43),
    code_challenge_method: 'S256',
    resource: 'https://demo.pineconnect.example/mcp',
    state: 'state-value',
  } as const;

  it('accepts a PKCE authorization-code request with resource binding', () => {
    const parsed = authorizationRequestSchema.parse({
      ...baseAuthorizationRequest,
      scope: 'mcp:tools',
    });

    expect(parsed.resource).toBe('https://demo.pineconnect.example/mcp');
  });

  it.each([
    'mcp:tools',
    'mcp:tools.read',
    'mcp:tools.call',
    'mcp:tools mcp:resources',
    'openid email profile',
  ])('accepts existing safe authorization scope value %s', (scope) => {
    const parsed = authorizationRequestSchema.parse({
      ...baseAuthorizationRequest,
      scope,
    });

    expect(parsed.scope).toBe(scope);
  });

  it.each([
    'https://evil.example/callback?access_token=raw-scope-token',
    'mcp:tools/read',
    'mcp:tools?access_token=raw-scope-token',
    'mcp%3Atools',
    'mcp%ZZ?access_token=raw-scope-token',
    'mcp:tools session_cookie=raw-cookie',
  ])('rejects unsafe authorization scope value %s', (scope) => {
    expect(() =>
      authorizationRequestSchema.parse({
        ...baseAuthorizationRequest,
        scope,
      }),
    ).toThrow();
  });

  it('rejects authorization requests without PKCE S256', () => {
    expect(() =>
      authorizationRequestSchema.parse({
        response_type: 'code',
        client_id: 'pc_client_test',
        redirect_uri: 'https://chat.openai.com/aip/plugin',
        code_challenge: 'a'.repeat(43),
        code_challenge_method: 'plain',
        resource: 'https://demo.pineconnect.example/mcp',
      }),
    ).toThrow();
  });

  it('accepts dynamic public client registration', () => {
    const parsed = clientRegistrationRequestSchema.parse({
      client_name: 'ChatGPT Developer Mode',
      redirect_uris: ['https://chat.openai.com/aip/plugin'],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: 'mcp:tools',
    });

    expect(parsed.token_endpoint_auth_method).toBe('none');
  });

  it('accepts authorization-code token exchange with resource and verifier', () => {
    const parsed = tokenRequestSchema.parse({
      grant_type: 'authorization_code',
      code: 'opaque-code',
      client_id: 'pc_client_test',
      redirect_uri: 'https://chat.openai.com/aip/plugin',
      code_verifier: 'v'.repeat(64),
      resource: 'https://demo.pineconnect.example/mcp',
    });

    expect(parsed.grant_type).toBe('authorization_code');
  });
});
