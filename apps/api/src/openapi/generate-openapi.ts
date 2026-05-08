import { loadConfigFromEnv } from '@pine-connect/config';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildApiApp } from '../app.js';
import { createOpenApiAuthServiceFactory } from './openapi-auth-service-factory.js';

const modulePath = fileURLToPath(import.meta.url);
const __dirname = dirname(modulePath);
const outputPath = resolve(
  __dirname,
  '../../../../apps/docs/static/openapi/pine-connect-api.json',
);

/**
 * Builds the API app and writes the generated OpenAPI document to the docs app.
 *
 * @param targetPath - Absolute path for the generated OpenAPI JSON artifact.
 */
export async function generateOpenApiDocument(targetPath = outputPath): Promise<void> {
  const config = loadConfigFromEnv(process.env);
  const app = await buildApiApp(config, {
    authServiceFactory: createOpenApiAuthServiceFactory(),
  });

  try {
    await app.ready();
    const document = app.swagger();
    const serializedDocument = `${JSON.stringify(document, null, 2)}\n`;
    const temporaryPath = `${targetPath}.tmp`;

    await mkdir(dirname(targetPath), { recursive: true });
    await writeFile(temporaryPath, serializedDocument, 'utf8');
    await rename(temporaryPath, targetPath);
  } finally {
    await app.close();
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === modulePath) {
  await generateOpenApiDocument();
}
