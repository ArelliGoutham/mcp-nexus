import { hasPlaygroundSecretBearingInput } from './playground-secret-redaction.js';

export type PlaygroundRequestContext = {
  readonly requestId: string;
};

export type PlaygroundRequestContextOptions = {
  readonly idFactory?: () => string;
};

const safeRequestIdPattern = /^[A-Za-z0-9._:-]{1,80}$/u;

const defaultRequestIdFactory = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return Math.random().toString(36).slice(2);
};

const normalizeGeneratedRequestId = (requestId: string): string => {
  const safeId = requestId.replace(/[^A-Za-z0-9._:-]/gu, '_').slice(0, 80);
  return safeId.length > 0 ? safeId : 'local';
};

export const createPlaygroundRequestContext = (
  request: Request,
  options: PlaygroundRequestContextOptions = {},
): PlaygroundRequestContext => {
  const inboundRequestId = request.headers.get('x-request-id');

  if (
    inboundRequestId !== null &&
    safeRequestIdPattern.test(inboundRequestId) &&
    !hasPlaygroundSecretBearingInput(inboundRequestId)
  ) {
    return {
      requestId: inboundRequestId,
    };
  }

  const generatedId = normalizeGeneratedRequestId((options.idFactory ?? defaultRequestIdFactory)());

  return {
    requestId: `pgreq_${generatedId}`,
  };
};
