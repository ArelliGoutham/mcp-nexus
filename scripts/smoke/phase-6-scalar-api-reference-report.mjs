import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { cwd } from 'node:process';

const repoRoot = cwd();
const docsRoot = join(repoRoot, 'apps/docs');
const failures = [];

const bannedPatterns = [
  { label: 'JWT-like bearer token', pattern: /Bearer\s+ey[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g },
  { label: 'secret key', pattern: /\bsk_[A-Za-z0-9_-]{8,}\b/g },
  { label: 'live publishable key', pattern: /\bpk_live_[A-Za-z0-9_-]{8,}\b/g },
  { label: 'assigned client secret', pattern: /\bclient_secret\s*[:=]\s*["']?[A-Za-z0-9_.=-]{8,}/gi },
  { label: 'assigned refresh token', pattern: /\brefresh_token\s*[:=]\s*["']?[A-Za-z0-9_.=-]{8,}/gi },
  { label: 'authorization code query value', pattern: /\bauthorization_code=[A-Za-z0-9_.=-]{8,}/gi },
  { label: 'set cookie header', pattern: /\bSet-Cookie\s*:/gi },
  { label: 'endpoint auth ref value', pattern: /\bendpointAuthRef\s*[:=]\s*["']?[A-Za-z0-9_.=-]{8,}/g },
  { label: 'provider access token value', pattern: /\bproviderAccessToken\s*[:=]\s*["']?[A-Za-z0-9_.=-]{8,}/g },
  { label: 'provider refresh token value', pattern: /\bproviderRefreshToken\s*[:=]\s*["']?[A-Za-z0-9_.=-]{8,}/g },
  { label: 'API key query value', pattern: /\bapi_key=[A-Za-z0-9_.=-]{8,}/gi },
  { label: 'assigned password', pattern: /\bpassword\s*[:=]\s*["']?[^\s"',}]{8,}/gi },
];

checkOpenApiArtifact();
checkNoSecrets();
checkScalarConfig();
checkSdkDocsAndNavigation();
checkSdkPublishingMetadata();

if (failures.length > 0) {
  console.error('Slice 58 Scalar API reference smoke report failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('Slice 58 Scalar API reference smoke report passed.');
console.log('- OpenAPI artifact exists, parses, and includes x-tagGroups.');
console.log('- Scalar config keeps read-only safe defaults.');
console.log('- SDK authored docs and navigation are present.');
console.log('- No banned credential-looking patterns found.');
console.log('- No SDK package publishing metadata was added.');

function checkOpenApiArtifact() {
  const artifactPath = join(docsRoot, 'static/openapi/pine-connect-api.json');
  if (!existsSync(artifactPath)) {
    failures.push('Missing apps/docs/static/openapi/pine-connect-api.json.');
    return;
  }

  try {
    const document = JSON.parse(readFileSync(artifactPath, 'utf8'));
    if (!String(document.openapi ?? '').startsWith('3.1.')) {
      failures.push('OpenAPI artifact must remain OpenAPI 3.1.x.');
    }
    const groupNames = new Set((document['x-tagGroups'] ?? []).map((group) => group.name));
    for (const requiredGroup of [
      'Start and auth',
      'Customer connectors',
      'MCP runtime',
      'Provider and developer',
      'Admin governance',
    ]) {
      if (!groupNames.has(requiredGroup)) {
        failures.push(`OpenAPI artifact is missing x-tagGroups entry: ${requiredGroup}.`);
      }
    }
  } catch (error) {
    failures.push(`OpenAPI artifact does not parse as JSON: ${error.message}`);
  }
}

function checkNoSecrets() {
  const paths = [
    join(docsRoot, 'static/openapi/pine-connect-api.json'),
    join(docsRoot, 'src/lib/api-reference/scalar-config.ts'),
    ...listFiles(join(docsRoot, 'src/content/sdks'), ['.mdoc']),
  ].filter((path) => existsSync(path));

  for (const path of paths) {
    const source = readFileSync(path, 'utf8');
    for (const { label, pattern } of bannedPatterns) {
      pattern.lastIndex = 0;
      for (const match of source.matchAll(pattern)) {
        failures.push(`${relative(repoRoot, path)} contains possible ${label}: ${redact(match[0])}`);
      }
    }
  }
}

function checkScalarConfig() {
  const configPath = join(docsRoot, 'src/lib/api-reference/scalar-config.ts');
  const routePath = join(docsRoot, 'src/app/api-reference/page.tsx');
  const openApiRoutePath = join(docsRoot, 'src/app/openapi/pine-connect-api.json/route.ts');
  const wrapperPath = join(docsRoot, 'src/components/api-reference/scalar-api-reference.tsx');

  for (const path of [configPath, routePath, openApiRoutePath, wrapperPath]) {
    if (!existsSync(path)) failures.push(`Missing ${relative(repoRoot, path)}.`);
  }
  if (!existsSync(configPath)) return;

  const source = readFileSync(configPath, 'utf8');
  for (const expected of [
    "url: OPENAPI_ARTIFACT_URL",
    'hideTestRequestButton: !localTryItAllowed',
    'hideClientButton: true',
    'hiddenClients: true',
    'persistAuth: false',
    'telemetry: false',
    "showDeveloperTools: 'never'",
    'agent: { disabled: true }',
    'withDefaultFonts: false',
  ]) {
    if (!source.includes(expected)) failures.push(`Scalar config missing safe default: ${expected}`);
  }
}

function checkSdkDocsAndNavigation() {
  const requiredPages = [
    'index.mdoc',
    'auth.mdoc',
    'connectors.mdoc',
    'permissions.mdoc',
    'tool-calls.mdoc',
    'reconnect-and-errors.mdoc',
  ];
  for (const page of requiredPages) {
    const pagePath = join(docsRoot, 'src/content/sdks', page);
    if (!existsSync(pagePath)) failures.push(`Missing SDK page ${relative(repoRoot, pagePath)}.`);
  }

  const navigationPath = join(docsRoot, 'src/lib/docs-navigation.ts');
  const navigation = readFileSync(navigationPath, 'utf8');
  for (const href of ['/sdks/auth', '/sdks/connectors', '/sdks/permissions', '/sdks/tool-calls', '/sdks/reconnect-and-errors']) {
    if (!navigation.includes(href)) failures.push(`SDK navigation missing ${href}.`);
  }
  if (navigation.includes('/api-reference/generated')) {
    failures.push('Docs navigation must not link to legacy generated API reference routes.');
  }
}

function checkSdkPublishingMetadata() {
  const docsPackage = JSON.parse(readFileSync(join(docsRoot, 'package.json'), 'utf8'));
  const rootPackage = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
  const serialized = JSON.stringify({ docsPackage, rootPackage });

  for (const forbidden of ['@pine-connect/sdk', 'pine-connect-sdk', 'sdk:publish', 'publish:sdk']) {
    if (serialized.includes(forbidden)) {
      failures.push(`Unexpected SDK package publishing metadata found: ${forbidden}.`);
    }
  }
}

function listFiles(directory, extensions) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) return listFiles(fullPath, extensions);
    return statSync(fullPath).isFile() && extensions.some((extension) => entry.name.endsWith(extension))
      ? [fullPath]
      : [];
  });
}

function redact(value) {
  return value.length > 24 ? `${value.slice(0, 16)}...<redacted>` : '<redacted>';
}
