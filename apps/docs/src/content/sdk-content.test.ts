import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const contentRoot = join(process.cwd(), 'src/content/sdks');
const openApiArtifactPath = join(process.cwd(), 'static/openapi/pine-connect-api.json');

function readSdkPage(fileName: string) {
  const pagePath = join(contentRoot, fileName);
  expect(existsSync(pagePath), `${fileName} should exist`).toBe(true);
  return readFileSync(pagePath, 'utf8');
}

describe('SDK authored docs', () => {
  it('documents support status and safe auth boundaries', () => {
    const overview = readSdkPage('index.mdoc');
    const auth = readSdkPage('auth.mdoc');
    const combined = `${overview}\n${auth}`;

    expect(combined).toContain('No SDK package is published');
    expect(combined).toContain('short-lived MCP access tokens are bearer credentials');
    expect(combined).toContain('Browser apps must not store long-lived secrets in localStorage');
    expect(combined).toContain('provider tokens never leave the backend vault');
    expect(combined).toContain('Reconnect sends the user back through MCP Nexus connector authorization');
  });

  it('covers connector authorization, permissions, tool calls, reconnect, and user-actionable errors', () => {
    const combined = [
      readSdkPage('connectors.mdoc'),
      readSdkPage('permissions.mdoc'),
      readSdkPage('tool-calls.mdoc'),
      readSdkPage('reconnect-and-errors.mdoc'),
    ].join('\n');

    for (const expected of [
      'List connectors',
      'Start authorization',
      'Verify connector permissions before calling tools',
      'tools/list',
      'tools/call',
      'revoked access',
      'expired token',
      'policy blocked',
      'high-risk confirmation',
      'rate limit',
      'timeout',
      'bounded retry',
    ]) {
      expect(combined).toContain(expected);
    }
  });

  it('keeps SDK HTTP examples aligned with the generated OpenAPI paths', () => {
    const openApiDocument = JSON.parse(readFileSync(openApiArtifactPath, 'utf8')) as {
      paths?: Record<string, unknown>;
    };
    const generatedPaths = new Set(Object.keys(openApiDocument.paths ?? {}));
    const sdkPages = [readSdkPage('connectors.mdoc'), readSdkPage('permissions.mdoc')].join('\n');

    for (const requiredPath of [
      '/connectors/catalog',
      '/connectors/{providerSlug}/{mcpServerSlug}/connection/oauth/start',
      '/connectors/{providerSlug}/{mcpServerSlug}/permissions',
    ]) {
      expect(generatedPaths.has(requiredPath), `${requiredPath} should exist in OpenAPI`).toBe(true);
    }

    expect(sdkPages).toContain('/connectors/catalog');
    expect(sdkPages).toContain('/connectors/${providerSlug}/${mcpServerSlug}/connection/oauth/start');
    expect(sdkPages).toContain('/connectors/${providerSlug}/${mcpServerSlug}/permissions');
    expect(sdkPages).not.toContain("'/connectors'");
    expect(sdkPages).not.toContain('/connectors/${connectorId}/authorize');
    expect(sdkPages).not.toContain('/connectors/${connectorId}/permissions');
  });
});
