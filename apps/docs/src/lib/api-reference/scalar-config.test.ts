import { describe, expect, it } from 'vitest';
import {
  OPENAPI_ARTIFACT_URL,
  createScalarApiReferenceConfig,
  isLocalApiReferenceTryItAllowed,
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
  });
});
