import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

const workflowUrl = new URL('../../.github/workflows/ci.yml', import.meta.url);

async function readCiWorkflow() {
  try {
    return await fs.readFile(workflowUrl, 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') {
      assert.fail('Missing CI workflow at .github/workflows/ci.yml');
    }

    throw error;
  }
}

test('CI workflow runs the required Phase 16 validation commands', async () => {
  const workflow = await readCiWorkflow();

  const requiredPatterns = [
    /uses:\s*actions\/checkout@/u,
    /uses:\s*actions\/setup-node@/u,
    /node-version:\s*22/u,
    /cache:\s*pnpm/u,
    /run:\s*pnpm install --frozen-lockfile/u,
    /run:\s*pnpm test/u,
    /run:\s*pnpm typecheck/u,
    /run:\s*pnpm lint/u,
    /run:\s*docker compose config --quiet/u,
  ];

  for (const pattern of requiredPatterns) {
    assert.match(workflow, pattern);
  }
});
