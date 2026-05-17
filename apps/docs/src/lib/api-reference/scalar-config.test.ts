import { describe, expect, it } from 'vitest';
import {
  OPENAPI_ARTIFACT_URL,
  createScalarApiReferenceConfig,
  isLocalApiReferenceTryItAllowed,
  rejectUnsafeLocalTryItRequest,
} from './scalar-config';

describe('createScalarApiReferenceConfig', () => {
  it('uses the generated OpenAPI artifact and safe read-only defaults', () => {
    const config = createScalarApiReferenceConfig();

    expect(config.url).toBe('/openapi/pine-connect-api.json');
    expect(config.url).toBe(OPENAPI_ARTIFACT_URL);
    expect(config.hideTestRequestButton).toBe(true);
    expect(config.hideClientButton).toBe(true);
    expect(config.hiddenClients).toBe(true);
    expect(config.persistAuth).toBe(false);
    expect(config.telemetry).toBe(false);
    expect(config.showDeveloperTools).toBe('never');
    expect(config.agent).toEqual({ disabled: true });
    expect(config.withDefaultFonts).toBe(false);
    expect(config.documentDownloadType).toBe('json');
    expect(config.authentication).toBeUndefined();
    expect(config.proxyUrl).toBeUndefined();
  });

  it('keeps try-it disabled unless local development explicitly opts in to a local API server', () => {
    expect(
      isLocalApiReferenceTryItAllowed({
        environment: 'production',
        enabled: true,
        apiServerUrl: 'http://localhost:4000',
      }),
    ).toBe(false);
    expect(
      isLocalApiReferenceTryItAllowed({
        environment: 'development',
        enabled: false,
        apiServerUrl: 'http://localhost:4000',
      }),
    ).toBe(false);
    expect(
      isLocalApiReferenceTryItAllowed({
        environment: 'development',
        enabled: true,
        apiServerUrl: 'https://api.example.com',
      }),
    ).toBe(false);
    expect(
      isLocalApiReferenceTryItAllowed({
        environment: 'development',
        enabled: true,
        apiServerUrl: 'http://localhost:4000',
      }),
    ).toBe(true);
  });

  it('enables the test request button only for the local opt-in path without persisting auth', () => {
    const config = createScalarApiReferenceConfig({
      environment: 'development',
      enableLocalTryIt: true,
      apiServerUrl: 'http://127.0.0.1:4000',
    });

    expect(config.hideTestRequestButton).toBe(false);
    expect(config.servers).toEqual([{ url: 'http://127.0.0.1:4000', description: 'Local development API' }]);
    expect(config.persistAuth).toBe(false);
    expect(config.telemetry).toBe(false);
    expect(config.showDeveloperTools).toBe('never');
    expect(config.authentication).toBeUndefined();
    expect(config.onBeforeRequest).toBe(rejectUnsafeLocalTryItRequest);
  });
});

describe('rejectUnsafeLocalTryItRequest', () => {
  it.each([
    ['health', 'GET', 'http://localhost:4000/health'],
    ['OpenAPI artifact', 'GET', 'http://127.0.0.1:4000/openapi/pine-connect-api.json'],
    ['connector catalog', 'HEAD', 'http://localhost:4000/connectors'],
    ['protected resource metadata', 'OPTIONS', 'http://localhost:4000/.well-known/oauth-protected-resource'],
  ])('allows read-only local %s requests', (_label, method, url) => {
    expect(() => {
      rejectUnsafeLocalTryItRequest({ request: new Request(url, { method }) });
    }).not.toThrow();
  });

  it.each([
    ['remote host', 'GET', 'https://api.example.com/connectors'],
    ['write method', 'POST', 'http://localhost:4000/connectors'],
    ['OAuth callback', 'GET', 'http://localhost:4000/oauth/callback'],
    ['logout', 'GET', 'http://localhost:4000/logout'],
    ['disconnect', 'GET', 'http://localhost:4000/connectors/swift-cart/disconnect'],
    ['emergency kill switch', 'GET', 'http://localhost:4000/admin/runtime-safety/emergency-kill-switch'],
    ['high-risk confirmation', 'GET', 'http://localhost:4000/mcp/high-risk-confirmation'],
    ['registry mutation surface', 'GET', 'http://localhost:4000/admin/registry/providers'],
    ['provider submission review', 'GET', 'http://localhost:4000/admin/provider-submissions/sub_123/review'],
    ['marketplace approval', 'GET', 'http://localhost:4000/marketplace/listings/list_123/approve'],
    ['admin policy mutation surface', 'GET', 'http://localhost:4000/admin/organization-policy/tool-policy'],
    ['unknown path', 'GET', 'http://localhost:4000/internal/debug'],
  ])('rejects unsafe local try-it request: %s', (_label, method, url) => {
    expect(() => {
      rejectUnsafeLocalTryItRequest({ request: new Request(url, { method }) });
    }).toThrow();
  });
});
