import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

const templatePath = 'docs/templates/phase-13-playground-release-evidence.md';

const requiredSections = [
  'Status',
  'Generated At',
  'Source Commit',
  'Service Separation',
  'Safety Boundaries',
  'Verification Commands',
  'Tracked Generated Artifact Check',
  'Residual Operator-Owned Work',
];

const forbiddenSensitiveEvidencePatterns = [
  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/iu,
  /\bsk-(?:proj-)?[A-Za-z0-9_-]{12,}/u,
  /\bnpm_[A-Za-z0-9]{12,}\b/u,
  /\bghp_[A-Za-z0-9_]{12,}\b/u,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/u,
  /\b(?:access_token|refresh_token|provider_token|client_secret|api_key|password|session|code|state)\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,}/iu,
  /\b(?:cookie|session)\b\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,}/iu,
  /\b(?:postgres(?:ql)?|redis|rediss):\/\/[^\s"'<>|`]*/iu,
  /https?:\/\/(?!<)[^\s"'<>|`]*/iu,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/iu,
  /\braw[-_ ]?(?:payload|provider[-_ ]?payload|prompt|mcp[-_ ]?tool[-_ ]?arg)s?\s*[:=]/iu,
  /\b(?:NPM_TOKEN|DATABASE_URL|REDIS_URL|AUTHORIZATION|COOKIE)\s*=/iu,
];

test('phase 13 playground release evidence template exists with required placeholder sections', async () => {
  const template = await fs.readFile(templatePath, 'utf8');

  assert.match(template, /^# Phase 13 Playground Release Evidence$/mu);

  const sectionParts = template.split(/^## /mu);
  const sections = new Map(
    sectionParts.slice(1).map((sectionPart) => {
      const [titleLine = '', ...bodyLines] = sectionPart.split('\n');
      return [titleLine.trim(), bodyLines.join('\n')];
    }),
  );

  for (const section of requiredSections) {
    const sectionBody = sections.get(section);

    assert.notEqual(sectionBody, undefined, `missing section: ${section}`);
    assert.match(sectionBody ?? '', /<[^>]+>/u, `section must include placeholders: ${section}`);
  }
});

test('phase 13 playground release evidence template contains no concrete sensitive values', async () => {
  const template = await fs.readFile(templatePath, 'utf8');

  for (const pattern of forbiddenSensitiveEvidencePatterns) {
    assert.doesNotMatch(template, pattern);
  }
});
