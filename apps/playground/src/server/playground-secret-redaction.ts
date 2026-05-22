import { PlaygroundApiError } from './playground-api-errors.js';

const secretBearingPatterns = [
  /(?:^|[^a-z0-9])Bearer(?:$|[^a-z0-9])/iu,
  /(?:^|[^a-z0-9])refresh[_-]?token(?:$|[^a-z0-9])/iu,
  /(?:^|[^a-z0-9])access[_-]?token(?:$|[^a-z0-9])/iu,
  /(?:^|[^a-z0-9])auth(?:orization)?[_-]?code(?:$|[^a-z0-9])/iu,
  /(?:^|[^a-z0-9])api[_-]?key(?:$|[^a-z0-9])/iu,
  /\bset-cookie\s*:/iu,
  /\bcookie\s*:/iu,
  /(?:^|[^a-z0-9])password(?:$|[^a-z0-9])/iu,
  /\bprivate\s+key\b/iu,
  /postgres:\/\/[^\s"'<>]+/iu,
  /postgresql:\/\/[^\s"'<>]+/iu,
  /redis:\/\/[^\s"'<>]+/iu,
  /rediss:\/\/[^\s"'<>]+/iu,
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
