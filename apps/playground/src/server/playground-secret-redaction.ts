import { PlaygroundApiError } from './playground-api-errors.js';

const secretBearingPatterns = [
  /\bBearer\b/iu,
  /\brefresh[_-]?token\b/iu,
  /\baccess[_-]?token\b/iu,
  /\bapi[_-]?key\b/iu,
  /\bset-cookie\s*:/iu,
  /\bcookie\s*:/iu,
  /\bpassword\b/iu,
  /\bprivate\s+key\b/iu,
  /\bpostgres:\/\/[^\s"'<>]+/iu,
  /\bpostgresql:\/\/[^\s"'<>]+/iu,
  /\bredis:\/\/[^\s"'<>]+/iu,
  /\brediss:\/\/[^\s"'<>]+/iu,
] as const;

const hasSecretBearingString = (value: string): boolean =>
  secretBearingPatterns.some((pattern) => pattern.test(value));

const hasSecretBearingInput = (value: unknown, seen: WeakSet<object>): boolean => {
  if (typeof value === 'string') {
    return hasSecretBearingString(value);
  }

  if (value === null || typeof value !== 'object') {
    return false;
  }

  if (seen.has(value)) {
    return false;
  }

  seen.add(value);

  if (Array.isArray(value)) {
    return value.some((item) => hasSecretBearingInput(item, seen));
  }

  return Object.entries(value).some(
    ([key, item]) => hasSecretBearingString(key) || hasSecretBearingInput(item, seen),
  );
};

export const hasPlaygroundSecretBearingInput = (value: unknown): boolean =>
  hasSecretBearingInput(value, new WeakSet<object>());

export const assertNoPlaygroundSecretBearingInput = (value: unknown): void => {
  if (hasPlaygroundSecretBearingInput(value)) {
    throw new PlaygroundApiError('playground_invalid_input');
  }
};
