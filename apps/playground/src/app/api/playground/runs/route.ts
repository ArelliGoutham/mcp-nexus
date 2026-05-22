import {
  type PlaygroundApiSuccess,
  type PlaygroundRunResponse,
  parsePlaygroundCreateRunRequest,
} from '../../../../server/playground-api-contracts.js';
import {
  PlaygroundApiError,
  createPlaygroundApiErrorResponse,
} from '../../../../server/playground-api-errors.js';
import { createPlaygroundRequestContext } from '../../../../server/playground-api-request.js';
import { loadPlaygroundRouteConfig } from '../../../../server/playground-route-config.js';
import { createPlaygroundUnsupportedMethodResponse } from '../../../../server/playground-route-methods.js';
import {
  assertPlaygroundRouteRuntimeAvailable,
  createPlaygroundRouteRunService,
} from '../../../../server/playground-route-runtime.js';

const playgroundRequestIdHeader = 'x-playground-request-id';

export const POST = async (request: Request): Promise<Response> => {
  const context = createPlaygroundRequestContext(request);

  try {
    const config = assertPlaygroundRouteRuntimeAvailable(loadPlaygroundRouteConfig());
    const input = parsePlaygroundCreateRunRequest(await request.text());
    const service = createPlaygroundRouteRunService(config);
    const body: PlaygroundApiSuccess<PlaygroundRunResponse> = {
      ok: true,
      requestId: context.requestId,
      data: service.createRun(input),
    };

    return Response.json(body, {
      status: 201,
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

export const GET = createPlaygroundUnsupportedMethodResponse;
export const PUT = createPlaygroundUnsupportedMethodResponse;
export const PATCH = createPlaygroundUnsupportedMethodResponse;
export const DELETE = createPlaygroundUnsupportedMethodResponse;
export const OPTIONS = createPlaygroundUnsupportedMethodResponse;
