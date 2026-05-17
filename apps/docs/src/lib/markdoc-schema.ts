const sectionValues = ['start', 'architecture', 'connectors', 'auth', 'admin', 'api', 'sdk', 'changelog'] as const;
const audienceValues = ['customer', 'developer', 'admin', 'security', 'operator', 'all'] as const;
const statusValues = ['current', 'preview', 'archive'] as const;
const calloutToneValues = ['note', 'tip', 'warning', 'danger'] as const;
const packageManagerValues = ['npm', 'pnpm', 'yarn'] as const;

export type DocsSection = (typeof sectionValues)[number];
export type DocsAudience = (typeof audienceValues)[number];
export type DocsStatus = (typeof statusValues)[number];

export type DocsFrontmatter = {
  title: string;
  description: string;
  section: DocsSection;
  audience: DocsAudience;
  status?: DocsStatus;
  sourceRoute?: string;
  updated?: string;
};

type AttributeSpec = {
  type: StringConstructor;
  required?: boolean;
  default?: string;
  matches?: readonly string[];
};

type TagSpec = {
  render: string;
  attributes?: Record<string, AttributeSpec>;
  children?: readonly string[];
};

export type MarkdocSchema = {
  tags: Record<string, TagSpec>;
  nodes: Record<string, unknown>;
};

export const markdocSchema: MarkdocSchema = {
  tags: {
    callout: {
      render: 'Callout',
      attributes: {
        tone: { type: String, default: 'note', matches: calloutToneValues },
      },
    },
    tabs: {
      render: 'Tabs',
      children: ['tab'],
    },
    tab: {
      render: 'Tab',
      attributes: {
        label: { type: String, required: true },
      },
    },
    'sdk-install': {
      render: 'SdkInstall',
      attributes: {
        package: { type: String, required: true },
        manager: { type: String, required: true, matches: packageManagerValues },
      },
    },
    'security-note': {
      render: 'SecurityNote',
    },
    'api-link': {
      render: 'ApiLink',
      attributes: {
        href: { type: String, required: true },
        label: { type: String, required: true },
      },
    },
    'release-evidence': {
      render: 'ReleaseEvidence',
      attributes: {
        phase: { type: String, required: true },
        status: { type: String, required: true },
      },
    },
    audience: {
      render: 'Audience',
      attributes: {
        type: { type: String, required: true, matches: audienceValues },
      },
    },
  },
  nodes: {
    heading: {
      render: 'Heading',
      attributes: {
        id: { type: String },
        level: { type: String },
      },
    },
    link: {
      render: 'Link',
      attributes: {
        href: { type: String, required: true },
        title: { type: String },
      },
    },
    fence: {
      render: 'Fence',
      attributes: {
        language: { type: String },
      },
    },
  },
};

const environmentDependentUrlPattern =
  /\bhttps?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|[^/\s)]*(?:pine-connect|mcp-nexus|internal|corp|local)[^/\s)]*)[^\s)]*/i;
const unsafeHtmlPattern = /<\s*script\b|<[^>]+\son[a-z]+\s*=/i;
const dynamicCodePattern = /\b(?:eval|Function)\s*\(/;

/** Extracts and validates static frontmatter metadata for an authored Markdoc page. */
export function parseDocsFrontmatter(source: string): {
  frontmatter?: Partial<Record<keyof DocsFrontmatter, string>>;
  body: string;
  errors: string[];
} {
  if (!source.startsWith('---\n')) {
    return { body: source, errors: ['Missing frontmatter block.'] };
  }

  const endIndex = source.indexOf('\n---', 4);
  if (endIndex === -1) {
    return { body: source, errors: ['Unclosed frontmatter block.'] };
  }

  const rawFrontmatter = source.slice(4, endIndex);
  const body = source.slice(endIndex + 4);
  const frontmatter: Partial<Record<keyof DocsFrontmatter, string>> = {};
  const errors: string[] = [];

  for (const line of rawFrontmatter.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const separatorIndex = trimmed.indexOf(':');
    if (separatorIndex === -1) {
      errors.push(`Invalid frontmatter line: ${trimmed}`);
      continue;
    }
    const key = trimmed.slice(0, separatorIndex).trim() as keyof DocsFrontmatter;
    const value = trimmed.slice(separatorIndex + 1).trim().replace(/^["']|["']$/g, '');
    frontmatter[key] = value;
  }

  return { frontmatter, body, errors };
}

/** Validates Slice 57 Markdoc metadata, custom tags, links, and unsafe content guards. */
export function validateMarkdocSource(source: string, sourcePath = 'inline.mdoc'): string[] {
  const errors: string[] = [];
  const { frontmatter, body, errors: frontmatterParseErrors } = parseDocsFrontmatter(source);
  errors.push(...frontmatterParseErrors.map((error) => `${sourcePath}: ${error}`));

  if (frontmatter) {
    validateFrontmatter(frontmatter, sourcePath, errors);
  }

  const bodyWithoutFences = stripFencedCode(body);
  if (unsafeHtmlPattern.test(bodyWithoutFences)) {
    errors.push(`${sourcePath}: HTML scripts and event handlers are not allowed.`);
  }
  if (environmentDependentUrlPattern.test(bodyWithoutFences)) {
    errors.push(`${sourcePath}: environment-dependent absolute URLs are not allowed.`);
  }
  if (dynamicCodePattern.test(bodyWithoutFences)) {
    errors.push(`${sourcePath}: dynamic JavaScript execution is not allowed outside code fences.`);
  }

  validateTags(body, sourcePath, errors);
  validateMarkdownLinks(bodyWithoutFences, sourcePath, errors);

  return errors;
}

function validateFrontmatter(
  frontmatter: Partial<Record<keyof DocsFrontmatter, string>>,
  sourcePath: string,
  errors: string[],
) {
  for (const required of ['title', 'description', 'section', 'audience'] as const) {
    if (!frontmatter[required]) {
      errors.push(`${sourcePath}: frontmatter ${required} is required.`);
    }
  }

  if (frontmatter.description && frontmatter.description.length > 180) {
    errors.push(`${sourcePath}: frontmatter description must be under 180 characters.`);
  }
  if (frontmatter.section && !isOneOf(frontmatter.section, sectionValues)) {
    errors.push(`${sourcePath}: invalid section "${frontmatter.section}".`);
  }
  if (frontmatter.audience && !isOneOf(frontmatter.audience, audienceValues)) {
    errors.push(`${sourcePath}: invalid audience "${frontmatter.audience}".`);
  }
  if (frontmatter.status && !isOneOf(frontmatter.status, statusValues)) {
    errors.push(`${sourcePath}: invalid status "${frontmatter.status}".`);
  }
  if (frontmatter.sourceRoute && !frontmatter.sourceRoute.startsWith('/')) {
    errors.push(`${sourcePath}: sourceRoute must be a relative route.`);
  }
}

function validateTags(body: string, sourcePath: string, errors: string[]) {
  const tagPattern = /\{%\s*\/?([a-z][\w-]*)([^%]*)%\}/g;
  for (const match of body.matchAll(tagPattern)) {
    const [raw, tagName, rawAttributes] = match;
    if (raw.startsWith('{% /')) continue;
    const tag = markdocSchema.tags[tagName];
    if (!tag) {
      errors.push(`${sourcePath}: unsupported Markdoc tag "${tagName}".`);
      continue;
    }

    const attributes = parseTagAttributes(rawAttributes);
    for (const [name, spec] of Object.entries(tag.attributes ?? {})) {
      const value = attributes.get(name);
      if (spec.required && !value) {
        errors.push(`${sourcePath}: ${tagName} tag requires ${name}.`);
      }
      if (value && spec.matches && !spec.matches.includes(value)) {
        errors.push(`${sourcePath}: ${tagName}.${name} has invalid value "${value}".`);
      }
    }

    if (tagName === 'api-link') {
      const href = attributes.get('href');
      if (href && !href.startsWith('/api-reference') && !href.startsWith('/docs/api/')) {
        errors.push(`${sourcePath}: api-link href must point to /api-reference or /docs/api/*.`);
      }
      if (href && /^https?:\/\//.test(href)) {
        errors.push(`${sourcePath}: api-link href must be relative.`);
      }
    }
  }
}

function validateMarkdownLinks(body: string, sourcePath: string, errors: string[]) {
  for (const match of body.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    const href = match[1];
    if (environmentDependentUrlPattern.test(href)) {
      errors.push(`${sourcePath}: Markdown link uses an environment-dependent URL.`);
    }
  }
}

function parseTagAttributes(rawAttributes: string): Map<string, string> {
  const attributes = new Map<string, string>();
  for (const match of rawAttributes.matchAll(/([a-zA-Z][\w-]*)="([^"]*)"/g)) {
    attributes.set(match[1], match[2]);
  }
  return attributes;
}

function stripFencedCode(source: string): string {
  return source.replace(/```[\s\S]*?```/g, '');
}

function isOneOf<T extends string>(value: string, allowed: readonly T[]): value is T {
  return allowed.includes(value as T);
}

export default markdocSchema;
