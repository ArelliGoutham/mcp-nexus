const sensitiveMarketplaceUrlMaterialPattern =
  /(?:^|[^a-z0-9])(?:access[_\s-]?token|refresh[_\s-]?token|id[_\s-]?token|token|secret|auth[_\s-]?config[_\s-]?ref|provider[_\s-]?auth[_\s-]?config|mcp[_\s-]?auth[_\s-]?config|auth[_\s-]?code|authorization[_\s-]?code|api[_\s-]?key|bearer|cookie|session|password|refresh|state|client[_\s-]?assertion|client[_\s-]?secret)(?:$|[^a-z0-9])/iu;
const sensitiveMarketplaceAssetMaterialPattern =
  /(?:^|[^a-z0-9])(?:access[_\s-]?token|refresh[_\s-]?token|id[_\s-]?token|token|secret|provider[_\s-]?secret|auth[_\s-]?config[_\s-]?ref|provider[_\s-]?auth[_\s-]?config|mcp[_\s-]?auth[_\s-]?config|auth[_\s-]?code|authorization[_\s-]?code|api[_\s-]?key|bearer|cookie|session|password|refresh|state|client[_\s-]?assertion|client[_\s-]?secret)(?:$|[^a-z0-9])/iu;
const compactSensitiveMarketplaceUrlMaterialPattern =
  /accesstoken|refreshtoken|idtoken|authconfigref|providerauthconfig|mcpauthconfig|authcode|authorizationcode|apikey|clientassertion|clientsecret/iu;
const compactSensitiveMarketplaceAssetMaterialPattern =
  /accesstoken|refreshtoken|idtoken|providersecret|authconfigref|providerauthconfig|mcpauthconfig|authcode|authorizationcode|apikey|clientassertion|clientsecret/iu;
const safeMarketplaceAssetPathPattern =
  /^\/?marketplace-assets\/[a-z0-9](?:[a-z0-9._/-]*[a-z0-9])?$/iu;
const safeMarketplaceAssetRefPattern = /^asset:(?:\/\/)?[a-z0-9](?:[a-z0-9._/-]*[a-z0-9])?$/iu;
const urlLikeMarketplaceAssetPattern = /(?:\bhttps?:\/\/|^\/\/)/iu;
const endpointLikeMarketplaceUrlMaterialPattern =
  /(?:https?:)?\/\/[^\s"'<>#&]+|(?:^|[^\w.-])([a-z0-9][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+(?::\d+)?(?:\/[^\s"'<>#&]*)?)/giu;
const relativeMcpEndpointLikeMarketplaceMaterialPattern =
  /(?:^|[?&#;])[^=&#;]*=\/?mcp(?:$|[/?#&;])/iu;
const maxMarketplaceDecodePasses = 5;

/**
 * Returns a public marketplace URL or null when the value contains sensitive material.
 */
export function toSafeMarketplaceListingUrl(value: string | null): string | null {
  if (value === null) {
    return null;
  }

  try {
    const parsed = new URL(value);
    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      parsed.username !== '' ||
      parsed.password !== '' ||
      hasUnsafeMarketplaceUrlMaterial(parsed)
    ) {
      return null;
    }
  } catch {
    return null;
  }

  return value;
}

/**
 * Returns a marketplace asset reference or null when the value contains sensitive material.
 */
export function toSafeMarketplaceListingAssetRef(value: string | null): string | null {
  if (value === null || hasUnsafeMarketplaceAssetRef(value)) {
    return null;
  }

  return value;
}

/**
 * Detects sensitive material in asset references after bounded recursive percent-decoding.
 */
export function hasUnsafeMarketplaceAssetRef(value: string): boolean {
  return recursivelyDecodedMarketplaceValues(value).some((decoded) => {
    if (decoded.includes('\\') || decoded.includes('..')) {
      return true;
    }

    return (
      (!safeMarketplaceAssetPathPattern.test(decoded) &&
        !safeMarketplaceAssetRefPattern.test(decoded)) ||
      urlLikeMarketplaceAssetPattern.test(decoded) ||
      hasMcpEndpointLikeMarketplaceUrlInDecodedComponent(decoded) ||
      hasSensitiveMarketplaceMaterial(
        decoded,
        sensitiveMarketplaceAssetMaterialPattern,
        compactSensitiveMarketplaceAssetMaterialPattern,
      )
    );
  });
}

function hasUnsafeMarketplaceUrlMaterial(parsed: URL): boolean {
  return (
    isMcpEndpointLikeMarketplaceUrl(parsed) ||
    recursivelyDecodedMarketplaceValues(parsed.hostname).some((decoded) =>
      hasSensitiveMarketplaceMaterial(
        decoded,
        sensitiveMarketplaceUrlMaterialPattern,
        compactSensitiveMarketplaceUrlMaterialPattern,
      ),
    ) ||
    [parsed.pathname, parsed.search, parsed.hash].some((component) =>
      recursivelyDecodedMarketplaceValues(component).some((decoded) =>
        hasSensitiveMarketplaceMaterial(
          decoded,
          sensitiveMarketplaceUrlMaterialPattern,
          compactSensitiveMarketplaceUrlMaterialPattern,
        ) ||
        hasMcpEndpointLikeMarketplaceUrlInDecodedComponent(decoded),
      ),
    )
  );
}

function hasSensitiveMarketplaceMaterial(
  value: string,
  sensitivePattern: RegExp,
  compactSensitivePattern: RegExp,
): boolean {
  return (
    sensitivePattern.test(value) ||
    compactSensitivePattern.test(toCompactMarketplaceSensitiveScanValue(value))
  );
}

function toCompactMarketplaceSensitiveScanValue(value: string): string {
  return value.replace(/%[0-9a-z]{0,2}/giu, '').replace(/[^a-z0-9]+/giu, '');
}

function hasMcpEndpointLikeMarketplaceUrlInDecodedComponent(value: string): boolean {
  if (
    relativeMcpEndpointLikeMarketplaceMaterialPattern.test(value) ||
    hasDotRelativeMcpEndpointLikeMarketplaceParameterValue(value)
  ) {
    return true;
  }

  return Array.from(value.matchAll(endpointLikeMarketplaceUrlMaterialPattern)).some((match) => {
    const candidate = match[1] ?? match[0];
    try {
      return isMcpEndpointLikeMarketplaceUrl(parseMarketplaceUrlReference(candidate));
    } catch {
      return false;
    }
  });
}

function hasDotRelativeMcpEndpointLikeMarketplaceParameterValue(value: string): boolean {
  return value
    .split(/[?&#;]/u)
    .some((part) => {
      const equalsIndex = part.indexOf('=');
      if (equalsIndex < 0) {
        return false;
      }

      const parameterValue = part.slice(equalsIndex + 1);
      if (!parameterValue.startsWith('./') && !parameterValue.startsWith('../')) {
        return false;
      }

      return normalizeMarketplaceRelativePathSegments(parameterValue).includes('mcp');
    });
}

function normalizeMarketplaceRelativePathSegments(value: string): readonly string[] {
  const segments: string[] = [];

  for (const segment of value.toLowerCase().split('/')) {
    if (segment === '' || segment === '.') {
      continue;
    }
    if (segment === '..') {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }

  return segments;
}

function parseMarketplaceUrlReference(value: string): URL {
  if (value.startsWith('http://') || value.startsWith('https://')) {
    return new URL(value);
  }

  if (value.startsWith('//')) {
    return new URL(`https:${value}`);
  }

  return new URL(`https://${value}`);
}

function isMcpEndpointLikeMarketplaceUrl(parsed: URL): boolean {
  const hostLabels = parsed.hostname.toLowerCase().split('.');
  if (hostLabels.some((label) => label.includes('mcp'))) {
    return true;
  }

  if (
    parsed.pathname.split('/').some((segment) =>
      recursivelyDecodedMarketplaceValues(segment).some((decoded) =>
        decoded.toLowerCase().split('/').some((part) => part === 'mcp'),
      ),
    )
  ) {
    return true;
  }

  if (hostLabels.some((label) => label === 'docs' || label === 'support')) {
    return false;
  }

  return parsed.pathname.split('/').some((segment) =>
    recursivelyDecodedMarketplaceValues(segment).some((decoded) =>
      decoded.toLowerCase().split('/').some((part) => part.includes('mcp')),
    ),
  );
}

function recursivelyDecodedMarketplaceValues(value: string): readonly string[] {
  const values = [value];
  let current = value;

  for (let pass = 0; pass < maxMarketplaceDecodePasses; pass += 1) {
    const decoded = decodeMarketplaceComponentOnce(current);
    if (decoded === current) {
      break;
    }
    values.push(decoded);
    current = decoded;
  }

  return values;
}

function decodeMarketplaceComponentOnce(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value.replace(/%([0-9a-f]{2})/giu, (_match, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    );
  }
}
