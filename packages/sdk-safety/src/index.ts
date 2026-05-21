const sensitiveKeyPattern =
  /(?:access[_-]?token|refresh[_-]?token|provider[_-]?token|client[_-]?secret|api[_-]?key|authorization|cookie|password|session|auth[_-]?code|authorization[_-]?code|code|state|raw[_-]?tool[_-]?arguments|raw[_-]?provider[_-]?payload|provider[_-]?payload)/iu;
const rawPayloadPattern =
  /\b(?:raw\s+tool\s+arguments?|raw\s+provider\s+payload|provider\s+payload|provider\s+response\s+body|raw\s+prompt)\b[:=]?/iu;
const bearerPattern = /\bauthorization:\s*bearer\s+[A-Za-z0-9._~+/=-]{12,}|\bbearer\s+[A-Za-z0-9._~+/=-]{12,}/giu;
const basicPattern = /\bauthorization:\s*basic\s+[A-Za-z0-9+/=]{12,}|\bbasic\s+[A-Za-z0-9+/=]{12,}/giu;
const secretAssignmentPattern =
  /\b(?:access_token|refresh_token|auth_code|authorization_code|provider_token|client_secret|api_key|password|session|token|code|state)\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{3,}/giu;
const credentialUrlPattern = /\b(?:postgres(?:ql)?|redis|rediss):\/\/[^\s"'<>|`]+/giu;
const privateKeyPattern = /-----BEGIN [A-Z ]*PRIVATE KEY-----/giu;
const urlWithSensitiveQueryPattern =
  /\bhttps?:\/\/[^\s"'<>|`?]+\?[^\s"'<>|`]*(?:code|state|token|session|client_secret|api_key|password)=?[^\s"'<>|`]*/giu;
const requestIdPattern = /^[A-Za-z0-9._:-]{1,128}$/u;

/**
 * Shared SDK error codes used by consumer and provider SDK surfaces.
 */
export type SdkSafeErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'permission_denied'
  | 'provider_reconnect_required'
  | 'high_risk_confirmation_required'
  | 'rate_limited'
  | 'unavailable'
  | 'provider_validation_failed'
  | 'unknown_safe_error';

/**
 * JSON-compatible value accepted by SDK redaction helpers.
 */
export type SdkJsonValue =
  | string
  | number
  | boolean
  | null
  | readonly SdkJsonValue[]
  | { readonly [key: string]: SdkJsonValue };

/**
 * Safe serialized SDK error shape.
 */
export interface SerializedSdkSafeError {
  readonly name: 'SdkSafeError';
  readonly code: SdkSafeErrorCode;
  readonly message: string;
  readonly status?: number;
  readonly requestId?: string;
  readonly retryAfterMs?: number;
  readonly details?: SdkJsonValue;
}

/**
 * Options for constructing a safe SDK error.
 */
export interface SdkSafeErrorOptions {
  /** Stable safe error code. */
  readonly code: SdkSafeErrorCode;
  /** Safe or redacted message. Unsafe content is redacted during serialization. */
  readonly message: string;
  /** Optional HTTP status. */
  readonly status?: number | undefined;
  /** Optional request/correlation ID. Unsafe IDs are discarded during serialization. */
  readonly requestId?: string | undefined;
  /** Optional retry-after duration for rate-limit handling. */
  readonly retryAfterMs?: number | undefined;
  /** Optional safe diagnostic details. Sensitive keys and values are redacted. */
  readonly details?: SdkJsonValue | undefined;
}

/**
 * Safe SDK error base class. Public serialization always redacts sensitive content.
 */
export class SdkSafeError extends Error {
  readonly code: SdkSafeErrorCode;
  readonly status: number | undefined;
  readonly requestId: string | undefined;
  readonly retryAfterMs: number | undefined;
  readonly details: SdkJsonValue | undefined;

  constructor(options: SdkSafeErrorOptions) {
    super(options.message);
    this.name = 'SdkSafeError';
    this.code = options.code;
    this.status = options.status;
    this.requestId = options.requestId;
    this.retryAfterMs = options.retryAfterMs;
    this.details = options.details;
  }

  /**
   * Serializes this error into a log-safe object.
   */
  toJSON(): SerializedSdkSafeError {
    return serializeSdkSafeError(this);
  }
}

/**
 * Redacts token, secret, credential URL, private-key, and callback-query patterns from a string.
 */
export function redactSdkSensitiveString(value: string): string {
  if (rawPayloadPattern.test(value)) {
    return '[REDACTED_RAW_PAYLOAD]';
  }

  return value
    .replace(privateKeyPattern, '[REDACTED_PRIVATE_KEY]')
    .replace(credentialUrlPattern, '[REDACTED_CREDENTIAL_URL]')
    .replace(urlWithSensitiveQueryPattern, '[REDACTED_URL_WITH_QUERY]')
    .replace(bearerPattern, '[REDACTED_BEARER]')
    .replace(basicPattern, '[REDACTED_BASIC]')
    .replace(secretAssignmentPattern, '[REDACTED_SECRET]');
}

/**
 * Redacts sensitive keys and values from JSON-compatible SDK details.
 */
export function redactSdkJsonValue(value: SdkJsonValue): SdkJsonValue {
  if (typeof value === 'string') {
    return redactSdkSensitiveString(value);
  }
  if (Array.isArray(value)) {
    const items: readonly SdkJsonValue[] = value;
    return items.map((item) => redactSdkJsonValue(item));
  }
  if (value && typeof value === 'object') {
    const output: Record<string, SdkJsonValue> = {};
    for (const [key, childValue] of Object.entries(value)) {
      output[key] = sensitiveKeyPattern.test(key) ? '[REDACTED]' : redactSdkJsonValue(childValue);
    }
    return output;
  }
  return value;
}

/**
 * Serializes unknown errors into a safe SDK error object.
 */
export function serializeSdkSafeError(error: unknown): SerializedSdkSafeError {
  if (error instanceof SdkSafeError) {
    return {
      name: 'SdkSafeError',
      code: error.code,
      message: redactSdkSensitiveString(error.message),
      ...(error.status === undefined ? {} : { status: error.status }),
      ...(normalizeSdkRequestId(error.requestId ?? null) === null
        ? {}
        : { requestId: normalizeSdkRequestId(error.requestId ?? null) as string }),
      ...(error.retryAfterMs === undefined ? {} : { retryAfterMs: error.retryAfterMs }),
      ...(error.details === undefined ? {} : { details: redactSdkJsonValue(error.details) }),
    };
  }

  return {
    name: 'SdkSafeError',
    code: 'unknown_safe_error',
    message: 'SDK operation failed.',
  };
}

/**
 * Normalizes a request/correlation ID for propagation. Returns null when unsafe.
 */
export function normalizeSdkRequestId(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const normalized = String(value).trim();
  return requestIdPattern.test(normalized) ? normalized : null;
}

/**
 * Throws when generated SDK evidence contains sensitive values.
 */
export function assertNoSdkSensitiveEvidence(value: string): void {
  if (value !== redactSdkSensitiveString(value)) {
    throw new Error('Generated content contains sensitive SDK evidence.');
  }
}
