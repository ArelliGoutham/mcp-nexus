import { loadConfigFromEnv } from '@pine-connect/config';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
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
const envExamplePath = resolve(__dirname, '../../../../.env.example');

type OpenApiGenerationEnv = Record<string, string | undefined>;

export function buildOpenApiGenerationEnv(
  env: OpenApiGenerationEnv,
  fallbackEnv: OpenApiGenerationEnv,
): Record<string, string> {
  const mergedEnv: Record<string, string> = {};

  for (const [key, value] of Object.entries(fallbackEnv)) {
    if (value !== undefined) {
      mergedEnv[key] = value;
    }
  }

  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined) {
      mergedEnv[key] = value;
    }
  }

  return mergedEnv;
}

/**
 * Builds the API app and writes the generated OpenAPI document to the docs app.
 *
 * @param targetPath - Absolute path for the generated OpenAPI JSON artifact.
 */
export async function generateOpenApiDocument(targetPath = outputPath): Promise<void> {
  const fallbackEnv = parseEnvExample(await readFile(envExamplePath, 'utf8'));
  const config = loadConfigFromEnv(buildOpenApiGenerationEnv(process.env, fallbackEnv));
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

function parseEnvExample(contents: string): Record<string, string> {
  const env: Record<string, string> = {};

  for (const line of contents.split(/\r?\n/)) {
    const trimmedLine = line.trim();

    if (trimmedLine === '' || trimmedLine.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmedLine.indexOf('=');

    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmedLine.slice(0, separatorIndex).trim();
    const value = trimmedLine.slice(separatorIndex + 1).trim();

    if (key !== '') {
      env[key] = value;
    }
  }

  return env;
}
