import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('DocsShell', () => {
  it('declares MCP Nexus docs shell actions and navigation landmarks', () => {
    const source = readFileSync(join(process.cwd(), 'src/components/docs-shell.tsx'), 'utf8');

    expect(source).toContain('MCP Nexus');
    expect(source).toContain('docs-brand-icon');
    expect(source).toContain('Search connectors');
    expect(source).toContain('Copy install');
    expect(source).toContain('Try API');
    expect(source).toContain('Documentation sections');
    expect(source).toContain('On this page');
  });
});
