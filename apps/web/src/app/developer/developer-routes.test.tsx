import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const developerRouteFiles = [
  'page.tsx',
  'providers/page.tsx',
  'submissions/page.tsx',
  'validation/page.tsx',
  'analytics/page.tsx',
  'account/page.tsx',
] as const;

describe('developer route pages', () => {
  it('has a concrete Next.js page for every developer portal tab', () => {
    for (const routeFile of developerRouteFiles) {
      expect(existsSync(join(process.cwd(), 'src/app/developer', routeFile))).toBe(true);
    }
  });
});
