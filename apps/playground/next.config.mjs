/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDirectory = dirname(fileURLToPath(import.meta.url));

function resolveTypeScriptSourceImports(config) {
  const resolveConfig = config.resolve ?? {};

  config.resolve = resolveConfig;
  resolveConfig.extensionAlias = {
    ...(resolveConfig.extensionAlias ?? {}),
    '.js': ['.ts', '.tsx', '.js'],
  };

  return config;
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: join(appDirectory, '../..'),
  webpack(config) {
    return resolveTypeScriptSourceImports(config);
  },
};

export default nextConfig;
