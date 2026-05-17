import { describe, expect, it } from 'vitest';
import { GET } from './route';

describe('GET /openapi/pine-connect-api.json', () => {
  it('serves the generated OpenAPI artifact for Scalar', async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    const document = JSON.parse(await response.text()) as { openapi?: string; paths?: unknown };

    expect(document.openapi).toMatch(/^3\.1\./u);
    expect(document.paths).toBeDefined();
  });
});
