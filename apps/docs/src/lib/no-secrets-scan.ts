import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { cwd } from 'node:process';
import { fileURLToPath } from 'node:url';

const docsRoot = resolveDocsRoot();

type SecretPattern = {
  label: string;
  pattern: RegExp;
  allow?: (match: string) => boolean;
};

const secretPatterns: readonly SecretPattern[] = [
  {
    label: 'bearer token',
    pattern: /Authorization:\s*Bearer\s+([^\s]+)/gi,
    allow: (match) => /<(?:access-token|redacted)>/i.test(match),
  },
  {
    label: 'API key',
    pattern: /\bsk[-_](?:live|test|prod|proj)[A-Za-z0-9_-]*[-_][A-Za-z0-9_-]{8,}\b/g,
  },
  {
    label: 'GitHub token',
    pattern: /\b(?:(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
  },
  { label: 'database URL', pattern: /\bpostgres(?:ql)?:\/\/[^<\s]+:[^<\s]+@[^<\s]+/gi },
  { label: 'Redis URL', pattern: /\bredis:\/\/[^<\s]*:[^<\s]*@[^<\s]+/gi },
  {
    label: 'cookie',
    pattern: /\bCookie:\s*([^\n]+)/gi,
    allow: (match) => /<redacted>|placeholder/i.test(match),
  },
  {
    label: 'client secret',
    pattern: /\bclient_secret\s*[:=]\s*([A-Za-z0-9_.=-]{8,})/gi,
    allow: (match) => /<client-secret>|redacted|placeholder/i.test(match),
  },
  {
    label: 'authorization code',
    pattern: /[?&]code=([^&\s)]+)/gi,
    allow: (match) => /<redacted>|<authorization-code>|redacted/i.test(match),
  },
  {
    label: 'endpoint auth ref',
    pattern: /\bendpoint_auth_ref\s*[:=]\s*([A-Za-z0-9_.=-]{8,})/gi,
    allow: (match) => /<endpoint-auth-ref>|redacted|placeholder/i.test(match),
  },
  {
    label: 'structured secret value',
    pattern:
      /["']?(?:client[-_]?secret|clientSecret|refresh[-_]?token|refreshToken|access[-_]?token|accessToken|provider[-_]?token|providerToken|api[-_]?key|apiKey|password|session|auth[-_]?code|authCode|authorization[-_]?code|authorizationCode|callback[-_]?state|callbackState)["']?\s*[:=]\s*(?:"[^"\r\n]{8,}"|'[^'\r\n]{8,}'|[A-Za-z0-9._~+/=-]{8,})/gi,
    allow: (match) => /<[^>]+>|redacted|placeholder|example/i.test(match),
  },
];

export type SecretScanError = string;

/** Scans docs-owned authored content and config for obvious secret-like examples. */
export function scanDocsForSecrets(): SecretScanError[] {
  const paths = [
    ...listFiles(join(docsRoot, 'src/content'), ['.mdoc']),
    join(docsRoot, 'next.config.mjs'),
    join(docsRoot, 'src/lib/docs-routes.json'),
    join(docsRoot, 'static/openapi/pine-connect-api.json'),
  ].filter((path) => existsSync(path));

  return paths.flatMap((path) =>
    scanSourceForSecrets(readFileSync(path, 'utf8'), relative(docsRoot, path)),
  );
}

/** Scans one source string for obvious secret-like values. */
export function scanSourceForSecrets(source: string, sourcePath: string): SecretScanError[] {
  const errors: SecretScanError[] = [];
  for (const { label, pattern, allow } of secretPatterns) {
    pattern.lastIndex = 0;
    for (const match of source.matchAll(pattern)) {
      const matchedText = match[0];
      if (allow?.(matchedText)) continue;
      errors.push(`${sourcePath}: possible ${label}: ${redact(matchedText)}`);
    }
  }
  return errors;
}

function listFiles(directory: string, extensions: readonly string[]): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) return listFiles(fullPath, extensions);
    return statSync(fullPath).isFile() && extensions.some((extension) => entry.name.endsWith(extension))
      ? [fullPath]
      : [];
  });
}

function redact(value: string): string {
  return value.length > 24 ? `${value.slice(0, 16)}...<redacted>` : '<redacted>';
}

function resolveDocsRoot(): string {
  const sourceRoot = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    cwd(),
    join(cwd(), 'apps/docs'),
    join(sourceRoot, '../..'),
    join(sourceRoot, '../../..'),
  ];
  return candidates.find((candidate) => existsSync(join(candidate, 'src/content'))) ?? join(sourceRoot, '../..');
}
