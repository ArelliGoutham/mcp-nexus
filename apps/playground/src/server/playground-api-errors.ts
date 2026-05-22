export type PlaygroundApiErrorCode =
  | 'playground_disabled'
  | 'playground_unauthorized'
  | 'playground_unsafe_mode'
  | 'playground_not_found'
  | 'playground_invalid_input'
  | 'playground_max_steps'
  | 'playground_evidence_too_large'
  | 'playground_sandbox_blocked'
  | 'playground_sandbox_timeout';

export type PlaygroundApiErrorBody = {
  readonly ok: false;
  readonly requestId: string;
  readonly error: {
    readonly code: PlaygroundApiErrorCode;
    readonly message: string;
    readonly safeReason: string;
  };
};

export const playgroundApiErrorDefinitions = {
  playground_disabled: {
    status: 403,
    message: 'Playground is disabled.',
    safeReason: 'Set PLAYGROUND_ENABLED=true for this standalone service.',
  },
  playground_unauthorized: {
    status: 401,
    message: 'Playground authorization is required.',
    safeReason: 'A playground request authorization header is required.',
  },
  playground_unsafe_mode: {
    status: 403,
    message: 'Playground execution mode is unsafe.',
    safeReason: 'Production execution and external provider calls are blocked in Slice 100.',
  },
  playground_not_found: {
    status: 404,
    message: 'Playground resource was not found.',
    safeReason: 'The requested playground resource was not found.',
  },
  playground_invalid_input: {
    status: 400,
    message: 'Playground request input is invalid.',
    safeReason: 'The request body does not match the playground route contract.',
  },
  playground_max_steps: {
    status: 409,
    message: 'Playground run step limit reached.',
    safeReason: 'The run reached its configured step limit.',
  },
  playground_evidence_too_large: {
    status: 413,
    message: 'Playground evidence preview is too large.',
    safeReason: 'The sanitized evidence preview exceeds the configured byte limit.',
  },
  playground_sandbox_blocked: {
    status: 409,
    message: 'Playground sandbox execution was blocked.',
    safeReason: 'Sandbox execution was blocked by playground safety gates.',
  },
  playground_sandbox_timeout: {
    status: 504,
    message: 'Playground sandbox execution timed out.',
    safeReason: 'Sandbox execution did not finish within the configured timeout.',
  },
} as const satisfies Record<
  PlaygroundApiErrorCode,
  {
    readonly status: number;
    readonly message: string;
    readonly safeReason: string;
  }
>;

export class PlaygroundApiError extends Error {
  readonly code: PlaygroundApiErrorCode;

  constructor(code: PlaygroundApiErrorCode, message?: string) {
    const safeMessage = message ?? playgroundApiErrorDefinitions[code].message;

    super(safeMessage);
    this.name = 'PlaygroundApiError';
    this.code = code;
  }
}

export type PlaygroundApiErrorResponseContext = {
  readonly requestId: string;
};

export const createPlaygroundApiErrorBody = (
  error: PlaygroundApiError,
  context: PlaygroundApiErrorResponseContext,
): PlaygroundApiErrorBody => {
  const definition = playgroundApiErrorDefinitions[error.code];

  return {
    ok: false,
    requestId: context.requestId,
    error: {
      code: error.code,
      message: definition.message,
      safeReason: definition.safeReason,
    },
  };
};

export const createPlaygroundApiErrorResponse = (
  error: PlaygroundApiError,
  context: PlaygroundApiErrorResponseContext,
): Response => {
  const definition = playgroundApiErrorDefinitions[error.code];

  return Response.json(createPlaygroundApiErrorBody(error, context), {
    status: definition.status,
    headers: {
      'x-playground-request-id': context.requestId,
    },
  });
};
