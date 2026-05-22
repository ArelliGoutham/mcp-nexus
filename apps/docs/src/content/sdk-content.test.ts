import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const contentRoot = join(process.cwd(), 'src/content/sdks');
const openApiArtifactPath = join(process.cwd(), 'static/openapi/pine-connect-api.json');
const packageReadmeRoot = join(process.cwd(), '../../packages');

function readSdkPage(fileName: string) {
  const pagePath = join(contentRoot, fileName);
  expect(existsSync(pagePath), `${fileName} should exist`).toBe(true);
  return readFileSync(pagePath, 'utf8');
}

function readPackageReadme(packageName: string) {
  const readmePath = join(packageReadmeRoot, packageName, 'README.md');
  expect(existsSync(readmePath), `${packageName} README should exist`).toBe(true);
  return readFileSync(readmePath, 'utf8');
}

describe('SDK authored docs', () => {
  it('documents installation handoff status and evidence boundaries', () => {
    const overview = readSdkPage('index.mdoc');
    const installation = readSdkPage('installation.mdoc');
    const combined = `${overview}\n${installation}`;

    for (const packageName of [
      '@pine-connect/client',
      '@pine-connect/provider',
      '@pine-connect/sdk-safety',
    ]) {
      expect(combined).toContain(packageName);
      expect(combined).toContain(`npm install ${packageName}`);
    }

    for (const tarball of [
      'outputs/phase-11-sdk-install-from-tarball/tarballs/pine-connect-client-0.1.0.tgz',
      'outputs/phase-11-sdk-install-from-tarball/tarballs/pine-connect-provider-0.1.0.tgz',
      'outputs/phase-11-sdk-install-from-tarball/tarballs/pine-connect-sdk-safety-0.1.0.tgz',
    ]) {
      expect(installation).toContain(tarball);
    }

    expect(combined).toContain('Actual npm publication has not been performed');
    expect(combined).toContain(
      '[Phase 11 SDK pack dry-run evidence template](https://github.com/Arelli-Goutham_pinegit/pine-connect/blob/main/docs/templates/phase-11-sdk-pack-dry-run-evidence.md)',
    );
    expect(combined).toContain(
      '[Phase 11 SDK install-from-tarball evidence template](https://github.com/Arelli-Goutham_pinegit/pine-connect/blob/main/docs/templates/phase-11-sdk-install-from-tarball-evidence.md)',
    );
    expect(combined).toContain('pnpm smoke:phase11:sdk-publication-release-gate');
    expect(combined).toContain(
      '[Phase 11 SDK publication release gate evidence template](https://github.com/Arelli-Goutham_pinegit/pine-connect/blob/main/docs/templates/phase-11-sdk-publication-release-gate-evidence.md)',
    );
    expect(combined).toContain('Operator-owned publication checklist');
    expect(combined).toContain('Trusted publishing/provenance configuration');
    expect(combined).toContain('Post-publication install check from the public registry');
    expect(combined).toContain('post-publication activation gate is blocked by default');
    expect(combined).toContain('pnpm smoke:phase12:sdk-post-publish-activation');
    expect(combined).toContain(
      '[Phase 12 SDK post-publish activation evidence template](https://github.com/Arelli-Goutham_pinegit/pine-connect/blob/main/docs/templates/phase-12-sdk-post-publish-activation-evidence.md)',
    );
    expect(combined).toContain('Public registry availability is not claimed by default');
    expect(combined).not.toContain('packages are available from the public npm registry');
    expect(combined).not.toContain('published_to_npm: pass');
    expect(combined).not.toContain('No SDK package is published');
    expect(combined).not.toContain('Do not publish it to npm');
    expect(combined).not.toContain('Phase 9 validation continues');
  });

  it('documents security disclosure handoff without requesting secrets', () => {
    const security = readSdkPage('security.mdoc');
    const readmes = [
      readPackageReadme('sdk-client'),
      readPackageReadme('sdk-provider'),
      readPackageReadme('sdk-safety'),
    ];

    for (const content of [security, ...readmes]) {
      expect(content).toContain('Report SDK security issues and suspected vulnerabilities');
      expect(content).toContain('https://github.com/Arelli-Goutham_pinegit/pine-connect/issues');
      expect(content).toContain('Do not paste tokens');
      expect(content).toContain('authorization headers');
      expect(content).toContain('provider secrets');
      expect(content).toContain('raw MCP tool arguments');
    }
  });

  it('documents support status and safe auth boundaries', () => {
    const overview = readSdkPage('index.mdoc');
    const auth = readSdkPage('auth.mdoc');
    const security = readSdkPage('security.mdoc');
    const combined = `${overview}\n${auth}\n${security}`;

    expect(combined).toContain('SDK callers provide short-lived MCP Nexus tokens');
    expect(combined).toContain('Short-lived MCP Nexus tokens are bearer credentials');
    expect(combined).toContain('SDKs do not acquire, refresh, persist, vault, or log credentials');
    expect(combined).toContain('Browser apps must not store long-lived secrets in localStorage');
    expect(combined).toContain('Provider tokens stay backend-only');
    expect(combined).toContain('Provider OAuth access tokens, refresh tokens, raw provider responses, and raw MCP tool arguments must not be passed into SDK constructors');
    expect(combined).toContain('Reconnect sends the user back through MCP Nexus connector authorization');
  });

  it('documents provider and safety package examples without secret-bearing inputs', () => {
    const providerSdk = readSdkPage('provider-typescript-sdk.mdoc');
    const sdkSafety = readSdkPage('sdk-safety.mdoc');
    const combined = `${providerSdk}\n${sdkSafety}`;

    expect(providerSdk).toContain("from '@pine-connect/provider'");
    expect(providerSdk).toContain('createProviderSubmissionArtifact');
    expect(providerSdk).toContain('authConfigRef');
    expect(providerSdk).toContain('No provider secrets or raw tokens belong in provider SDK artifacts');
    expect(sdkSafety).toContain("from '@pine-connect/sdk-safety'");
    expect(sdkSafety).toContain('redactSdkSensitiveString');
    expect(sdkSafety).toContain('assertNoSdkSensitiveEvidence');
    expect(combined).toContain('Actual npm publication has not been performed');
    expect(combined).not.toContain('replace-with-runtime-token');
    expect(combined).not.toContain('providerSecret');
    expect(combined).not.toContain('rawToken');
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
