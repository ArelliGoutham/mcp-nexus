import assert from 'node:assert/strict';
import { test } from 'node:test';

import { assertNoSensitivePhase10Evidence } from './phase-10-evidence-safety.mjs';

test('rejects generic token and secret evidence fields', () => {
  for (const sample of [
    'token=plain-token-value',
    '{"token":"plain-json-token-value"}',
    'secret=plain-secret-value',
  ]) {
    assert.throws(
      () => assertNoSensitivePhase10Evidence(sample, 'test'),
      /sensitive Phase 10 test evidence/u,
    );
  }
});

test('allows safe Phase 10 status names that include token as a word part', () => {
  for (const sample of [
    'token_endpoint_safety is covered by protocol validation.',
    '| token_endpoint_safety | automated_pass | Required validation area is covered. |',
  ]) {
    assert.doesNotThrow(() => assertNoSensitivePhase10Evidence(sample, 'test'));
  }
});
