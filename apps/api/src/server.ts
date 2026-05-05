import { loadConfigFromEnv } from '@pine-connect/config';

import { buildApiApp } from './app.js';

const config = loadConfigFromEnv(process.env);
const app = await buildApiApp(config);

try {
  await app.listen({
    host: config.api.host,
    port: config.api.port,
  });
} catch (error) {
  app.log.error({ error }, 'API startup failed');
  process.exitCode = 1;
}
