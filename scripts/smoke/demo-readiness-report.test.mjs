import assert from 'node:assert/strict';
import { test } from 'node:test';

test('demo readiness report formats safe pass steps', async () => {
  const { formatDemoReadinessReport } = await import(
    `./demo-readiness-report.mjs?format=${Date.now()}`
  );

  const report = formatDemoReadinessReport([
    { id: 'api_health', label: 'API health check responded', status: 'pass' },
    {
      id: 'allowed_external_call_routed',
      label: 'Allowed echo call routed through Pine Connect',
      status: 'pass',
    },
  ]);

  assert.match(report, /Pine Connect Demo Readiness/u);
  assert.match(report, /1\. PASS API health check responded/u);
  assert.match(report, /2\. PASS Allowed echo call routed through Pine Connect/u);
  assert.match(report, /Pine Connect demo readiness passed/u);
});

test('demo readiness report rejects sensitive output', async () => {
  const { formatDemoReadinessReport } = await import(
    `./demo-readiness-report.mjs?sensitive=${Date.now()}`
  );

  assert.throws(
    () =>
      formatDemoReadinessReport([
        { id: 'bad', label: 'authorization Bearer example', status: 'pass' },
      ]),
    /demo report contains sensitive text/u,
  );
});

test('demo readiness report rejects generic token and secret text', async () => {
  const { formatDemoReadinessReport } = await import(
    `./demo-readiness-report.mjs?generic-sensitive=${Date.now()}`
  );

  assert.throws(
    () => formatDemoReadinessReport([{ id: 'bad', label: 'oauth token exposed', status: 'pass' }]),
    /demo report contains sensitive text: token/u,
  );

  assert.throws(
    () =>
      formatDemoReadinessReport([{ id: 'bad', label: 'session secret exposed', status: 'pass' }]),
    /demo report contains sensitive text: secret/u,
  );
});

test('demo readiness report rejects malformed steps with controlled errors', async () => {
  const { formatDemoReadinessReport } = await import(
    `./demo-readiness-report.mjs?malformed=${Date.now()}`
  );

  assert.throws(
    () => formatDemoReadinessReport(undefined),
    /demo report steps must be an array/u,
  );

  assert.throws(
    () => formatDemoReadinessReport([{ id: 'missing_status', label: 'Missing status' }]),
    /demo report step status must be a string/u,
  );

  assert.throws(
    () => formatDemoReadinessReport([{ id: 'missing_label', status: 'pass' }]),
    /demo report step label must be a string/u,
  );
});
