import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const globalsCss = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');

describe('admin portal CSS contract', () => {
  it('keeps the left navigation visible while the admin workspace scrolls', () => {
    expect(globalsCss).toMatch(/\.pc-sidebar,\s*\n\.sidebar\s*\{[^}]*position:\s*sticky/su);
    expect(globalsCss).toMatch(/\.pc-sidebar,\s*\n\.sidebar\s*\{[^}]*top:\s*64px/su);
    expect(globalsCss).toMatch(/\.pc-sidebar,\s*\n\.sidebar\s*\{[^}]*overflow-y:\s*auto/su);
  });

  it('renders audit metadata as compact wrapping text instead of oversized stat text', () => {
    expect(globalsCss).toMatch(/\.pc-metadata-card\s*\{[^}]*overflow:\s*hidden/su);
    expect(globalsCss).toMatch(/\.pc-metadata-card strong\s*\{[^}]*font-size:\s*12px/su);
    expect(globalsCss).toMatch(/\.pc-metadata-card strong\s*\{[^}]*overflow-wrap:\s*anywhere/su);
  });
});
