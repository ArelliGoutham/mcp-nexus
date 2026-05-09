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
      scope: 'mcp:tools.read mcp:tools.call',
    });

    expect(parsed.resource).toBe('https://demo.pineconnect.example/mcp');
  });

  it('accepts ordinary path-like OAuth URL query values and benign key substrings', () => {
    const parsed = authorizationRequestSchema.parse({
      ...baseAuthorizationRequest,
      redirect_uri: 'https://chat.openai.com/aip/plugin?keyboard=qwerty',
      resource: 'https://demo.pineconnect.example/mcp?filter=store/123&author=goutham',
      scope: 'mcp:tools.read',
    });

    expect(parsed.redirect_uri).toBe('https://chat.openai.com/aip/plugin?keyboard=qwerty');
    expect(parsed.resource).toBe(
      'https://demo.pineconnect.example/mcp?filter=store/123&author=goutham',
    );
  });

  it.each([
    ['redirect_uri', 'https://chat.openai.com/aip/plugin?access_token=raw-token'],
    ['redirect_uri', 'https://chat.openai.com/aip/plugin?code=raw-code'],
    ['redirect_uri', 'https://chat.openai.com/aip/plugin?client_secret=raw-secret'],
    ['redirect_uri', 'https://chat.openai.com/aip/plugin?session=raw-session'],
    ['resource', 'https://demo.pineconnect.example/mcp?access_token=raw-token'],
    ['resource', 'https://demo.pineconnect.example/mcp?callback=https%3A%2F%2Fevil.example'],
  ])('rejects unsafe authorization %s URL value %s', (field, value) => {
    expect(() =>
      authorizationRequestSchema.parse({
        ...baseAuthorizationRequest,
        [field]: value,
      }),
    ).toThrow();
  });

  it.each([
    'mcp:tools.read',
    'mcp:tools.call',
    'mcp:tools.read mcp:tools.call',
  ])('accepts supported MCP authorization scope value %s', (scope) => {
    const parsed = authorizationRequestSchema.parse({
      ...baseAuthorizationRequest,
      scope,
    });

    expect(parsed.scope).toBe(scope);
  });

  it.each([
    'mcp:tools',
    'mcp:resources',
    'openid email profile',
    'https://evil.example/callback?access_token=raw-scope-token',
    'mcp:tools/read',
    'mcp:tools?access_token=raw-scope-token',
    'mcp%3Atools',
    'mcp%ZZ?access_token=raw-scope-token',
    'mcp:tools session_cookie=raw-cookie',
    'jwt=raw-jwt',
    'credential=raw-credential',
    'client_assertion=raw-client-assertion',
    'otpcodevalue=raw-otp-code',
    'resetcodevalue=raw-reset-code',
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
      scope: 'mcp:tools.read mcp:tools.call',
    });

    expect(parsed.token_endpoint_auth_method).toBe('none');
  });

  it('defaults dynamic client registration and authorization requests to read and call scopes', () => {
    const registration = clientRegistrationRequestSchema.parse({
      client_name: 'mcp-remote',
      redirect_uris: ['http://localhost:11206/callback'],
    });
    const authorization = authorizationRequestSchema.parse(baseAuthorizationRequest);

    expect(registration.scope).toBe('mcp:tools.read mcp:tools.call');
    expect(authorization.scope).toBe('mcp:tools.read mcp:tools.call');
  });

  it('accepts mcp-remote dynamic client registration with refresh-token grant metadata', () => {
    const parsed = clientRegistrationRequestSchema.parse({
      client_name: 'mcp-remote',
      redirect_uris: ['http://localhost:11206/callback'],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: 'mcp:tools.read mcp:tools.call',
    });

    expect(parsed.grant_types).toEqual(['authorization_code', 'refresh_token']);
  });

  it('rejects dynamic client registration redirect URIs with sensitive query data', () => {
    expect(() =>
      clientRegistrationRequestSchema.parse({
        client_name: 'ChatGPT Developer Mode',
        redirect_uris: ['https://chat.openai.com/aip/plugin?access_token=raw-token'],
        grant_types: ['authorization_code'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        scope: 'mcp:tools.read',
      }),
    ).toThrow();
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

  it('rejects token exchange redirect URI and resource URL values with sensitive query data', () => {
    expect(() =>
      tokenRequestSchema.parse({
        grant_type: 'authorization_code',
        code: 'opaque-code',
        client_id: 'pc_client_test',
        redirect_uri: 'https://chat.openai.com/aip/plugin?session=raw-session',
        code_verifier: 'v'.repeat(64),
        resource: 'https://demo.pineconnect.example/mcp',
      }),
    ).toThrow();

    expect(() =>
      tokenRequestSchema.parse({
        grant_type: 'authorization_code',
        code: 'opaque-code',
        client_id: 'pc_client_test',
        redirect_uri: 'https://chat.openai.com/aip/plugin',
        code_verifier: 'v'.repeat(64),
        resource: 'https://demo.pineconnect.example/mcp?client_secret=raw-secret',
      }),
    ).toThrow();
  });
});
