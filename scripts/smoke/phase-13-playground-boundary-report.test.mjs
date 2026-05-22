import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  buildPhase13PlaygroundBoundaryReport,
  phase13PlaygroundForbiddenRuntimeImportRoots,
  phase13PlaygroundRequiredFiles,
  runPhase13PlaygroundBoundaryReport,
} from './phase-13-playground-boundary-report.mjs';

test('phase 13 playground required files are declared', () => {
  assert.deepEqual(phase13PlaygroundRequiredFiles, [
    'apps/playground/package.json',
    'apps/playground/src/app/page.tsx',
    'packages/playground/package.json',
    'packages/playground/src/index.ts',
    'packages/playground/src/config.ts',
  ]);
});

test('phase 13 playground forbidden runtime roots are declared', () => {
  const packageRuntimeRoots = fs
    .readdirSync('packages', { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join('packages', entry.name))
    .filter((packageRoot) => packageRoot !== 'packages/playground')
    .filter((packageRoot) => fs.existsSync(path.join(packageRoot, 'package.json')))
    .sort();

  assert.deepEqual(
    phase13PlaygroundForbiddenRuntimeImportRoots,
    ['apps/api', 'apps/web', 'apps/docs', ...packageRuntimeRoots].sort(),
  );
  assert.equal(phase13PlaygroundForbiddenRuntimeImportRoots.includes('packages/playground'), false);
});

test('phase 13 playground boundary report passes for the repository', async () => {
  const report = await buildPhase13PlaygroundBoundaryReport();

  assert.equal(report.status, 'pass');
  assert.equal(report.dockerfilesAdded, false);
  assert.equal(report.reverseRuntimeImports.length, 0);
  assert.equal(report.requiredFilesMissing.length, 0);
});

test('phase 13 playground boundary report detects sibling-relative package imports', async () => {
  const packageRootFixture = 'packages/router/__phase13-playground-boundary-fixture.ts';
  const packageSrcFixture = 'packages/router/src/__phase13-playground-boundary-fixture.ts';

  try {
    fs.writeFileSync(
      packageRootFixture,
      "import { createPlaygroundConfig } from '../playground/src/config.js';\n",
    );
    fs.writeFileSync(
      packageSrcFixture,
      "export { createPlaygroundConfig } from '../../playground/src/config.js';\n",
    );

    const report = await buildPhase13PlaygroundBoundaryReport();

    assert.equal(report.status, 'fail');
    assert.deepEqual(
      report.reverseRuntimeImports.map((runtimeImport) => ({
        file: runtimeImport.file,
        matchedPattern: runtimeImport.matchedPattern,
      })),
      [
        {
          file: packageRootFixture,
          matchedPattern: '../playground/src/config.js',
        },
        {
          file: packageSrcFixture,
          matchedPattern: '../../playground/src/config.js',
        },
      ],
    );
  } finally {
    fs.rmSync(packageRootFixture, { force: true });
    fs.rmSync(packageSrcFixture, { force: true });
  }
});

test('phase 13 playground boundary report can write evidence', async () => {
  const report = await runPhase13PlaygroundBoundaryReport({
    outputPath: '.tmp/phase-13-playground-boundary-evidence.md',
  });

  assert.equal(report.status, 'pass');
});
