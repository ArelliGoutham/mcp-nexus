import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';

export const phase13PlaygroundRequiredFiles = [
  'apps/playground/package.json',
  'apps/playground/src/app/page.tsx',
  'packages/playground/package.json',
  'packages/playground/src/index.ts',
  'packages/playground/src/config.ts',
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

function collectPackageRuntimeRoots() {
  try {
    return fsSync
      .readdirSync('packages', { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join('packages', entry.name))
      .filter((packageRoot) => packageRoot !== 'packages/playground')
      .filter((packageRoot) => fsSync.existsSync(path.join(packageRoot, 'package.json')));
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return [];
    }

    throw error;
  }
}

export const phase13PlaygroundForbiddenRuntimeImportRoots = [
  'apps/api',
  'apps/web',
  'apps/docs',
  ...collectPackageRuntimeRoots(),
].sort();

const playgroundPackageName = '@pine-connect/playground';
const playgroundPackageRoot = 'packages/playground';
const playgroundPackageRootPath = path.resolve(playgroundPackageRoot);

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function collectFiles(root) {
  const entries = (await fs.readdir(root, { withFileTypes: true })).sort((left, right) =>
    left.name.localeCompare(right.name),
  );
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(root, entry.name);

    if (ignoredScanDirectories.has(entry.name)) {
      continue;
    }

    if (entry.isDirectory()) {
      files.push(...(await collectFiles(entryPath)));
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

    if (Object.hasOwn(dependencies, playgroundPackageName)) {
      specifiers.push(playgroundPackageName);
    }

    if (Object.hasOwn(dependencies, playgroundPackageRoot)) {
      specifiers.push(playgroundPackageRoot);
    }
  }

  return specifiers;
}

function extractCodeImportSpecifiers(file, content) {
  const scriptKind = scriptKindForFile(file);

  if (scriptKind === undefined) {
    return [];
  }

  const sourceFile = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, scriptKind);
  const specifiers = [];

  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier
    ) {
      const specifier = getStringLiteralText(node.moduleSpecifier);

      if (specifier) {
        specifiers.push(specifier);
      }
    }

    if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      const specifier = getStringLiteralText(node.moduleReference.expression);

      if (specifier) {
        specifiers.push(specifier);
      }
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

      if (
        specifier &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'require'
      ) {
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

function isForbiddenPlaygroundImport(file, specifier) {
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

  const resolvedSpecifierPath = path.resolve(path.dirname(file), normalizedSpecifier);

  return isWithinPath(resolvedSpecifierPath, playgroundPackageRootPath);
}

async function findReverseRuntimeImports() {
  const matches = [];

  for (const root of phase13PlaygroundForbiddenRuntimeImportRoots) {
    if (!(await fileExists(root))) {
      continue;
    }

    const files = await collectFiles(root);

    for (const file of files) {
      const content = await fs.readFile(file, 'utf8');
      const matchedPattern = extractImportSpecifiers(file, content).find((specifier) =>
        isForbiddenPlaygroundImport(file, specifier),
      );

      if (matchedPattern) {
        matches.push({ file, matchedPattern });
      }
    }
  }

  return matches;
}

async function findPlaygroundDockerfiles() {
  const playgroundRoot = 'apps/playground';
  const existingDockerfiles = [];

  if (!(await fileExists(playgroundRoot))) {
    return existingDockerfiles;
  }

  async function collectDockerfiles(root) {
    const entries = await fs.readdir(root, { withFileTypes: true });

    for (const entry of entries) {
      const entryPath = path.join(root, entry.name);

      if (ignoredScanDirectories.has(entry.name)) {
        continue;
      }

      if (entry.isDirectory()) {
        await collectDockerfiles(entryPath);
        continue;
      }

      if (entry.name.toLowerCase().includes('dockerfile')) {
        existingDockerfiles.push(entryPath);
      }
    }
  }

  await collectDockerfiles(playgroundRoot);

  return existingDockerfiles;
}

export async function buildPhase13PlaygroundBoundaryReport() {
  const requiredFilesMissing = [];

  for (const requiredFile of phase13PlaygroundRequiredFiles) {
    if (!(await fileExists(requiredFile))) {
      requiredFilesMissing.push(requiredFile);
    }
  }

  const reverseRuntimeImports = await findReverseRuntimeImports();
  const playgroundDockerfiles = await findPlaygroundDockerfiles();
  const status =
    requiredFilesMissing.length === 0 &&
    reverseRuntimeImports.length === 0 &&
    playgroundDockerfiles.length === 0
      ? 'pass'
      : 'fail';

  return {
    status,
    requiredFilesMissing,
    reverseRuntimeImports,
    dockerfilesAdded: playgroundDockerfiles.length > 0,
    playgroundDockerfiles,
  };
}

function renderEvidence(report) {
  return [
    '# Phase 13 Playground Boundary Evidence',
    '',
    `Status: ${report.status}`,
    `Dockerfiles added: ${report.dockerfilesAdded ? 'yes' : 'no'}`,
    `Missing required files: ${report.requiredFilesMissing.length}`,
    `Reverse runtime imports: ${report.reverseRuntimeImports.length}`,
    '',
    'This evidence verifies only local service-boundary scaffolding. It does not prove deployment,',
    'public hostname availability, live MCP execution, or production readiness.',
    '',
  ].join('\n');
}

export async function runPhase13PlaygroundBoundaryReport(options = {}) {
  const outputPath = options.outputPath ?? '.tmp/phase-13-playground-boundary-evidence.md';
  const report = await buildPhase13PlaygroundBoundaryReport();

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, renderEvidence(report));

  if (report.status !== 'pass') {
    throw new Error(`Phase 13 playground boundary report failed: ${JSON.stringify(report)}`);
  }

  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase13PlaygroundBoundaryReport()
    .then((report) => {
      console.log(`Phase 13 playground boundary: ${report.status}`);
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}
