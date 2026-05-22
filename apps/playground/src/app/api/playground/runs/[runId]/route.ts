import type {
  PlaygroundApiSuccess,
  PlaygroundRunResponse,
} from '../../../../../server/playground-api-contracts.js';
import {
  PlaygroundApiError,
  createPlaygroundApiErrorResponse,
} from '../../../../../server/playground-api-errors.js';
import { createPlaygroundRequestContext } from '../../../../../server/playground-api-request.js';
import {
  assertPlaygroundRouteRuntimeAvailable,
  createPlaygroundRouteRunService,
} from '../../../../../server/playground-route-runtime.js';

const playgroundRequestIdHeader = 'x-playground-request-id';

type RouteContext = {
  readonly params: Promise<{
    readonly runId: string;
  }>;
};

export const GET = async (request: Request, routeContext: RouteContext): Promise<Response> => {
  const context = createPlaygroundRequestContext(request);

  try {
    const config = assertPlaygroundRouteRuntimeAvailable();
    const { runId } = await routeContext.params;
    const service = createPlaygroundRouteRunService(config);
    const body: PlaygroundApiSuccess<PlaygroundRunResponse> = {
      ok: true,
      requestId: context.requestId,
      data: service.getRun(runId),
    };

    return Response.json(body, {
      status: 200,
      headers: {
        [playgroundRequestIdHeader]: context.requestId,
      },
    });
  } catch (error) {
    if (error instanceof PlaygroundApiError) {
      return createPlaygroundApiErrorResponse(error, context);
    }

    throw error;
  }
};
