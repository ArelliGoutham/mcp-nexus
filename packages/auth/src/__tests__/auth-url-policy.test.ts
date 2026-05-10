import { describe, expect, it } from 'vitest';
import {
  isSafeAuthRedirectUri,
  isSafeAuthReturnTo,
  isSafeAuthScopeValue,
  isSafeOAuthResourceUri,
  isSensitiveAuthQueryKey,
  resolveSafeAuthReturnTo,
} from '../auth-url-policy.js';

describe('auth URL policy', () => {
  const publicUrls = {
    appBaseUrl: 'http://localhost:3000',
    apiPublicUrl: 'http://localhost:4000',
  };

  it('does not treat benign auth or key substrings as sensitive query keys', () => {
    expect(isSensitiveAuthQueryKey('author')).toBe(false);
    expect(isSensitiveAuthQueryKey('auth_boundary')).toBe(false);
    expect(isSensitiveAuthQueryKey('keyboard')).toBe(false);
    expect(isSensitiveAuthQueryKey('private_key')).toBe(true);
    expect(isSensitiveAuthQueryKey('client_secret')).toBe(true);
    expect(isSensitiveAuthQueryKey('access_token')).toBe(true);
  });

  it.each([
    'access_token_value',
    'refreshTokenValue',
    'api_key_value',
    'privateKeyValue',
    'authorization_header',
    'bearer',
    'bearervalue',
    'jwt',
    'client_assertion',
    'credential',
    'credentials',
    'reset_code',
    'otpCode',
    'otpcodevalue',
    'resetcodevalue',
  ])('treats explicit sensitive query key form %s as sensitive', (key) => {
    expect(isSensitiveAuthQueryKey(key)).toBe(true);
  });

  it.each([
    'clientsecretvalue',
    'privatekeyvalue',
    'apikeyvalue',
    'authcodevalue',
    'authorizationheader',
    'clientassertionvalue',
    'codeverifiervalue',
    'accesstokenvalue',
    'bearervalue',
    'refreshtokenvalue',
    'idtokenvalue',
    'otpcodevalue',
    'resetcodevalue',
  ])('treats collapsed lowercase sensitive query key form %s as sensitive', (key) => {
    expect(isSensitiveAuthQueryKey(key)).toBe(true);
  });

  it('allows safe connector return targets with ordinary slash-bearing filters', () => {
    expect(resolveSafeAuthReturnTo(publicUrls, '/connectors?view=admin/path')).toBe(
      'http://localhost:3000/connectors?view=admin/path',
    );
    expect(isSafeAuthReturnTo(publicUrls, '/connectors?author=goutham')).toBe(true);
  });

  it('allows the Pine Connect auth page as a safe force-login return target', () => {
    expect(resolveSafeAuthReturnTo(publicUrls, '/auth/pine-connect?force_login=true')).toBe(
      'http://localhost:3000/auth/pine-connect?force_login=true',
    );
    expect(
      resolveSafeAuthReturnTo(
        publicUrls,
        'http://localhost:3000/auth/pine-connect?force_login=true',
      ),
    ).toBe('http://localhost:3000/auth/pine-connect?force_login=true');
  });

  it('still rejects nested navigation and sensitive connector return targets', () => {
    expect(resolveSafeAuthReturnTo(publicUrls, '/connectors?next=admin/path')).toBeNull();
    expect(resolveSafeAuthReturnTo(publicUrls, '/connectors?private_key=raw-key')).toBeNull();
    expect(resolveSafeAuthReturnTo(publicUrls, '/auth/pine-connect?token=raw-token')).toBeNull();
  });

  it('allows ordinary path-like OAuth URL values while rejecting nested redirects and secrets', () => {
    expect(isSafeOAuthResourceUri('https://demo.pineconnect.example/mcp?filter=store/123')).toBe(
      true,
    );
    expect(isSafeAuthRedirectUri('https://chat.openai.com/aip/plugin?keyboard=qwerty')).toBe(true);
    expect(
      isSafeOAuthResourceUri(
        'https://demo.pineconnect.example/mcp?access_token_value=raw-token',
      ),
    ).toBe(false);
    expect(
      isSafeOAuthResourceUri(
        'https://demo.pineconnect.example/mcp?callback=https%3A%2F%2Fevil.example',
      ),
    ).toBe(false);
    expect(isSafeAuthRedirectUri('https://chat.openai.com/aip/plugin?client_secret=raw-secret')).toBe(
      false,
    );
  });

  it.each([
    'jwt=raw-jwt',
    'credential=raw-credential',
    'credentials=raw-credentials',
    'client_assertion=raw-client-assertion',
    'otpcodevalue=raw-otp-code',
    'resetcodevalue=raw-reset-code',
    'bearervalue=raw-bearer-token',
  ])('rejects credential-shaped scope value %s', (scope) => {
    expect(isSafeAuthScopeValue(scope)).toBe(false);
  });

  it.each([
    'mcp:tools',
    'mcp:tools.read',
    'mcp:tools.call',
    'mcp:tools mcp:resources',
    'openid email profile',
  ])('allows safe scope value %s', (scope) => {
    expect(isSafeAuthScopeValue(scope)).toBe(true);
  });

  it.each([
    'clientsecretvalue',
    'privatekeyvalue',
    'apikeyvalue',
    'authcodevalue',
    'authorizationheader',
    'clientassertionvalue',
    'codeverifiervalue',
    'accesstokenvalue',
    'bearervalue',
    'refreshtokenvalue',
    'idtokenvalue',
    'otpcodevalue',
    'resetcodevalue',
  ])('rejects collapsed sensitive query key %s on return, redirect, and resource URLs', (key) => {
    expect(resolveSafeAuthReturnTo(publicUrls, `/connectors?${key}=raw-sensitive-value`)).toBeNull();
    expect(isSafeAuthRedirectUri(`https://chat.openai.com/aip/plugin?${key}=raw-sensitive-value`)).toBe(
      false,
    );
    expect(isSafeOAuthResourceUri(`https://demo.pineconnect.example/mcp?${key}=raw-sensitive-value`)).toBe(
      false,
    );
  });
});
