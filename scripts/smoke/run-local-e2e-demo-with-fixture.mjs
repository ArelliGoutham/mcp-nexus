import { runLocalE2eSmoke } from './local-e2e-demo-smoke.mjs';

runLocalE2eSmoke({
  env: {
    ...process.env,
    PINE_LOCAL_MCP_FIXTURE_AUTO_START: 'true',
  },
}).catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
