import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  assertNoSensitivePhase13PlaygroundReleaseEvidence,
  buildPhase13PlaygroundReleaseReport,
  defaultPhase13PlaygroundReleaseGeneratedAt,
  defaultPhase13PlaygroundReleaseOutputPath,
  runPhase13PlaygroundReleaseReport,
} from './phase-13-playground-release-report.mjs';

const templatePath = 'docs/templates/phase-13-playground-release-evidence.md';

const requiredSections = [
  'Status',
  'Generated At',
  'Source Commit',
  'Service Separation',
  'Safety Boundaries',
  'Verification Commands',
  'Tracked Generated Artifact Check',
  'Residual Operator-Owned Work',
];

const forbiddenSensitiveEvidencePatterns = [
  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/iu,
  /\bsk-(?:proj-)?[A-Za-z0-9_-]{12,}/u,
  /\bnpm_[A-Za-z0-9]{12,}\b/u,
  /\bghp_[A-Za-z0-9_]{12,}\b/u,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/u,
  /\b(?:access_token|refresh_token|provider_token|client_secret|api_key|password|session|code|state)\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,}/iu,
  /\b(?:cookie|session)\b\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,}/iu,
  /\b(?:postgres(?:ql)?|redis|rediss):\/\/[^\s"'<>|`]*/iu,
  /https?:\/\/(?!<)[^\s"'<>|`]*/iu,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/iu,
  /\braw[-_ ]?(?:payload|provider[-_ ]?payload|prompt|mcp[-_ ]?tool[-_ ]?arg)s?\s*[:=]/iu,
  /\b(?:NPM_TOKEN|DATABASE_URL|REDIS_URL|AUTHORIZATION|COOKIE)\s*=/iu,
];

const rootDir = process.cwd();
const deterministicSourceCommit = '0123456789abcdef0123456789abcdef01234567';

class VirtualDirent {
  constructor(name, type = 'file') {
    this.name = name;
    this.type = type;
  }

  isDirectory() {
    return this.type === 'directory';
  }

  isFile() {
    return this.type === 'file';
  }
}

function createVirtualRepository(overrides = {}) {
  const fileOverrides = new Map(Object.entries(overrides.files ?? {}));
  const directoryEntries = new Map(
    Object.entries(overrides.directoryEntries ?? {}).map(([directory, entries]) => [
      directory,
      entries.map((entry) =>
        entry instanceof VirtualDirent
          ? entry
          : new VirtualDirent(entry.name, entry.type ?? 'file'),
      ),
    ]),
  );

  return {
    async readFile(filePath, encoding) {
      const relativePath = pathRelativeToRoot(filePath);
      if (fileOverrides.has(relativePath)) {
        return fileOverrides.get(relativePath);
      }
      return fs.readFile(filePath, encoding);
    },
    async readdir(directoryPath, options) {
      const relativePath = pathRelativeToRoot(directoryPath);
      const extraEntries = directoryEntries.get(relativePath) ?? [];
      let entries;
      try {
        entries = await fs.readdir(directoryPath, options);
      } catch (error) {
        if (error?.code !== 'ENOENT' || extraEntries.length === 0) {
          throw error;
        }
        entries = [];
      }
      return [...entries, ...extraEntries].sort((left, right) =>
        left.name.localeCompare(right.name),
      );
    },
  };
}

function pathRelativeToRoot(filePath) {
  return filePath.startsWith(rootDir)
    ? filePath.slice(rootDir.length + 1).split('\\').join('/')
    : filePath;
}

async function buildReportWithVirtualRepository(overrides) {
  const virtualRepository = createVirtualRepository(overrides);
  return buildPhase13PlaygroundReleaseReport({
    generatedAt: defaultPhase13PlaygroundReleaseGeneratedAt,
    readFile: virtualRepository.readFile,
    readdir: virtualRepository.readdir,
    sourceCommit: deterministicSourceCommit,
  });
}

test('phase 13 playground release evidence template exists with required placeholder sections', async () => {
  const template = await fs.readFile(templatePath, 'utf8');

  assert.match(template, /^# Phase 13 Playground Release Evidence$/mu);

  const sectionParts = template.split(/^## /mu);
  const sections = new Map(
    sectionParts.slice(1).map((sectionPart) => {
      const [titleLine = '', ...bodyLines] = sectionPart.split('\n');
      return [titleLine.trim(), bodyLines.join('\n')];
    }),
  );

  for (const section of requiredSections) {
    const sectionBody = sections.get(section);

    assert.notEqual(sectionBody, undefined, `missing section: ${section}`);
    assert.match(sectionBody ?? '', /<[^>]+>/u, `section must include placeholders: ${section}`);
  }
});

test('phase 13 playground release evidence template contains no concrete sensitive values', async () => {
  const template = await fs.readFile(templatePath, 'utf8');

  for (const pattern of forbiddenSensitiveEvidencePatterns) {
    assert.doesNotMatch(template, pattern);
  }
});

test('phase 13 playground release report builds deterministic ready evidence from repository checks', async () => {
  const report = await buildPhase13PlaygroundReleaseReport({
    generatedAt: defaultPhase13PlaygroundReleaseGeneratedAt,
    sourceCommit: deterministicSourceCommit,
  });

  assert.equal(report.status, 'playground_release_ready');
  assert.equal(report.generatedAt, defaultPhase13PlaygroundReleaseGeneratedAt);
  assert.equal(report.sourceCommit, deterministicSourceCommit);
  assert.equal(report.outputPath, defaultPhase13PlaygroundReleaseOutputPath);

  assert.equal(report.serviceSeparation.playgroundAppPackage.status, 'pass');
  assert.equal(report.serviceSeparation.playgroundPackage.status, 'pass');
  assert.equal(report.serviceSeparation.reverseRuntimeImports.status, 'pass');
  assert.equal(report.serviceSeparation.playgroundRuntimeImports.status, 'pass');
  assert.equal(report.serviceSeparation.playgroundContainerDefinitions.status, 'pass');

  assert.equal(report.safetyBoundaries.productionExecutionDefault.status, 'pass');
  assert.equal(report.safetyBoundaries.executionModeDefault.status, 'pass');
  assert.equal(report.safetyBoundaries.sandboxTargetsDefault.status, 'pass');
  assert.equal(report.safetyBoundaries.publicSandboxApi.status, 'pass');
  assert.match(
    report.safetyBoundaries.publicSandboxApi.evidence,
    /does not expose direct target arrays or gate fields/u,
  );
  assert.equal(report.safetyBoundaries.noSecrets.status, 'pass');

  assert.match(report.markdown, /^# Phase 13 Playground Release Evidence$/mu);
  for (const section of requiredSections) {
    assert.match(report.markdown, new RegExp(`^## ${section}$`, 'mu'));
  }
  assert.doesNotMatch(report.markdown, /<[^>]+>/u);
  assert.match(report.markdown, /Status: `playground_release_ready`/u);
  assert.match(report.markdown, /Generated evidence path: `\.tmp\/phase-13-playground-release-evidence\.md`/u);
});

test('phase 13 playground release report fails closed for deployment and image artifacts', async () => {
  const report = await buildReportWithVirtualRepository({
    files: {
      'packages/playground/image-definition.json': '{}',
    },
    directoryEntries: {
      'apps/playground': [
        { name: 'compose.playground.yml' },
        { name: 'deployment.yaml' },
        { name: 'Dockerfile.preview' },
        { name: 'helm', type: 'directory' },
        { name: 'kustomization.yaml' },
      ],
      'apps/playground/helm': [{ name: 'Chart.yaml' }, { name: 'values.yaml' }],
      'packages/playground': [{ name: 'Containerfile' }, { name: 'image-definition.json' }],
    },
  });

  assert.equal(report.status, 'playground_release_blocked');
  assert.equal(report.serviceSeparation.playgroundContainerDefinitions.status, 'blocked');
  assert.deepEqual(
    report.serviceSeparation.playgroundContainerDefinitions.matches
      .map((match) => match.file)
      .sort(),
    [
      'apps/playground/compose.playground.yml',
      'apps/playground/deployment.yaml',
      'apps/playground/Dockerfile.preview',
      'apps/playground/helm/Chart.yaml',
      'apps/playground/helm/values.yaml',
      'apps/playground/kustomization.yaml',
      'packages/playground/Containerfile',
      'packages/playground/image-definition.json',
    ].sort(),
  );
});

test('phase 13 playground release report blocks reverse runtime imports of playground code', async () => {
  const report = await buildReportWithVirtualRepository({
    files: {
      'apps/api/package.json': JSON.stringify({
        dependencies: {
          '@pine-connect/playground': 'workspace:*',
        },
      }),
    },
  });

  assert.equal(report.status, 'playground_release_blocked');
  assert.equal(report.serviceSeparation.reverseRuntimeImports.status, 'blocked');
  assert.deepEqual(report.serviceSeparation.reverseRuntimeImports.matches, [
    {
      file: 'apps/api/package.json',
      matchedPattern: '@pine-connect/playground',
    },
  ]);
});

test('phase 13 playground release report blocks playground imports of runtime apps and packages', async () => {
  const report = await buildReportWithVirtualRepository({
    files: {
      'apps/playground/package.json': JSON.stringify({
        dependencies: {
          '@pine-connect/api': 'workspace:*',
        },
      }),
    },
  });

  assert.equal(report.status, 'playground_release_blocked');
  assert.equal(report.serviceSeparation.playgroundRuntimeImports.status, 'blocked');
  assert.deepEqual(report.serviceSeparation.playgroundRuntimeImports.matches, [
    {
      file: 'apps/playground/package.json',
      matchedPattern: '@pine-connect/api',
    },
  ]);
});

test('phase 13 playground release report blocks default playground config drift', async () => {
  const config = await fs.readFile('packages/playground/src/config.ts', 'utf8');
  const report = await buildReportWithVirtualRepository({
    files: {
      'packages/playground/src/config.ts': config
        .replace('allowProductionExecution: false', 'allowProductionExecution: true')
        .replace("executionMode: 'simulation'", "executionMode: 'sandbox'")
        .replace('sandboxTargets: []', "sandboxTargets: ['local-prod']"),
    },
  });

  assert.equal(report.status, 'playground_release_blocked');
  assert.equal(report.safetyBoundaries.productionExecutionDefault.status, 'blocked');
  assert.equal(report.safetyBoundaries.executionModeDefault.status, 'blocked');
  assert.equal(report.safetyBoundaries.sandboxTargetsDefault.status, 'blocked');
});

test('phase 13 playground release report blocks forbidden public sandbox exports', async () => {
  const publicIndex = await fs.readFile('packages/playground/src/index.ts', 'utf8');
  const report = await buildReportWithVirtualRepository({
    files: {
      'packages/playground/src/index.ts': `${publicIndex}
export { findPlaygroundSandboxTarget, runPlaygroundSandboxTargetForTest } from './sandbox-runner.js';
`,
    },
  });

  assert.equal(report.status, 'playground_release_blocked');
  assert.equal(report.safetyBoundaries.publicSandboxApi.status, 'blocked');
  assert.match(
    report.safetyBoundaries.publicSandboxApi.evidence,
    /Forbidden sandbox API exports: findPlaygroundSandboxTarget, runPlaygroundSandboxTargetForTest/u,
  );
});

test('phase 13 playground release report blocks namespace sandbox re-exports', async () => {
  const publicIndex = await fs.readFile('packages/playground/src/index.ts', 'utf8');
  const report = await buildReportWithVirtualRepository({
    files: {
      'packages/playground/src/index.ts': `${publicIndex}
export * as sandboxRunner from './sandbox-runner.js';
`,
    },
  });

  assert.equal(report.status, 'playground_release_blocked');
  assert.equal(report.safetyBoundaries.publicSandboxApi.status, 'blocked');
  assert.match(
    report.safetyBoundaries.publicSandboxApi.evidence,
    /Forbidden sandbox API exports: namespace:sandboxRunner/u,
  );
});

test('phase 13 playground release report blocks public sandbox input target and gate fields', async () => {
  const sandboxRunner = await fs.readFile('packages/playground/src/sandbox-runner.ts', 'utf8');
  const report = await buildReportWithVirtualRepository({
    files: {
      'packages/playground/src/sandbox-runner.ts': sandboxRunner.replace(
        'readonly config: PlaygroundRuntimeConfig;',
        `readonly config: PlaygroundRuntimeConfig;
  readonly targets: readonly PlaygroundSandboxTargetConfig[];
  readonly enabled: boolean;
  readonly executionMode: PlaygroundRuntimeConfig['executionMode'];
  readonly allowProductionExecution: boolean;
  readonly defaultTimeoutMs: number;
  readonly sandboxDefaultTimeoutMs: number;`,
      ),
    },
  });

  assert.equal(report.status, 'playground_release_blocked');
  assert.equal(report.safetyBoundaries.publicSandboxApi.status, 'blocked');
  assert.match(
    report.safetyBoundaries.publicSandboxApi.evidence,
    /Forbidden PlaygroundSandboxRunInput fields: allowProductionExecution, defaultTimeoutMs, enabled, executionMode, sandboxDefaultTimeoutMs, targets/u,
  );
});

test('phase 13 playground release report blocks public sandbox type alias target fields', async () => {
  const sandboxRunner = await fs.readFile('packages/playground/src/sandbox-runner.ts', 'utf8');
  const report = await buildReportWithVirtualRepository({
    files: {
      'packages/playground/src/sandbox-runner.ts': sandboxRunner.replace(
        /export interface PlaygroundSandboxRunInput \{[\s\S]*?\n\}/u,
        `export type PlaygroundSandboxRunInput = {
  readonly config: PlaygroundRuntimeConfig;
  readonly providerProfile: string;
  readonly toolName: string;
  readonly riskLevel: PlaygroundPolicyRiskLevel;
  readonly simulateConfirmation: boolean;
  readonly targets: readonly PlaygroundSandboxTargetConfig[];
};`,
      ),
    },
  });

  assert.equal(report.status, 'playground_release_blocked');
  assert.equal(report.safetyBoundaries.publicSandboxApi.status, 'blocked');
  assert.match(
    report.safetyBoundaries.publicSandboxApi.evidence,
    /Forbidden PlaygroundSandboxRunInput fields: targets/u,
  );
});

test('phase 13 playground release report blocks tracked generated artifacts', async () => {
  const report = await buildPhase13PlaygroundReleaseReport({
    generatedAt: defaultPhase13PlaygroundReleaseGeneratedAt,
    runCommand: async (command, args) => {
      if (command === 'git' && args.join(' ') === 'ls-files .tmp/** outputs/** *.tgz *.tar.gz') {
        return {
          stdout: '.tmp/phase-13-playground-release-evidence.md\noutputs/playground.tar.gz\n',
          stderr: '',
        };
      }
      return { stdout: `${deterministicSourceCommit}\n`, stderr: '' };
    },
  });

  assert.equal(report.status, 'playground_release_blocked');
  assert.equal(report.trackedGeneratedArtifacts.status, 'blocked');
  assert.deepEqual(report.trackedGeneratedArtifacts.files, [
    '.tmp/phase-13-playground-release-evidence.md',
    'outputs/playground.tar.gz',
  ]);
});

test('phase 13 playground release report rejects sensitive command output before writing evidence', async () => {
  const writes = [];
  const tokenPrefix = ['sk', 'proj'].join('-');
  const tokenBody = ['secret', 'secret', 'secret'].join('');
  const secretOutput = `Authorization: Bearer ${tokenPrefix}-${tokenBody}`;

  await assert.rejects(
    runPhase13PlaygroundReleaseReport({
      runCommand: async () => ({
        stdout: '0123456789abcdef0123456789abcdef01234567\n',
        stderr: secretOutput,
      }),
      writeFile: async (...args) => {
        writes.push(args);
      },
    }),
    /sensitive Phase 13 playground release evidence/u,
  );

  assert.deepEqual(writes, []);
});

test('phase 13 playground release report rejects sensitive generated markdown', () => {
  assert.throws(
    () =>
      assertNoSensitivePhase13PlaygroundReleaseEvidence(
        'raw MCP tool args: {"access_token":"secretsecret"}',
      ),
    /sensitive Phase 13 playground release evidence/u,
  );
});

test('phase 13 playground release report only writes runtime evidence to the fixed tmp path', async () => {
  await assert.rejects(
    runPhase13PlaygroundReleaseReport({
      outputPath: 'outputs/phase-13-playground-release-evidence.md',
      sourceCommit: '0123456789abcdef0123456789abcdef01234567',
    }),
    /must be written only to \.tmp\/phase-13-playground-release-evidence\.md/u,
  );
});
