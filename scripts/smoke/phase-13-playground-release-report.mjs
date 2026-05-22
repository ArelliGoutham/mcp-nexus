import { execFile } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path, { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import ts from 'typescript';

const execFileAsync = promisify(execFile);

export const defaultPhase13PlaygroundReleaseOutputPath =
  '.tmp/phase-13-playground-release-evidence.md';
export const defaultPhase13PlaygroundReleaseGeneratedAt = '2026-05-22T00:00:00.000Z';

const rootDirFromModule = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const releaseReadyStatus = 'playground_release_ready';
const releaseBlockedStatus = 'playground_release_blocked';
const templatePath = 'docs/templates/phase-13-playground-release-evidence.md';
const playgroundPackageName = '@pine-connect/playground';
const playgroundPackageRoot = 'packages/playground';
const playgroundSourceRoots = ['apps/playground', 'packages/playground'];
const publicSandboxApiForbiddenExports = new Set([
  'findPlaygroundSandboxTarget',
  'runPlaygroundSandboxTargetForTest',
]);
const publicSandboxRunInputForbiddenFields = new Set([
  'allowProductionExecution',
  'defaultTimeoutMs',
  'enabled',
  'executionMode',
  'sandboxDefaultTimeoutMs',
  'targets',
]);
const runtimePackageSpecifiersForbiddenFromPlayground = [
  '@pine-connect/api',
  '@pine-connect/web',
  '@pine-connect/docs',
  'apps/api',
  'apps/web',
  'apps/docs',
];
const runtimeRootsForbiddenFromPlayground = ['apps/api', 'apps/web', 'apps/docs'];
const trackedGeneratedArtifactArgs = [
  'ls-files',
  '.tmp/**',
  'outputs/**',
  '*.tgz',
  '*.tar.gz',
];
const verificationCommands = [
  'node --test scripts/smoke/phase-13-playground-release-report.test.mjs',
  'node scripts/smoke/phase-13-playground-release-report.mjs',
  'git diff --check',
  "git ls-files '.tmp/**' 'outputs/**' '*.tgz' '*.tar.gz'",
];
const requiredTemplateSections = [
  'Status',
  'Generated At',
  'Source Commit',
  'Service Separation',
  'Safety Boundaries',
  'Verification Commands',
  'Tracked Generated Artifact Check',
  'Residual Operator-Owned Work',
];
const ignoredScanDirectories = new Set([
  '.cache',
  '.generated',
  '.next',
  '.pnpm',
  '.turbo',
  '.vercel',
  'build',
  'coverage',
  'dist',
  'generated',
  'node_modules',
  'out',
  '__generated__',
]);
const sensitiveEvidencePatterns = [
  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/iu,
  /\bsk-(?:proj-)?[A-Za-z0-9_-]{12,}/u,
  /\bnpm_[A-Za-z0-9]{12,}\b/u,
  /\bghp_[A-Za-z0-9_]{12,}\b/u,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/u,
  /\b(?:access_token|refresh_token|provider_token|client_secret|api_key|password|session|code|state)\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,}/iu,
  /\b(?:cookie|session)\b\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,}/iu,
  /\b(?:postgres(?:ql)?|redis|rediss):\/\/[^\s"'<>|`]*/iu,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/iu,
  /\braw[-_ ]?(?:payload|provider[-_ ]?payload|prompt|mcp[-_ ]?tool[-_ ]?(?:arg|argument)s?)\s*[:=]/iu,
  /\b(?:NPM_TOKEN|DATABASE_URL|REDIS_URL|AUTHORIZATION|COOKIE)\s*=/iu,
  /https?:\/\/[^\s"'<>|`]*\?(?:[^\s"'<>|`]*)(?:code|state|token|session)=/iu,
];
const playgroundDeploymentArtifactPatterns = [
  { name: 'containerfile', pattern: /^(?:dockerfile|containerfile)(?:[._-].*)?$/iu },
  { name: 'compose_file', pattern: /^(?:docker-)?compose(?:[._-].*)?\.(?:ya?ml|json)$/iu },
  { name: 'kubernetes_manifest', pattern: /^(?:deployment|service|ingress|namespace|statefulset|daemonset|cronjob|job|hpa|pod|k8s|kubernetes)(?:[._-].*)?\.(?:ya?ml|json)$/iu },
  { name: 'helm_chart', pattern: /^(?:chart|values)(?:[._-].*)?\.ya?ml$/iu },
  { name: 'kustomization_file', pattern: /^kustomization\.ya?ml$|^kustomization$/iu },
  { name: 'image_definition', pattern: /^(?:image|container-image|image-definition|container-image-definition|deployment-definition)(?:[._-].*)?\.(?:json|ya?ml)$/iu },
];

export async function buildPhase13PlaygroundReleaseReport(options = {}) {
  const rootDir = options.rootDir ?? rootDirFromModule;
  const generatedAt = options.generatedAt ?? defaultPhase13PlaygroundReleaseGeneratedAt;
  const readFileImpl = options.readFile ?? readFile;
  const readdirImpl = options.readdir ?? readdir;
  const runCommand = options.runCommand ?? runLocalCommand;
  const sourceCommit =
    options.sourceCommit ?? (await readSourceCommit({ rootDir, runCommand }));

  await validateTemplateContract({ readFile: readFileImpl, rootDir });

  const serviceSeparation = await buildServiceSeparationChecks({
    readFile: readFileImpl,
    readdir: readdirImpl,
    rootDir,
  });
  const safetyBoundaries = await buildSafetyBoundaryChecks({ readFile: readFileImpl, rootDir });
  const trackedGeneratedArtifacts = await readTrackedGeneratedArtifacts({ rootDir, runCommand });
  const status =
    allChecksPass([
      ...Object.values(serviceSeparation),
      ...Object.values(safetyBoundaries),
      trackedGeneratedArtifacts,
    ])
      ? releaseReadyStatus
      : releaseBlockedStatus;

  const report = {
    generatedAt,
    markdown: '',
    outputPath: defaultPhase13PlaygroundReleaseOutputPath,
    safetyBoundaries,
    serviceSeparation,
    sourceCommit,
    status,
    trackedGeneratedArtifacts,
    verificationCommands,
  };
  report.markdown = renderPhase13PlaygroundReleaseEvidence(report);
  assertNoSensitivePhase13PlaygroundReleaseEvidence(report.markdown);

  return report;
}

export async function runPhase13PlaygroundReleaseReport(options = {}) {
  const rootDir = options.rootDir ?? rootDirFromModule;
  const outputPath = options.outputPath ?? defaultPhase13PlaygroundReleaseOutputPath;
  const mkdirImpl = options.mkdir ?? mkdir;
  const writeFileImpl = options.writeFile ?? writeFile;
  const resolvedOutputPath = assertAllowedRuntimeEvidencePath({ outputPath, rootDir });
  const report = await buildPhase13PlaygroundReleaseReport({ ...options, rootDir });

  assertNoSensitivePhase13PlaygroundReleaseEvidence(report.markdown);
  await mkdirImpl(dirname(resolvedOutputPath), { recursive: true });
  await writeFileImpl(resolvedOutputPath, report.markdown, 'utf8');
  console.log(`Phase 13 playground release gate: ${report.status}`);
  console.log(`Wrote ${path.relative(rootDir, resolvedOutputPath)}`);

  if (report.status !== releaseReadyStatus) {
    throw new Error(`Phase 13 playground release gate blocked: ${summarizeBlockedChecks(report)}`);
  }

  return report;
}

export function assertNoSensitivePhase13PlaygroundReleaseEvidence(value) {
  if (sensitiveEvidencePatterns.some((pattern) => pattern.test(value))) {
    throw new Error('Found sensitive Phase 13 playground release evidence.');
  }
}

async function buildServiceSeparationChecks({ readFile: readFileImpl, readdir: readdirImpl, rootDir }) {
  const playgroundAppPackage = await checkFileExists({
    evidence: 'apps/playground/package.json exists',
    missingEvidence: 'apps/playground/package.json is missing',
    path: 'apps/playground/package.json',
    readFile: readFileImpl,
    rootDir,
  });
  const playgroundPackage = await checkFileExists({
    evidence: 'packages/playground/package.json exists',
    missingEvidence: 'packages/playground/package.json is missing',
    path: 'packages/playground/package.json',
    readFile: readFileImpl,
    rootDir,
  });
  const reverseRuntimeImportMatches = await findReverseRuntimeImports({
    readFile: readFileImpl,
    readdir: readdirImpl,
    rootDir,
  });
  const playgroundRuntimeImportMatches = await findPlaygroundRuntimeImports({
    readFile: readFileImpl,
    readdir: readdirImpl,
    rootDir,
  });
  const playgroundContainerDefinitions = await findPlaygroundContainerDefinitions({
    readdir: readdirImpl,
    rootDir,
  });

  return {
    playgroundAppPackage,
    playgroundPackage,
    reverseRuntimeImports: checkFromMatches({
      evidence: 'No existing API, web, docs, or non-playground package imports playground runtime code',
      matches: reverseRuntimeImportMatches,
    }),
    playgroundRuntimeImports: checkFromMatches({
      evidence: 'Playground source avoids API, web, docs app and package imports',
      matches: playgroundRuntimeImportMatches,
    }),
    playgroundContainerDefinitions: checkFromMatches({
      evidence: 'No Docker, image, compose, Kubernetes, Helm, or kustomization deployment artifact exists under apps/playground or packages/playground',
      matches: playgroundContainerDefinitions,
    }),
  };
}

async function buildSafetyBoundaryChecks({ readFile: readFileImpl, rootDir }) {
  const config = await readDefaultPlaygroundRuntimeConfig({ readFile: readFileImpl, rootDir });
  const publicSandboxExports = await readPublicSandboxApiForbiddenExports({
    readFile: readFileImpl,
    rootDir,
  });
  const publicSandboxRunInputFields = await readPublicSandboxRunInputForbiddenFields({
    readFile: readFileImpl,
    rootDir,
  });
  const publicSandboxApiViolations = [
    ...publicSandboxExports.map((name) => `export:${name}`),
    ...publicSandboxRunInputFields.map((name) => `input:${name}`),
  ];

  return {
    productionExecutionDefault: {
      status: config.allowProductionExecution === false ? 'pass' : 'blocked',
      evidence:
        config.allowProductionExecution === false
          ? 'defaultPlaygroundRuntimeConfig.allowProductionExecution is false'
          : 'defaultPlaygroundRuntimeConfig.allowProductionExecution is not false',
    },
    executionModeDefault: {
      status: config.executionMode === 'simulation' ? 'pass' : 'blocked',
      evidence:
        config.executionMode === 'simulation'
          ? 'defaultPlaygroundRuntimeConfig.executionMode is simulation'
          : 'defaultPlaygroundRuntimeConfig.executionMode is not simulation',
    },
    sandboxTargetsDefault: {
      status: Array.isArray(config.sandboxTargets) && config.sandboxTargets.length === 0 ? 'pass' : 'blocked',
      evidence:
        Array.isArray(config.sandboxTargets) && config.sandboxTargets.length === 0
          ? 'defaultPlaygroundRuntimeConfig.sandboxTargets is an empty array'
          : 'defaultPlaygroundRuntimeConfig.sandboxTargets is not an empty array',
    },
    publicSandboxApi: {
      status: publicSandboxApiViolations.length === 0 ? 'pass' : 'blocked',
      evidence: buildPublicSandboxApiEvidence({
        forbiddenExports: publicSandboxExports,
        forbiddenInputFields: publicSandboxRunInputFields,
      }),
    },
    noSecrets: {
      status: 'pass',
      evidence: 'Command output and generated markdown are scanned before evidence is written',
    },
  };
}

async function checkFileExists({ evidence, missingEvidence, path: relativePath, readFile: readFileImpl, rootDir }) {
  try {
    await readFileImpl(path.join(rootDir, relativePath), 'utf8');
    return { status: 'pass', evidence };
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return { status: 'blocked', evidence: missingEvidence };
    }
    throw error;
  }
}

function checkFromMatches({ evidence, matches }) {
  return {
    status: matches.length === 0 ? 'pass' : 'blocked',
    evidence:
      matches.length === 0
        ? evidence
        : matches.map((match) => `${match.file}:${match.matchedPattern}`).join(', '),
    matches,
  };
}

async function collectPackageRuntimeRoots({ readdir: readdirImpl, rootDir }) {
  let entries;
  try {
    entries = await readdirImpl(path.join(rootDir, 'packages'), { withFileTypes: true });
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return [];
    }
    throw error;
  }

  const roots = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const packageRoot = path.join('packages', entry.name);
    if (packageRoot === playgroundPackageRoot) continue;
    if (await fileExists(path.join(rootDir, packageRoot, 'package.json'))) {
      roots.push(packageRoot);
    }
  }
  return roots.sort();
}

async function findReverseRuntimeImports({ readFile: readFileImpl, readdir: readdirImpl, rootDir }) {
  const runtimeRoots = [
    'apps/api',
    'apps/web',
    'apps/docs',
    ...(await collectPackageRuntimeRoots({ readdir: readdirImpl, rootDir })),
  ].sort();
  const matches = [];

  for (const runtimeRoot of runtimeRoots) {
    if (!(await fileExists(path.join(rootDir, runtimeRoot)))) {
      continue;
    }

    const files = await collectScannableFiles({ readdir: readdirImpl, rootDir, root: runtimeRoot });
    for (const file of files) {
      const content = await readFileImpl(path.join(rootDir, file), 'utf8');
      const matchedPattern = extractImportSpecifiers(file, content).find((specifier) =>
        isForbiddenPlaygroundImport({ file, rootDir, specifier }),
      );

      if (matchedPattern) {
        matches.push({ file, matchedPattern });
      }
    }
  }

  return matches;
}

async function findPlaygroundRuntimeImports({ readFile: readFileImpl, readdir: readdirImpl, rootDir }) {
  const matches = [];

  for (const sourceRoot of playgroundSourceRoots) {
    if (!(await fileExists(path.join(rootDir, sourceRoot)))) {
      continue;
    }

    const files = await collectScannableFiles({ readdir: readdirImpl, rootDir, root: sourceRoot });
    for (const file of files) {
      const content = await readFileImpl(path.join(rootDir, file), 'utf8');
      const matchedPattern = extractImportSpecifiers(file, content).find((specifier) =>
        isForbiddenRuntimeImportFromPlayground({ file, rootDir, specifier }),
      );

      if (matchedPattern) {
        matches.push({ file, matchedPattern });
      }
    }
  }

  return matches;
}

async function findPlaygroundContainerDefinitions({ readdir: readdirImpl, rootDir }) {
  const matches = [];

  async function collect(root) {
    let entries;
    try {
      entries = await readdirImpl(path.join(rootDir, root), { withFileTypes: true });
    } catch (error) {
      if (error?.code === 'ENOENT') return;
      throw error;
    }

    for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
      if (ignoredScanDirectories.has(entry.name)) continue;
      const entryPath = path.join(root, entry.name);
      if (entry.isDirectory()) {
        await collect(entryPath);
        continue;
      }
      const matchedPattern = classifyPlaygroundDeploymentArtifact(entryPath);
      if (matchedPattern) {
        matches.push({ file: entryPath, matchedPattern });
      }
    }
  }

  for (const sourceRoot of playgroundSourceRoots) {
    await collect(sourceRoot);
  }

  return matches.sort((left, right) => left.file.localeCompare(right.file));
}

function classifyPlaygroundDeploymentArtifact(file) {
  const normalizedFile = file.split(path.sep).join('/');
  const basename = path.basename(normalizedFile);
  const segments = normalizedFile.split('/');

  if (segments.some((segment) => /^helm$/iu.test(segment))) {
    return 'helm_chart';
  }

  if (segments.some((segment) => /^kustomize$/iu.test(segment))) {
    return 'kustomization_file';
  }

  return playgroundDeploymentArtifactPatterns.find(({ pattern }) => pattern.test(basename))?.name;
}

async function collectScannableFiles({ readdir: readdirImpl, rootDir, root }) {
  const files = [];
  const entries = await readdirImpl(path.join(rootDir, root), { withFileTypes: true });

  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    if (ignoredScanDirectories.has(entry.name)) continue;
    const entryPath = path.join(root, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectScannableFiles({ readdir: readdirImpl, rootDir, root: entryPath })));
      continue;
    }

    if (/\.(ts|tsx|js|mjs|cjs|json)$/u.test(entry.name)) {
      files.push(entryPath);
    }
  }

  return files;
}

function scriptKindForFile(file) {
  switch (path.extname(file)) {
    case '.cjs':
    case '.js':
    case '.mjs':
      return ts.ScriptKind.JS;
    case '.tsx':
      return ts.ScriptKind.TSX;
    case '.ts':
      return ts.ScriptKind.TS;
    default:
      return undefined;
  }
}

function getStringLiteralText(node) {
  return node && ts.isStringLiteralLike(node) ? node.text : undefined;
}

function extractJsonPackageReferences(content) {
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    return [];
  }

  const packageFields = [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies',
  ];
  const specifiers = [];

  for (const field of packageFields) {
    const dependencies = parsed[field];
    if (!dependencies || typeof dependencies !== 'object' || Array.isArray(dependencies)) {
      continue;
    }
    if (Object.hasOwn(dependencies, playgroundPackageName)) specifiers.push(playgroundPackageName);
    if (Object.hasOwn(dependencies, playgroundPackageRoot)) specifiers.push(playgroundPackageRoot);
    for (const forbiddenSpecifier of runtimePackageSpecifiersForbiddenFromPlayground) {
      if (Object.hasOwn(dependencies, forbiddenSpecifier)) specifiers.push(forbiddenSpecifier);
    }
  }

  return specifiers;
}

function extractCodeImportSpecifiers(file, content) {
  const scriptKind = scriptKindForFile(file);
  if (scriptKind === undefined) return [];

  const sourceFile = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, scriptKind);
  const specifiers = [];

  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      const specifier = getStringLiteralText(node.moduleSpecifier);
      if (specifier) specifiers.push(specifier);
    }

    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      const specifier = getStringLiteralText(node.moduleReference.expression);
      if (specifier) specifiers.push(specifier);
    }

    if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)
    ) {
      specifiers.push(node.argument.literal.text);
    }

    if (ts.isCallExpression(node)) {
      const firstArgument = node.arguments[0];
      const specifier = getStringLiteralText(firstArgument);

      if (specifier && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        specifiers.push(specifier);
      }
      if (specifier && ts.isIdentifier(node.expression) && node.expression.text === 'require') {
        specifiers.push(specifier);
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return specifiers;
}

function extractImportSpecifiers(file, content) {
  if (path.extname(file) === '.json') {
    return extractJsonPackageReferences(content);
  }

  return extractCodeImportSpecifiers(file, content);
}

function stripSpecifierSuffix(specifier) {
  const suffixIndex = specifier.search(/[?#]/u);
  return suffixIndex === -1 ? specifier : specifier.slice(0, suffixIndex);
}

function isWithinPath(candidatePath, rootPath) {
  const relativePath = path.relative(rootPath, candidatePath);

  return (
    relativePath === '' ||
    (relativePath !== '..' &&
      !relativePath.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relativePath))
  );
}

function isForbiddenPlaygroundImport({ file, rootDir, specifier }) {
  const normalizedSpecifier = stripSpecifierSuffix(specifier);

  if (
    normalizedSpecifier === playgroundPackageName ||
    normalizedSpecifier.startsWith(`${playgroundPackageName}/`)
  ) {
    return true;
  }

  if (
    normalizedSpecifier === playgroundPackageRoot ||
    normalizedSpecifier.startsWith(`${playgroundPackageRoot}/`)
  ) {
    return true;
  }

  if (!normalizedSpecifier.startsWith('.')) {
    return false;
  }

  const resolvedSpecifierPath = path.resolve(rootDir, path.dirname(file), normalizedSpecifier);
  return isWithinPath(resolvedSpecifierPath, path.resolve(rootDir, playgroundPackageRoot));
}

function isForbiddenRuntimeImportFromPlayground({ file, rootDir, specifier }) {
  const normalizedSpecifier = stripSpecifierSuffix(specifier);

  if (
    runtimePackageSpecifiersForbiddenFromPlayground.some(
      (forbiddenSpecifier) =>
        normalizedSpecifier === forbiddenSpecifier ||
        normalizedSpecifier.startsWith(`${forbiddenSpecifier}/`),
    )
  ) {
    return true;
  }

  if (!normalizedSpecifier.startsWith('.')) {
    return false;
  }

  const resolvedSpecifierPath = path.resolve(rootDir, path.dirname(file), normalizedSpecifier);
  return runtimeRootsForbiddenFromPlayground.some((runtimeRoot) =>
    isWithinPath(resolvedSpecifierPath, path.resolve(rootDir, runtimeRoot)),
  );
}

async function readDefaultPlaygroundRuntimeConfig({ readFile: readFileImpl, rootDir }) {
  const file = 'packages/playground/src/config.ts';
  const content = await readFileImpl(path.join(rootDir, file), 'utf8');
  const sourceFile = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const config = {};

  function readValue(node) {
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isArrayLiteralExpression(node)) return node.elements.map(readValue);
    if (ts.isNumericLiteral(node)) return Number(node.text);
    return undefined;
  }

  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'defaultPlaygroundRuntimeConfig' &&
      node.initializer &&
      ts.isObjectLiteralExpression(node.initializer)
    ) {
      for (const property of node.initializer.properties) {
        if (!ts.isPropertyAssignment(property)) continue;
        const key = ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name)
          ? property.name.text
          : undefined;
        if (key) config[key] = readValue(property.initializer);
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return config;
}

async function readPublicSandboxApiForbiddenExports({ readFile: readFileImpl, rootDir }) {
  const file = 'packages/playground/src/index.ts';
  const content = await readFileImpl(path.join(rootDir, file), 'utf8');
  const sourceFile = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const forbiddenExports = new Set();

  function maybeAddExportedName(name) {
    if (publicSandboxApiForbiddenExports.has(name)) {
      forbiddenExports.add(name);
    }
  }

  function visit(node) {
    if (ts.isExportDeclaration(node)) {
      if (
        !node.exportClause &&
        node.moduleSpecifier &&
        getStringLiteralText(node.moduleSpecifier)?.includes('sandbox-runner')
      ) {
        forbiddenExports.add('sandbox_runner_export_star');
      }

      if (
        node.exportClause &&
        ts.isNamespaceExport(node.exportClause) &&
        node.moduleSpecifier &&
        getStringLiteralText(node.moduleSpecifier)?.includes('sandbox-runner')
      ) {
        forbiddenExports.add(`namespace:${node.exportClause.name.text}`);
      }

      if (node.exportClause && ts.isNamedExports(node.exportClause)) {
        for (const element of node.exportClause.elements) {
          maybeAddExportedName(element.name.text);
          if (element.propertyName) maybeAddExportedName(element.propertyName.text);
        }
      }
    }

    if (
      (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isVariableStatement(node)) &&
      node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      if ('name' in node && node.name) {
        maybeAddExportedName(node.name.text);
      }
      if (ts.isVariableStatement(node)) {
        for (const declaration of node.declarationList.declarations) {
          if (ts.isIdentifier(declaration.name)) maybeAddExportedName(declaration.name.text);
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return [...forbiddenExports].sort();
}

async function readPublicSandboxRunInputForbiddenFields({ readFile: readFileImpl, rootDir }) {
  const file = 'packages/playground/src/sandbox-runner.ts';
  const content = await readFileImpl(path.join(rootDir, file), 'utf8');
  const sourceFile = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const forbiddenFields = new Set();

  function maybeAddForbiddenPropertyName(name) {
    if (name && publicSandboxRunInputForbiddenFields.has(name)) {
      forbiddenFields.add(name);
    }
  }

  function readPropertyName(nameNode) {
    return ts.isIdentifier(nameNode) || ts.isStringLiteralLike(nameNode)
      ? nameNode.text
      : undefined;
  }

  function readTypeMembers(typeNode) {
    if (!typeNode || !ts.isTypeLiteralNode(typeNode)) {
      return;
    }

    for (const member of typeNode.members) {
      if (!ts.isPropertySignature(member)) continue;
      maybeAddForbiddenPropertyName(readPropertyName(member.name));
    }
  }

  function visit(node) {
    if (ts.isInterfaceDeclaration(node) && node.name.text === 'PlaygroundSandboxRunInput') {
      for (const member of node.members) {
        if (!ts.isPropertySignature(member)) continue;
        maybeAddForbiddenPropertyName(readPropertyName(member.name));
      }
    }

    if (
      ts.isTypeAliasDeclaration(node) &&
      node.name.text === 'PlaygroundSandboxRunInput'
    ) {
      readTypeMembers(node.type);
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return [...forbiddenFields].sort();
}

function buildPublicSandboxApiEvidence({ forbiddenExports, forbiddenInputFields }) {
  if (forbiddenExports.length === 0 && forbiddenInputFields.length === 0) {
    return 'packages/playground/src/index.ts does not export sandbox test hooks; PlaygroundSandboxRunInput does not expose direct target arrays or gate fields';
  }

  const evidence = [];
  if (forbiddenExports.length > 0) {
    evidence.push(`Forbidden sandbox API exports: ${forbiddenExports.join(', ')}`);
  }
  if (forbiddenInputFields.length > 0) {
    evidence.push(`Forbidden PlaygroundSandboxRunInput fields: ${forbiddenInputFields.join(', ')}`);
  }
  return evidence.join('; ');
}

async function validateTemplateContract({ readFile: readFileImpl, rootDir }) {
  const template = await readFileImpl(path.join(rootDir, templatePath), 'utf8');
  assertNoSensitivePhase13PlaygroundReleaseEvidence(template);
  for (const section of requiredTemplateSections) {
    if (!new RegExp(`^## ${escapeRegExp(section)}$`, 'mu').test(template)) {
      throw new Error(`Phase 13 playground release evidence template missing section: ${section}`);
    }
  }
}

async function readSourceCommit({ rootDir, runCommand }) {
  const result = await runSafeCommand(runCommand, 'git', ['rev-parse', 'HEAD'], {
    cwd: rootDir,
    timeout: 10 * 1000,
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  assertNoSensitivePhase13PlaygroundReleaseEvidence(output);
  return result.stdout.trim() || 'unknown';
}

async function readTrackedGeneratedArtifacts({ rootDir, runCommand }) {
  const result = await runSafeCommand(runCommand, 'git', trackedGeneratedArtifactArgs, {
    cwd: rootDir,
    timeout: 10 * 1000,
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  assertNoSensitivePhase13PlaygroundReleaseEvidence(output);
  const files = result.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return {
    status: files.length === 0 ? 'pass' : 'blocked',
    evidence: files.length === 0 ? 'No tracked .tmp, outputs, or archive artifacts' : files.join(', '),
    files,
  };
}

async function runSafeCommand(runCommand, command, args, options) {
  assertAllowedCommand(command, args);
  try {
    return await runCommand(command, args, options);
  } catch (error) {
    assertNoSensitivePhase13PlaygroundReleaseEvidence(`${error.stdout ?? ''}\n${error.stderr ?? ''}`);
    throw error;
  }
}

function assertAllowedCommand(command, args) {
  const commandKey = `${command} ${args.join(' ')}`;
  const allowedCommands = new Set([
    'git rev-parse HEAD',
    `git ${trackedGeneratedArtifactArgs.join(' ')}`,
  ]);
  if (!allowedCommands.has(commandKey)) {
    throw new Error(`Unsafe command rejected by Phase 13 playground release report: ${commandKey}`);
  }
}

function assertAllowedRuntimeEvidencePath({ outputPath, rootDir }) {
  const expected = path.resolve(rootDir, defaultPhase13PlaygroundReleaseOutputPath);
  const actual = path.resolve(rootDir, outputPath);
  if (actual !== expected) {
    throw new Error(
      `Phase 13 playground release evidence must be written only to ${defaultPhase13PlaygroundReleaseOutputPath}.`,
    );
  }
  return actual;
}

function renderPhase13PlaygroundReleaseEvidence(report) {
  const lines = [
    '# Phase 13 Playground Release Evidence',
    '',
    '## Status',
    '',
    `Status: \`${report.status}\``,
    '',
    '## Generated At',
    '',
    `Generated at: \`${report.generatedAt}\``,
    '',
    '## Source Commit',
    '',
    `Source commit: \`${report.sourceCommit}\``,
    '',
    '## Service Separation',
    '',
    '| Check | Status | Evidence |',
    '| --- | --- | --- |',
    `| Playground app exists | ${report.serviceSeparation.playgroundAppPackage.status} | ${escapeMarkdownTableCell(report.serviceSeparation.playgroundAppPackage.evidence)} |`,
    `| Playground package exists | ${report.serviceSeparation.playgroundPackage.status} | ${escapeMarkdownTableCell(report.serviceSeparation.playgroundPackage.evidence)} |`,
    `| Existing runtime packages avoid playground imports | ${report.serviceSeparation.reverseRuntimeImports.status} | ${escapeMarkdownTableCell(report.serviceSeparation.reverseRuntimeImports.evidence)} |`,
    `| Playground avoids reverse runtime imports | ${report.serviceSeparation.playgroundRuntimeImports.status} | ${escapeMarkdownTableCell(report.serviceSeparation.playgroundRuntimeImports.evidence)} |`,
    `| Playground has no container image definitions | ${report.serviceSeparation.playgroundContainerDefinitions.status} | ${escapeMarkdownTableCell(report.serviceSeparation.playgroundContainerDefinitions.evidence)} |`,
    '',
    '## Safety Boundaries',
    '',
    '| Check | Status | Evidence |',
    '| --- | --- | --- |',
    `| Production execution disabled by default | ${report.safetyBoundaries.productionExecutionDefault.status} | ${escapeMarkdownTableCell(report.safetyBoundaries.productionExecutionDefault.evidence)} |`,
    `| Execution mode defaults to simulation | ${report.safetyBoundaries.executionModeDefault.status} | ${escapeMarkdownTableCell(report.safetyBoundaries.executionModeDefault.evidence)} |`,
    `| Sandbox targets default to empty | ${report.safetyBoundaries.sandboxTargetsDefault.status} | ${escapeMarkdownTableCell(report.safetyBoundaries.sandboxTargetsDefault.evidence)} |`,
    `| Public sandbox API excludes test hooks | ${report.safetyBoundaries.publicSandboxApi.status} | ${escapeMarkdownTableCell(report.safetyBoundaries.publicSandboxApi.evidence)} |`,
    `| Evidence no-secrets review | ${report.safetyBoundaries.noSecrets.status} | ${escapeMarkdownTableCell(report.safetyBoundaries.noSecrets.evidence)} |`,
    '',
    '## Verification Commands',
    '',
    '| Command | Status | Evidence |',
    '| --- | --- | --- |',
  ];

  for (const command of report.verificationCommands) {
    lines.push(`| \`${command}\` | documented | Focused verification command |`);
  }

  lines.push(
    '',
    '## Tracked Generated Artifact Check',
    '',
    `Generated evidence path: \`${defaultPhase13PlaygroundReleaseOutputPath}\``,
    `Tracked generated artifacts: \`${report.trackedGeneratedArtifacts.files.length === 0 ? 'none' : escapeMarkdownTableCell(report.trackedGeneratedArtifacts.files.join(', '))}\``,
    '',
    '## Residual Operator-Owned Work',
    '',
    '- Future Dockerfile and container image creation: operator-owned future deployment work; not performed by this local gate.',
    '- Public hostname and deployment configuration: operator-owned future deployment work; not performed by this local gate.',
    '- Production environment secret and config provisioning: operator-owned future deployment work; not performed by this local gate.',
    '- Live public verification after deployment: operator-owned future deployment work; not performed by this local gate.',
    '',
  );

  return lines.join('\n');
}

function allChecksPass(checks) {
  return checks.every((check) => check.status === 'pass');
}

function summarizeBlockedChecks(report) {
  const blocked = [];
  for (const [groupName, group] of [
    ['serviceSeparation', report.serviceSeparation],
    ['safetyBoundaries', report.safetyBoundaries],
  ]) {
    for (const [checkName, check] of Object.entries(group)) {
      if (check.status !== 'pass') {
        blocked.push(`${groupName}.${checkName}`);
      }
    }
  }
  if (report.trackedGeneratedArtifacts.status !== 'pass') {
    blocked.push('trackedGeneratedArtifacts');
  }
  return blocked.join(', ');
}

async function fileExists(filePath) {
  try {
    await readFile(filePath, 'utf8');
    return true;
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'EISDIR') {
      return error?.code === 'EISDIR';
    }
    throw error;
  }
}

function escapeMarkdownTableCell(value) {
  return String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

async function runLocalCommand(command, args, options) {
  return execFileAsync(command, args, {
    cwd: options.cwd,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
    timeout: options.timeout,
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase13PlaygroundReleaseReport().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
