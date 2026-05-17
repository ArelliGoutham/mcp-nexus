import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const adminRouteFiles = [
  'page.tsx',
  'providers/page.tsx',
  'mcp-servers/page.tsx',
  'tool-policy/page.tsx',
  'organization-policy/page.tsx',
  'marketplace/page.tsx',
  'operations/page.tsx',
  'commercial/page.tsx',
  'security/page.tsx',
  'audit/page.tsx',
] as const;

describe('admin route pages', () => {
  it('has a concrete Next.js page for every admin portal tab', () => {
    for (const routeFile of adminRouteFiles) {
      expect(existsSync(join(process.cwd(), 'src/app/admin', routeFile))).toBe(true);
    }
  });
});
