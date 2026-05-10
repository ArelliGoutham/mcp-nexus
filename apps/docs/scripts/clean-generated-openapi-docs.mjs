import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const generatedDocsDir = new URL('../docs/api-reference/generated/', import.meta.url);

for (const entry of readdirSync(generatedDocsDir)) {
  if (!entry.endsWith('.mdx')) {
    continue;
  }

  const filePath = join(generatedDocsDir.pathname, entry);
  const original = readFileSync(filePath, 'utf8');
  const cleaned = original.replace(/[ \t]+$/gmu, '').replace(/\n+$/u, '\n');

  if (cleaned !== original) {
    writeFileSync(filePath, cleaned);
  }
}
