import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

const openApiArtifactPath = join(process.cwd(), 'static/openapi/pine-connect-api.json');

export async function GET(): Promise<NextResponse> {
  const artifact = await readFile(openApiArtifactPath, 'utf8');

  return new NextResponse(artifact, {
    headers: {
      'cache-control': 'public, max-age=0, must-revalidate',
      'content-type': 'application/json; charset=utf-8',
    },
  });
}
