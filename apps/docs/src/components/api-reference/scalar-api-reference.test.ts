import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OPENAPI_ARTIFACT_URL } from '../../lib/api-reference/scalar-config';

const docsRoot = process.cwd();

describe('API reference route integration', () => {
  it('renders Scalar from the generated OpenAPI artifact inside the docs route', () => {
    const pageSource = readFileSync(join(docsRoot, 'src/app/api-reference/page.tsx'), 'utf8');
    const wrapperPath = join(docsRoot, 'src/components/api-reference/scalar-api-reference.tsx');

    expect(pageSource).toContain('API Reference');
    expect(pageSource).toContain('ScalarApiReference');
    expect(pageSource).not.toContain('MarkdocRenderer');
    expect(existsSync(wrapperPath)).toBe(true);

    const wrapperSource = readFileSync(wrapperPath, 'utf8');
    expect(wrapperSource).toContain('ApiReferenceReact');
    expect(wrapperSource).toContain('createScalarApiReferenceConfig');

    const scalarConfigSource = readFileSync(join(docsRoot, 'src/lib/api-reference/scalar-config.ts'), 'utf8');
    expect(scalarConfigSource).toContain(OPENAPI_ARTIFACT_URL);
  });
});
