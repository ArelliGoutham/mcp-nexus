import { z } from 'zod';

import type { JsonValue } from './audit-schemas.js';

export interface SensitiveMetadataIssueOptions {
  readonly rootPath: string;
  readonly label: string;
}

const nulCharacter = '\u0000';

const exactSensitiveMetadataKeys = new Set([
  'accesstoken',
  'apikey',
  'authcode',
  'authconfigref',
  'authstate',
  'authorization',
  'authorizationcode',
  'authorizationurl',
  'basicauthorization',
  'bearerauthorization',
  'callbackstate',
  'callbackurl',
  'clientassertion',
  'clientsecret',
  'cookie',
  'credentials',
  'databaseurl',
  'dburl',
  'endpointurl',
  'jwttoken',
  'kmsciphertext',
  'kmsdatakey',
  'kmskey',
  'kmskeymaterial',
  'kmsmaterial',
  'kmspassword',
  'kmsplaintext',
  'mcpauthconfigref',
  'oauthstate',
  'providerauthconfigref',
  'providerresponsebody',
  'providertoken',
  'rawprompt',
  'rawproviderresponse',
  'rawresponsebody',
  'rawtoolrequestpayload',
  'redisurl',
  'redissurl',
  'refreshtoken',
  'requestpayload',
  'responsebody',
  'sessioncookie',
  'state',
  'toolrequestpayload',
]);

const sensitiveMaterialKeyPattern =
  /token|secret|password|cookie|authorization|auth[_\s-]?code|api[_\s-]?key|jwt|bearer|client[_\s-]?assertion|credentials?/iu;

const endpointUrlKeyPattern =
  /(endpoint|authorization|auth|callback|redirect|token|revocation|database|redis|mcp|api)[_\s-]?url/iu;

const providerResponseBodyKeyPattern =
  /^(raw[_\s-]?provider[_\s-]?response|provider[_\s-]?response[_\s-]?body|raw[_\s-]?response[_\s-]?body|response[_\s-]?body)$/iu;

const toolRequestPayloadKeyPattern =
  /^(raw[_\s-]?)?(tool[_\s-]?)?request[_\s-]?payload$/iu;

const rawPromptKeyPattern = /raw[_\s-]?prompt/iu;

const callbackStateKeyPattern = /(^|[_\s-])(callback|oauth|auth)?[_\s-]?state($|[_\s-])/iu;

const kmsMaterialKeyPattern =
  /kms.*(material|plaintext|ciphertext|data[_\s-]?key|secret|password|private[_\s-]?key)/iu;

const sensitiveMetadataValuePatterns = [
  /\b(?:access|refresh|provider|id)?[_\s-]?token\b\s*[:=]/iu,
  /\b(?:authorization|auth)[_\s-]?code\b\s*[:=]/iu,
  /\b(?:callback[_\s-]?state|oauth[_\s-]?state|state)\b\s*[:=]/iu,
  /\b(?:cookie|set-cookie)\s*:/iu,
  /\bapi[_\s-]?key\b\s*[:=]/iu,
  /\bhttps?:\/\/[^\s"'<>]+/iu,
  /\bpostgres(?:ql)?:\/\/[^\s"'<>]+/iu,
  /\brediss?:\/\/[^\s"'<>]+/iu,
  /\b(?:provider-auth-config|mcp-auth-config):[a-z0-9]+(?:[_-][a-z0-9]+)*/iu,
  /\bauth[_\s-]?config[_\s-]?ref\b\s*[:=]/iu,
  /\b(?:raw\s+)?provider\s+response\s+body\b/iu,
  /\bresponse\s+body\b/iu,
  /\btool\s+request\s+payload\b/iu,
  /\braw\s+prompt\b/iu,
  /\bkms\b.*\b(?:material|plaintext|ciphertext|data[_\s-]?key|secret|private[_\s-]?key)\b/iu,
  /\b(?:authorization:\s*)?bearer\s+[A-Za-z0-9._~+/=-]+/iu,
  /\b(?:authorization:\s*)?basic\s+[A-Za-z0-9+/=]+/iu,
  /\bcredentials?\b\s*[:=]/iu,
  /\bclient[_\s-]?(?:secret|assertion)\b\s*[:=]/iu,
  /(?:^|[\s"'])(?:eyJ[A-Za-z0-9_-]{5,})\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(?:$|[\s"',])/u,
] as const;

const normalizeMetadataKey = (key: string): string =>
  key.replace(/[_\s-]/gu, '').toLowerCase();

export const isSensitiveMetadataKey = (key: string): boolean => {
  const normalizedKey = normalizeMetadataKey(key);

  return (
    exactSensitiveMetadataKeys.has(normalizedKey) ||
    sensitiveMaterialKeyPattern.test(key) ||
    endpointUrlKeyPattern.test(key) ||
    providerResponseBodyKeyPattern.test(key) ||
    toolRequestPayloadKeyPattern.test(key) ||
    rawPromptKeyPattern.test(key) ||
    callbackStateKeyPattern.test(key) ||
    kmsMaterialKeyPattern.test(key)
  );
};

export const isSensitiveMetadataStringValue = (value: string): boolean =>
  sensitiveMetadataValuePatterns.some((pattern) => pattern.test(value));

const isJsonObject = (value: JsonValue): value is { readonly [key: string]: JsonValue } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isJsonArray = (value: JsonValue): value is readonly JsonValue[] => Array.isArray(value);

const formatMetadataPath = (path: readonly string[], key?: string): string => {
  const fullPath = key === undefined ? path : [...path, key.includes(nulCharacter) ? '<invalid-key>' : key];

  return fullPath.join('.') || '<root>';
};

export const addSensitiveMetadataIssues = (
  value: JsonValue,
  context: z.RefinementCtx,
  options: SensitiveMetadataIssueOptions,
  path: readonly string[] = [],
): void => {
  if (isJsonArray(value)) {
    value.forEach((item, index) => {
      addSensitiveMetadataIssues(item, context, options, [...path, `[${index}]`]);
    });
    return;
  }

  if (typeof value === 'string') {
    if (value.includes(nulCharacter)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: [options.rootPath, ...path],
        message: `${options.label} value at ${formatMetadataPath(path)} contains a NUL character.`,
      });
    }

    if (isSensitiveMetadataStringValue(value)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: [options.rootPath, ...path],
        message: `${options.label} value at ${formatMetadataPath(path)} is sensitive.`,
      });
    }

    return;
  }

  if (!isJsonObject(value)) {
    return;
  }

  for (const [key, nestedValue] of Object.entries(value)) {
    const metadataPath = formatMetadataPath(path, key);

    if (key.includes(nulCharacter)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: [options.rootPath, ...path, key],
        message: `${options.label} key ${metadataPath} contains a NUL character.`,
      });
    }

    if (isSensitiveMetadataKey(key)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: [options.rootPath, ...path, key],
        message: `${options.label} key ${metadataPath} is sensitive.`,
      });
    }

    addSensitiveMetadataIssues(nestedValue, context, options, [...path, key]);
  }
};
