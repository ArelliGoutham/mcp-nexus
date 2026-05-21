import type { FetchLike } from '@pine-connect/client';

type MockRoute = {
  readonly method?: string;
  readonly path: string;
  readonly status?: number;
  readonly body: unknown;
  readonly headers?: Record<string, string>;
};

/**
 * Creates a fetch adapter for SDK examples that run without network access.
 */
export function createMockFetch(routes: readonly MockRoute[]): FetchLike {
  return async (input, init) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const route = routes.find(
      (candidate) =>
        candidate.path === url.pathname && (candidate.method ?? 'GET').toUpperCase() === method,
    );

    if (route === undefined) {
      return jsonResponse(404, { error: 'not_found' });
    }

    return jsonResponse(route.status ?? 200, route.body, route.headers);
  };
}

export function jsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
  });
}

export const exampleClientOptions = {
  baseUrl: 'http://127.0.0.1:4000',
  accessToken: 'placeholder-mcp-nexus-access-token',
  requestId: 'sdk-example-request',
} as const;

