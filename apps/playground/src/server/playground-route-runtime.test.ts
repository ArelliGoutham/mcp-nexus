import type { PlaygroundRuntimeConfig } from '@pine-connect/playground';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createPlaygroundRouteEvidenceService,
  createPlaygroundRouteRunService,
  resetPlaygroundRouteRuntimeForTests,
} from './playground-route-runtime.js';

const enabledConfig: PlaygroundRuntimeConfig = {
  enabled: true,
  publicBaseUrl: 'https://playground.example.test',
  apiBaseUrl: 'https://api.example.test',
  authMode: 'disabled',
  executionMode: 'simulation',
  allowProductionExecution: false,
  evidenceTtlDays: 7,
  maxRunSteps: 3,
  maxEvidenceBytes: 262_144,
  sandboxDefaultTimeoutMs: 250,
  sandboxTargets: [],
  serviceAudience: 'pine-connect-playground-test',
};

describe('playground route runtime', () => {
  afterEach(() => {
    resetPlaygroundRouteRuntimeForTests();
  });

  it('keeps run state in a process-local store across service instances', () => {
    const firstService = createPlaygroundRouteRunService(enabledConfig);
    const created = firstService.createRun({
      scenarioId: 'allowed-tools-call',
      clientProfileId: 'generic_mcp_client',
    });

    const secondService = createPlaygroundRouteRunService(enabledConfig);

    expect(secondService.getRun(created.run.id)).toEqual(created);
  });

  it('keeps run state across route runtime module reloads in local development', async () => {
    const firstService = createPlaygroundRouteRunService(enabledConfig);
    const created = firstService.createRun({
      scenarioId: 'allowed-tools-call',
      clientProfileId: 'generic_mcp_client',
    });

    vi.resetModules();
    const reloadedRuntime = await import('./playground-route-runtime.js');
    const reloadedService = reloadedRuntime.createPlaygroundRouteRunService(enabledConfig);

    expect(reloadedService.getRun(created.run.id)).toEqual(created);
  });

  it('resets route-local run state for tests without leaking runs', () => {
    const firstService = createPlaygroundRouteRunService(enabledConfig);
    const created = firstService.createRun({
      scenarioId: 'allowed-tools-call',
      clientProfileId: 'generic_mcp_client',
    });

    resetPlaygroundRouteRuntimeForTests();
    const nextService = createPlaygroundRouteRunService(enabledConfig);

    expect(() => nextService.getRun(created.run.id)).toThrow('Playground resource was not found.');
  });

  it('bounds route-local run state and evicts the oldest run', () => {
    const firstService = createPlaygroundRouteRunService(enabledConfig, 2);
    const firstRun = firstService.createRun({
      scenarioId: 'allowed-tools-call',
      clientProfileId: 'generic_mcp_client',
    });
    const secondRun = firstService.createRun({
      scenarioId: 'denied-tools-call',
      clientProfileId: 'generic_mcp_client',
    });
    const thirdRun = firstService.createRun({
      scenarioId: 'high-risk-confirmation-required',
      clientProfileId: 'generic_mcp_client',
    });

    const nextService = createPlaygroundRouteRunService(enabledConfig, 2);

    expect(() => nextService.getRun(firstRun.run.id)).toThrow(
      'Playground resource was not found.',
    );
    expect(nextService.getRun(secondRun.run.id)).toEqual(secondRun);
    expect(nextService.getRun(thirdRun.run.id)).toEqual(thirdRun);
  });

  it('shares the route-local store with evidence previews', () => {
    const runService = createPlaygroundRouteRunService(enabledConfig, 2);
    const created = runService.createRun({
      scenarioId: 'allowed-tools-call',
      clientProfileId: 'generic_mcp_client',
    });

    runService.simulateNextStep(created.run.id);

    const evidenceService = createPlaygroundRouteEvidenceService(enabledConfig, 2);
    const evidence = evidenceService.getEvidencePreview(created.run.id);

    expect(evidence.evidence.steps).toEqual([
      expect.objectContaining({
        index: 0,
        scenarioStepId: 'client-calls-low-risk-tool',
        decision: 'allowed',
        reasonCode: 'permission_and_scope_allowed',
      }),
    ]);
  });
});
